import {User,Gig,SellerProfile,ActivityLog} from '../models/index.js';
import {CompanyApplication,Storefront} from '../models/platform.js';
import {ApiError,formatDoc} from '../utils/apiError.js';
import {cleanText,pick} from '../utils/security.js';
export function safeMedia(url){if(!url)return '';if(typeof url!=='string'||url.length>2048)throw new ApiError('Invalid media URL',400);if(/^\/uploads\/[a-zA-Z0-9_.-]+$/.test(url))return url;let parsed;try{parsed=new URL(url);}catch{throw new ApiError('Invalid media URL',400);}if(parsed.protocol!=='https:'||parsed.username||parsed.password)throw new ApiError('Use an HTTPS media URL',400);return parsed.href;}
export async function saveStorefront(userId,data){
 const profile=await SellerProfile.findOne({user_id:userId,status:'approved'});if(!profile)throw new ApiError('Approved seller account required',403);
 const slug=String(data.slug||'').toLowerCase();if(!/^[a-z0-9][a-z0-9-]{2,49}$/.test(slug))throw new ApiError('Shop URL must contain 3–50 letters, numbers or hyphens',400);
 const title=cleanText(data.title,100);if(!['draft','published'].includes(data.status||'draft'))throw new ApiError('Invalid storefront status',400);
 if(!/^#[a-fA-F0-9]{6}$/.test(data.accent||'#059669'))throw new ApiError('Invalid accent color',400);
 const gigIds=Array.isArray(data.gig_ids)?[...new Set(data.gig_ids)].slice(0,30):[];
 const gigs=await Gig.find({_id:{$in:gigIds},seller_id:userId,status:{$in:['published','featured']}});if(gigs.length!==gigIds.length)throw new ApiError('Storefront can only include your published listings',403);
 const projects=(Array.isArray(data.projects)?data.projects:[]).slice(0,20).map(p=>({title:cleanText(p.title,120),description:String(p.description||'').slice(0,1500),image_url:safeMedia(p.image_url)}));
 const updates={user_id:userId,slug,title,tagline:String(data.tagline||'').slice(0,200),about:String(data.about||'').slice(0,6000),theme:['classic','studio','minimal'].includes(data.theme)?data.theme:'studio',accent:data.accent||'#059669',hero_image:safeMedia(data.hero_image),logo_url:safeMedia(data.logo_url),projects,gig_ids:gigIds,status:data.status||'draft'};
 const doc=await Storefront.findOneAndUpdate({user_id:userId},{$set:updates},{upsert:true,new:true,runValidators:true});return formatDoc(doc);
}
export async function publicPerson(id){
 const user=await User.findOne({_id:id,is_suspended:false});if(!user)throw new ApiError('Profile not found',404);
 const seller=await SellerProfile.findOne({user_id:id,status:'approved'});const company=await CompanyApplication.findOne({user_id:id,status:'approved'});const shop=await Storefront.findOne({user_id:id,status:'published'});
 return {id:String(user._id),full_name:user.full_name,avatar_url:user.avatar_url,country:user.country,member_since:user.createdAt,role:user.is_seller?'seller':'buyer',is_verified:user.is_verified===true&&user.identity_status==='verified',seller:seller?pick(formatDoc(seller),['id','display_name','bio','skills','rating_average','total_reviews','level','is_verified']):null,company:company?{legal_name:company.legal_name,entity_type:company.entity_type,country:company.country}:null,shop:shop?{slug:shop.slug,title:shop.title}:null};
}
export async function publicStorefront(slug,user){
 const doc=await Storefront.findOne({slug});if(!doc)throw new ApiError('Shop not found',404);
 if(doc.status!=='published'&&doc.user_id!==user?.id)throw new ApiError('Shop not found',404);
 const account=await User.findOne({_id:doc.user_id,is_suspended:false});const seller=await SellerProfile.findOne({user_id:doc.user_id,status:'approved'});if(!account||!seller)throw new ApiError('Shop unavailable',404);
 const gigs=await Gig.find({_id:{$in:doc.gig_ids},seller_id:doc.user_id,status:{$in:['published','featured']}}).sort({visibility_rank:-1});return {...formatDoc(doc),seller:await publicPerson(doc.user_id),gigs:gigs.map(formatDoc)};
}
