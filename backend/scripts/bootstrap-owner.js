import mongoose from 'mongoose';
import { User, ActivityLog } from '../src/models/index.js';
import config from '../src/config/index.js';
// Run manually on the server, never from HTTP or a frontend bundle.
const email=process.env.OWNER_EMAIL?.trim().toLowerCase();
if(!email)throw new Error('Set OWNER_EMAIL to an existing, verified administrator email');
await mongoose.connect(config.mongodbUri);
try{
 await User.createIndexes();
 const existing=await User.findOne({is_owner:true});
 if(existing)throw new Error('An owner already exists. Owner transfer requires an explicit server-side migration.');
 const user=await User.findOne({email});if(!user||user.is_suspended||!user.emailVerified)throw new Error('An active email-verified account must exist first');
 await User.collection.updateOne({_id:user._id},{$set:{is_owner:true,role:'admin'}});
 await ActivityLog.create({user_id:String(user._id),action:'owner_bootstrapped',entity_type:'User',entity_id:String(user._id)});
 console.log('Owner configured. Sign in using the existing account password.');
}finally{await mongoose.disconnect();}
