export class ApiError extends Error {
  constructor(message, status = 500, data = null) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export const formatDoc = (doc) => {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  const id = obj._id?.toString() || obj.id;
  delete obj._id;
  delete obj.__v;
  delete obj.password;
  delete obj.passwordResetToken;
  delete obj.passwordResetExpires;
  delete obj.emailVerificationToken;
  delete obj.emailVerificationExpires;
  delete obj.twoFactorSecret;
  delete obj.refreshTokens;
  delete obj.auth_version;
  delete obj.emailOtp;
  delete obj.emailOtpAttempts;
  delete obj.emailOtpExpires;
  return {
    ...obj,
    id,
    created_date: obj.created_date || obj.createdAt?.toISOString?.() || obj.createdAt,
    updated_date: obj.updated_date || obj.updatedAt?.toISOString?.() || obj.updatedAt,
  };
};

export const formatDocs = (docs) => docs.map(formatDoc);

export const parseSort = (sortStr) => {
  if (!sortStr || typeof sortStr !== 'string' || !/^-?[a-zA-Z_][a-zA-Z_0-9]*$/.test(sortStr)) return { createdAt: -1 };
  const field = sortStr.startsWith('-') ? sortStr.slice(1) : sortStr;
  const dir = sortStr.startsWith('-') ? -1 : 1;
  const map = { created_date: 'createdAt', updated_date: 'updatedAt' };
  return { [map[field] || field]: dir };
};

const operators=new Set(['$in','$nin','$gt','$gte','$lt','$lte','$ne','$exists']);
const scalar=v=>v===null||['string','number','boolean'].includes(typeof v);
export function buildFilter(criteria,depth=0){
 if(!criteria||typeof criteria!=='object'||Array.isArray(criteria)||depth>4)return {};
 const result={};
 if(Object.keys(criteria).length>40)throw new ApiError('Too many filters',400);
 for(const [key,value] of Object.entries(criteria)){
   if(['$or','$and'].includes(key)){if(!Array.isArray(value)||value.length>20)throw new ApiError('Invalid filter',400);result[key]=value.map(x=>buildFilter(x,depth+1));continue;}
   if(!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)||['__proto__','constructor','prototype'].includes(key))throw new ApiError('Invalid filter field',400);
   if(scalar(value)){if(typeof value==='string'&&value.length>1000)throw new ApiError('Filter too long',400);result[key]=value;}
   else if(Array.isArray(value)){if(value.length>100||!value.every(scalar))throw new ApiError('Invalid filter values',400);result[key]={$in:value};}
   else if(value&&typeof value==='object'){
      const nested={};for(const [op,v]of Object.entries(value)){if(!operators.has(op))throw new ApiError('Unsupported filter operator',400);if(['$in','$nin'].includes(op)){if(!Array.isArray(v)||v.length>100||!v.every(scalar))throw new ApiError('Invalid filter',400);}else if(!scalar(v))throw new ApiError('Invalid filter',400);nested[op]=v;}result[key]=nested;
   }
 }
 return result;
}
