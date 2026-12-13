import { createServer } from 'node:http';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { prisma } from './db.js';
import { createLogger } from './logger.js';
import { PrismaAuthStore } from './repositories/authStore.js';
import { PrismaDomainStore } from './repositories/domainStore.js';
import { LocalFileStorage } from './services/files.js';
import { PgBossJobQueue } from './services/jobs.js';
import { createPushSender } from './services/notifications.js';
import { attachTrackingSocketServer, TrackingRealtimePublisher } from './services/realtime.js';
import { createSmsSender } from './services/sms.js';

const config = loadConfig();
const logger = createLogger(config.LOG_LEVEL);
const authStore = new PrismaAuthStore(prisma);
const domainStore = new PrismaDomainStore(prisma, config.ENCRYPTION_KEY);
const smsSender = createSmsSender(config, logger);
const pushSender = createPushSender(config, logger);
const fileStorage = new LocalFileStorage(config.UPLOAD_DIR);
const realtimePublisher = new TrackingRealtimePublisher();

const jobQueue = new PgBossJobQueue({
  connectionString: config.DATABASE_URL,
  deps: {
    domainStore,
    pushSender,
    fileStorage,
    logger,
  },
});

const app = createApp({
  config,
  logger,
  authStore,
  domainStore,
  smsSender,
  pushSender,
  fileStorage,
  jobQueue,
  realtime: realtimePublisher,
});

const httpServer = createServer(app);
const trackingSocket = attachTrackingSocketServer(httpServer, {
  jwtSecret: config.JWT_SECRET,
  authStore,
  domainStore,
  logger,
  corsOrigin: config.CORS_ORIGIN,
  publisher: realtimePublisher,
});

async function start() {
  try {
    await jobQueue.start();
  } catch (err) {
    logger.warn({ err }, 'PgBossJobQueue failed to start on boot; continuing HTTP server');
  }

  httpServer.listen(config.API_PORT, () => {
    logger.info({ port: config.API_PORT, env: config.NODE_ENV }, 'Pariseva API listening');
  });
}

void start();

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down API');
  try {
    await jobQueue.stop();
  } catch (err) {
    logger.error({ err }, 'Error stopping PgBossJobQueue');
  }
  await trackingSocket.io.close();
  httpServer.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
