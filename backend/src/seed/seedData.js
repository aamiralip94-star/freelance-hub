import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {
  User,
  SellerProfile,
  Category,
  Gig,
  Wallet,
  PlatformSettings,
  Review,
} from '../models/index.js';

export const seedDatabase = async () => {
  if(process.env.NODE_ENV==='production'||process.env.SEED_DEMO_DATA!=='true')throw new Error('Demo seeding is disabled. Use only an empty local demo database.');
  if(await User.exists({})||await Gig.exists({})||await Wallet.exists({}))throw new Error('Refusing to replace existing data');
  const adminPassword = await bcrypt.hash('LocalOwnerDemo!2026', 12);
  const sellerPassword = await bcrypt.hash('LocalSellerDemo!2026', 12);
  const buyerPassword = await bcrypt.hash('LocalBuyerDemo!2026', 12);

  const admin = await User.create({
    email: 'admin@freelancehub.com',
    password: adminPassword,
    full_name: 'Platform Admin',
    role: 'admin',
    is_owner:true,
    identity_status:'verified',
    emailVerified: true,
    is_verified: true,
  });

  const seller = await User.create({
    email: 'seller@freelancehub.com',
    password: sellerPassword,
    full_name: 'Alex Designer',
    role: 'seller',
    identity_status:'verified',
    is_seller: true,
    emailVerified: true,
    is_verified: true,
    country: 'United States',
  });

  const buyer = await User.create({
    email: 'buyer@freelancehub.com',
    password: buyerPassword,
    full_name: 'Jane Buyer',
    role: 'buyer',
    identity_status:'verified',
    emailVerified: true,
    is_verified: true,
    country: 'United Kingdom',
  });

  const sellerProfile = await SellerProfile.create({
    user_id: seller._id.toString(),
    display_name: 'Alex Designer',
    tagline: 'Professional designer with 5+ years experience',
    bio: 'I create stunning designs for brands worldwide. Specializing in logos, branding, and UI/UX design.',
    skills: ['Logo Design', 'Branding', 'UI/UX', 'Illustration'],
    languages: ['English', 'Spanish'],
    country: 'United States',
    city: 'New York',
    level: 'level_2',
    status: 'approved',
    is_verified: true,
    rating_average: 4.9,
    total_reviews: 127,
    total_orders: 340,
    completion_rate: 98,
    response_time_hours: 2,
  });

  seller.seller_profile_id = sellerProfile._id.toString();
  await seller.save();

  await Wallet.create([
    { user_id: admin._id.toString(), available_balance: 0 },
    { user_id: seller._id.toString(), available_balance: 2450, total_earned: 15000, escrow_balance: 500 },
    { user_id: buyer._id.toString(), available_balance: 500, total_spent: 1200 },
  ]);

  const categories = await Category.insertMany([
    { name: 'Graphics & Design', slug: 'graphics-design', icon: 'Palette', order: 1, is_active: true, gig_count: 3 },
    { name: 'Programming & Tech', slug: 'programming-tech', icon: 'Code', order: 2, is_active: true, gig_count: 2 },
    { name: 'Digital Marketing', slug: 'digital-marketing', icon: 'TrendingUp', order: 3, is_active: true, gig_count: 1 },
    { name: 'Writing & Translation', slug: 'writing-translation', icon: 'PenTool', order: 4, is_active: true, gig_count: 0 },
    { name: 'Video & Animation', slug: 'video-animation', icon: 'Video', order: 5, is_active: true, gig_count: 0 },
    { name: 'AI Services', slug: 'ai-services', icon: 'Sparkles', order: 6, is_active: true, gig_count: 0 },
  ]);

  const defaultPackage = (name, price, days) => ({
    name,
    description: `${name} package with professional delivery`,
    price,
    delivery_days: days,
    revisions: name === 'Basic' ? 1 : name === 'Standard' ? 2 : 3,
    features: ['High quality work', 'Fast communication', 'Source files included'],
  });

  const gigs = await Gig.insertMany([
    {
      seller_id: seller._id.toString(),
      seller_profile_id: sellerProfile._id.toString(),
      title: 'I will design a modern professional logo for your brand',
      slug: 'modern-professional-logo-design',
      description: 'Get a stunning, unique logo that represents your brand identity.',
      category_id: categories[0].slug,
      tags: ['logo', 'branding', 'design', 'identity'],
      status: 'published',
      images: [
        'https://images.unsplash.com/photo-1626785774573-4b799315345d?w=800',
        'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=800',
      ],
      packages: {
        basic: defaultPackage('Basic', 25, 3),
        standard: defaultPackage('Standard', 50, 5),
        premium: defaultPackage('Premium', 100, 7),
      },
      faq: [
        { question: 'What file formats do you provide?', answer: 'AI, EPS, PNG, JPG, PDF, and SVG formats.' },
      ],
      rating_average: 4.9,
      total_reviews: 89,
      total_orders: 210,
      is_featured: true,
    },
    {
      seller_id: seller._id.toString(),
      seller_profile_id: sellerProfile._id.toString(),
      title: 'I will create a complete brand identity package',
      slug: 'complete-brand-identity-package',
      description: 'Full brand identity including logo, color palette, typography, and brand guidelines.',
      category_id: categories[0].slug,
      tags: ['branding', 'identity', 'logo'],
      status: 'published',
      images: ['https://images.unsplash.com/photo-1558655146-d09347e92766?w=800'],
      packages: {
        basic: defaultPackage('Basic', 75, 5),
        standard: defaultPackage('Standard', 150, 7),
        premium: defaultPackage('Premium', 300, 14),
      },
      rating_average: 4.8,
      total_reviews: 45,
      total_orders: 98,
    },
    {
      seller_id: seller._id.toString(),
      seller_profile_id: sellerProfile._id.toString(),
      title: 'I will build a responsive React website',
      slug: 'responsive-react-website',
      description: 'Modern, responsive website built with React and Tailwind CSS.',
      category_id: categories[1].slug,
      tags: ['react', 'website', 'frontend'],
      status: 'published',
      images: ['https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800'],
      packages: {
        basic: defaultPackage('Basic', 200, 7),
        standard: defaultPackage('Standard', 400, 14),
        premium: defaultPackage('Premium', 800, 21),
      },
      rating_average: 5.0,
      total_reviews: 32,
      total_orders: 67,
      is_featured: true,
    },
    {
      seller_id: seller._id.toString(),
      seller_profile_id: sellerProfile._id.toString(),
      title: 'I will develop a REST API with Node.js and MongoDB',
      slug: 'nodejs-mongodb-rest-api',
      description: 'Production-ready REST API with authentication and validation.',
      category_id: categories[1].slug,
      tags: ['nodejs', 'mongodb', 'api'],
      status: 'published',
      images: ['https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=800'],
      packages: {
        basic: defaultPackage('Basic', 150, 5),
        standard: defaultPackage('Standard', 350, 10),
        premium: defaultPackage('Premium', 700, 15),
      },
      rating_average: 4.7,
      total_reviews: 18,
      total_orders: 42,
    },
    {
      seller_id: seller._id.toString(),
      seller_profile_id: sellerProfile._id.toString(),
      title: 'I will manage your social media marketing campaign',
      slug: 'social-media-marketing',
      description: 'Complete social media management and growth strategy.',
      category_id: categories[2].slug,
      tags: ['social media', 'marketing'],
      status: 'published',
      images: ['https://images.unsplash.com/photo-1611162617213-7d7a39e9b1d7?w=800'],
      packages: {
        basic: defaultPackage('Basic', 100, 7),
        standard: defaultPackage('Standard', 250, 14),
        premium: defaultPackage('Premium', 500, 30),
      },
      rating_average: 4.6,
      total_reviews: 24,
      total_orders: 55,
    },
  ]);

  await PlatformSettings.insertMany([
    { key: 'platform_name', value: 'FreelanceHub', category: 'general' },
    { key: 'support_email', value: 'support@freelancehub.com', category: 'general' },
    { key: 'commission_rate', value: '0.05', category: 'commission' },
    { key: 'service_fee_rate', value: '0.05', category: 'commission' },
    { key: 'min_withdrawal', value: '10', category: 'commission' },
    { key: 'maintenance_mode', value: 'false', category: 'general' },
    { key: 'stripe_active', value: (process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PUBLISHABLE_KEY) ? 'true' : 'false', category: 'payment' },
    { key: 'stripe_publishable_key', value: process.env.STRIPE_PUBLISHABLE_KEY || '', category: 'payment' },
    { key: 'withdrawal_fee_rate', value: '0.02', category: 'commission' },
    { key: 'paypal_active', value: (process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET) ? 'true' : 'false', category: 'payment' },
  ]);

  await Review.insertMany([
    {
      order_id: 'seed-order-1',
      gig_id: gigs[0]._id.toString(),
      reviewer_id: buyer._id.toString(),
      seller_id: seller._id.toString(),
      rating: 5,
      comment: 'Amazing work! The logo exceeded my expectations.',
      status: 'active',
    },
  ]);

  console.log('Database seeded with demo accounts and gigs');
  return { admin, seller, buyer, gigs, categories };
};

export default seedDatabase;
