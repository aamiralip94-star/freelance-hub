import {aiRuntime} from '../services/ai-runtime.js';
import {Router} from 'express';
import {User,SellerProfile,Gig,Order,Wallet,Message,Conversation,Category,ActivityLog,Withdrawal,Operation,PlatformSettings} from '../models/index.js';
import {CompanyApplication,Report,RiskCase,IdentityCheck,Storefront,CreditAccount,CreditEntry,MarketingCampaign,AIJob,EmailOutbox,BackupRecord,PlatformRevenue} from '../models/platform.js';
import {requireAuth,optionalAuth,requireAdmin,requirePermission} from '../middlewares/auth.js';
import {ADMIN_CAPABILITIES,hasPermission} from '../utils/permissions.js';
import {ApiError,asyncHandler,formatDoc} from '../utils/apiError.js';
import {isOwner,cleanText,pick} from '../utils/security.js';
import {atomic} from '../utils/transaction.js';
import {startIdentity,refreshIdentity} from '../services/identity.service.js';
import {saveStorefront,publicPerson,publicStorefront,safeMedia} from '../services/storefront.service.js';
import {fundCredits,createCampaign,submitCampaign,approveCampaign,provisionCampaign,syncCampaign,closeCampaign} from '../services/marketing.service.js';
import {runPaidAI} from '../services/platform-ai.service.js';
import {scanScams} from '../services/risk.service.js';
import {createBackup} from '../services/backup.service.js';
import {emailConfigured} from '../services/email.service.js';
import {queueEmail,flushEmails} from '../services/platform-email.service.js';
import {getConversation} from '../services/messages.service.js';
import {refundOrder} from '../services/order.service.js';
const router=Router();const wrap=fn=>asyncHandler(fn);
const audit=(user,action,type,id,metadata)=>ActivityLog.create({user_id:user.id,action,entity_type:type,entity_id:String(id),metadata});
router.get('/people/:id',wrap(async(req,res)=>res.json(await publicPerson(req.params.id))));
router.get('/shops/:slug',optionalAuth,wrap(async(req,res)=>res.json(await publicStorefront(req.params.slug,req.user))));
router.use(requireAuth);
router.get('/status',wrap(async(req,res)=>res.json({demo_mode:process.env.SEED_DEMO_DATA==='true',ai:aiRuntime().text,ai_images:aiRuntime().image,ai_provider:aiRuntime().provider,ai_free:aiRuntime().free,ai_scam_review:process.env.AI_SCAM_REVIEW_ENABLED==='true',stripe_identity:process.env.STRIPE_IDENTITY_ENABLED==='true'&&!!process.env.STRIPE_SECRET_KEY,meta:!!(process.env.META_ACCESS_TOKEN&&process.env.META_AD_ACCOUNT_ID&&process.env.META_API_VERSION&&process.env.META_ACCOUNT_CURRENCY==='USD'),tiktok:!!(process.env.TIKTOK_ACCESS_TOKEN&&process.env.TIKTOK_ADVERTISER_ID&&process.env.TIKTOK_ACCOUNT_CURRENCY==='USD'),marketing_enabled:process.env.MARKETING_PROVIDER_ENABLED==='true',backups:!!process.env.BACKUP_ENCRYPTION_KEY,email:emailConfigured(),ai_text_cost_cents:aiRuntime().free?0:Number(process.env.AI_TEXT_CREDIT_CENTS||10),ai_image_cost_cents:aiRuntime().free?0:Number(process.env.AI_IMAGE_CREDIT_CENTS||100)})));
router.get('/me',wrap(async(req,res)=>res.json({company:formatDoc(await CompanyApplication.findOne({user_id:req.user.id})),shop:formatDoc(await Storefront.findOne({user_id:req.user.id})),credits:formatDoc(await CreditAccount.findOne({user_id:req.user.id}))||{balance_cents:0,reserved_cents:0,spent_cents:0},identity:pick(req.user,['identity_status','identity_verified_at','emailVerified'])})));
router.post('/identity/start',wrap(async(req,res)=>res.json(await startIdentity(req.user))));
router.post('/identity/refresh',wrap(async(req,res)=>res.json(await refreshIdentity(req.user.id))));
router.post('/company',wrap(async(req,res)=>{
 if(!req.user.emailVerified)throw new ApiError('Verify your email before registering a company',403);
 const d=req.body;if(!['LLC','LTD'].includes(d.entity_type))throw new ApiError('Choose LLC or LTD',400);
 const existing=await CompanyApplication.findOne({user_id:req.user.id});if(existing?.status==='approved')throw new ApiError('Approved company details require admin review to change',409);
 const doc=await CompanyApplication.findOneAndUpdate({user_id:req.user.id},{$set:{legal_name:cleanText(d.legal_name,200),entity_type:d.entity_type,registration_number:cleanText(d.registration_number,100),country:cleanText(d.country,100),business_address:cleanText(d.business_address,600),registry_url:safeMedia(d.registry_url),status:'pending'}},{upsert:true,new:true,runValidators:true});
 await queueEmail({key:'company-application:'+doc._id+':'+doc.updatedAt.toISOString(),to:req.user.email,subject:'Company registration is under review',text:'Your '+doc.entity_type+' application is pending administrator verification. This does not approve your seller account.'});res.status(201).json(formatDoc(doc));
}));
router.post('/reports',wrap(async(req,res)=>{
 const d=req.body;if(!['user','gig','conversation','order'].includes(d.target_type))throw new ApiError('Invalid report target',400);
 if(d.target_type==='conversation')await getConversation(d.target_id,req.user);
 if(d.target_type==='user'&&!await User.exists({_id:d.target_id}))throw new ApiError('User not found',404);
 if(d.target_type==='gig'&&!await Gig.exists({_id:d.target_id}))throw new ApiError('Listing not found',404);
 if(d.target_type==='order'&&!await Order.exists({_id:d.target_id,$or:[{buyer_id:req.user.id},{seller_id:req.user.id}]}))throw new ApiError('Order not found',404);
 const doc=await Report.create({reporter_id:req.user.id,target_type:d.target_type,target_id:d.target_id,reason:cleanText(d.reason,150),description:cleanText(d.description,5000)});res.status(201).json(formatDoc(doc));
}));
router.get('/reports',wrap(async(req,res)=>res.json((await Report.find({reporter_id:req.user.id}).sort({createdAt:-1}).limit(100)).map(d=>pick(formatDoc(d),['id','target_type','target_id','reason','description','status','created_date'])))));
router.put('/shop',wrap(async(req,res)=>res.json(await saveStorefront(req.user.id,req.body))));
router.post('/credits/fund',wrap(async(req,res)=>res.json(await fundCredits(req.user.id,req.body.amount,req.get('Idempotency-Key')))));
router.get('/credits/history',wrap(async(req,res)=>res.json((await CreditEntry.find({user_id:req.user.id}).sort({createdAt:-1}).limit(100)).map(formatDoc))));
router.post('/ai/:task',wrap(async(req,res)=>{
 if(!req.user.emailVerified)throw new ApiError('Verify your email before using AI tools',403);
 const task=req.params.task;const prompt=cleanText(req.body.prompt,6000);let context={request:prompt};
 if(['listing','storefront','marketing'].includes(task)){
  if(!await SellerProfile.exists({user_id:req.user.id,status:'approved'}))throw new ApiError('Approved seller required',403);
  const gigs=await Gig.find({seller_id:req.user.id}).select('title description category_id').limit(20);const categories=await Category.find({is_active:true}).select('name slug').limit(100);context={...context,services:gigs.map(formatDoc),categories:categories.map(formatDoc),warning:'Do not fabricate past projects, certifications, customer reviews or earnings.'};
 }else if(task==='assistant'){
  const orders=await Order.find({$or:[{buyer_id:req.user.id},{seller_id:req.user.id}]}).select('order_number status total_amount refund_destination').sort({createdAt:-1}).limit(15);
  context={...context,role:req.user.is_owner?'owner':req.user.role,orders:orders.map(formatDoc),policy:'FreelanceHub: platform commission defaults to 5% and owner/admin finance can set seller rates 0–50%. Payments require provider confirmation; deposits credit wallets. Buyers can buy directly or use wallet. Withdrawals require admin investigation/approval and verified settlement. Refunds default to wallet. Seller accounts need verified email, Stripe document/selfie checks, company approval where applicable, and admin approval. Invoice cards can be collapsed into history; accepted invoices are payment evidence only when marked paid by server. Seller storefronts use own published gigs and the same checkout. Marketing campaigns reserve prepaid platform credits and require admin approval; integrations create paused provider campaigns, not fabricated live ads. AI flags risks and drafts content but does not approve/refund/suspend or spend ads independently. External integrations require backend keys and provider approval. For an unresolved issue submit a report to admin.'};
 }
 const result=await runPaidAI(req.user.id,task,task==='image'?{prompt}:context,req.get('Idempotency-Key'));res.json(result);
}));
router.get('/campaigns',wrap(async(req,res)=>res.json((await MarketingCampaign.find({user_id:req.user.id}).sort({createdAt:-1}).limit(100)).map(formatDoc))));
router.post('/campaigns',wrap(async(req,res)=>res.status(201).json(await createCampaign(req.user.id,req.body))));
router.post('/campaigns/:id/submit',wrap(async(req,res)=>res.json(await submitCampaign(req.params.id,req.user.id))));
router.post('/campaigns/:id/cancel',wrap(async(req,res)=>{const c=await MarketingCampaign.findOne({_id:req.params.id,user_id:req.user.id});if(!c||!['draft','pending_approval','approved'].includes(c.status))throw new ApiError('Request admin reconciliation for provider campaigns',409);res.json(await closeCampaign(req.params.id,req.user.id,'Seller cancelled before provisioning'));}));
router.use('/admin',requireAdmin);
router.get('/admin/summary',wrap(async(req,res)=>{
 const can=cap=>hasPermission(req.user,cap);res.json({owner:req.user.is_owner===true,capabilities:ADMIN_CAPABILITIES.filter(can),users:can('users')?await User.countDocuments():null,pending_sellers:can('approvals')?await SellerProfile.countDocuments({status:'pending'}):null,pending_companies:can('approvals')?await CompanyApplication.countDocuments({status:'pending'}):null,open_reports:can('cases')?await Report.countDocuments({status:{$in:['open','investigating']}}):null,risk_cases:can('security')?await RiskCase.countDocuments({status:{$in:['open','investigating']}}):null,pending_withdrawals:can('finance')?await Withdrawal.countDocuments({status:'pending'}):null,pending_campaigns:can('marketing')?await MarketingCampaign.countDocuments({status:'pending_approval'}):null,failed_emails:can('security')?await EmailOutbox.countDocuments({status:'failed'}):null,last_risk_scan:can('security')?formatDoc(await Operation.findOne({key:'risk-message-cursor'})):null});
}));
router.get('/admin/companies',requirePermission('approvals'),wrap(async(req,res)=>res.json((await CompanyApplication.find().sort({createdAt:-1}).limit(200)).map(formatDoc))));
router.post('/admin/companies/:id/review',requirePermission('approvals'),wrap(async(req,res)=>{
 if(!['approved','rejected'].includes(req.body.status))throw new ApiError('Invalid decision',400);
 const doc=await CompanyApplication.findByIdAndUpdate(req.params.id,{$set:{status:req.body.status,review_note:cleanText(req.body.note,1500),reviewed_by:req.user.id,reviewed_at:new Date()}},{new:true});if(!doc)throw new ApiError('Application not found',404);
 const user=await User.findById(doc.user_id);await queueEmail({key:'company-decision:'+doc._id+':'+doc.updatedAt.toISOString(),to:user.email,subject:'Company registration '+doc.status,text:'Your company application was '+doc.status+'. '+doc.review_note});await audit(req.user,'company_'+doc.status,'CompanyApplication',doc._id);res.json(formatDoc(doc));
}));
router.get('/admin/reports',requirePermission('cases'),wrap(async(req,res)=>res.json((await Report.find().sort({createdAt:-1}).limit(200)).map(formatDoc))));
router.patch('/admin/reports/:id',requirePermission('cases'),wrap(async(req,res)=>{
 if(!['open','investigating','resolved','dismissed'].includes(req.body.status))throw new ApiError('Invalid report state',400);const doc=await Report.findByIdAndUpdate(req.params.id,{$set:{status:req.body.status,admin_note:cleanText(req.body.note,2000),assigned_to:req.user.id,...(['resolved','dismissed'].includes(req.body.status)?{resolved_at:new Date()}: {})}},{new:true});if(!doc)throw new ApiError('Report not found',404);await audit(req.user,'report_review','Report',doc._id);res.json(formatDoc(doc));
}));
router.get('/admin/risks',requirePermission('security'),wrap(async(req,res)=>res.json((await RiskCase.find().sort({createdAt:-1}).limit(200)).map(formatDoc))));
router.post('/admin/risks/scan',requirePermission('security'),wrap(async(req,res)=>res.json(await scanScams())));
router.patch('/admin/risks/:id',requirePermission('security'),wrap(async(req,res)=>{
 if(!['open','investigating','resolved','dismissed'].includes(req.body.status))throw new ApiError('Invalid risk case state',400);const doc=await RiskCase.findByIdAndUpdate(req.params.id,{$set:{status:req.body.status,review_note:cleanText(req.body.note,2000)}},{new:true});if(!doc)throw new ApiError('Risk case not found',404);await audit(req.user,'risk_case_review','RiskCase',doc._id);res.json(formatDoc(doc));
}));
router.get('/admin/users/:id/investigate',requirePermission('users'),wrap(async(req,res)=>{
 const user=await User.findById(req.params.id);if(!user)throw new ApiError('User not found',404);
 const out={user:formatDoc(user),seller:formatDoc(await SellerProfile.findOne({user_id:req.params.id})),company:hasPermission(req.user,'approvals')?formatDoc(await CompanyApplication.findOne({user_id:req.params.id})):null};
 if(hasPermission(req.user,'finance')){out.wallet=formatDoc(await Wallet.findOne({user_id:req.params.id}));out.orders=(await Order.find({$or:[{buyer_id:req.params.id},{seller_id:req.params.id}]}).sort({createdAt:-1}).limit(50)).map(formatDoc);out.withdrawals=(await Withdrawal.find({user_id:req.params.id}).sort({createdAt:-1}).limit(50)).map(formatDoc);}
 if(hasPermission(req.user,'conversations'))out.conversations=(await Conversation.find({$or:[{participant_1_id:req.params.id},{participant_2_id:req.params.id}]}).sort({last_message_at:-1}).limit(50)).map(formatDoc);
 await audit(req.user,'account_investigation','User',req.params.id);res.json(out);
}));
router.patch('/admin/users/:id/permissions',wrap(async(req,res)=>{
 if(!isOwner(req.user))throw new ApiError('Only the owner can delegate administrators',403);const target=await User.findById(req.params.id);if(!target||target.is_owner)throw new ApiError('Cannot change owner permissions',403);
 const scope=req.body.capabilities;if(!Array.isArray(scope)||scope.some(cap=>!ADMIN_CAPABILITIES.includes(cap)))throw new ApiError('Invalid capability list',400);
 target.admin_scope=[...new Set(['overview',...scope])];target.role=req.body.remove===true?(target.is_seller?'seller':'buyer'):'admin';target.auth_version=(target.auth_version||0)+1;await target.save();await audit(req.user,'admin_permissions','User',target._id,{capabilities:target.admin_scope,role:target.role});res.json(formatDoc(target));
}));
router.post('/admin/users/:id/badge',requirePermission('approvals'),wrap(async(req,res)=>{
 const user=await User.findById(req.params.id);if(!user)throw new ApiError('User not found',404);const verified=req.body.verified===true;if(verified&&user.identity_status!=='verified')throw new ApiError('A verified provider identity check is required for this badge',400);user.is_verified=verified;await user.save();await SellerProfile.updateOne({user_id:req.params.id},{$set:{is_verified:verified}});await audit(req.user,'verification_badge','User',user._id,{verified});res.json(formatDoc(user));
}));
router.put('/admin/commission',requirePermission('finance'),wrap(async(req,res)=>{
 const value=Number(req.body.percent);if(!Number.isFinite(value)||value<0||value>50)throw new ApiError('Commission must be between 0% and 50%',400);
 if(req.body.seller_id){const seller=await SellerProfile.findOneAndUpdate({user_id:req.body.seller_id},{$set:{commission_rate:req.body.reset===true?null:value/100}},{new:true});if(!seller)throw new ApiError('Seller profile not found',404);await audit(req.user,'seller_commission','SellerProfile',seller._id,{percent:value});res.json(formatDoc(seller));}
 else{const setting=await PlatformSettings.findOneAndUpdate({key:'commission_rate'},{$set:{value:String(value/100),category:'commission'}},{upsert:true,new:true});await audit(req.user,'platform_commission','PlatformSettings',setting._id,{percent:value});res.json(formatDoc(setting));}
}));
router.put('/admin/listings/:id/rank',requirePermission('listings'),wrap(async(req,res)=>{
 const rank=Number(req.body.rank);if(!Number.isInteger(rank)||rank< -1000||rank>1000)throw new ApiError('Rank must be an integer between -1000 and 1000',400);const gig=await Gig.findByIdAndUpdate(req.params.id,{$set:{visibility_rank:rank,is_editor_pick:req.body.editor_pick===true,is_featured:req.body.featured===true}},{new:true});if(!gig)throw new ApiError('Listing not found',404);await audit(req.user,'listing_merchandising','Gig',gig._id,{rank});res.json(formatDoc(gig));
}));
router.post('/admin/orders/:id/refund',requirePermission('finance'),wrap(async(req,res)=>{
 const reason=cleanText(req.body.reason,2000);const result=await atomic(async()=>{const order=await refundOrder(req.params.id,req.user.id,reason,req.body.destination||'wallet');await audit(req.user,'admin_refund','Order',req.params.id,{reason,destination:req.body.destination||'wallet'});return order;});res.json(result);
}));
router.get('/admin/ai-jobs',requirePermission('finance'),wrap(async(req,res)=>res.json((await AIJob.find({status:'reconciliation_required'}).sort({createdAt:-1}).limit(100)).map(d=>pick(formatDoc(d),['id','user_id','task','status','cost_cents','error','created_date'])))));
router.post('/admin/ai-jobs/:id/reconcile',requirePermission('finance'),wrap(async(req,res)=>{
 const note=cleanText(req.body.note,2000);if(!['charge','release'].includes(req.body.outcome))throw new ApiError('Choose charge or release after investigating provider usage',400);
 const result=await atomic(async()=>{const job=await AIJob.findOne({_id:req.params.id,status:'reconciliation_required'});if(!job)throw new ApiError('Job is not awaiting reconciliation',409);const delta=req.body.outcome==='charge'?{reserved_cents:-job.cost_cents,spent_cents:job.cost_cents}:{reserved_cents:-job.cost_cents,balance_cents:job.cost_cents};const updated=await CreditAccount.updateOne({user_id:job.user_id,reserved_cents:{$gte:job.cost_cents}},{$inc:delta});if(!updated.modifiedCount)throw new ApiError('Credit reservation mismatch',409);await CreditEntry.create({user_id:job.user_id,reference:'ai-reconcile:'+job._id,kind:req.body.outcome==='charge'?'spend':'release',amount_cents:job.cost_cents,description:note});job.status='failed';job.error='Reconciled by admin: '+req.body.outcome;await job.save();await audit(req.user,'ai_credit_reconciliation','AIJob',job._id,{note,outcome:req.body.outcome});return pick(formatDoc(job),['id','status','error']);});res.json(result);
}));
router.post('/admin/campaigns/:id/reconcile-not-created',wrap(async(req,res)=>{
 if(!isOwner(req.user))throw new ApiError('Owner investigation is required',403);const note=cleanText(req.body.note,2000);if(req.body.confirmed_not_created!==true)throw new ApiError('Confirm provider records show no campaign was created',400);const campaign=await MarketingCampaign.findOneAndUpdate({_id:req.params.id,status:'reconciliation_required',provider_campaign_id:{$exists:false}},{$set:{status:'approved',review_note:note}},{new:true});if(!campaign)throw new ApiError('Provider reference exists or campaign is not awaiting reconciliation',409);await audit(req.user,'campaign_confirmed_not_created','MarketingCampaign',campaign._id,{note});res.json(await closeCampaign(String(campaign._id),req.user.id,note));
}));
router.get('/admin/campaigns',requirePermission('marketing'),wrap(async(req,res)=>res.json((await MarketingCampaign.find().sort({createdAt:-1}).limit(200)).map(formatDoc))));
router.post('/admin/campaigns/:id/approve',requirePermission('marketing'),wrap(async(req,res)=>res.json(await approveCampaign(req.params.id,req.user.id))));
router.post('/admin/campaigns/:id/provision',requirePermission('marketing'),wrap(async(req,res)=>res.json(await provisionCampaign(req.params.id,req.user.id))));
router.post('/admin/campaigns/:id/sync',requirePermission('marketing'),wrap(async(req,res)=>res.json(await syncCampaign(req.params.id))));
router.post('/admin/campaigns/:id/close',requirePermission('marketing'),wrap(async(req,res)=>res.json(await closeCampaign(req.params.id,req.user.id,req.body.reason))));
router.get('/admin/backups',requirePermission('backups'),wrap(async(req,res)=>res.json((await BackupRecord.find().sort({createdAt:-1}).limit(30)).map(d=>pick(formatDoc(d),['id','status','size_bytes','collections','created_date','restore_tested','error'])))));
router.post('/admin/backups',requirePermission('backups'),wrap(async(req,res)=>res.status(201).json(await createBackup(req.user.id))));
router.get('/admin/backups/:id/download',requirePermission('backups'),wrap(async(req,res)=>{const record=await BackupRecord.findOne({_id:req.params.id,status:'completed'});if(!record)throw new ApiError('Backup not found',404);await audit(req.user,'backup_download','BackupRecord',record._id);res.download(record.path,'backup-'+record._id+'.fhbackup');}));
router.post('/admin/emails/retry',requirePermission('security'),wrap(async(req,res)=>res.json(await flushEmails())));
export default router;
