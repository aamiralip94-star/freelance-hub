import {changePassword} from '../services/auth.service.js';
import googleRoutes from './google-auth.routes.js';
import { Router } from 'express';
import {randomBytes} from 'node:crypto';
import { body, validationResult } from 'express-validator';
import {
  registerUser,
  verifyOtp,
  resendOtp,
  loginUser,
  getMe,
  updateMe,
  resetPasswordRequest,
  resetPassword,
  refreshAccessToken,
  findOrCreateOAuthUser,
} from '../services/auth.service.js';
import { asyncHandler, ApiError } from '../utils/apiError.js';
import { requireAuth } from '../middlewares/auth.js';
import config from '../config/index.js';

const router = Router();
router.use(googleRoutes);
router.post('/change-password',requireAuth,asyncHandler(async(req,res)=>res.json(await changePassword(req.user.id,req.body))));

const validate = (req, _res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new ApiError(errors.array()[0].msg, 400));
  }
  next();
};

router.post(
  '/register',
  [body('email').isEmail(), body('password').isLength({ min: 12, max: 72 })],
  validate,
  asyncHandler(async (req, res) => {
    const result = await registerUser(req.body);
    res.status(201).json(result);
  })
);

router.post(
  '/verify-otp',
  [body('email').isEmail(), body('otpCode').isString().isLength({min:6,max:6})], validate,
  asyncHandler(async (req, res) => {
    const { email, otpCode } = req.body;
    const result = await verifyOtp({ email, otpCode });
    res.json(result);
  })
);

router.post(
  '/resend-otp',
  [body('email').isEmail()], validate,
  asyncHandler(async (req, res) => {
    const email = typeof req.body === 'string' ? req.body : req.body.email;
    const result = await resendOtp(email);
    res.json(result);
  })
);

router.post(
  '/login',
  [body('email').isEmail(), body('password').isString().isLength({min:1,max:72})],
  validate,
  asyncHandler(async (req, res) => {
    const { email, password } = Array.isArray(req.body)
      ? { email: req.body[0], password: req.body[1] }
      : req.body.email && !req.body.password && req.headers['content-type']?.includes('text')
        ? req.body
        : req.body;
    const loginEmail = email || req.body[0];
    const loginPassword = password || req.body[1];
    const result = await loginUser(loginEmail, loginPassword, req);
    res.json(result);
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await getMe(req.user.id);
    res.json(user);
  })
);

router.patch(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await updateMe(req.user.id, req.body);
    res.json(user);
  })
);

router.post(
  '/reset-password-request',
  [body('email').isEmail()], validate,
  asyncHandler(async (req, res) => {
    const email = req.body.email || req.body;
    const result = await resetPasswordRequest(email);
    res.json(result);
  })
);

router.post(
  '/reset-password',
  [body('resetToken').isString().isLength({min:32,max:128}),body('newPassword').isString().isLength({min:12,max:72})],validate,
  asyncHandler(async (req, res) => {
    const { resetToken, newPassword } = req.body;
    const result = await resetPassword({ resetToken, newPassword });
    res.json(result);
  })
);

router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const { refresh_token } = req.body;
    const result = await refreshAccessToken(refresh_token);
    res.json(result);
  })
);

router.get(
  '/github',
  asyncHandler(async (req, res) => {
    if (!config.github.clientId) {
      throw new ApiError('GitHub OAuth not configured', 501);
    }
    const state=randomBytes(32).toString('hex');
    res.cookie('oauth_state',state,{httpOnly:true,secure:config.env==='production',sameSite:'lax',maxAge:10*60*1000,path:'/api/auth/github'});
    const params = new URLSearchParams({
      client_id: config.github.clientId,
      redirect_uri: config.github.callbackUrl,
      scope: 'user:email',
      state,
    });
    res.redirect(`https://github.com/login/oauth/authorize?${params}`);
  })
);

router.get(
  '/github/callback',
  asyncHandler(async (req, res) => {
    const { code, state } = req.query;
    if(typeof state!=='string'||!req.cookies.oauth_state||req.cookies.oauth_state!==state)throw new ApiError('OAuth state mismatch',400);
    res.clearCookie('oauth_state',{path:'/api/auth/github'});
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: config.github.clientId,
        client_secret: config.github.clientSecret,
        code,
        redirect_uri: config.github.callbackUrl,
      }),
    });
    const tokens = await tokenRes.json();
    const profileRes = await fetch('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const profile = await profileRes.json();
    if(!tokenRes.ok||!tokens.access_token||!profileRes.ok||!profile.id)throw new ApiError('GitHub login failed',401);
    let email;
    {
      const emailsRes = await fetch('https://api.github.com/user/emails', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      const emails = await emailsRes.json();
      if(!emailsRes.ok||!Array.isArray(emails))throw new ApiError('GitHub email verification failed',401);
      email = emails.find((e) => e.primary&&e.verified)?.email || emails.find(e=>e.verified)?.email;
      if(!email)throw new ApiError('A verified GitHub email is required',403);
    }
    const result = await findOrCreateOAuthUser(
      { id: String(profile.id), email, name: profile.name || profile.login, picture: profile.avatar_url },
      'github'
    );
    res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cache-Control','no-store');
    res.redirect(config.clientUrl+'/#access_token='+encodeURIComponent(result.access_token));
  })
);

export default router;
