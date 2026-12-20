import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { randomUUID } from 'node:crypto';
import { pinoHttp } from 'pino-http';
import { AppConfig, loadConfig } from './config.js';
import { checkDatabaseConnection, prisma } from './db.js';
import { AppLogger, createLogger } from './logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { PrismaAuthStore, type AuthStore } from './repositories/authStore.js';
import { PrismaDomainStore, type DomainStore } from './repositories/domainStore.js';
import { createAddressesRouter } from './routes/v1/addresses.js';
import { createAdminRouter } from './routes/v1/admin.js';
import { createAdminBookingsRouter } from './routes/v1/adminBookings.js';
import { createAdminCatalogRouter } from './routes/v1/adminCatalog.js';
import { createAdminProvidersRouter } from './routes/v1/adminProviders.js';
import { createAuthRouter } from './routes/v1/auth.js';
import { createBookingsRouter } from './routes/v1/bookings.js';
import { createCatalogRouter } from './routes/v1/catalog.js';
import { createDispatchRouter } from './routes/v1/dispatch.js';
import { createEngagementRouter } from './routes/v1/engagement.js';
import { createExecutionRouter } from './routes/v1/execution.js';
import { createFilesRouter } from './routes/v1/files.js';
import { createFinanceRouter } from './routes/v1/finance.js';
import { createGeoRouter } from './routes/v1/geo.js';
import { createHealthRouter } from './routes/v1/health.js';
import { createMeRouter } from './routes/v1/me.js';
import { createNotificationsRouter } from './routes/v1/notifications.js';
import { createProviderRouter } from './routes/v1/provider.js';
import { LocalFileStorage, type FileStorage } from './services/files.js';
import { createGeocodingService } from './services/geocoding.js';
import { InMemoryJobQueue, type JobQueue } from './services/jobs.js';
import { DevLogPushSender, type PushSender } from './services/notifications.js';
import { createRateLimiter, type RateLimiterOptions } from './services/rateLimit.js';
import type { TrackingRealtimeEmitter } from './services/realtime.js';
import {
  createFirebaseTokenVerifier,
  type FirebaseIdTokenVerifier,
} from './services/firebaseAuth.js';
import { DevLogSmsSender, type SmsSender } from './services/sms.js';

export interface CreateAppOptions {
  config?: AppConfig;
  logger?: AppLogger;
  checkDatabase?: () => Promise<boolean>;
  authStore?: AuthStore;
  domainStore?: DomainStore;
  smsSender?: SmsSender;
  firebaseVerifier?: FirebaseIdTokenVerifier;
  pushSender?: PushSender;
  fileStorage?: FileStorage;
  jobQueue?: JobQueue;
  realtime?: TrackingRealtimeEmitter;
  rateLimit?: RateLimiterOptions | false;
  geoFetchImpl?: typeof fetch;
}

