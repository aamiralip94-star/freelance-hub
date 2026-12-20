import dotenv from 'dotenv';
dotenv.config();

const env = process.env.NODE_ENV || 'development';

if (env === 'production') {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length<32 || process.env.JWT_SECRET.includes('dev-secret')) {
    throw new Error('JWT_SECRET must be set to a strong random value in production');
  }
  if(!process.env.JWT_REFRESH_SECRET||process.env.JWT_REFRESH_SECRET.length<32||process.env.JWT_REFRESH_SECRET===process.env.JWT_SECRET)throw new Error('Set a separate strong JWT_REFRESH_SECRET');
  if(process.env.STRIPE_SECRET_KEY&&!process.env.STRIPE_WEBHOOK_SECRET)throw new Error('STRIPE_WEBHOOK_SECRET is required for reliable payment processing');
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be set in production');
  }
}

export default {
  env,
  port: parseInt(process.env.PORT || '3000', 10),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/freelancehub',
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  },
  appId: process.env.APP_ID || 'freelancehub',
  appName: process.env.APP_NAME || 'FreelanceHub',
  smtp: {
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.EMAIL_FROM || 'FreelanceHub <noreply@freelancehub.com>',
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackUrl: process.env.GOOGLE_CALLBACK_URL,
  },
  github: {
    clientId: process.env.GITHUB_CLIENT_ID,
    clientSecret: process.env.GITHUB_CLIENT_SECRET,
    callbackUrl: process.env.GITHUB_CALLBACK_URL,
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  },
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY,
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  },
  commissionRate: parseFloat(process.env.COMMISSION_RATE || '0.05'),
  serviceFeeRate: parseFloat(process.env.SERVICE_FEE_RATE || '0.05'),
  minWithdrawal: parseFloat(process.env.MIN_WITHDRAWAL || '10'),
};
