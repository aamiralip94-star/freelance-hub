import nodemailer from 'nodemailer';
import config from '../config/index.js';
import { ApiError } from '../utils/apiError.js';

let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;
  if(process.env.GMAIL_CLIENT_ID&&process.env.GMAIL_CLIENT_SECRET&&process.env.GMAIL_REFRESH_TOKEN&&config.smtp.user){
    transporter=nodemailer.createTransport({service:'gmail',auth:{type:'OAuth2',user:config.smtp.user,clientId:process.env.GMAIL_CLIENT_ID,clientSecret:process.env.GMAIL_CLIENT_SECRET,refreshToken:process.env.GMAIL_REFRESH_TOKEN}});
  } else if (config.smtp.host && config.smtp.user && config.smtp.pass) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
  } else {
    throw new ApiError('Email service is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS.', 503);
  }
  return transporter;
};

export const sendEmail = async ({ to, subject, html, text }) => {
  const transport = getTransporter();
  const info = await transport.sendMail({
    from: config.smtp.from,
    to,
    subject,
    html,
    text: text || html?.replace(/<[^>]+>/g, ''),
  });
  return info;
};

export const sendVerificationEmail = async (email, otp) =>
  sendEmail({
    to: email,
    subject: `${config.appName} - Verify your email`,
    html: `<h2>Verify your email</h2><p>Your verification code is: <strong style="font-size:24px;letter-spacing:4px">${otp}</strong></p><p>This code expires in 15 minutes.</p>`,
    text: `Your verification code is: ${otp}. This code expires in 15 minutes.`,
  });

export const sendPasswordResetEmail = async (email, resetCode, resetUrl) =>
  sendEmail({
    to: email,
    subject: `${config.appName} - Reset your password`,
    html: `<h2>Reset your password</h2>
<p>Your password reset code is: <strong style="font-size:24px;letter-spacing:4px">${resetCode}</strong></p>
<p>Or click this link: <a href="${resetUrl}">${resetUrl}</a></p>
<p>This code expires in 1 hour. If you did not request this, ignore this email.</p>`,
    text: `Your password reset code is: ${resetCode}. Or open: ${resetUrl}. Expires in 1 hour.`,
  });

export const sendOrderUpdateEmail = async (email, title, message) =>
  sendEmail({
    to: email,
    subject: `${config.appName} - ${title}`,
    html: `<h2>${title}</h2><p>${message}</p>`,
  });

export const emailConfigured=()=>!!((config.smtp.host&&config.smtp.user&&config.smtp.pass)||(process.env.GMAIL_CLIENT_ID&&process.env.GMAIL_CLIENT_SECRET&&process.env.GMAIL_REFRESH_TOKEN&&config.smtp.user));
