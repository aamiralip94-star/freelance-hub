import { Router } from 'express';
import { uploadMiddleware, uploadFile } from '../services/upload.service.js';
import { asyncHandler, ApiError } from '../utils/apiError.js';
import { requireAuth } from '../middlewares/auth.js';

const router = Router();

router.post(
  '/upload',
  requireAuth,
  uploadMiddleware.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new ApiError('No file uploaded', 400);
    const result = await uploadFile(req.file,req.user.id);
    res.json(result);
  })
);

export default router;
