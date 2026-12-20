import { Server } from 'socket.io';
import { verifyAccessToken } from '../utils/token.js';
import { User, Message } from '../models/index.js';
import { getConversation, sendMessage } from '../services/messages.service.js';
import config from '../config/index.js';
let ioInstance = null;
export function getIO() {
 return ioInstance;
}
export default function initSocket(server){
 const allowed=[config.clientUrl,'http://localhost:3000','http://127.0.0.1:3000'].filter(Boolean);
 const isAllowed=(origin,req)=>{
  if(!origin||allowed.includes(origin))return true;
  try{
   const originHost=new URL(origin).host;
   const reqHost=(req?.headers?.['x-forwarded-host']||req?.headers?.host||'').split(',')[0].trim();
   return !!reqHost&&originHost===reqHost;
  }catch{return false;}
 };
 const io=new Server(server,{cors:{origin:(origin,cb)=>cb(null,!origin||allowed.includes(origin)),credentials:true},allowRequest:(req,cb)=>cb(null,isAllowed(req.headers.origin,req)),maxHttpBufferSize:20000});
 ioInstance=io;
 io.use(async(socket,next)=>{try{const token=socket.handshake.auth?.token;if(!token)throw Error();const decoded=verifyAccessToken(token);const user=await User.findById(decoded.id);if(!user||user.is_suspended)throw Error();if((decoded.version||0)!==(user.auth_version||0))throw Error();socket.user={id:String(user._id),role:user.role,is_owner:!!user.is_owner};socket.token=token;next();}catch{next(new Error('Authentication required'));}});
 io.on('connection',socket=>{
  socket.join(`user:${socket.user.id}`);
  if(socket.user.role==='admin'||socket.user.is_owner)socket.join('admins');
  let sent=[];
  const timer=setInterval(async()=>{try{const decoded=verifyAccessToken(socket.token);const u=await User.findById(socket.user.id);if(!u||u.is_suspended||(decoded.version||0)!==(u.auth_version||0))socket.disconnect(true);}catch{socket.disconnect(true);}},30000);
  socket.on('disconnect',()=>clearInterval(timer));
  socket.on('join_conversation',async(id,ack)=>{try{await getConversation(id,socket.user);socket.join(`conversation:${id}`);ack?.({success:true});}catch{ack?.({success:false,error:'Access denied'});}});
  socket.on('typing',async({conversationId}={})=>{try{await getConversation(conversationId,socket.user);socket.to(`conversation:${conversationId}`).emit('typing',{userId:socket.user.id,conversationId});}catch{}});
  socket.on('send_message',async(payload,ack)=>{try{sent=sent.filter(t=>t>Date.now()-60000);if(sent.length>=30)throw Error('Message rate limit');sent.push(Date.now());const message=await sendMessage(socket.user,payload);io.to(`conversation:${message.conversation_id}`).emit('new_message',message);io.to(`user:${message.receiver_id}`).emit('notification',{type:'message',message});ack?.({success:true,message});}catch(err){ack?.({success:false,error:err.status?err.message:'Unable to send message'});}});
  socket.on('mark_read',async({messageIds}={})=>{try{if(!Array.isArray(messageIds)||messageIds.length>100)return;await Message.updateMany({_id:{$in:messageIds},receiver_id:socket.user.id},{$set:{is_read:true}});}catch{}});
 });return io;
}
