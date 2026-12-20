import {EmailOutbox} from '../models/platform.js';
import {sendEmail,emailConfigured} from './email.service.js';
export async function queueEmail({key,to,subject,text}){
 return EmailOutbox.findOneAndUpdate({dedupe_key:key},{$setOnInsert:{dedupe_key:key,to,subject,text,status:'pending'}},{upsert:true,new:true});
}
export async function flushEmails(){
 if(!emailConfigured())return {status:'not_configured'};
 let sent=0;
 for(let n=0;n<10;n++){
  const job=await EmailOutbox.findOneAndUpdate({attempts:{$lt:5},$or:[{status:{$in:['pending','failed']}},{status:'sending',claimed_at:{$lt:new Date(Date.now()-600000)}}]},{$set:{status:'sending',claimed_at:new Date()},$inc:{attempts:1}},{new:true});
  if(!job)break;
  try{await sendEmail({to:job.to,subject:job.subject,text:job.text});job.status='sent';job.sent_at=new Date();sent++;}
  catch{job.status='failed';job.last_error='Email delivery failed; inspect server mail configuration';}
  await job.save();
 }
 return {sent};
}
