import { Router } from 'express';
import { Gig, Category, User } from '../models/index.js';
import { formatDocs } from '../utils/apiError.js';
import { asyncHandler } from '../utils/apiError.js';

const router = Router();

router.get(
  '/gigs',
  asyncHandler(async (req, res) => {
    const {
      q, category, minPrice, maxPrice, sort = '-created_date',
      page = 1, limit = 20, sellerLevel, minRating,
    } = req.query;

    const filter = { status: { $in: ['published', 'featured'] } };
    if (category) filter.category_id = category;
    const safeQ=typeof q==='string'?q.slice(0,150).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'):'';
    if (safeQ) {
      filter.$or = [
        { title: { $regex: safeQ, $options: 'i' } },
        { description: { $regex: safeQ, $options: 'i' } },
        { tags: { $regex: safeQ, $options: 'i' } },
      ];
    }
    if (minRating) filter.rating_average = { $gte: parseFloat(minRating) };

    const sortMap = {
      newest: { createdAt: -1 },
      rating: { rating_average: -1 },
      price_low: { 'packages.basic.price': 1 },
      price_high: { 'packages.basic.price': -1 },
    };
    const sortField = sortMap[sort] || { createdAt: -1 };

    const pageNum=Math.max(1,Math.min(1000,parseInt(page,10)||1)),pageSize=Math.max(1,Math.min(100,parseInt(limit,10)||20));
    const skip = (pageNum - 1) * pageSize;
    let gigs = await Gig.find(filter).sort({visibility_rank:-1,...sortField}).skip(skip).limit(pageSize);

    if (minPrice || maxPrice) {
      gigs = gigs.filter((g) => {
        const price = g.packages?.basic?.price || 0;
        if (minPrice && price < parseFloat(minPrice)) return false;
        if (maxPrice && price > parseFloat(maxPrice)) return false;
        return true;
      });
    }

    const total = await Gig.countDocuments(filter);
    res.json({ gigs: formatDocs(gigs), total, page: pageNum, limit: pageSize });
  })
);

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const categories = await Category.find({ is_active: true }).sort({ order: 1 });
    res.json(formatDocs(categories));
  })
);

router.get(
  '/suggest',
  asyncHandler(async (req, res) => {
    const q = req.query.q || '';
    if (typeof q!=='string'||q.length < 2) return res.json([]);
    const safeQ=q.slice(0,150).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const gigs = await Gig.find({
      status: { $in: ['published', 'featured'] },
      title: { $regex: safeQ, $options: 'i' },
    }).limit(8).select('title slug id');
    res.json(formatDocs(gigs));
  })
);

router.get(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id).select('-password -refreshTokens -emailOtp -passwordResetToken');
    if (!user) return res.status(404).json({ message: 'Not found' });
    res.json({
      id: user._id.toString(),
      full_name: user.full_name,
      avatar_url: user.avatar_url,
      is_seller: user.is_seller,
      country: user.country,
    });
  })
);

export default router;
