import { SellerProfile, User } from '../models/index.js';
import { ApiError } from '../utils/apiError.js';
import { getStripe } from './payment.service.js';
import config from '../config/index.js';
const countries={'United States':'US','United Kingdom':'GB','Canada':'CA','Australia':'AU','Germany':'DE','France':'FR'};
export async function onboardStripeSeller(userId){
 const profile=await SellerProfile.findOne({user_id:userId,status:'approved'});
 const user=await User.findById(userId);
 if(!profile||!user||user.is_suspended||!profile.is_verified)throw new ApiError('Admin approval and identity review are required before payout onboarding',403);
 const country=countries[profile.country]||(/^[A-Z]{2}$/.test(profile.country||'')?profile.country:null);
 if(!country||country==='PK')throw new ApiError('Stripe Connect onboarding is not enabled for this seller country. Use the approved bank payout route.',400);
 const stripe=await getStripe();
 let account;
 if(profile.stripe_connect_id)account=await stripe.accounts.retrieve(profile.stripe_connect_id);
 else {
  account=await stripe.accounts.create({type:'express',country,email:user.email,capabilities:{transfers:{requested:true}},metadata:{platform_user_id:userId}},{idempotencyKey:'seller-onboarding:'+userId});
  profile.stripe_connect_id=account.id;await profile.save();
 }
 if(account.metadata?.platform_user_id!==userId)throw new ApiError('Connected account ownership needs admin reconciliation',409);
 const link=await stripe.accountLinks.create({account:account.id,type:'account_onboarding',refresh_url:config.clientUrl+'/seller/earnings',return_url:config.clientUrl+'/seller/earnings'});
 const url=new URL(link.url);if(url.protocol!=='https:'||!['connect.stripe.com','stripe.com'].some(host=>url.hostname===host||url.hostname.endsWith('.'+host)))throw new ApiError('Unexpected onboarding URL',502);
 return {url:link.url};
}
