import { Router } from 'express';
import config from '../config/index.js';
import {SellerProfile,Order,Review,Category,User} from '../models/index.js';
import { asyncHandler } from '../utils/apiError.js';

const router = Router();
router.get('/statistics',asyncHandler(async(_req,res)=>{
 const activeIds=await User.find({is_suspended:false}).distinct('_id');
 const activeFreelancers=await SellerProfile.countDocuments({status:'approved',user_id:{$in:activeIds.map(String)}});
 res.json({demo_mode:process.env.SEED_DEMO_DATA==='true',activeFreelancers,completedOrders:await Order.countDocuments({status:'completed'}),fiveStarReviews:await Review.countDocuments({status:'active',is_public:true,rating:5}),categories:await Category.countDocuments({is_active:true})});
}));

router.get(
  '/prod/public-settings/by-id/:appId',
  asyncHandler(async (_req, res) => {
    res.json({
      id: config.appId,
      name: config.appName,
      public_settings: {
        auth_required: false,
        maintenance_mode: false,
        platform_name: config.appName,
      },
    });
  })
);

export default router;
