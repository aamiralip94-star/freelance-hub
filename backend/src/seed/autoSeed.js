import { User } from '../models/index.js';
import { seedDatabase } from './seedData.js';

export const autoSeedIfEmpty = async () => {
  const count = await User.countDocuments();
  if (count > 0) return;
  console.log('Empty database — seeding demo data...');
  await seedDatabase();
};

export default autoSeedIfEmpty;
