import mongoose from 'mongoose';
import {randomBytes,createCipheriv} from 'node:crypto';
import {createGzip} from 'node:zlib';
import {PassThrough} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {once} from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const {EJSON}=mongoose.mongo.BSON;
import {BackupRecord} from '../models/platform.js';
import {ApiError} from '../utils/apiError.js';
let running=false;
export async function createBackup(adminId){
 const key=Buffer.from(process.env.BACKUP_ENCRYPTION_KEY||'','base64');if(key.length!==32)throw new ApiError('Configure a 32-byte base64 BACKUP_ENCRYPTION_KEY before backups can run',503);
 if(running)throw new ApiError('Backup already running',409);running=true;
 const record=await BackupRecord.create({created_by:adminId,status:'running'});
 const dir=process.env.BACKUP_DIR||fileURLToPath(new URL('../../private/backups/',import.meta.url));
 try{
  await fs.promises.mkdir(dir,{recursive:true});const destination=path.join(dir,String(record._id)+'.fhbackup');const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key,iv);const source=new PassThrough();const output=fs.createWriteStream(destination,{flags:'wx',mode:0o600});output.write(Buffer.concat([Buffer.from('FH01'),iv]));
  const complete=pipeline(source,createGzip(),cipher,output);complete.catch(()=>{});
  const collections=await mongoose.connection.db.listCollections().toArray();let count=0;
  const write=async data=>{if(!source.write(data))await once(source,'drain');};
  await write(EJSON.stringify({type:'manifest',version:1,createdAt:new Date(),note:'Application logical backup; restore requires a tested operator procedure'})+'\n');
  const session=await mongoose.startSession();session.startTransaction({readConcern:{level:'snapshot'}});
  try{for(const collection of collections){if(collection.name.startsWith('system.'))continue;count++;for await(const doc of mongoose.connection.db.collection(collection.name).find({},{session}).batchSize(100))await write(EJSON.stringify({collection:collection.name,document:doc})+'\n');}
  await session.commitTransaction();}catch(error){await session.abortTransaction();source.destroy(error);throw error;}finally{await session.endSession();}
  const uploads=fileURLToPath(new URL('../../uploads/',import.meta.url));
  for(const name of await fs.promises.readdir(uploads).catch(()=>[])){const full=path.join(uploads,name);const stat=await fs.promises.lstat(full);if(stat.isFile()&&!stat.isSymbolicLink())await write(EJSON.stringify({type:'asset',name,data:(await fs.promises.readFile(full)).toString('base64')})+'\n');}
  source.end();await complete;await fs.promises.appendFile(destination,cipher.getAuthTag());const info=await fs.promises.stat(destination);
  record.status='completed';record.path=destination;record.size_bytes=info.size;record.collections=count;await record.save();return {id:String(record._id),status:'completed',size_bytes:info.size,collections:count,restore_tested:false};
 }catch(error){record.status='failed';record.error='Backup failed; inspect storage and database configuration';await record.save();throw new ApiError(record.error,500);}finally{running=false;}
}
export function startBackupWorker(){if(process.env.AUTO_BACKUP_ENABLED!=='true')return ()=>{};const timer=setInterval(()=>createBackup('scheduled').catch(()=>{}),Math.max(3600000,Number(process.env.BACKUP_INTERVAL_MS)||86400000));timer.unref();return ()=>clearInterval(timer);}
