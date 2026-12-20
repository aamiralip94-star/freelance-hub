import jwt from 'jsonwebtoken';
import { randomInt } from 'node:crypto';
import config from '../config/index.js';

export const signAccessToken = (payload) =>
  jwt.sign(payload, config.jwt.secret, { expiresIn: config.jwt.expiresIn });

export const signRefreshToken = (payload) =>
  jwt.sign(payload, config.jwt.refreshSecret, { expiresIn: config.jwt.refreshExpiresIn });

export const verifyAccessToken = (token) => jwt.verify(token, config.jwt.secret);

export const verifyRefreshToken = (token) => jwt.verify(token, config.jwt.refreshSecret);

export const generateOtp = () => randomInt(100000,1000000).toString();

export const generateResetToken = () =>
  jwt.sign({ type: 'reset' }, config.jwt.secret, { expiresIn: '1h' });
