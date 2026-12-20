import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { processCheckout, completeOrder } from '../services/order.service.js';
import { asyncHandler, ApiError } from '../utils/apiError.js';
import { requireAuth, requireAdmin, requirePermission } from '../middlewares/auth.js';

const router = Router();
const validate = (req, _res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return next(new ApiError(errors.array()[0].msg, 400));
  next();
};

router.post(
  '/checkout',
  requireAuth,
  [body('gigId').notEmpty(), body('packageType').isIn(['basic', 'standard', 'premium']), body('paymentMethod').optional().equals('wallet')],
  validate,
  asyncHandler(async (req, res) => {
    const { gigId, packageType, paymentMethod = 'wallet' } = req.body;
    const order = await processCheckout(req.user.id, { gigId, packageType, paymentMethod, requestKey: req.get('Idempotency-Key') });
    res.status(201).json(order);
  })
);

router.post(
  '/:id/complete',
  requireAuth,
  asyncHandler(async (req, res) => {
    const order = await completeOrder(req.params.id, req.user.id);
    res.json(order);
  })
);

router.post(
  '/:id/cancel',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { cancelOrder } = await import('../services/order.service.js');
    const order = await cancelOrder(req.params.id, req.user.id, req.body.reason);
    res.json(order);
  })
);

router.post(
  '/:id/refund',
  requireAuth,
  requireAdmin,
  requirePermission('finance'),
  asyncHandler(async (req, res) => {
    const { refundOrder } = await import('../services/order.service.js');
    const order = await refundOrder(req.params.id, req.user.id, req.body.reason || 'Admin refund', req.body.destination || 'wallet');
    res.json(order);
  })
);

router.post(
  '/wallet/deposit',
  requireAuth,
  asyncHandler(async (_req, res) => {
    throw new ApiError('Use Stripe payment to add funds. Go to Wallet and pay with card.', 400);
  })
);

export default router;
