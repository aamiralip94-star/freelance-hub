import { entityModels, User, SellerProfile, Order, Conversation, Review, Gig, Wallet, ActivityLog } from '../models/index.js';
import { ApiError, formatDoc, parseSort, buildFilter } from '../utils/apiError.js';
import { isAdmin, isOwner, pick, publicProfile, rate } from '../utils/security.js';
import { getConversation, sendMessage } from './messages.service.js';
import { completeOrder, refundOrder, releaseEscrowForOrder } from './order.service.js';
import {hasPermission,ENTITY_CAPABILITIES} from '../utils/permissions.js';
import {CompanyApplication} from '../models/platform.js';
import {safeMedia} from './storefront.service.js';
import {queueEmail} from './platform-email.service.js';
import { atomic } from '../utils/transaction.js';

const publicNames = ['Gig','Category','SellerProfile','Review'];
const owned = ['Wallet','Transaction','Payment','Withdrawal','Notification','Favorite','BuyerProfile','SupportTicket'];
const managed = ['Category','PlatformSettings','Blog','Coupon'];
const profileFields = ['display_name','tagline','bio','avatar_url','cover_url','skills','languages','country','city','is_available','vacation_mode','portfolio_urls','education','certifications'];
const gigFields = ['title','slug','description','category_id','subcategory_id','tags','images','video_url','packages','requirements','faq'];
const secretKey = key => /secret|password|smtp_pass|private|token/i.test(key || '');
const publicSettings = ['platform_name','support_email','commission_rate','service_fee_rate','min_withdrawal','stripe_active','stripe_publishable_key','paypal_active','maintenance_mode'];
const Model = name => { if(!Object.hasOwn(entityModels,name)) throw new ApiError('Unknown entity',404); return entityModels[name]; };
const requireUser = user => {if(!user) throw new ApiError('Authentication required',401);};
const deny = () => {throw new ApiError('Access denied',403);};
const audit = (user, action, name, id) => ActivityLog.create({user_id:user.id,action,entity_type:name,entity_id:String(id)});

