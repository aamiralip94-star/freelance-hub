import {queueEmail} from './platform-email.service.js';
import {emailConfigured} from './email.service.js';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { SellerProfile } from '../models/index.js';
import { User, Wallet } from '../models/index.js';
import { ApiError, formatDoc } from '../utils/apiError.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  generateOtp,
} from '../utils/token.js';
import config from '../config/index.js';
import {
  sendVerificationEmail,
  sendPasswordResetEmail,
} from './email.service.js';

const formatUser = (user) => formatDoc(user);

export const registerUser = async ({ email, password, full_name }) => {
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) throw new ApiError('Email already registered', 400);

  if(typeof password!=='string'||password.length<12||Buffer.byteLength(password,'utf8')>72)throw new ApiError('Choose a password of at least 12 characters and at most 72 UTF-8 bytes',400);
  const hashed = await bcrypt.hash(password, 12);
  const user = await User.create({
    email: email.toLowerCase(),
    password: hashed,
    full_name: full_name || email.split('@')[0],
    emailVerified: false,
    is_verified: false,
  });

  await Wallet.create({ user_id: user._id.toString() });
  user.emailOtp=generateOtp();user.emailOtpExpires=new Date(Date.now()+15*60*1000);await user.save();
  let email_sent=false;
  if(emailConfigured()){try{await sendVerificationEmail(user.email,user.emailOtp);email_sent=true;}catch{ /* Account remains unverified; resend is available. */ }}

  const access_token = signAccessToken({ id: user._id.toString(), email: user.email, version:user.auth_version || 0 });
  const refresh_token = signRefreshToken({ id: user._id.toString() });
  user.refreshTokens = [refresh_token];
  await user.save();

  return { access_token, refresh_token, user: formatUser(user),verification_required:true,email_sent };
};

export const verifyOtp = async ({email,otpCode})=>{
 const filter={email:email.toLowerCase(),emailVerified:false,emailOtpExpires:{$gt:new Date()},emailOtpAttempts:{$lt:5}};
 const attempt=await User.findOneAndUpdate(filter,{$inc:{emailOtpAttempts:1}},{new:true});
 if(typeof otpCode!=='string'||!attempt||attempt.emailOtp!==otpCode)throw new ApiError('Invalid or expired code. Request a new code after five failed attempts.',400);
 const user=await User.findOneAndUpdate({...filter,emailOtpAttempts:{$lte:5},emailOtp:otpCode},{$set:{emailVerified:true},$unset:{emailOtp:1,emailOtpExpires:1}},{new:true});
 if(!user)throw new ApiError('Code has expired or was already used',400);
 const access_token=signAccessToken({id:String(user._id),email:user.email,version:user.auth_version||0});
 return {access_token,user:formatUser(user)};
};

export const resendOtp = async (email) => {
  if(!emailConfigured())throw new ApiError('Email delivery is not configured. Ask the platform owner to connect SMTP or Gmail OAuth.',503);
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) throw new ApiError('User not found', 404);
  if(user.emailVerified)return {message:'Email already verified'};
  if(user.emailOtpExpires&&Date.now()-new Date(user.emailOtpExpires).getTime()+15*60000<60000)throw new ApiError('Wait one minute before requesting another code',429);
  user.emailOtpAttempts=0;
  const otp = generateOtp();
  user.emailOtp = otp;
  user.emailOtpExpires = new Date(Date.now() + 15 * 60 * 1000);
  await user.save();
  await sendVerificationEmail(email, otp);
  return { message: 'Code sent' };
};

export const loginUser = async (email, password, req) => {
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user) throw new ApiError('Invalid email or password', 401);
  if (user.is_suspended) throw new ApiError('Account suspended', 403);

  const valid = typeof user.password==='string'&&await bcrypt.compare(password, user.password);
  if (!valid) throw new ApiError('Invalid email or password', 401);

  user.last_login = new Date();
  user.loginHistory = [
    ...(user.loginHistory || []).slice(-19),
    {
      ip: req.ip,
      userAgent: req.get('user-agent'),
      loggedAt: new Date(),
    },
  ];
  await user.save();

  const access_token = signAccessToken({ id: user._id.toString(), email: user.email, version:user.auth_version || 0 });
  const refresh_token = signRefreshToken({ id: user._id.toString() });
  user.refreshTokens = [...(user.refreshTokens || []).slice(-4), refresh_token];
  await user.save();

  return { access_token, refresh_token, user: formatUser(user) };
};

export const getMe = async (userId) => {
  const user = await User.findById(userId);
  if (!user) throw new ApiError('User not found', 404);
  return formatUser(user);
};

