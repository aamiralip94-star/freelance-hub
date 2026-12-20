import http from 'http';
import app from './app.js';
import config from './config/index.js';
import connectDatabase from './config/database.js';
import initSocket from './socket/index.js';
import {entityModels,PaymentAttempt,Operation} from './models/index.js';
import {operationalModels} from './models/platform.js';
import {aiOsModels} from './models/ai-os.js';
import {startPlatformWorkers} from './services/risk.service.js';
import {startBackupWorker} from './services/backup.service.js';
import {ensureCatalog} from './services/catalog.service.js';
import autoSeedIfEmpty from './seed/autoSeed.js';

const start = async () => {
  if(process.env.SEED_DEMO_DATA==='true'&&(config.stripe.secretKey?.includes('_live_')||process.env.PAYPAL_ENV==='live'||process.env.MARKETING_PROVIDER_ENABLED==='true'))throw new Error('Refusing to run seeded demo balances with live payment or advertising configuration');
  await connectDatabase();
  for(const model of [...Object.values(entityModels),...Object.values(operationalModels),...Object.values(aiOsModels),PaymentAttempt,Operation])await model.createIndexes();
  if (config.env === 'development' && process.env.SEED_DEMO_DATA === 'true') {
    await autoSeedIfEmpty();
  }
  await ensureCatalog();
  const server = http.createServer(app);
  initSocket(server);
  startPlatformWorkers();startBackupWorker();

  server.listen(config.port, process.env.HOST || '0.0.0.0', () => {
    console.log(`${config.appName} API running on http://0.0.0.0:${config.port}`);
  });
};

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
