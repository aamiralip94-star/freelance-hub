import { randomUUID } from 'node:crypto';
import { Gig, Order, Wallet, Transaction, Notification, PlatformSettings, Payment, SellerProfile, User, Invoice, PaymentAttempt, Operation } from '../models/index.js';
import { ApiError, formatDoc } from '../utils/apiError.js';
import { money, rate } from '../utils/security.js';
import { atomic } from '../utils/transaction.js';
import config from '../config/index.js';
import {queueEmail} from './platform-email.service.js';
import {sellerCommissionRate,creditPlatformCommission} from './commission.service.js';

export async function quoteOrder(buyerId,{gigId,packageType='basic',invoiceId}) {
  const buyer=await User.findById(buyerId);
  if(!buyer||buyer.is_suspended||!buyer.emailVerified)throw new ApiError('An active email-verified account is required before purchasing',403);
  let invoice;
  if(invoiceId){invoice=await Invoice.findById(invoiceId);if(!invoice||invoice.buyer_id!==buyerId||!['accepted','paid'].includes(invoice.status))throw new ApiError('Accept the invoice before paying',400);gigId=invoice.gig_id;packageType='basic';}
  if(!['basic','standard','premium'].includes(packageType))throw new ApiError('Invalid package',400);
  const gig=await Gig.findById(gigId);
  if(!gig||!['published','featured'].includes(gig.status))throw new ApiError('Gig unavailable',404);
  if(gig.seller_id===buyerId)throw new ApiError('You cannot order your own service',400);
  const seller=await User.findById(gig.seller_id);
  if(!seller||seller.is_suspended||!await SellerProfile.exists({user_id:gig.seller_id,status:'approved'}))throw new ApiError('Seller is not approved or available',403);
  if(invoice&&invoice.seller_id!==gig.seller_id)throw new ApiError('Invoice seller mismatch',400);
  const pkg=gig.packages?.[packageType];
  const price=invoice?invoice.price:money(pkg?.price,1);
  const getRate=async(key,fallback)=>rate((await PlatformSettings.findOne({key}))?.value??fallback);
  const commissionRate=await sellerCommissionRate(gig.seller_id);
  const serviceFeeRate=await getRate('service_fee_rate',config.serviceFeeRate);
  const fee=invoice?invoice.service_fee:Math.round(price*serviceFeeRate*100)/100;
  const commission=invoice?invoice.commission_amount:Math.round(price*commissionRate*100)/100;
  return {gig_id:String(gig._id),gig_title:invoice?.title||gig.title,seller_id:gig.seller_id,buyer_id:buyerId,package_type:packageType,price,service_fee:fee,total_amount:Math.round((price+fee)*100)/100,commission_amount:commission,seller_earnings:Math.round((price-commission)*100)/100,delivery_days:invoice?.delivery_days||pkg?.delivery_days||3,revisions_allowed:pkg?.revisions||1,invoice_id:invoiceId};
}
export const ensureWallet=async userId=>Wallet.findOneAndUpdate({user_id:userId},{$setOnInsert:{user_id:userId}}, {upsert:true,new:true});

