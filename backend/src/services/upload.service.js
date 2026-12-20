import path from 'path';
import {randomUUID} from 'node:crypto';
import fs from 'fs';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import config from '../config/index.js';
import {User} from '../models/index.js';
import {Asset} from '../models/platform.js';
import {ApiError} from '../utils/apiError.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.join(__dirname, '../../uploads');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const useCloudinary =
  config.cloudinary.cloudName && config.cloudinary.apiKey && config.cloudinary.apiSecret;

if (useCloudinary) {
  cloudinary.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
  });
}

const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (_req, file, cb) => {
    const unique = randomUUID();
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

export const uploadMiddleware = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const types={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.pdf':'application/pdf','.mp4':'video/mp4','.webm':'video/webm'};
    const allowed=types[path.extname(file.originalname).toLowerCase()]===file.mimetype;
    if (allowed) cb(null, true);
    else cb(new ApiError('Invalid file type',400));
  },
});

export const uploadFile = async (file,userId) => {
  const handle=await fs.promises.open(file.path,'r');const header=Buffer.alloc(12);await handle.read(header,0,12,0);await handle.close();
  const valid=file.mimetype==='image/jpeg'?header[0]===255&&header[1]===216&&header[2]===255:file.mimetype==='image/png'?header.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):file.mimetype==='image/webp'?header.subarray(0,4).toString()==='RIFF'&&header.subarray(8,12).toString()==='WEBP':file.mimetype==='video/mp4'?header.subarray(4,8).toString()==='ftyp':file.mimetype==='video/webm'?header.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])):file.mimetype==='application/pdf'&&header.subarray(0,5).toString()==='%PDF-';
  if(file.size>10*1024*1024&&!file.mimetype.startsWith('video/')){await fs.promises.unlink(file.path);throw new ApiError('Images and documents must be under 10 MB',400);}
  if(!valid){await fs.promises.unlink(file.path);throw new ApiError('File content does not match its type',400);}
  try{await reserveUpload(userId,file.size);}catch(error){await fs.promises.unlink(file.path);throw error;}
  if (useCloudinary) {
    const result = await cloudinary.uploader.upload(file.path, {
      resource_type: 'auto',
      folder: 'freelancehub',
    });
    fs.unlink(file.path, () => {});
    await Asset.create({user_id:userId,file_url:result.secure_url,size_bytes:file.size,mime:file.mimetype});
    return { file_url: result.secure_url, public_id: result.public_id };
  }
  const fileUrl = `/uploads/${path.basename(file.path)}`;
  await Asset.create({user_id:userId,file_url:fileUrl,size_bytes:file.size,mime:file.mimetype});
  return { file_url: fileUrl };
};

export const deleteFile = async (publicId) => {
  if (useCloudinary && publicId) {
    await cloudinary.uploader.destroy(publicId);
  }
};

export async function reserveUpload(userId,size){const limit=Math.max(50*1024*1024,Number(process.env.MAX_USER_UPLOAD_BYTES)||250*1024*1024);const changed=await User.updateOne({_id:userId,$or:[{upload_bytes:{$lte:limit-size}},{upload_bytes:{$exists:false}}]},{$inc:{upload_bytes:size}});if(!changed.modifiedCount)throw new ApiError('Upload storage quota exceeded; contact admin',413);}
