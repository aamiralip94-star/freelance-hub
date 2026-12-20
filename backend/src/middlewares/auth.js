import { verifyAccessToken } from '../utils/token.js';
import { ApiError, formatDoc } from '../utils/apiError.js';
import {hasPermission} from '../utils/permissions.js';
import { User } from '../models/index.js';

export const optionalAuth = async (req, _res, next) => {
  try {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : req.headers['x-access-token'];
    if (token) {
      const decoded = verifyAccessToken(token);
      const user = await User.findById(decoded.id);
      if (user && !user.is_suspended && (decoded.version||0)===(user.auth_version||0)) {
        req.user = formatDoc(user);
      }
    }
  } catch {
    /* optional */
  }
  next();
};

export const requireAuth = async (req, _res, next) => {
  try {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : req.headers['x-access-token'];
    if (!token) throw new ApiError('Authentication required', 401);
    const decoded = verifyAccessToken(token);
    const user = await User.findById(decoded.id);
    if (!user || (decoded.version||0)!==(user.auth_version||0)) throw new ApiError('Session expired', 401);
    if (user.is_suspended) throw new ApiError('Account suspended', 403);
    req.user = formatDoc(user);
    next();
  } catch (err) {
    next(err.status ? err : new ApiError('Authentication required', 401));
  }
};

export const requireAdmin = (req, _res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return next(new ApiError('Admin access required', 403));
  }
  next();
};

export const requirePermission=capability=>(req,res,next)=>{if(!hasPermission(req.user,capability))return next(new ApiError('Required admin permission: '+capability,403));next();};
