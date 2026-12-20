import { Router } from 'express';
import {
  generateGigTitle,
  generateGigDescription,
  generateSeoKeywords,
  generateFaq,
  detectCategory,
  detectSpam,
  suggestMessage,
  moderateReview,
  supportReplySuggestion,
  buyerRequestSuggestions,
} from '../services/ai.service.js';
import { asyncHandler } from '../utils/apiError.js';
import { requireAuth } from '../middlewares/auth.js';

const router = Router();

router.use(requireAuth);

router.post(
  '/gig/title',
  asyncHandler(async (req, res) => {
    res.json({ title: generateGigTitle(req.body.topic) });
  })
);

router.post(
  '/gig/description',
  asyncHandler(async (req, res) => {
    res.json({ description: generateGigDescription(req.body.title, req.body.skills) });
  })
);

router.post(
  '/gig/seo',
  asyncHandler(async (req, res) => {
    res.json({ keywords: generateSeoKeywords(req.body.title, req.body.tags) });
  })
);

router.post(
  '/gig/faq',
  asyncHandler(async (req, res) => {
    res.json({ faq: generateFaq(req.body.title) });
  })
);

router.post(
  '/detect-category',
  asyncHandler(async (req, res) => {
    res.json({ category: detectCategory(req.body.text) });
  })
);

router.post(
  '/detect-spam',
  asyncHandler(async (req, res) => {
    res.json({ isSpam: detectSpam(req.body.text) });
  })
);

router.post(
  '/message-suggest',
  asyncHandler(async (req, res) => {
    res.json({ suggestion: suggestMessage(req.body.context) });
  })
);

router.post(
  '/moderate-review',
  asyncHandler(async (req, res) => {
    res.json(moderateReview(req.body.comment));
  })
);

router.post(
  '/support-reply',
  asyncHandler(async (req, res) => {
    res.json({ suggestion: supportReplySuggestion(req.body.subject) });
  })
);

router.post(
  '/buyer-request',
  asyncHandler(async (req, res) => {
    res.json({ suggestion: buyerRequestSuggestions(req.body.category) });
  })
);

export default router;
