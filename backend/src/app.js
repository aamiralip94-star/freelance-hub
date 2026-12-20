import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import config from './config/index.js';
import {maintenanceGuard} from './middlewares/maintenance.js';
import {optionalAuth} from './middlewares/auth.js';
import platformRoutes from './routes/platform.routes.js';
import authRoutes from './routes/auth.routes.js';
import entityRoutes from './routes/entity.routes.js';
import publicRoutes from './routes/public.routes.js';
import uploadRoutes from './routes/upload.routes.js';
import aiRoutes from './routes/ai.routes.js';
import aiOsRoutes from './routes/ai-os.routes.js';
import orderRoutes from './routes/order.routes.js';
import paymentRoutes, { stripeWebhookHandler } from './routes/payment.routes.js';
import withdrawalRoutes from './routes/withdrawal.routes.js';
import searchRoutes from './routes/search.routes.js';
import messagesRoutes from './routes/messages.routes.js';
import guardianRoutes from './routes/guardian.routes.js';
import { errorHandler, notFound } from './middlewares/errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

const trustProxySetting =
  process.env.TRUST_PROXY === '0' || process.env.TRUST_PROXY === 'false'
    ? false
    : process.env.TRUST_PROXY && Number.isInteger(Number(process.env.TRUST_PROXY))
      ? Number(process.env.TRUST_PROXY)
      : 1;
app.set('trust proxy', trustProxySetting);
app.disable('x-powered-by');

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: config.env === 'production' ? {directives:{
      defaultSrc:["'self'"],scriptSrc:["'self'",'https://js.stripe.com','https://*.js.stripe.com','https://maps.googleapis.com'],
      frameSrc:['https://js.stripe.com','https://*.js.stripe.com','https://hooks.stripe.com','https://link.com','https://*.link.com'],
      connectSrc:["'self'",'https://api.stripe.com','https://maps.googleapis.com','https://link.com','https://*.link.com'],
      imgSrc:["'self'",'data:','https:'],mediaSrc:["'self'",'https:'],styleSrc:["'self'","'unsafe-inline'"],fontSrc:["'self'",'data:','https:'],objectSrc:["'none'"],frameAncestors:["'none'"],
    }} : false,
  })
);

const allowedOrigins = [
  config.clientUrl,
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
].filter(Boolean);

if (process.env.RAILWAY_PUBLIC_DOMAIN) {
  allowedOrigins.push(`https://${process.env.RAILWAY_PUBLIC_DOMAIN}`);
}

const isAllowedOrigin = (origin, req) => {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  if (req) {
    try {
      const originHost = new URL(origin).host;
      const reqHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
      if (reqHost && originHost === reqHost) return true;
    } catch {
      return false;
    }
  }
  return false;
};

app.use((req, res, next) => {
  cors({
    origin: (origin, cb) => {
      if (isAllowedOrigin(origin, req)) {
        return cb(null, true);
      }
      cb(new Error('Origin not allowed'));
    },
    credentials: true,
  })(req, res, next);
});
app.use(compression());
app.use(morgan(config.env === 'development' ? 'dev' : 'combined'));
app.use(cookieParser());

app.post('/api/payments/stripe/webhook', express.raw({ type: 'application/json' }), stripeWebhookHandler);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', (_req,res,next)=>{res.set('Content-Security-Policy',"default-src 'none'; sandbox");res.set('X-Content-Type-Options','nosniff');next();}, express.static(path.join(__dirname, '../uploads')));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);
app.use('/api/', (req,res,next)=>{
  res.set('Cache-Control','no-store');
  if(!['GET','HEAD','OPTIONS'].includes(req.method)&&req.get('origin')&&!isAllowedOrigin(req.get('origin'), req))return res.status(403).json({message:'Origin not allowed'});
  next();
});
app.use('/api/platform/ai',optionalAuth,rateLimit({windowMs:60000,max:10,keyGenerator:req=>req.user?.id||req.ip,message:{message:'AI request limit reached; wait before retrying'}}));
app.use('/api/platform/reports',rateLimit({windowMs:15*60000,max:30}));
const sensitiveLimiter=rateLimit({windowMs:15*60*1000,max:20,standardHeaders:true,legacyHeaders:false});
app.use(['/api/auth/reset-password','/api/auth/reset-password-request','/api/auth/verify-otp','/api/auth/resend-otp','/api/auth/refresh','/api/auth/change-password','/api/auth/google'],sensitiveLimiter);
app.use(['/api/payments','/api/withdrawals'],optionalAuth,rateLimit({windowMs:60*1000,max:40,keyGenerator:req=>req.user?.id||req.ip,message:{message:'Too many payment requests; wait before retrying'}}));
app.use('/api/platform/identity',optionalAuth,rateLimit({windowMs:3600000,max:20,keyGenerator:req=>req.user?.id||req.ip,message:{message:'Identity request limit reached; try later'}}));
app.post('/api/integrations/upload',optionalAuth,rateLimit({windowMs:3600000,max:20,keyGenerator:req=>req.user?.id||req.ip,message:{message:'Upload request limit reached; try later'}}));
const messageLimiter=rateLimit({windowMs:60000,max:30});
app.post('/api/entities/Message',messageLimiter);

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30 });
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', app: config.appName, timestamp: new Date().toISOString() });
});

app.use('/api',optionalAuth,maintenanceGuard);
app.use('/api/apps/public', publicRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/entities', entityRoutes);
app.use('/api/integrations', uploadRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/ai-os', aiOsRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/withdrawals', withdrawalRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/messages', messagesRoutes);
app.use('/api/guardian', guardianRoutes);
app.use('/api/platform',platformRoutes);

const frontendDist = path.join(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.use(notFound);
app.use(errorHandler);

export default app;
