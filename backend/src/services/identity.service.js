import {getStripe} from './payment.service.js';
import {User,ActivityLog} from '../models/index.js';
import {IdentityCheck} from '../models/platform.js';
import {ApiError,formatDoc} from '../utils/apiError.js';
import {atomic} from '../utils/transaction.js';
import config from '../config/index.js';
export async function startIdentity(user){
 if(process.env.STRIPE_IDENTITY_ENABLED!=='true')throw new ApiError('Stripe Identity is not enabled. Admin must configure the provider before verification can start.',503);
 const account=await User.findById(user.id);if(account?.identity_status==='verified')return {status:'verified',url:null};
 const stripe=await getStripe();
 let check=await IdentityCheck.findOne({user_id:user.id,status:{$in:['requires_input','processing']}}).sort({createdAt:-1});
 let session=check?await stripe.identity.verificationSessions.retrieve(check.provider_ref):null;
 if(!session||session.status==='canceled'){
  session=await stripe.identity.verificationSessions.create({type:'document',metadata:{platform_user_id:user.id},options:{document:{require_matching_selfie:true}},return_url:config.clientUrl+'/verification'});
  check=await IdentityCheck.create({user_id:user.id,provider_ref:session.id,status:session.status});
 }
 if(session.metadata.platform_user_id!==user.id)throw new ApiError('Verification session mismatch',409);
 await User.updateOne({_id:user.id},{$set:{identity_status:session.status}});
 if(session.url){const url=new URL(session.url);if(url.protocol!=='https:'||!(url.hostname==='verify.stripe.com'||url.hostname.endsWith('.stripe.com')))throw new ApiError('Unexpected verification URL',502);}
 return {url:session.url,status:session.status,id:String(check._id)};
}
export async function refreshIdentity(userId,ref){
 const check=ref?await IdentityCheck.findOne({provider_ref:ref,user_id:userId}):await IdentityCheck.findOne({user_id:userId}).sort({createdAt:-1});
 if(!check)return {status:'unverified'};
 const session=await(await getStripe()).identity.verificationSessions.retrieve(check.provider_ref);
 if(session.metadata?.platform_user_id!==userId||config.env==='production'&&!session.livemode)throw new ApiError('Identity verification cannot be accepted',409);
 if(!['requires_input','processing','verified','canceled'].includes(session.status))return {status:check.status};
 await atomic(async()=>{
  check.status=session.status;check.last_error_code=session.last_error?.code;if(session.status==='verified')check.verified_at=new Date();await check.save();
  await User.updateOne({_id:userId},{$set:{identity_status:session.status,...(session.status==='verified'?{identity_verified_at:new Date()}: {})}});
  await ActivityLog.create({user_id:userId,action:'identity_status_'+session.status,entity_type:'IdentityCheck',entity_id:String(check._id)});
 });
 return {status:session.status,verified_at:check.verified_at,last_error_code:check.last_error_code};
}
export async function handleIdentityEvent(session){
 const check=await IdentityCheck.findOne({provider_ref:session.id});if(!check)throw new ApiError('Unknown identity session; retry webhook',409);return refreshIdentity(check.user_id,session.id);
}
