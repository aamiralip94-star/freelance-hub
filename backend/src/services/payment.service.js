import Stripe from 'stripe';
import { randomUUID } from 'node:crypto';
import config from '../config/index.js';
import { PlatformSettings, Wallet, Transaction, Payment, PaymentAttempt, Order, User } from '../models/index.js';
import { processCheckout, quoteOrder, ensureWallet } from './order.service.js';
import { ApiError, formatDoc } from '../utils/apiError.js';
import { money } from '../utils/security.js';
import { atomic } from '../utils/transaction.js';

let client;
export const getStripe=async()=>{
  if(!config.stripe.secretKey)throw new ApiError('Stripe is not configured; no payment has been initiated',503);
  return client ||= new Stripe(config.stripe.secretKey,{maxNetworkRetries:2,timeout:20000});
};
export async function getStripeConfig(){
  const publishableKey=config.stripe.publishableKey||'';
  const active=(await PlatformSettings.findOne({key:'stripe_active'}))?.value;
  return {enabled:!!(config.stripe.secretKey&&publishableKey&&active!=='false'),publishableKey};
}
export const isStripeEnabled=async()=> (await getStripeConfig()).enabled;
const requestKey=(user,key)=>`${user}:${typeof key==='string'&&key.length<=150?key:randomUUID()}`;
async function createIntent(userId,kind,amount,quote,key,invoiceId){
  const payer=await User.findById(userId);
  if(!payer||payer.is_suspended||!payer.emailVerified)throw new ApiError('Verify your email before adding funds or paying',403);
  const stripe=await getStripe();
  const request_key=requestKey(userId,key);
  let attempt=await PaymentAttempt.findOne({request_key});
  if(attempt&&(attempt.user_id!==userId||attempt.kind!==kind||attempt.amount!==amount||JSON.stringify(attempt.quote||null)!==JSON.stringify(quote||null)))throw new ApiError('Idempotency key belongs to different payment details',409);
  if(!attempt){try{attempt=await PaymentAttempt.create({request_key,user_id:userId,kind,amount,quote,invoice_id:invoiceId});}catch(err){if(err.code!==11000)throw err;attempt=await PaymentAttempt.findOne({request_key});}}
  const intent=attempt.provider_ref?await stripe.paymentIntents.retrieve(attempt.provider_ref):await stripe.paymentIntents.create({amount:Math.round(amount*100),currency:'usd',metadata:{attemptId:String(attempt._id),userId,type:kind},automatic_payment_methods:{enabled:true,allow_redirects:'never'}},{idempotencyKey:`payment:${attempt._id}`});
  if(!attempt.provider_ref){attempt.provider_ref=intent.id;await attempt.save();}
  return {clientSecret:intent.client_secret,amount,paymentIntentId:intent.id};
}
export const createWalletDepositIntent=(userId,amount,key)=>createIntent(userId,'deposit',money(amount,1),null,key);
export async function createOrderPaymentIntent(buyerId,options){
  const quote=await quoteOrder(buyerId,options);
  if(options.invoiceId){const paid=await PaymentAttempt.findOne({invoice_id:options.invoiceId,kind:'order'});if(paid){if(paid.provider!=='stripe')throw new ApiError('Invoice has a PayPal payment in progress',409);if(paid.provider_ref&&paid.status!=='failed'){const intent=await(await getStripe()).paymentIntents.retrieve(paid.provider_ref);return {clientSecret:intent.client_secret,amount:paid.amount,paymentIntentId:intent.id};}}}
  return createIntent(buyerId,'order',quote.total_amount,quote,options.requestKey,options.invoiceId);
}
async function verifyPayment(userId,id,kind){
  const attempt=await PaymentAttempt.findOne({provider_ref:id,user_id:userId,kind});
  if(!attempt)throw new ApiError('Unknown payment',404);
  const intent=await(await getStripe()).paymentIntents.retrieve(id);
  if(intent.status!=='succeeded')throw new ApiError('Payment is not confirmed. Check payment status before retrying; processing payments may still settle.',409);
  if(intent.currency!=='usd'||intent.amount_received!==Math.round(attempt.amount*100)||intent.amount!==Math.round(attempt.amount*100)||intent.metadata.attemptId!==String(attempt._id)||intent.metadata.userId!==userId)throw new ApiError('Payment verification mismatch; reconciliation required',409);
  return attempt;
}
export async function confirmWalletDeposit(userId,id){
  await verifyPayment(userId,id,'deposit');
  return atomic(async()=>{
    const attempt=await PaymentAttempt.findOne({provider_ref:id,user_id:userId});
    if(attempt.status==='completed')return formatDoc(await Wallet.findOne({user_id:userId}));
    await ensureWallet(userId);
    const wallet=await Wallet.findOneAndUpdate({user_id:userId},{$inc:{available_balance:attempt.amount}},{new:true});
    await Transaction.create({user_id:userId,type:'deposit',amount:attempt.amount,net_amount:attempt.amount,balance_after:wallet.available_balance,reference_id:id,status:'completed'});
    await Payment.create({user_id:userId,amount:attempt.amount,currency:'USD',method:'stripe',status:'completed',provider:'stripe',provider_ref:id});
    attempt.status='completed';await attempt.save();return formatDoc(wallet);
  });
}
export async function confirmStripeOrder(buyerId,{paymentIntentId,gigId,packageType}){
  const attempt=await verifyPayment(buyerId,paymentIntentId,'order');
  if(gigId&&attempt.quote.gig_id!==gigId||packageType&&attempt.quote.package_type!==packageType)throw new ApiError('Payment/order mismatch',409);
  return processCheckout(buyerId,{paymentMethod:'stripe',stripePaymentIntentId:paymentIntentId,verifiedPayment:true});
}
export const refundStripePayment=async(id,amount)=>(await getStripe()).refunds.create({payment_intent:id,amount:Math.round(amount*100)},{idempotencyKey:`refund:${id}`});
export async function handleStripeWebhook(rawBody,signature){
  if(!config.stripe.webhookSecret)throw new ApiError('Stripe webhook is not configured',503);
  let event;
  try{event=(await getStripe()).webhooks.constructEvent(rawBody,signature,config.stripe.webhookSecret);}catch{throw new ApiError('Invalid webhook signature',400);}
  const intent=event.data.object;
  if(event.type==='refund.updated'){await reconcileStripeRefund(intent.id);}
  else if(event.type.startsWith('identity.verification_session.')){const {handleIdentityEvent}=await import('./identity.service.js');await handleIdentityEvent(intent);}
  else if(event.type==='payment_intent.succeeded'){
    const attempt=await PaymentAttempt.findOne({provider_ref:intent.id});
    if(!attempt)throw new ApiError('Payment attempt not yet recorded; retry event',409);
    if(attempt.kind==='deposit')await confirmWalletDeposit(attempt.user_id,intent.id);
    else await confirmStripeOrder(attempt.user_id,{paymentIntentId:intent.id});
  }else if(event.type==='payment_intent.payment_failed'){
    await PaymentAttempt.updateOne({provider_ref:intent.id,status:{$ne:'completed'}},{$set:{status:'failed'}});
  }
  return {received:true};
}

