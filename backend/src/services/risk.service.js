import {aiRuntime} from './ai-runtime.js';
import {Message,Operation,ActivityLog} from '../models/index.js';
import {RiskCase,EmailOutbox} from '../models/platform.js';
import {aiProvider} from './platform-ai.service.js';
import {flushEmails} from './platform-email.service.js';
let scanning=false;
export async function scanScams(){
 if(scanning)return {status:'already_running'};scanning=true;
 try{
  const cursor=await Operation.findOne({key:'risk-message-cursor'});
  const messages=await Message.find({... (cursor?.result?.last_id?{_id:{$gt:cursor.result.last_id}}:{}),is_deleted:false}).sort({_id:1}).limit(100);
  let flags=0;
  for(const message of messages){
   const patterns=[[/\b(send|share|give)\b.{0,60}\b(otp|password|verification code|card number|cvv)\b/i,'Request for sensitive credentials'],[/\b(pay|payment|transfer)\b.{0,70}\b(outside|off.platform|telegram|whatsapp|crypto|gift card)\b/i,'Possible off-platform payment pressure'],[/\b(guaranteed profit|double your money|investment return)\b/i,'Possible deceptive financial promise']];
   for(const [pattern,label]of patterns)if(pattern.test(message.content)){
    const doc=await RiskCase.findOneAndUpdate({dedupe_key:'rules:'+message._id+':'+label},{$setOnInsert:{dedupe_key:'rules:'+message._id+':'+label,user_id:message.sender_id,conversation_id:message.conversation_id,message_ids:[String(message._id)],source:'rules',severity:'high',summary:label,evidence:[message.content.slice(0,1000)]}},{upsert:true,new:true});if(doc)flags++;break;
   }
  }
  let aiStatus='disabled';
  const aiEnabled=process.env.AI_SCAM_REVIEW_ENABLED==='true'&&aiRuntime().text;
  const aiCursor=await Operation.findOne({key:'ai-risk-message-cursor'});
  const aiMessages=aiEnabled?await Message.find({... (aiCursor?.result?.last_id?{_id:{$gt:aiCursor.result.last_id}}:{}),is_deleted:false}).sort({_id:1}).limit(100):[];
  const budgetKey='ai-scam-budget:'+new Date().toISOString().slice(0,10);
  await Operation.findOneAndUpdate({key:budgetKey},{$setOnInsert:{key:budgetKey,result:{calls:0}}},{upsert:true,new:true});
  const limit=Math.min(500,Math.max(1,Number(process.env.AI_SCAM_DAILY_BATCH_LIMIT)||20));
  const allowance=aiMessages.length&&process.env.AI_SCAM_REVIEW_ENABLED==='true'&&aiRuntime().text?await Operation.findOneAndUpdate({key:budgetKey,'result.calls':{$lt:limit}},{$inc:{'result.calls':1}},{new:true}):null;
  if(allowance&&aiMessages.length&&process.env.AI_SCAM_REVIEW_ENABLED==='true'&&aiRuntime().text){
   const result=await aiProvider.text('scam',{messages:aiMessages.map(m=>({id:String(m._id),conversation_id:m.conversation_id,sender_id:m.sender_id,text:m.content.slice(0,1500)}))});
   for(const flag of (result.flags||[]).slice(0,30)){
    const evidence=aiMessages.filter(m=>m.conversation_id===flag.conversation_id&&(flag.message_ids||[]).includes(String(m._id)));if(!evidence.length)continue;
    await RiskCase.findOneAndUpdate({dedupe_key:'ai:'+evidence.map(m=>m._id).sort().join(':')},{$setOnInsert:{dedupe_key:'ai:'+evidence.map(m=>m._id).sort().join(':'),user_id:evidence[0].sender_id,conversation_id:flag.conversation_id,message_ids:evidence.map(m=>String(m._id)),source:'ai',severity:['low','medium','high'].includes(flag.severity)?flag.severity:'medium',summary:String(flag.summary).slice(0,2000),evidence:evidence.map(m=>m.content.slice(0,1000))}},{upsert:true,new:true});flags++;
   }aiStatus='reviewed';
   await Operation.findOneAndUpdate({key:'ai-risk-message-cursor'},{$set:{result:{last_id:String(aiMessages.at(-1)._id),last_run:new Date()}}},{upsert:true,new:true});
  }
  if(aiEnabled&&aiMessages.length&&!allowance)aiStatus='daily_limit_reached_backlog_retained';
  if(messages.length)await Operation.findOneAndUpdate({key:'risk-message-cursor'},{$set:{result:{last_id:String(messages.at(-1)._id),last_run:new Date(),ai_status:aiStatus}}},{upsert:true,new:true});
  await ActivityLog.create({action:'risk_scan',entity_type:'Platform',metadata:{reviewed:messages.length,flags,aiStatus}});
  return {reviewed:messages.length,flags,aiStatus};
 }finally{scanning=false;}
}
export function startPlatformWorkers(){
 const timer=setInterval(async()=>{try{await scanScams();await flushEmails();}catch(error){console.error('Platform worker requires attention:',error.status?error.message:'worker failure');}},Math.max(30000,Number(process.env.PLATFORM_REVIEW_INTERVAL_MS)||60000));timer.unref();return ()=>clearInterval(timer);
}
