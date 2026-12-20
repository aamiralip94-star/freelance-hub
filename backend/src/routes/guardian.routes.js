import { Router } from 'express';
import { runPlatformGuardian, getGuardianHistory } from '../services/guardian.service.js';
import { asyncHandler } from '../utils/apiError.js';
import { requireAuth, requireAdmin, requirePermission } from '../middlewares/auth.js';

const router = Router();

router.use(requireAuth, requireAdmin, requirePermission('security'));

router.post(
  '/scan',
  asyncHandler(async (req, res) => {
    const result = await runPlatformGuardian({ autoFix: !!req.body.autoFix });
    res.json(result);
  })
);

router.get(
  '/history',
  asyncHandler(async (_req, res) => {
    const history = await getGuardianHistory();
    res.json(history);
  })
);

router.get(
  '/status',
  asyncHandler(async (_req, res) => {
    const result = await runPlatformGuardian({ autoFix: false });
    res.json({
      healthy: result.summary.healthy,
      summary: result.summary,
      topIssues: result.checks.filter((c) => c.severity !== 'ok').slice(0, 5),
    });
  })
);

export default router;