export async function reconcileStripeRefund(refundId){
 const payment=await Payment.findOne({'metadata.provider_refund_id':refundId,status:'refund_pending'});if(!payment)return;
 const refund=await(await getStripe()).refunds.retrieve(refundId);
 if(refund.payment_intent!==payment.provider_ref||refund.currency!=='usd'||refund.amount!==Math.round(payment.amount*100))throw new ApiError('Refund verification mismatch',409);
 if(refund.status==='succeeded')await atomic(async()=>{const p=await Payment.findOne({_id:payment._id,status:'refund_pending'});if(!p)return;p.status='refunded';p.metadata={...p.metadata,provider_refund_status:'succeeded'};await p.save();await Order.updateOne({_id:p.order_id,status:'refund_pending'},{$set:{status:'refunded'}});await Transaction.updateMany({order_id:p.order_id,type:'refund',status:'pending'},{$set:{status:'completed'}});});
 else if(['failed','canceled'].includes(refund.status)){const {RiskCase}=await import('../models/platform.js');await RiskCase.findOneAndUpdate({dedupe_key:'refund-failure:'+refundId},{$setOnInsert:{dedupe_key:'refund-failure:'+refundId,user_id:payment.user_id,source:'payment',severity:'high',summary:'Original-provider refund failed; investigate before any alternative wallet credit',evidence:[refundId]}},{upsert:true,new:true});}
}
