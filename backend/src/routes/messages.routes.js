import { Router } from 'express';
import { Invoice, SellerProfile, PlatformSettings, Conversation, Message, ActivityLog } from '../models/index.js';
import { requireAuth, requireAdmin, requirePermission } from '../middlewares/auth.js';
import { ApiError, asyncHandler, formatDoc } from '../utils/apiError.js';
import { getConversation, startConversation } from '../services/messages.service.js';
import { quoteOrder, processCheckout } from '../services/order.service.js';
import { atomic } from '../utils/transaction.js';
import config from '../config/index.js';
import {sellerCommissionRate} from '../services/commission.service.js';
import { cleanText, money, rate } from '../utils/security.js';
import { analyzeConversation } from '../services/conversation-analysis.service.js';
const router=Router();router.use(requireAuth);
router.post('/conversation/start',asyncHandler(async(req,res)=>res.json(await startConversation(req.user,req.body))));
router.get('/conversation/:id/invoices',asyncHandler(async(req,res)=>{await getConversation(req.params.id,req.user,true);res.json((await Invoice.find({conversation_id:req.params.id}).sort({createdAt:-1})).map(formatDoc));}));
router.post('/conversation/:id/invoices',asyncHandler(async(req,res)=>{
  const conv=await getConversation(req.params.id,req.user);
  if(!await SellerProfile.exists({user_id:req.user.id,status:'approved'}))throw new ApiError('Approved seller required',403);
  const buyerId=conv.participant_1_id===req.user.id?conv.participant_2_id:conv.participant_1_id;
  const base=await quoteOrder(buyerId,{gigId:req.body.gigId,packageType:'basic'});
  if(base.seller_id!==req.user.id)throw new ApiError('Choose your own listing',403);
  const price=money(req.body.amount,1),title=cleanText(req.body.title,200);
  const serviceRate=rate((await PlatformSettings.findOne({key:'service_fee_rate'}))?.value??config.serviceFeeRate),commissionRate=await sellerCommissionRate(req.user.id);
  const fee=Math.round(price*serviceRate*100)/100,commission=Math.round(price*commissionRate*100)/100;
  const delivery=Number(req.body.deliveryDays||3);if(!Number.isInteger(delivery)||delivery<1||delivery>90)throw new ApiError('Delivery days must be 1–90',400);
  const invoice=await atomic(async()=>{
    const doc=await Invoice.create({conversation_id:req.params.id,seller_id:req.user.id,buyer_id:buyerId,gig_id:req.body.gigId,title,description:typeof req.body.description==='string'?req.body.description.slice(0,3000):'',price,service_fee:fee,total_amount:Math.round((price+fee)*100)/100,commission_amount:commission,seller_earnings:Math.round((price-commission)*100)/100,delivery_days:delivery});
    await Message.create({conversation_id:req.params.id,sender_id:req.user.id,receiver_id:buyerId,type:'system',content:`Invoice: ${title} — USD ${price.toFixed(2)} + fee ${fee.toFixed(2)} (total ${(price+fee).toFixed(2)}). Invoice ID: ${doc._id}`});
    await Conversation.updateOne({_id:conv._id},{$set:{last_message:`Invoice: ${title}`,last_message_at:new Date()}});return doc;
  });res.status(201).json(formatDoc(invoice));
}));
router.post('/invoices/:id/accept',asyncHandler(async(req,res)=>{
  const invoice=await Invoice.findOneAndUpdate({_id:req.params.id,buyer_id:req.user.id,status:'offered'},{$set:{status:'accepted',accepted_at:new Date()}},{new:true});
  if(!invoice)throw new ApiError('Invoice unavailable or already accepted',409);
  await ActivityLog.create({user_id:req.user.id,action:'invoice_accepted',entity_id:req.params.id,metadata:{price:invoice.price,currency:invoice.currency}});res.json(formatDoc(invoice));
}));
router.post('/invoices/:id/pay-wallet',asyncHandler(async(req,res)=>res.status(201).json(await processCheckout(req.user.id,{invoiceId:req.params.id,paymentMethod:'wallet',requestKey:req.get('Idempotency-Key')}))));
router.post('/invoices/:id/cancel',asyncHandler(async(req,res)=>{
 const doc=await Invoice.findOneAndUpdate({_id:req.params.id,seller_id:req.user.id,status:'offered'},{$set:{status:'cancelled'}},{new:true});if(!doc)throw new ApiError('Invoice cannot be cancelled after acceptance',409);res.json(formatDoc(doc));
}));
router.get('/conversation/:id/analysis',requireAdmin,requirePermission('conversations'),asyncHandler(async(req,res)=>res.json(await analyzeConversation(req.params.id,false))));
router.post('/conversation/:id/analysis',requireAdmin,requirePermission('conversations'),asyncHandler(async(req,res)=>res.json(await analyzeConversation(req.params.id,true))));
export default router;
