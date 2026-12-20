import { ApiError } from './apiError.js';

export const isAdmin = user => user?.role === 'admin';
export const isOwner = user => isAdmin(user) && user?.is_owner === true;
export const pick = (data, keys) => Object.fromEntries(keys.filter(k => data[k] !== undefined).map(k => [k, data[k]]));
export const money = (value, min = 0.01, max = 10000) => {
  if (!['number', 'string'].includes(typeof value) || !/^\d+(\.\d{1,2})?$/.test(String(value))) throw new ApiError('Use a valid amount with at most two decimals', 400);
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw new ApiError(`Amount must be between ${min} and ${max}`, 400);
  return Math.round(n * 100) / 100;
};
export const rate = value => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 1) throw new ApiError('Invalid fee rate', 400);
  return n;
};
export const cleanText = (value, max = 10000) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new ApiError('Invalid text length', 400);
  return value.trim();
};
export const publicProfile = doc => pick(doc, ['id','user_id','display_name','tagline','bio','avatar_url','cover_url','skills','languages','country','city','level','status','is_verified','is_available','vacation_mode','response_time_hours','completion_rate','rating_average','total_reviews','total_orders','member_since','portfolio_urls','education','certifications','created_date']);
