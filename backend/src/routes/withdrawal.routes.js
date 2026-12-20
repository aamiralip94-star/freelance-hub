import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { requestWithdrawal, approveWithdrawal, rejectWithdrawal, reconcileWithdrawal } from '../services/withdrawal.service.js';
import { asyncHandler, ApiError } from '../utils/apiError.js';
import { requireAuth, requireAdmin, requirePermission } from '../middlewares/auth.js';

import {onboardStripeSeller} from '../services/payout-onboarding.service.js';
const router = Router();
router.post('/connect/onboard',requireAuth,asyncHandler(async(req,res)=>res.json(await onboardStripeSeller(req.user.id))));
const validate = (req, _res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return next(new ApiError(errors.array()[0].msg, 400));
  next();
};

router.post(
  '/request',
  requireAuth,
  [
    body('amount').isFloat({ min: 1 }),
    body('method').notEmpty(),
    body('account_details').notEmpty().trim(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const withdrawal = await requestWithdrawal(req.user.id, { ...req.body, requestKey: req.get('Idempotency-Key') });
    res.status(201).json(withdrawal);
  })
);

router.patch(
  '/:id/approve',
  requireAuth,
  requireAdmin,
  requirePermission('finance'),
  asyncHandler(async (req, res) => {
    const withdrawal = await approveWithdrawal(req.params.id, req.user.id);
    res.json(withdrawal);
  })
);

router.patch(
  '/:id/reject',
  requireAuth,
  requireAdmin,
  requirePermission('finance'),
  asyncHandler(async (req, res) => {
    const withdrawal = await rejectWithdrawal(req.params.id, req.body.reason);
    res.json(withdrawal);
  })
);

router.post('/:id/reconcile', requireAuth, requireAdmin, requirePermission('finance'), asyncHandler(async(req,res)=>res.json(await reconcileWithdrawal(req.params.id,req.user.id,req.body))));
export default router;