export function createApp(options: CreateAppOptions = {}) {
  const config = options.config ?? loadConfig();
  const logger = options.logger ?? createLogger(config.LOG_LEVEL);
  const checkDatabase = options.checkDatabase ?? checkDatabaseConnection;
  const authStore = options.authStore ?? new PrismaAuthStore(prisma);
  const domainStore = options.domainStore ?? new PrismaDomainStore(prisma, config.ENCRYPTION_KEY);
  const smsSender = options.smsSender ?? new DevLogSmsSender(logger);
  const firebaseVerifier = options.firebaseVerifier ?? createFirebaseTokenVerifier(config, logger);
  const firebasePhoneAuthEnabled = config.OTP_PROVIDER === 'firebase';
  const inAppOtpEnabled = config.OTP_PROVIDER === 'in_app';
  const pushSender = options.pushSender ?? new DevLogPushSender(logger);
  const fileStorage = options.fileStorage ?? new LocalFileStorage(config.UPLOAD_DIR);
  const jobQueue =
    options.jobQueue ??
    new InMemoryJobQueue({
      deps: { domainStore, pushSender, fileStorage, logger },
      autoProcessImmediate: true,
    });
  const realtime = options.realtime;
  const geoService = createGeocodingService(options.geoFetchImpl);
  const shouldValidateGeo = config.NODE_ENV !== 'test' || Boolean(options.geoFetchImpl);

  const app = express();

  app.set('trust proxy', config.TRUST_PROXY);
  app.use(helmet());

  const allowedOrigins = config.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        // Allow localhost dev servers for admin & Expo web during local development
        if (
          config.NODE_ENV === 'development' &&
          /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
        ) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '10mb' }));

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const headerId = req.headers['x-request-id'];
        const requestId =
          typeof headerId === 'string' && headerId.trim().length > 0 ? headerId : randomUUID();
        res.setHeader('X-Request-Id', requestId);
        return requestId;
      },
    }),
  );

  if (options.rateLimit !== false) {
    app.use(
      '/v1',
      createRateLimiter(
        options.rateLimit ?? {
          windowMs: 60_000,
          maxRequests: 1000,
        },
      ),
    );

    if (!options.rateLimit) {
      const authIpKey = (req: express.Request) =>
        `ip:${req.ip || req.socket.remoteAddress || 'anonymous'}`;
      const authRateLimiter = createRateLimiter({
        windowMs: config.AUTH_RATE_LIMIT_WINDOW_MS,
        maxRequests: config.AUTH_RATE_LIMIT_MAX,
        keyGenerator: authIpKey,
      });
      const adminLoginRateLimiter = createRateLimiter({
        windowMs: config.AUTH_RATE_LIMIT_WINDOW_MS,
        maxRequests: config.AUTH_RATE_LIMIT_MAX,
        keyGenerator: authIpKey,
      });
      const otpVerifyRateLimiter = createRateLimiter({
        windowMs: config.AUTH_RATE_LIMIT_WINDOW_MS,
        maxRequests: config.AUTH_RATE_LIMIT_MAX * 2,
        keyGenerator: authIpKey,
      });

      app.use('/v1/auth/otp/request', authRateLimiter);
      app.use('/v1/auth/otp/verify', otpVerifyRateLimiter);
      app.use('/v1/auth/firebase/verify', otpVerifyRateLimiter);
      app.use('/v1/admin/auth/login', adminLoginRateLimiter);
    }
  }

  // Step 0–1 routes
  app.use('/v1', createHealthRouter({ checkDatabase }));
  app.use(
    '/v1/auth',
    createAuthRouter({
      authStore,
      smsSender,
      jwtSecret: config.JWT_SECRET,
      firebaseVerifier,
      firebasePhoneAuthEnabled,
      inAppOtpEnabled,
    }),
  );
  app.use('/v1/me', createMeRouter({ authStore, jwtSecret: config.JWT_SECRET }));
  app.use('/v1/admin', createAdminRouter({ authStore, jwtSecret: config.JWT_SECRET }));

  // Step 2 routes (Catalog, Areas, Files & Admin Catalog)
  app.use('/v1', createCatalogRouter({ domainStore, geoService, shouldValidateGeo }));
  app.use('/v1/geo', createGeoRouter({ geoService }));
  app.use(
    '/v1/files',
    createFilesRouter({
      authStore,
      domainStore,
      fileStorage,
      jwtSecret: config.JWT_SECRET,
      encryptionSecret: config.ENCRYPTION_KEY,
    }),
  );
  app.use(
    '/v1/admin',
    createAdminCatalogRouter({
      authStore,
      domainStore,
      jwtSecret: config.JWT_SECRET,
      geoService,
      shouldValidateGeo,
    }),
  );

  // Step 3 routes (Provider KYC, Notifications & Admin Verifier)
  app.use(
    '/v1/provider',
    createProviderRouter({
      authStore,
      domainStore,
      jwtSecret: config.JWT_SECRET,
      encryptionSecret: config.ENCRYPTION_KEY,
    }),
  );
  app.use(
    '/v1',
    createNotificationsRouter({
      authStore,
      domainStore,
      jwtSecret: config.JWT_SECRET,
    }),
  );
  app.use(
    '/v1/admin',
    createAdminProvidersRouter({
      authStore,
      domainStore,
      pushSender,
      jwtSecret: config.JWT_SECRET,
      encryptionSecret: config.ENCRYPTION_KEY,
    }),
  );

  // Step 4 routes (Addresses, Slots, Bookings & Admin Operations)
  app.use(
    '/v1/addresses',
    createAddressesRouter({
      authStore,
      domainStore,
      jwtSecret: config.JWT_SECRET,
      geoService,
      shouldValidateGeo,
    }),
  );
  app.use(
    '/v1',
    createBookingsRouter({
      authStore,
      domainStore,
      jwtSecret: config.JWT_SECRET,
      jobQueue,
      pushSender,
      realtime,
    }),
  );
  app.use(
    '/v1/admin',
    createAdminBookingsRouter({
      authStore,
      domainStore,
      jwtSecret: config.JWT_SECRET,
      jobQueue,
    }),
  );

  // Step 5–10 routes (Dispatch, Execution, Tracking, Finance, Engagement & DPDP)
  app.use(
    '/v1',
    createDispatchRouter({
      authStore,
      domainStore,
      pushSender,
      jwtSecret: config.JWT_SECRET,
      realtime,
    }),
  );
  app.use(
    '/v1',
    createExecutionRouter({
      authStore,
      domainStore,
      pushSender,
      jwtSecret: config.JWT_SECRET,
      realtime,
    }),
  );
  app.use(
    '/v1',
    createFinanceRouter({
      authStore,
      domainStore,
      jwtSecret: config.JWT_SECRET,
      jobQueue,
    }),
  );
  app.use(
    '/v1',
    createEngagementRouter({
      authStore,
      domainStore,
      pushSender,
      jwtSecret: config.JWT_SECRET,
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
