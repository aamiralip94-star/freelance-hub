import fs from 'node:fs/promises';
import {createDecipheriv} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
// Verify an existing encrypted archive without restoring or overwriting any database.
const file=process.argv[2];if(!file)throw new Error('Usage: node scripts/verify-backup.js <archive.fhbackup>');
const key=Buffer.from(process.env.BACKUP_ENCRYPTION_KEY||'','base64');if(key.length!==32)throw new Error('Set the matching BACKUP_ENCRYPTION_KEY');
const bytes=await fs.readFile(file);if(bytes.subarray(0,4).toString()!=='FH01')throw new Error('Unknown backup format');
const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(4,16));decipher.setAuthTag(bytes.subarray(-16));const plaintext=gunzipSync(Buffer.concat([decipher.update(bytes.subarray(16,-16)),decipher.final()]));
let records=0,assets=0;for(const line of plaintext.toString().trim().split('\n')){const item=JSON.parse(line);if(item.collection&&item.document)records++;if(item.type==='asset')assets++;}
console.log(JSON.stringify({integrity_verified:true,database_records:records,assets,restore_tested:false}));
