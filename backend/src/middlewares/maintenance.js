import {PlatformSettings} from '../models/index.js';
let cached=false,checkedAt=0;
export async function maintenanceGuard(req,res,next){
 try{
  if(Date.now()-checkedAt>1000){cached=(await PlatformSettings.findOne({key:'maintenance_mode'}))?.value==='true';checkedAt=Date.now();}
  if(!cached||req.user?.role==='admin'||['GET','HEAD','OPTIONS'].includes(req.method)||req.path.endsWith('/filter')||req.path.startsWith('/auth')||req.path.includes('/webhook')||req.path==='/platform/reports')return next();
  return res.status(503).json({message:'The platform is in maintenance mode. Please try again later.'});
 }catch(error){next(error);}
}
