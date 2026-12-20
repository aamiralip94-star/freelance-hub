import { Withdrawal, Wallet, Transaction, Notification, PlatformSettings, User, SellerProfile, ActivityLog, Operation } from '../models/index.js';
import { ApiError, formatDoc } from '../utils/apiError.js';
import { money, rate, cleanText } from '../utils/security.js';
import { atomic } from '../utils/transaction.js';
import config from '../config/index.js';
import { sendPayPalPayout, getPayPalPayout, isPayPalConfigured } from './paypal.service.js';
import { getStripe } from './payment.service.js';

export const requestWithdrawal=(userId,{amount,method,account_details,requestKey})=>atomic(async()=>{
  const anyProfile=await SellerProfile.findOne({user_id:userId});
  const user=await User.findById(userId);
  if(!user||user.is_suspended||!user.emailVerified)throw new ApiError('An active email-verified account is required',403);
  if(anyProfile&&anyProfile.status!=='approved')throw new ApiError('Seller approval is required before withdrawing',403);
  const profile=anyProfile?.status==='approved'?anyProfile:null;
  if(!requestKey||requestKey.length>150)throw new ApiError('Idempotency key required',400);
  const key=`withdrawal:${userId}:${requestKey}`;
  const prior=await Operation.findOne({key});if(prior)return prior.result;
  await Operation.create({key});
  const min=Number((await PlatformSettings.findOne({key:'min_withdrawal'}))?.value??config.minWithdrawal);
  const gross=money(amount,min,10000);
  const feeRate=rate((await PlatformSettings.findOne({key:'withdrawal_fee_rate'}))?.value??0.02);
  const fee=Math.round(gross*feeRate*100)/100,net=Math.round((gross-fee)*100)/100;
  if(net<=0)throw new ApiError('Withdrawal fees exceed amount',400);
  if(!['bank_transfer','paypal','stripe','wise','jazzcash','easypaisa','sadapay','nayapay','raast','manual'].includes(method))throw new ApiError('Unsupported withdrawal method',400);
  const details=cleanText(account_details,1000);
  if(/(?:\d[ -]?){13,19}/.test(details)&&!/^PK\d{2}/i.test(details))throw new ApiError('For card security (PCI), do not submit raw 16-digit debit/credit card numbers. Use your Pakistani bank IBAN (PK...), Bank Name + Account Title, Raast ID, JazzCash, EasyPaisa, SadaPay, or NayaPay account.',400);
  if(['Pakistan','PK'].includes(profile?.country||user.country)&&['paypal','stripe'].includes(method))throw new ApiError('Customers pay in USD on FreelanceHub, and Pakistani sellers withdraw via Pakistani Bank / Debit Card-linked IBAN (PK...), Raast, JazzCash, EasyPaisa, SadaPay, NayaPay, or Wise — PayPal/Stripe Connect payouts are not supported directly in Pakistan.',400);
  if(method==='stripe'&&!profile?.stripe_connect_id)throw new ApiError('A verified Stripe Connect account must be linked by the platform',400);
  if(method==='paypal'&&!await isPayPalConfigured())throw new ApiError('PayPal payouts are not configured',503);
  const wallet=await Wallet.findOneAndUpdate({user_id:userId,available_balance:{$gte:gross}},{$inc:{available_balance:-gross,pending_balance:net}},{new:true});
  if(!wallet)throw new ApiError('Insufficient available balance',400);
  const wd=await Withdrawal.create({user_id:userId,amount:gross,fee,net_amount:net,method,account_details:details,status:'pending'});
  const tx=await Transaction.create({user_id:userId,type:'withdrawal',amount:gross,fee,net_amount:net,balance_after:wallet.available_balance,status:'pending',reference_id:String(wd._id)});
  wd.transaction_id=String(tx._id);await wd.save();
  const result=formatDoc(wd);await Operation.updateOne({key},{$set:{result}});return result;
});
export async function approveWithdrawal(id,adminId){
  const admin=await User.findById(adminId);if(admin?.role!=='admin'||admin.is_suspended)throw new ApiError('Admin required',403);
  const wd=await Withdrawal.findOneAndUpdate({_id:id,status:'pending'},{$set:{status:'processing',processed_by:adminId}},{new:true});
  if(!wd)throw new ApiError('Withdrawal already processing or unavailable',409);
  if(!['stripe','paypal'].includes(wd.method)){
    await Withdrawal.updateOne({_id:id},{$set:{provider_status:'manual_transfer_required'}});
    await ActivityLog.create({user_id:adminId,action:'withdrawal_approved_manual',entity_id:id});return formatDoc(await Withdrawal.findById(id));
  }
  try{
    if(wd.method==='paypal'){
      const result=await sendPayPalPayout({recipientEmail:wd.account_details,amount:wd.net_amount,note:`FreelanceHub withdrawal ${id}`,senderBatchId:`wd_${id}`});
      wd.provider_ref=result.batch_header.payout_batch_id;wd.provider_status=result.batch_header.batch_status;
    }else{
      const profile=await SellerProfile.findOne({user_id:wd.user_id,status:'approved'});
      if(!profile?.stripe_connect_id)throw new ApiError('Verified Connect account required',409);
      const stripe=await getStripe();
      const account=await stripe.accounts.retrieve(profile.stripe_connect_id);
      if(account.metadata?.platform_user_id!==wd.user_id||!account.payouts_enabled||!account.details_submitted)throw new ApiError('Stripe account is not payout-enabled',409);
      const transfer=await stripe.transfers.create({amount:Math.round(wd.net_amount*100),currency:'usd',destination:profile.stripe_connect_id,description:`Withdrawal ${id}`},{idempotencyKey:`wd:${id}`});
      wd.provider_ref=transfer.id;wd.provider_status='transferred_to_connected_balance';
    }
    await wd.save();return formatDoc(wd);
  }catch(err){
    // A timeout can happen AFTER the provider moved money. Never refund or retry blindly.
    await Withdrawal.updateOne({_id:id},{$set:{provider_status:'reconciliation_required',reconciliation_note:err.status?err.message:'Provider outcome uncertain; check provider records before retrying'}});
    throw new ApiError('Payout requires reconciliation. Funds remain reserved; no automatic second payment will be sent.',502);
  }
}
async function settle(id,adminId,reference){
  return atomic(async()=>{
    const wd=await Withdrawal.findById(id);if(!wd)throw new ApiError('Not found',404);
    if(wd.status==='completed')return formatDoc(wd);
    if(wd.status!=='processing')throw new ApiError('Withdrawal is not processing',409);
    await Operation.create({key:'settlement:'+reference});
    const changed=await Wallet.updateOne({user_id:wd.user_id,pending_balance:{$gte:wd.net_amount}},{$inc:{pending_balance:-wd.net_amount,total_withdrawn:wd.net_amount}});
    if(!changed.modifiedCount)throw new ApiError('Wallet reconciliation required',409);
    wd.status='completed';wd.processed_at=new Date();wd.provider_status='settled';wd.reconciliation_note=reference;await wd.save();
    await Transaction.updateOne({_id:wd.transaction_id},{$set:{status:'completed'}});
    await ActivityLog.create({user_id:adminId,action:'withdrawal_settled',entity_id:id,metadata:{reference}});
    await Notification.create({user_id:wd.user_id,type:'withdrawal',title:'Withdrawal settled',message:`Withdrawal of $${wd.net_amount.toFixed(2)} settled.`,link:'/seller/earnings'});
    return formatDoc(wd);
  });
}
export async function reconcileWithdrawal(id,adminId,{reference,payoutId}={}){
  const wd=await Withdrawal.findById(id);if(!wd)throw new ApiError('Not found',404);
  if(wd.method==='paypal'){
    if(!wd.provider_ref)throw new ApiError('Provider reference missing; inspect provider before resolving',409);
    const result=await getPayPalPayout(wd.provider_ref);
    if(result.batch_header?.batch_status!=='SUCCESS'||!result.items?.length||result.items.some(i=>i.transaction_status!=='SUCCESS')||result.items.reduce((n,i)=>n+Number(i.payout_item?.amount?.value||0),0)!==wd.net_amount)throw new ApiError('PayPal payout is not fully settled',409);
    return settle(id,adminId,wd.provider_ref);
  }
  if(wd.method==='stripe'){
    const profile=await SellerProfile.findOne({user_id:wd.user_id});
    const stripe=await getStripe();
    const transfer=await stripe.transfers.retrieve(wd.provider_ref);
    const payout=await stripe.payouts.retrieve(payoutId,{stripeAccount:profile.stripe_connect_id});
    if(transfer.destination!==profile.stripe_connect_id||transfer.reversed||transfer.amount!==Math.round(wd.net_amount*100)||payout.status!=='paid'||payout.currency!=='usd'||payout.amount!==Math.round(wd.net_amount*100))throw new ApiError('Bank payout has not been verified',409);
    // A provider payout must not settle two different withdrawals.
    const conflict=await Withdrawal.exists({_id:{$ne:id},reconciliation_note:`stripe-payout:${payout.id}`});if(conflict)throw new ApiError('Payout reference already used',409);
    return settle(id,adminId,`stripe-payout:${payout.id}`);
  }
  return settle(id,adminId,cleanText(reference,200));
}
export const rejectWithdrawal=(id,reason='Rejected by admin')=>atomic(async()=>{
  const wd=await Withdrawal.findOne({_id:id,status:'pending'});if(!wd)throw new ApiError('Only unprocessed withdrawals can be rejected; reconcile processing payouts',409);
  wd.status='rejected';wd.rejection_reason=cleanText(reason,500);await wd.save();
  await Wallet.updateOne({user_id:wd.user_id},{$inc:{available_balance:wd.amount,pending_balance:-wd.net_amount}});
  await Transaction.updateOne({_id:wd.transaction_id},{$set:{status:'failed'}});return formatDoc(wd);
});
