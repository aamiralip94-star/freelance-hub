import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import {
  getStripeConfig,
  createWalletDepositIntent,
  confirmWalletDeposit,
  createOrderPaymentIntent,
  confirmStripeOrder,
  handleStripeWebhook,
} from '../services/payment.service.js';
import { asyncHandler, ApiError } from '../utils/apiError.js';
import { requireAuth } from '../middlewares/auth.js';

import {getPayPalConfig,createPayPalOrder,confirmPayPalOrder,paypalWebhook} from '../services/paypal-checkout.service.js';
const router = Router();
router.get('/paypal/config',asyncHandler(async(req,res)=>res.json(getPayPalConfig())));
router.post('/paypal/order',requireAuth,asyncHandler(async(req,res)=>res.json(await createPayPalOrder(req.user.id,{...req.body,requestKey:req.get('Idempotency-Key')}))));
router.post('/paypal/capture',requireAuth,asyncHandler(async(req,res)=>res.status(201).json(await confirmPayPalOrder(req.user.id,req.body.paypalOrderId))));
router.post('/paypal/webhook',asyncHandler(async(req,res)=>res.json(await paypalWebhook(req.headers,req.body))));

const validate = (req, _res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return next(new ApiError(errors.array()[0].msg, 400));
  next();
};

router.get(
  '/stripe/config',
  asyncHandler(async (_req, res) => {
    const cfg = await getStripeConfig();
    res.json(cfg);
  })
);

router.post(
  '/stripe/deposit-intent',
  requireAuth,
  [body('amount').isFloat({ min: 1, max: 10000 })],
  validate,
  asyncHandler(async (req, res) => {
    const result = await createWalletDepositIntent(req.user.id, req.body.amount, req.get('Idempotency-Key'));
    res.json(result);
  })
);

router.post(
  '/stripe/deposit-confirm',
  requireAuth,
  [body('paymentIntentId').notEmpty()],
  validate,
  asyncHandler(async (req, res) => {
    const wallet = await confirmWalletDeposit(req.user.id, req.body.paymentIntentId);
    res.json(wallet);
  })
);

router.post(
  '/stripe/order-intent',
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await createOrderPaymentIntent(req.user.id, { ...req.body, requestKey: req.get('Idempotency-Key') });
    res.json(result);
  })
);

router.post(
  '/stripe/order-confirm',
  requireAuth,
  asyncHandler(async (req, res) => {
    const order = await confirmStripeOrder(req.user.id, req.body);
    res.status(201).json(order);
  })
);

export const stripeWebhookHandler = asyncHandler(async (req, res) => {
  const signature = req.headers['stripe-signature'];
  const result = await handleStripeWebhook(req.body, signature);
  res.json(result);
});

export default router;