function adminGate(name,user){if(isAdmin(user)&&!hasPermission(user,ENTITY_CAPABILITIES[name]||'settings'))deny();}
async function scope(name,user) {
  adminGate(name,user);
  if(isAdmin(user)) return {};
  if(name==='Gig') return user ? {$or:[{status:{$in:['published','featured']}},{seller_id:user.id}]} : {status:{$in:['published','featured']}};
  if(name==='Category') return {is_active:true};
  if(name==='Review') return {is_public:true,status:'active'};
  if(name==='SellerProfile') return user ? {$or:[{status:'approved'},{user_id:user.id}]} : {status:'approved'};
  if(name==='PlatformSettings') return {key:{$in:publicSettings}};
  requireUser(user);
  if(owned.includes(name)) return {user_id:user.id};
  if(name==='Invoice') return {$or:[{buyer_id:user.id},{seller_id:user.id}]};
  if(name==='Order') return {$or:[{buyer_id:user.id},{seller_id:user.id}]};
  if(name==='Conversation') return {$or:[{participant_1_id:user.id},{participant_2_id:user.id}]};
  if(name==='Message') {
    const conversations = await Conversation.find({$or:[{participant_1_id:user.id},{participant_2_id:user.id}]}).select('_id');
    return {conversation_id:{$in:conversations.map(c=>String(c._id))},is_deleted:false};
  }
  if(name==='Dispute') {
    const orders=await Order.find({$or:[{buyer_id:user.id},{seller_id:user.id}]}).select('_id');
    return {order_id:{$in:orders.map(o=>String(o._id))}};
  }
  if(name==='OrderMilestone') {
    const orders=await Order.find({$or:[{buyer_id:user.id},{seller_id:user.id}]}).select('_id');
    return {order_id:{$in:orders.map(o=>String(o._id))}};
  }
  deny();
}
function serialize(name,doc,user) {
  const obj=formatDoc(doc);
  if(name==='SellerProfile' && !isAdmin(user) && obj.user_id!==user?.id) return publicProfile(obj);
  if(name==='PlatformSettings' && secretKey(obj.key)) return {...obj,value:'[configured on server]'};
  if(name==='User') { delete obj.loginHistory; delete obj.emailOtp; delete obj.emailOtpExpires; }
  return obj;
}
export async function filterEntities(name,criteria,sort,limit,user) {
  const access = await scope(name,user);
  const filter={$and:[buildFilter(criteria),access]};
  const docs=await Model(name).find(filter).sort(name==='Gig'?{visibility_rank:-1,...parseSort(sort)}:parseSort(sort)).limit(Math.min(200,Math.max(1,Number(limit)||50)));
  return docs.map(d=>serialize(name,d,user));
}
export const listEntities=(name,sort,limit,user)=>filterEntities(name,{},sort,limit,user);
export async function getEntity(name,id,user) {
  const access=await scope(name,user);
  const doc=await Model(name).findOne({$and:[{_id:id},access]});
  if(!doc) throw new ApiError('Not found',404);
  return serialize(name,doc,user);
}
async function approvedSeller(user) {
  const profile=await SellerProfile.findOne({user_id:user.id,status:'approved'});
  if(!profile) throw new ApiError('Admin seller approval is required',403);
  return profile;
}
export async function createEntity(name,data,user) {
  requireUser(user); adminGate(name,user); Model(name);
  if(name==='Message') return sendMessage(user,data);
  if(name==='Conversation') {const {startConversation}=await import('./messages.service.js');return startConversation(user,{userId:data.participant_1_id===user.id?data.participant_2_id:data.participant_1_id,orderId:data.order_id});}
  if(name==='Wallet') return formatDoc(await Wallet.findOneAndUpdate({user_id:user.id},{$setOnInsert:{user_id:user.id}}, {upsert:true,new:true}));
  if(['User','Order','Transaction','Payment','Withdrawal','ActivityLog','OrderMilestone','Invoice'].includes(name)) throw new ApiError('Use the dedicated workflow',403);
  if(name==='PlatformSettings'&&['commission_rate','service_fee_rate','withdrawal_fee_rate','min_withdrawal'].includes(data.key)&&!hasPermission(user,'finance'))deny();
  if(managed.includes(name)) {if(!isAdmin(user))deny();if(name==='PlatformSettings'&&secretKey(data.key))throw new ApiError('Secrets belong in server environment variables',400);validateSetting(name,data);}
  if(name==='SellerProfile') {
    const existing=await SellerProfile.findOne({user_id:user.id});
    if(existing) return serialize(name,existing,user);
    data={...pick(data,profileFields),user_id:user.id,status:'pending',is_verified:false};
  } else if(name==='Gig') {
    const profile=await approvedSeller(user);
    data={...pick(data,gigFields),seller_id:user.id,seller_profile_id:String(profile._id),status:data.status==='draft'?'draft':'pending_review'};
    validateGig(data);
  } else if(name==='Review') {
    const order=await Order.findById(data.order_id);
    if(!order||order.buyer_id!==user.id||order.status!=='completed') throw new ApiError('Only the buyer of a completed order can review',403);
    if(await Review.exists({order_id:String(order._id),reviewer_id:user.id})) throw new ApiError('Order already reviewed',409);
    data={...pick(data,['rating','communication_rating','quality_rating','value_rating','comment']),order_id:String(order._id),reviewer_id:user.id,seller_id:order.seller_id,gig_id:order.gig_id};
  } else if(name==='Favorite'||name==='BuyerProfile'||name==='SupportTicket') {
    data={...pick(data,name==='Favorite'?['gig_id']:name==='BuyerProfile'?['display_name','company','country']:['subject','message']),user_id:user.id};
  } else if(name==='Notification') {if(!isAdmin(user))deny();}
  else if(name==='Dispute') {
    const order=await Order.findById(data.order_id);
    if(!order||![order.buyer_id,order.seller_id].includes(user.id))deny();
    data={...pick(data,['order_id','reason','description','evidence_urls']),opened_by_id:user.id,against_id:order.buyer_id===user.id?order.seller_id:order.buyer_id};
  } else if(!managed.includes(name)&&name!=='Gig'&&name!=='SellerProfile'&&name!=='Review')deny();
  const doc=await Model(name).create(data);
  if(name==='Review')await recalculateReviews(doc.gig_id,doc.seller_id);
  if(name==='SellerProfile'&&user.emailVerified){const account=await User.findById(user.id);await queueEmail({key:'seller-application:'+doc._id,to:account.email,subject:'Your seller application is under review',text:'We received your seller application. Identity checks and admin approval are required before selling.'});}
  if(isAdmin(user))await audit(user,'create',name,doc._id);
  return serialize(name,doc,user);
}
function validateSetting(name,data) {
  if(name!=='PlatformSettings')return;
  if(['commission_rate','service_fee_rate','withdrawal_fee_rate'].includes(data.key))rate(data.value);
  if(data.key==='commission_rate'&&Number(data.value)>0.5)throw new ApiError('Commission cannot exceed 50%',400);
}
function validateGig(data){
  if(data.video_url)data.video_url=safeMedia(data.video_url);
  if(data.images){if(!Array.isArray(data.images)||data.images.length>20)throw new ApiError('Use up to 20 images',400);data.images=data.images.map(safeMedia);}
  for(const pkg of Object.values(data.packages||{})){if(!Number.isFinite(pkg.price)||pkg.price<1||pkg.price>10000)throw new ApiError('Package price must be $1–$10,000',400);}}