export const updateMe = async (userId, data) => {
  const allowed = [
    'full_name',
    'avatar_url',
    'phone',
    'country',
    'preferredLanguage',
    'preferredCurrency',
    'email_notifications',
  ];
  if (data.is_seller === true) {
    const profile = await SellerProfile.findOne({user_id:userId,status:'approved'});
    if(!profile) throw new ApiError('Seller application is pending admin approval',403);
  }
  const updates = {};
  for (const key of allowed) {
    if (data[key] !== undefined) updates[key] = data[key];
  }
  if(updates.email_notifications!==undefined&&typeof updates.email_notifications!=='boolean')throw new ApiError('Invalid notification setting',400);
  for(const key of ['full_name','phone','country','preferredLanguage','preferredCurrency'])if(updates[key]!==undefined&&(typeof updates[key]!=='string'||updates[key].length>200))throw new ApiError('Invalid profile value',400);
  if(updates.avatar_url&&!/^\/uploads\/[a-zA-Z0-9_.-]+$|^https:\/\//.test(updates.avatar_url))throw new ApiError('Invalid avatar URL',400);
  const user = await User.findByIdAndUpdate(userId, updates, { new: true,runValidators:true });
  return formatUser(user);
};

export const resetPasswordRequest = async (email) => {
  if(!emailConfigured())throw new ApiError('Password-reset email delivery is not configured by the platform owner',503);
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) return { message: 'If email exists, reset code sent' };

  const resetCode = randomBytes(32).toString('hex');
  user.passwordResetToken = resetCode;
  user.passwordResetExpires = new Date(Date.now() + 3600000);
  await user.save();

  const resetUrl = `${config.clientUrl}/reset-password?token=${resetCode}`;
  await sendPasswordResetEmail(email, resetCode, resetUrl);
  return { message: 'If email exists, reset code sent' };
};

export const resetPassword = async ({ resetToken, newPassword }) => {
  if (!resetToken || typeof newPassword!=='string' || newPassword.length < 12 || Buffer.byteLength(newPassword,'utf8')>72) {
    throw new ApiError('Invalid reset request', 400);
  }

  const user = await User.findOne({
    passwordResetToken: resetToken,
    passwordResetExpires: { $gt: new Date() },
  }).select('+password');

  if (!user) {
    throw new ApiError('Invalid or expired reset code. Request a new one.', 400);
  }

  user.password = await bcrypt.hash(newPassword, 12);
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  user.refreshTokens = [];
  user.auth_version=(user.auth_version||0)+1;
  await user.save();
  return { message: 'Password reset successful' };
};

export const refreshAccessToken = async (refreshToken) => {
  const decoded = verifyRefreshToken(refreshToken);
  const user = await User.findById(decoded.id).select('+refreshTokens');
  if (!user || user.is_suspended || !user.refreshTokens?.includes(refreshToken)) {
    throw new ApiError('Invalid refresh token', 401);
  }
  const access_token = signAccessToken({ id: user._id.toString(), email: user.email, version:user.auth_version || 0 });
  return { access_token };
};

export const findOrCreateOAuthUser = async (profile, provider) => {
  if(!profile.id||!profile.email)throw new ApiError('Verified provider email required',403);
  const field = provider === 'google' ? 'googleId' : 'githubId';
  let user = await User.findOne({ [field]: profile.id });
  if (!user) {
    user = await User.findOne({ email: profile.email?.toLowerCase() });
  }
  if (!user) {
    user = await User.create({
      email: profile.email?.toLowerCase(),
      full_name: profile.name || profile.email?.split('@')[0],
      [field]: profile.id,
      emailVerified: true,
      is_verified: false,
      avatar_url: profile.picture,
    });
    await Wallet.create({ user_id: user._id.toString() });
  } else if (!user[field]) {
    if(!user.emailVerified){user.password=undefined;user.auth_version=(user.auth_version||0)+1;user.refreshTokens=[];}

    user[field] = profile.id;
    user.emailVerified = true;
    await user.save();
  }
  if(user.is_suspended)throw new ApiError('Account suspended',403);
  const access_token = signAccessToken({ id: user._id.toString(), email: user.email, version:user.auth_version || 0 });
  return { access_token, user: formatUser(user) };
};

export async function changePassword(userId,{currentPassword,newPassword}){
 if(typeof newPassword!=='string'||newPassword.length<12||Buffer.byteLength(newPassword,'utf8')>72)throw new ApiError('Choose a password of at least 12 characters and at most 72 UTF-8 bytes',400);
 const user=await User.findById(userId).select('+password');
 if(!user?.password||typeof currentPassword!=='string'||!await bcrypt.compare(currentPassword,user.password))throw new ApiError('Current password is incorrect. Google-only accounts can set a password through verified email reset.',400);
 user.password=await bcrypt.hash(newPassword,12);user.auth_version=(user.auth_version||0)+1;user.refreshTokens=[];await user.save();
 await queueEmail({key:'password-change:'+user._id+':'+user.auth_version,to:user.email,subject:'Your password was changed',text:'Your FreelanceHub password was changed and all existing sessions were signed out. If this was not you, contact platform support immediately.'});
 return {message:'Password changed. Sign in again.'};
}