// Only payment.service can supply an existing server payment attempt for external checkout.
export const processCheckout=(buyerId,options)=>atomic(async()=>{
  const {paymentMethod='wallet',stripePaymentIntentId,requestKey,invoiceId}=options;
  if(!['wallet','stripe','paypal'].includes(paymentMethod))throw new ApiError('Unsupported payment method',400);
  if(paymentMethod!=='wallet'&&!stripePaymentIntentId)throw new ApiError('Verified Stripe payment required',400);
  let attempt,quote;
  if(paymentMethod!=='wallet'){
    attempt=await PaymentAttempt.findOne({provider_ref:stripePaymentIntentId,user_id:buyerId,kind:'order',provider:paymentMethod});
    if(!attempt||options.verifiedPayment!==true)throw new ApiError('Verified payment required',403);
    if(attempt.status==='completed')return formatDoc(await Order.findById(attempt.order_id));
    quote=attempt.quote;
  }else{
    if(!requestKey||requestKey.length>180)throw new ApiError('Idempotency key required',400);
    const key=`checkout:${buyerId}:${requestKey}`;
    const existing=await Operation.findOne({key});if(existing)return existing.result;
    await Operation.create({key});
    quote=await quoteOrder(buyerId,options);
    if(invoiceId&&await PaymentAttempt.exists({invoice_id:invoiceId}))throw new ApiError('Invoice already has an external payment in progress; finish or reconcile that payment first',409);
  }
  const invoiceRef=attempt?.invoice_id||invoiceId;
  if(invoiceRef){const invoice=await Invoice.findOne({_id:invoiceRef,buyer_id:buyerId,status:'accepted'});if(!invoice)throw new ApiError('Invoice already paid or unavailable',409);}
  const buyerWallet=await ensureWallet(buyerId);
  if(paymentMethod==='wallet'){
    const debit=await Wallet.updateOne({_id:buyerWallet._id,available_balance:{$gte:quote.total_amount}},{$inc:{available_balance:-quote.total_amount,total_spent:quote.total_amount}});
    if(!debit.modifiedCount)throw new ApiError('Insufficient available balance',400);
  }else await Wallet.updateOne({_id:buyerWallet._id},{$inc:{total_spent:quote.total_amount}});
  const order=await Order.create({...quote,order_number:`ORD-${randomUUID().toUpperCase()}`,status:'requirements_pending',due_date:new Date(Date.now()+quote.delivery_days*86400000),is_escrow_locked:true,timeline:[{event:'order_placed',description:'Payment verified',timestamp:new Date(),actor:buyerId}]});
  const orderId=String(order._id);
  await ensureWallet(quote.seller_id);
  await Wallet.updateOne({user_id:quote.seller_id},{$inc:{escrow_balance:quote.seller_earnings}});
  await Transaction.create([{user_id:buyerId,order_id:orderId,type:'payment',amount:quote.total_amount,net_amount:quote.total_amount,reference_id:stripePaymentIntentId,status:'completed'}, {user_id:quote.seller_id,order_id:orderId,type:'escrow_lock',amount:quote.seller_earnings,net_amount:quote.seller_earnings,status:'completed'}]);
  await Payment.create({user_id:buyerId,order_id:orderId,amount:quote.total_amount,method:paymentMethod,status:'completed',provider:paymentMethod==='wallet'?'platform_wallet':paymentMethod,provider_ref:paymentMethod==='paypal'?attempt.capture_ref:stripePaymentIntentId});
  if(attempt){attempt.status='completed';attempt.order_id=orderId;await attempt.save();}
  if(invoiceRef)await Invoice.updateOne({_id:invoiceRef,status:'accepted'},{$set:{status:'paid',paid_at:new Date(),order_id:orderId}});
  await Gig.updateOne({_id:quote.gig_id},{$inc:{total_orders:1}});

  const result=formatDoc(order);
  if(paymentMethod==='wallet')await Operation.updateOne({key:`checkout:${buyerId}:${requestKey}`},{$set:{result}});
  return result;
});
export const completeOrder=async(orderId,buyerId)=>{
  const order=await Order.findById(orderId);
  if(!order||order.buyer_id!==buyerId)throw new ApiError('Order unavailable',403);
  if(order.status==='completed')return formatDoc(order);
  if(order.status!=='delivered')throw new ApiError('Approve a delivered order',400);
  return releaseEscrowForOrder(orderId,buyerId);
};
export const releaseEscrowForOrder=(orderId,actorId)=>atomic(async()=>{
  const order=await Order.findById(orderId);if(!order)throw new ApiError('Order not found',404);
  const actor=await User.findById(actorId);
  if(!actor||actor.is_suspended||actor.role!=='admin'&&order.buyer_id!==actorId)throw new ApiError('Approval denied',403);
  if(order.status==='completed'&&order.is_escrow_released)return formatDoc(order);
  if(!(order.status==='delivered'||actor.role==='admin'&&order.status==='disputed')||!order.is_escrow_locked||order.is_escrow_released)throw new ApiError('Order is not ready for release',400);
  const changed=await Wallet.updateOne({user_id:order.seller_id,escrow_balance:{$gte:order.seller_earnings}},{$inc:{escrow_balance:-order.seller_earnings,available_balance:order.seller_earnings,total_earned:order.seller_earnings}});
  if(!changed.modifiedCount)throw new ApiError('Escrow reconciliation required',409);
  order.status='completed';order.completed_at=new Date();order.is_escrow_released=true;order.is_escrow_locked=false;await order.save();
  await creditPlatformCommission(order);
  await SellerProfile.updateOne({user_id:order.seller_id},{$inc:{total_orders:1,total_earnings:order.seller_earnings}});
  await Transaction.create([{user_id:order.seller_id,order_id:orderId,type:'escrow_release',amount:order.seller_earnings,net_amount:order.seller_earnings},{user_id:order.seller_id,order_id:orderId,type:'commission',amount:order.commission_amount,net_amount:order.commission_amount}]);
  return formatDoc(order);
});
export const refundOrder=(orderId,actorId,reason='Order refunded',destination='wallet')=>atomic(async()=>{
  const order=await Order.findById(orderId);if(!order)throw new ApiError('Order not found',404);
  const actor=await User.findById(actorId);
  if(!actor||actor.is_suspended)throw new ApiError('Access denied',403);
  if(actor.role!=='admin'&&![order.buyer_id,order.seller_id].includes(actorId))throw new ApiError('Refund approval required',403);
  if(['refunded','refund_pending','cancelled'].includes(order.status))return formatDoc(order);
  if(actor.role!=='admin'&&!['pending','requirements_pending'].includes(order.status))throw new ApiError('Refund approval required',403);
  if(order.is_escrow_released)throw new ApiError('Released orders need a financial reconciliation; automatic refund blocked',409);
  const payment=await Payment.findOne({order_id:orderId,status:'completed'});
  if(!payment)throw new ApiError('No settled payment',409);
  const changed=await Wallet.updateOne({user_id:order.seller_id,escrow_balance:{$gte:order.seller_earnings}},{$inc:{escrow_balance:-order.seller_earnings}});
  if(!changed.modifiedCount)throw new ApiError('Escrow reconciliation required',409);
  if(!['wallet','original'].includes(destination))throw new ApiError('Invalid refund destination',400);
  let refundPending=false;let providerRefund;
  if(destination==='wallet'){
    await ensureWallet(order.buyer_id);await Wallet.updateOne({user_id:order.buyer_id},{$inc:{available_balance:order.total_amount,total_spent:-order.total_amount}});
  }else if(payment.provider==='stripe'){
    const {refundStripePayment}=await import('./payment.service.js');providerRefund=await refundStripePayment(payment.provider_ref,order.total_amount);refundPending=providerRefund.status!=='succeeded';
  }else if(payment.provider==='paypal'){const {refundPayPal}=await import('./paypal-checkout.service.js');await refundPayPal(payment.provider_ref,order.total_amount);}
  else if(payment.provider==='platform_wallet'){await ensureWallet(order.buyer_id);await Wallet.updateOne({user_id:order.buyer_id},{$inc:{available_balance:order.total_amount,total_spent:-order.total_amount}});}
  else throw new ApiError('Unsupported refund provider',409);
  payment.metadata={...(payment.metadata||{}),refund_destination:destination,...(providerRefund?{provider_refund_id:providerRefund.id,provider_refund_status:providerRefund.status||'unknown'}:{})};
  payment.status=refundPending?'refund_pending':'refunded';await payment.save();
  order.refund_destination=destination;order.status=refundPending?'refund_pending':'refunded';order.is_escrow_locked=false;order.cancelled_at=new Date();order.cancellation_reason=reason;await order.save();
  await Transaction.create({user_id:order.buyer_id,order_id:orderId,type:'refund',amount:order.total_amount,net_amount:order.total_amount,status:refundPending?'pending':'completed'});
  const buyer=await User.findById(order.buyer_id);
  if(buyer?.emailVerified)await queueEmail({key:'refund:'+orderId,to:buyer.email,subject:refundPending?'Refund is processing':'Refund recorded',text:destination==='wallet'?'Your refund of USD '+order.total_amount.toFixed(2)+' has been credited to your platform wallet.':'Your original-payment refund is '+(refundPending?'processing with the provider':'processed by the provider')+'. Bank posting time may vary.'});
  return formatDoc(order);
});
export const cancelOrder=(orderId,userId,reason)=>refundOrder(orderId,userId,reason);
