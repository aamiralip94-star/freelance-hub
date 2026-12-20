import {RiskCase} from '../models/platform.js';
import { ApiError } from '../utils/apiError.js';
import { logAIError } from '../services/ai-audit.service.js';

export const errorHandler = (err, _req, res, _next) => {
  const status = err.code==='LIMIT_FILE_SIZE'?413:err.status || (err.name==='ValidationError'||err.name==='CastError'?400:err.code===11000?409:500);
  const message = status===500 ? 'Internal server error' : err.code===11000 ? 'A matching record already exists; refresh before retrying' : err.message || 'Request failed';
  if (process.env.NODE_ENV === 'development' && status !== 401 && status !== 404) {
    console.error(err);
  }
  if(status>=500||status===429||(_req.path?.startsWith('/api/payments')&&status>=400)){
    const src=_req.path?.startsWith('/api/payments')?'payment':_req.path?.startsWith('/api/auth')?'auth':_req.path?.startsWith('/api/ai')?'ai':'backend';
    logAIError({source:src,severity:status>=500?'high':'medium',method:_req.method,path:_req.path,status_code:status,message:err.message||message,user_id:_req.user?.id});
  }
  if(status>=500&&_req.user){const key='server-error:'+new Date().toISOString().slice(0,16)+':'+_req.method+':'+_req.path;RiskCase.findOneAndUpdate({dedupe_key:key},{$setOnInsert:{dedupe_key:key,user_id:_req.user.id,source:'system',severity:'medium',summary:'Server operation failed; investigate configuration/provider state before retrying financial or AI actions',evidence:[_req.method+' '+_req.path]}},{upsert:true,new:true}).catch(()=>{});}
  res.status(status).json({
    message,
    error: message,
    data: err.data || null,
    extra_data: err.data?.extra_data || undefined,
  });
};

export const notFound = (_req, _res, next) => {
  next(new ApiError('Route not found', 404));
};
