import dotenv from 'dotenv';
import mongoose from 'mongoose';
import config from '../config/index.js';
import { seedDatabase } from './seedData.js';

dotenv.config();

const connectWithFallback = async () => {
  try {
    await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 3000 });
    return;
  } catch {
    if (config.env !== 'development') throw new Error('MongoDB connection failed');
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const memoryServer = await MongoMemoryServer.create();
    await mongoose.connect(memoryServer.getUri());
    console.log('Using in-memory MongoDB for seeding');
  }
};

const run = async () => {
  await connectWithFallback();
  console.log('Connected to MongoDB');
  await seedDatabase();
  console.log('\nDemo accounts:');
  console.log('  Admin:  admin@freelancehub.com  / LocalOwnerDemo!2026');
  console.log('  Seller: seller@freelancehub.com / LocalSellerDemo!2026');
  console.log('  Buyer:  buyer@freelancehub.com  / LocalBuyerDemo!2026\n');
  await mongoose.disconnect();
};

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
