import {SellerProfile,PlatformSettings,User,Wallet,Transaction} from '../models/index.js';
import {PlatformRevenue} from '../models/platform.js';
import {ApiError} from '../utils/apiError.js';
export async function sellerCommissionRate(userId){
 const seller=await SellerProfile.findOne({user_id:userId});
 const configured=(await PlatformSettings.findOne({key:'commission_rate'}))?.value;
 const value=seller?.commission_rate??(configured===undefined?0.05:Number(configured));
 if(!Number.isFinite(value)||value<0||value>0.5)throw new ApiError('Platform commission must be between 0% and 50%',400);
 return value;
}
export async function creditPlatformCommission(order){
 const owner=await User.findOne({is_owner:true,is_suspended:false});
 if(owner){
  const userId=String(owner._id);
  await Wallet.findOneAndUpdate({user_id:userId},{$setOnInsert:{user_id:userId}},{upsert:true,new:true});
  await Wallet.updateOne({user_id:userId},{$inc:{available_balance:order.commission_amount,total_earned:order.commission_amount}});
  await Transaction.create({user_id:userId,order_id:String(order._id),type:'commission',amount:order.commission_amount,net_amount:order.commission_amount,status:'completed',description:'Platform commission on completed order'});
 }else{
  await PlatformRevenue.findOneAndUpdate({key:'platform'},{$inc:{available_cents:Math.round(order.commission_amount*100)}},{upsert:true,new:true});
 }
}
