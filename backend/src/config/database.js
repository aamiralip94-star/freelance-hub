import mongoose from 'mongoose';
import config from '../config/index.js';

export const connectDatabase = async () => {
  mongoose.set('strictQuery', true);

  try {
    if(process.env.USE_MEMORY_DB==='true')throw new Error('Use isolated replica set');
    await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 3000 });
    const topology=await mongoose.connection.db.admin().command({hello:1});
    if(!topology.setName&&topology.msg!=='isdbgrid')throw new Error('MongoDB replica set or Atlas is required for financial transactions');
    const host = config.mongodbUri.includes('@')
      ? config.mongodbUri.split('@').pop()?.split('/')[0]
      : 'local';
    console.log('MongoDB connected:', host);
    return;
  } catch (err) {
    if (config.env !== 'development') throw err;
    console.warn('Local MongoDB unavailable, starting in-memory database for development...');
    await mongoose.disconnect();
    const { MongoMemoryReplSet } = await import('mongodb-memory-server');
    const memoryServer = await MongoMemoryReplSet.create({replSet:{count:1}});
    const uri = memoryServer.getUri();
    await mongoose.connect(uri);
    console.log('In-memory MongoDB ready (data resets on restart). Install MongoDB for persistent storage.');
  }
};

export default connectDatabase;
