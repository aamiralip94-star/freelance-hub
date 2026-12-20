import mongoose from 'mongoose';
import config from '../src/config/index.js';
import {operationalModels} from '../src/models/platform.js';
import {entityModels,PaymentAttempt,Operation,SellerProfile,Review,User} from '../src/models/index.js';
if(process.env.MIGRATE_INDEXES!=='true')throw new Error('Back up the database, review this script, then set MIGRATE_INDEXES=true');
await mongoose.connect(config.mongodbUri);
try{
 for(const [model,key]of [[SellerProfile,{user_id:'$user_id'}],[Review,{order_id:'$order_id',reviewer_id:'$reviewer_id'}]]){
  const duplicates=await model.aggregate([{$group:{_id:key,count:{$sum:1}}},{$match:{count:{$gt:1}}},{$limit:1}]);
  if(duplicates.length)throw new Error(model.modelName+' has duplicate records. Review and reconcile them; this script will not delete or merge data.');
 }
 if(await User.countDocuments({is_owner:true})>1)throw new Error('Multiple owners exist; manual review required');
 const indexes=await SellerProfile.collection.indexes();
 const legacy=indexes.find(i=>Object.keys(i.key).length===1&&i.key.user_id===1&&!i.unique);
 if(legacy)await SellerProfile.collection.dropIndex(legacy.name);
 for(const model of [...Object.values(entityModels),...Object.values(operationalModels),PaymentAttempt,Operation])await model.createIndexes();
 console.log('Required indexes created. No business records were deleted or modified.');
}finally{await mongoose.disconnect();}