export async function recalculateReviews(gigId,sellerId) {
  for(const [M,query,filter] of [[Gig,{_id:gigId},{gig_id:gigId}],[SellerProfile,{user_id:sellerId},{seller_id:sellerId}]]){
    const reviews=await Review.find({...filter,is_public:true,status:'active'});
    await M.updateOne(query,{$set:{total_reviews:reviews.length,rating_average:reviews.length?reviews.reduce((n,r)=>n+r.rating,0)/reviews.length:0}});
  }
}
export async function updateEntity(name,id,data,user) {
  requireUser(user); adminGate(name,user); const existing=await Model(name).findById(id);if(!existing)throw new ApiError('Not found',404);
  if(['Wallet','Transaction','Payment','Withdrawal','ActivityLog'].includes(name))throw new ApiError('Financial records cannot be edited directly',403);
  if(name==='User') {
    if(!isAdmin(user))deny();
    if(existing.is_owner && !isOwner(user))deny();
    if(data.is_owner!==undefined)deny();
    if(data.role!==undefined && data.role!==existing.role){if(!isOwner(user)||existing.is_owner)deny();}
    if(existing.is_owner && data.is_suspended)deny();
    data=pick(data,['full_name','is_suspended','role']);
  } else if(name==='SellerProfile') {
    if(!isAdmin(user)&&existing.user_id!==user.id)deny();
    if(isAdmin(user)&&['level','visibility_rank'].some(k=>data[k]!==undefined)&&!hasPermission(user,'listings'))deny();
    data=pick(data,isAdmin(user)?[...profileFields,'status','is_verified','level','visibility_rank']:profileFields);
    if(data.is_verified===true){const account=await User.findById(existing.user_id);if(account?.identity_status!=='verified')throw new ApiError('Provider document and selfie verification must complete before the badge is granted',400);}
    if(isAdmin(user)&&data.status){
      return atomic(async()=>{
        const profile=await SellerProfile.findByIdAndUpdate(id,{$set:data},{new:true,runValidators:true});
        const account=await User.findById(existing.user_id);
        if(!account)throw new ApiError('Seller account unavailable',404);
        if(data.status==='approved'&&account.identity_status!=='verified')throw new ApiError('Document/selfie identity verification is required',400);
        const company=await CompanyApplication.findOne({user_id:existing.user_id});if(data.status==='approved'&&company&&company.status!=='approved')throw new ApiError('Company registration must be approved first',400);
        if(data.status==='approved'&&!account.emailVerified)throw new ApiError('Seller must verify their email before approval',400);
        account.is_seller=data.status==='approved';account.seller_profile_id=id;
        if(!['admin','support','moderator'].includes(account.role))account.role=account.is_seller?'seller':'buyer';
        await account.save();await queueEmail({key:'seller-decision:'+id+':'+data.status,to:account.email,subject:'Seller application '+data.status,text:'Your seller application is '+data.status+'. Sign in to view the decision.'});await audit(user,'seller_'+data.status,name,id);return serialize(name,profile,user);
      });
    }
  } else if(name==='Gig') {
    if(!isAdmin(user)){if(existing.seller_id!==user.id)deny();await approvedSeller(user);data=pick(data,[...gigFields,'status']);if(data.status&&!['draft','pending_review','paused'].includes(data.status))throw new ApiError('Admin must publish or feature listings',403);}
    else data=pick(data,[...gigFields,'status','is_featured','visibility_rank','is_editor_pick']);
    validateGig(data);
  } else if(name==='Order') {
    if(!isAdmin(user)&&![existing.buyer_id,existing.seller_id].includes(user.id))deny();
    if(data.status==='completed')return isAdmin(user)?releaseEscrowForOrder(id,user.id):completeOrder(id,user.id);
    if(data.status==='refunded'){if(!isAdmin(user))deny();return refundOrder(id,user.id,data.cancellation_reason);}
    if(isAdmin(user))throw new ApiError('Use order completion/refund workflows; financial state is immutable',400);
    const seller=existing.seller_id===user.id;
    const transitions=seller?{in_progress:['delivered'],revision:['delivered']}:{requirements_pending:['in_progress'],delivered:['revision','disputed'],in_progress:['disputed']};
    if(data.status&&data.status!==existing.status&&!transitions[existing.status]?.includes(data.status))throw new ApiError('Invalid order transition',400);
    data=pick(data,seller?['deliverables','status']:['requirements','status']);
    if(data.status==='revision'){
      if(existing.revisions_used>=existing.revisions_allowed)throw new ApiError('Included revision limit reached',400);
      data.revisions_used=existing.revisions_used+1;
    }
    if(data.status==='delivered')data.delivered_at=new Date();
    if(data.status&&data.status!==existing.status){
      data.timeline=[...(existing.timeline||[]),{event:data.status,description:'Order status changed',timestamp:new Date(),actor:user.id}];
    }
  } else if(name==='Message') {
    await getConversation(existing.conversation_id,user);
    if(existing.receiver_id!==user.id||data.is_read!==true)deny();data={is_read:true};
  } else if(name==='Conversation') {
    await getConversation(id,user);data=pick(data,['is_archived']);
  } else if(name==='Review') {
    if(isAdmin(user))data=pick(data,['status','is_public']);
    else {if(existing.seller_id!==user.id)deny();data=pick(data,['seller_response']);}
  } else if(name==='Notification'){if(existing.user_id!==user.id&&!isAdmin(user))deny();data=pick(data,['is_read']);}
  else if(managed.includes(name)){if(!isAdmin(user))deny();if(name==='PlatformSettings'){if(secretKey(existing.key)||data.key&&data.key!==existing.key)deny();if(['commission_rate','service_fee_rate','withdrawal_fee_rate','min_withdrawal'].includes(existing.key)&&!hasPermission(user,'finance'))deny();validateSetting(name,{...data,key:existing.key});data=pick(data,['value','category']);}}
  else if(name==='Dispute'){
    if(!isAdmin(user))deny();
    if(['resolved_buyer','resolved_seller'].includes(data.status))return atomic(async()=>{
      if(existing.status.startsWith('resolved_'))throw new ApiError('Dispute already resolved',409);
      if(data.status==='resolved_buyer')await refundOrder(existing.order_id,user.id,data.resolution||'Dispute refund');
      else await releaseEscrowForOrder(existing.order_id,user.id);
      const doc=await Model(name).findByIdAndUpdate(id,{$set:{...pick(data,['status','resolution','admin_notes']),resolved_at:new Date()}},{new:true});await audit(user,'resolve_dispute',name,id);return formatDoc(doc);
    });
    data=pick(data,['status','resolution','admin_notes','resolved_at']);
  }
  else if(name==='SupportTicket'){if(!isAdmin(user))deny();data=pick(data,['status','priority','admin_reply']);}
  else if(name==='BuyerProfile'){if(existing.user_id!==user.id)deny();data=pick(data,['display_name','company','country']);}
  else deny();
  for(const key of Object.keys(data)){if(key.startsWith('$')||key.includes('.'))throw new ApiError('Invalid update',400);}
  const doc=await Model(name).findByIdAndUpdate(id,{$set:data},{new:true,runValidators:true});
  if(name==='Review')await recalculateReviews(doc.gig_id,doc.seller_id);
  if(isAdmin(user))await audit(user,'update',name,id);
  return serialize(name,doc,user);
}
export async function deleteEntity(name,id,user){
  requireUser(user); adminGate(name,user);
  if(!['Gig','Favorite','Blog','Coupon'].includes(name))throw new ApiError('Keep audit and financial records; use suspend, hide or reject',403);
  const doc=await Model(name).findById(id);if(!doc)throw new ApiError('Not found',404);
  if(!isAdmin(user)&&!(name==='Favorite'&&doc.user_id===user.id)&&!(name==='Gig'&&doc.seller_id===user.id))deny();
  if(name==='Gig'){doc.status='paused';await doc.save();}else await doc.deleteOne();
  if(isAdmin(user))await audit(user,'delete',name,id);return {success:true};
}
