import {Router} from 'express';
import {randomBytes,createHash} from 'node:crypto';
import {OAuth2Client} from 'google-auth-library';
import config from '../config/index.js';
import {ApiError,asyncHandler} from '../utils/apiError.js';
import {findOrCreateOAuthUser} from '../services/auth.service.js';
const router=Router();
const options={httpOnly:true,secure:config.env==='production',sameSite:'lax',maxAge:600000,path:'/api/auth/google'};
const configured=()=>!!(config.google.clientId&&config.google.clientSecret&&config.google.callbackUrl);
const client=()=>new OAuth2Client(config.google.clientId,config.google.clientSecret,config.google.callbackUrl);
router.get('/providers',(_req,res)=>res.json({google:configured()}));
router.get('/google',asyncHandler(async(_req,res)=>{
 if(!configured())throw new ApiError('Google login is not configured by the platform owner',503);
 const state=randomBytes(32).toString('base64url'),verifier=randomBytes(48).toString('base64url'),nonce=randomBytes(32).toString('base64url');
 res.cookie('google_state',state,options);res.cookie('google_verifier',verifier,options);res.cookie('google_nonce',nonce,options);
 res.redirect(client().generateAuthUrl({scope:['openid','email','profile'],state,nonce,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'}));
}));
router.get('/google/callback',asyncHandler(async(req,res)=>{
 const {state,code}=req.query;
 if(!configured())throw new ApiError('Google login is not configured',503);
 if(typeof state!=='string'||state!==req.cookies.google_state||!req.cookies.google_verifier||!req.cookies.google_nonce)throw new ApiError('Google login state mismatch; start again',400);
 const verifier=req.cookies.google_verifier,nonce=req.cookies.google_nonce;
 for(const name of ['google_state','google_verifier','google_nonce'])res.clearCookie(name,{path:options.path,httpOnly:true,secure:options.secure,sameSite:options.sameSite});
 if(typeof code!=='string'||code.length>4096)throw new ApiError('Google login was cancelled or invalid',400);
 let payload;
 try{
  const oauth=client();const {tokens}=await oauth.getToken({code,codeVerifier:verifier});
  if(!tokens.id_token)throw Error('Missing identity token');
  const ticket=await oauth.verifyIdToken({idToken:tokens.id_token,audience:config.google.clientId});payload=ticket.getPayload();
 }catch{throw new ApiError('Google could not verify this login; start again',401);}
 if(payload?.nonce!==nonce||payload.email_verified!==true||!payload.email||!payload.sub)throw new ApiError('A verified Google email is required',403);
 const result=await findOrCreateOAuthUser({id:payload.sub,email:payload.email,name:payload.name,picture:payload.picture},'google');
 res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cache-Control','no-store');
 res.redirect(config.clientUrl+'/#access_token='+encodeURIComponent(result.access_token));
}));
export default router;
