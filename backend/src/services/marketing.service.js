import {Wallet,Gig,User,Operation,ActivityLog,Transaction} from '../models/index.js';
import {CreditAccount,CreditEntry,MarketingCampaign,Storefront,RiskCase} from '../models/platform.js';
import {ApiError,formatDoc} from '../utils/apiError.js';
import {atomic} from '../utils/transaction.js';
import {money,cleanText} from '../utils/security.js';
import config from '../config/index.js';
export async function fundCredits(userId,amount,key){
 const cents=Math.round(money(amount,1,10000)*100);if(typeof key!=='string'||key.length>150)throw new ApiError('Idempotency key required',400);
 return atomic(async()=>{
  const reference='credit-fund:'+userId+':'+key;const existing=await CreditEntry.findOne({reference});if(existing)return formatDoc(await CreditAccount.findOne({user_id:userId}));
  const wallet=await Wallet.findOneAndUpdate({user_id:userId,available_balance:{$gte:cents/100}},{$inc:{available_balance:-cents/100}},{new:true});if(!wallet)throw new ApiError('Insufficient wallet balance',400);
  const account=await CreditAccount.findOneAndUpdate({user_id:userId},{$inc:{balance_cents:cents}},{upsert:true,new:true});await CreditEntry.create({user_id:userId,reference,kind:'fund',amount_cents:cents,description:'Funded from platform wallet'});await Transaction.create({user_id:userId,type:'fee',amount:cents/100,net_amount:cents/100,balance_after:wallet.available_balance,reference_id:reference,description:'Transfer to AI/marketing credit balance'});return formatDoc(account);
 });
}
export async function createCampaign(userId,data){
 const user=await User.findById(userId);if(!user?.is_seller)throw new ApiError('Approved seller required',403);
 if(!['meta','tiktok'].includes(data.platform))throw new ApiError('Choose Meta or TikTok',400);
 const budget=Math.round(money(data.budget,1,10000)*100);const days=Number(data.duration_days||7);if(!Number.isInteger(days)||days<1||days>90)throw new ApiError('Duration must be 1–90 days',400);
 const countries=Array.isArray(data.countries)?data.countries:[];if(!countries.length||countries.length>10||countries.some(c=>typeof c!=='string'||!/^[A-Z]{2}$/.test(c)))throw new ApiError('Choose valid country codes',400);
 let target;
 if(data.gig_id){const gig=await Gig.findOne({_id:data.gig_id,seller_id:userId,status:{$in:['published','featured']}});if(!gig)throw new ApiError('Choose your published listing',403);target=config.clientUrl+'/gig/'+gig._id;}
 else if(data.storefront_id){const shop=await Storefront.findOne({_id:data.storefront_id,user_id:userId,status:'published'});if(!shop)throw new ApiError('Choose your published storefront',403);target=config.clientUrl+'/shops/'+shop.slug;}
 else throw new ApiError('Select a listing or storefront to market',400);
 return formatDoc(await MarketingCampaign.create({user_id:userId,gig_id:data.gig_id,storefront_id:data.storefront_id,platform:data.platform,name:cleanText(data.name,150),copy:String(data.copy||'').slice(0,3000),budget_cents:budget,duration_days:days,countries,target_url:target}));
}
export const submitCampaign=(id,userId)=>atomic(async()=>{
 const campaign=await MarketingCampaign.findOne({_id:id,user_id:userId,status:'draft'});if(!campaign)throw new ApiError('Draft campaign not found',404);
 const account=await CreditAccount.findOneAndUpdate({user_id:userId,balance_cents:{$gte:campaign.budget_cents}},{$inc:{balance_cents:-campaign.budget_cents,reserved_cents:campaign.budget_cents}},{new:true});if(!account)throw new ApiError('Insufficient marketing credits',400);
 campaign.status='pending_approval';await campaign.save();await CreditEntry.create({user_id:userId,reference:'campaign-reserve:'+id,kind:'reserve',amount_cents:campaign.budget_cents});return formatDoc(campaign);
});
async function providerRequest(platform,endpoint,method,data){
 const meta=platform==='meta';
 const token=meta?process.env.META_ACCESS_TOKEN:process.env.TIKTOK_ACCESS_TOKEN;
 const version=meta?process.env.META_API_VERSION:process.env.TIKTOK_API_VERSION||'v1.3';
 if(!token||!version||process.env.MARKETING_PROVIDER_ENABLED!=='true')throw new ApiError('Marketing provider is not configured/enabled',503);
 if((meta?process.env.META_ACCOUNT_CURRENCY:process.env.TIKTOK_ACCOUNT_CURRENCY)!=='USD')throw new ApiError('This integration requires a verified USD advertiser account',503);
 let url=(meta?'https://graph.facebook.com/'+version+'/':'https://business-api.tiktok.com/open_api/'+version+'/')+endpoint;
 const headers=meta?{Authorization:'Bearer '+token}:{'Access-Token':token};let body;
 if(method==='GET'){const query=new URLSearchParams();for(const[k,v]of Object.entries(data||{}))query.set(k,typeof v==='object'?JSON.stringify(v):String(v));url+='?'+query;}
 else if(meta){body=new URLSearchParams();for(const[k,v]of Object.entries(data))body.set(k,typeof v==='object'?JSON.stringify(v):String(v));headers['Content-Type']='application/x-www-form-urlencoded';}
 else{body=JSON.stringify(data);headers['Content-Type']='application/json';}
 const response=await fetch(url,{method,headers,body,signal:AbortSignal.timeout(25000)});const result=await response.json();
 if(!response.ok||!meta&&result.code!==0)throw new ApiError('Advertiser provider rejected the request; inspect account setup and permissions',502);
 return result;
}
export const marketingProvider={
 createPaused:async c=>{
  if(c.platform==='meta'){
   if(!/^\d+$/.test(process.env.META_AD_ACCOUNT_ID||''))throw new ApiError('Configure META_AD_ACCOUNT_ID',503);
   const account=await providerRequest('meta','act_'+process.env.META_AD_ACCOUNT_ID,'GET',{fields:'id,currency,account_status'});if(account.currency!=='USD'||Number(account.account_status)!==1)throw new ApiError('Meta advertiser account must be active and use USD',409);
   const result=await providerRequest('meta','act_'+process.env.META_AD_ACCOUNT_ID+'/campaigns','POST',{name:'FH '+c._id+' '+c.name,objective:'OUTCOME_TRAFFIC',status:'PAUSED',special_ad_categories:[]});return {id:result.id,status:'PAUSED'};
  }
  if(!/^\d+$/.test(process.env.TIKTOK_ADVERTISER_ID||''))throw new ApiError('Configure TIKTOK_ADVERTISER_ID',503);
  const account=await providerRequest('tiktok','advertiser/info/','GET',{advertiser_ids:[process.env.TIKTOK_ADVERTISER_ID],fields:['advertiser_id','currency']});if(account.data?.list?.[0]?.currency!=='USD')throw new ApiError('TikTok advertiser account must use USD',409);
  const result=await providerRequest('tiktok','campaign/create/','POST',{advertiser_id:process.env.TIKTOK_ADVERTISER_ID,campaign_name:'FH '+c._id+' '+c.name,objective_type:'TRAFFIC',budget_mode:'BUDGET_MODE_TOTAL',budget:c.budget_cents/100,operation_status:'DISABLE'});return {id:result.data.campaign_id,status:'DISABLE'};
 },
 report:async c=>{
  if(c.platform==='meta'){
   const data=await providerRequest('meta',encodeURIComponent(c.provider_campaign_id)+'/insights','GET',{fields:'spend,clicks,impressions,account_currency',date_preset:'maximum'});const row=data.data?.[0];if(row&&row.account_currency!=='USD')throw new ApiError('Unexpected advertiser currency',409);return {spent_cents:Math.round(Number(row?.spend||0)*100),clicks:Number(row?.clicks||0),impressions:Number(row?.impressions||0)};
  }
  const data=await providerRequest('tiktok','report/integrated/get/','GET',{advertiser_id:process.env.TIKTOK_ADVERTISER_ID,report_type:'BASIC',data_level:'AUCTION_CAMPAIGN',dimensions:['campaign_id'],metrics:['spend','clicks','impressions'],filtering:[{field_name:'campaign_ids',filter_type:'IN',filter_value:JSON.stringify([c.provider_campaign_id])}],start_date:c.createdAt.toISOString().slice(0,10),end_date:new Date().toISOString().slice(0,10),page:1,page_size:1});
  const row=data.data?.list?.[0]?.metrics;return {spent_cents:Math.round(Number(row?.spend||0)*100),clicks:Number(row?.clicks||0),impressions:Number(row?.impressions||0)};
 },
 pause:async c=>c.platform==='meta'?providerRequest('meta',encodeURIComponent(c.provider_campaign_id),'POST',{status:'PAUSED'}):providerRequest('tiktok','campaign/status/update/','POST',{advertiser_id:process.env.TIKTOK_ADVERTISER_ID,campaign_ids:[c.provider_campaign_id],operation_status:'DISABLE'})
};
export async function approveCampaign(id,adminId){
 const c=await MarketingCampaign.findOneAndUpdate({_id:id,status:'pending_approval'},{$set:{status:'approved',approved_by:adminId}},{new:true});if(!c)throw new ApiError('Campaign is not pending approval',409);await ActivityLog.create({user_id:adminId,action:'campaign_approved',entity_id:id});return formatDoc(c);
}
export async function provisionCampaign(id,adminId){
 const before=await MarketingCampaign.findById(id);if(!before)throw new ApiError('Not found',404);
 if(process.env.MARKETING_PROVIDER_ENABLED!=='true')throw new ApiError('Provider setup is not enabled; no external campaign was created',503);
 const c=await MarketingCampaign.findOneAndUpdate({_id:id,status:'approved'},{$set:{status:'provisioning'}},{new:true});if(!c)throw new ApiError('Campaign is not approved or already provisioned',409);
 try{const result=await marketingProvider.createPaused(c);if(!result.id)throw Error('Missing provider reference');c.provider_campaign_id=result.id;c.provider_status=result.status;c.status='provider_paused';await c.save();await ActivityLog.create({user_id:adminId,action:'paused_campaign_provisioned',entity_id:id});return formatDoc(c);}
 catch(error){if(error.status===503){c.status='approved';c.last_error=error.message;await c.save();throw error;}c.status='reconciliation_required';c.last_error='Provider outcome needs review; do not create a duplicate campaign';await c.save();throw new ApiError(c.last_error,502);}
}
export async function syncCampaign(id){
 const c=await MarketingCampaign.findById(id);if(!c?.provider_campaign_id)throw new ApiError('Provider campaign not linked',409);
 const report=await marketingProvider.report(c);if(!Number.isSafeInteger(report.spent_cents)||report.spent_cents<0||report.spent_cents>c.budget_cents)throw new ApiError('Provider spend exceeds the reserved budget or is invalid; investigate before charging credits',409);
 return atomic(async()=>{
  const current=await MarketingCampaign.findById(id);const delta=report.spent_cents-current.spent_cents;
  if(delta<0)throw new ApiError('Provider spend moved backwards; reconciliation required',409);
  if(delta){const account=await CreditAccount.updateOne({user_id:c.user_id,reserved_cents:{$gte:delta}},{$inc:{reserved_cents:-delta,spent_cents:delta}});if(!account.modifiedCount)throw new ApiError('Credit reservation mismatch',409);await CreditEntry.create({user_id:c.user_id,reference:'campaign-spend:'+id+':'+report.spent_cents,kind:'spend',amount_cents:delta});}
  current.spent_cents=report.spent_cents;current.clicks=report.clicks;current.impressions=report.impressions;current.report_checked_at=new Date();await current.save();return formatDoc(current);
 });
}
export async function closeCampaign(id,actorId,reason){
 let c=await MarketingCampaign.findById(id);if(!c)throw new ApiError('Not found',404);if(['cancelled','rejected','completed'].includes(c.status))return formatDoc(c);
 if(c.status==='provisioning'||c.status==='reconciliation_required')throw new ApiError('Reconcile provider state before releasing credits',409);
 if(c.provider_campaign_id){await marketingProvider.pause(c);await syncCampaign(id);}
 return atomic(async()=>{
  c=await MarketingCampaign.findById(id);if(['cancelled','rejected','completed'].includes(c.status))return formatDoc(c);
  if(c.status!=='draft'){const remaining=c.budget_cents-c.spent_cents;const updated=await CreditAccount.updateOne({user_id:c.user_id,reserved_cents:{$gte:remaining}},{$inc:{reserved_cents:-remaining,balance_cents:remaining}});if(remaining&&!updated.modifiedCount)throw new ApiError('Credit reconciliation required',409);await CreditEntry.create({user_id:c.user_id,reference:'campaign-release:'+id,kind:'release',amount_cents:remaining});}
  c.status='cancelled';c.review_note=String(reason||'Closed after review').slice(0,1000);await c.save();await ActivityLog.create({user_id:actorId,action:'campaign_closed',entity_id:id});return formatDoc(c);
 });
}
