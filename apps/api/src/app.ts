import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { randomUUID } from 'node:crypto';
import { pinoHttp } from 'pino-http';
import { AppConfig, loadConfig } from './config.js';
import { checkDatabaseConnection } from './db.js';
import { AppLogger, createLogger } from './logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createHealthRouter } from './routes/v1/health.js';

export interface CreateAppOptions {
  config?: AppConfig;
  logger?: AppLogger;
  checkDatabase?: () => Promise<boolean>;
}

export function createApp(options: CreateAppOptions = {}) {
  const config = options.config ?? loadConfig();
  const logger = options.logger ?? createLogger(config.LOG_LEVEL);
  const checkDatabase = options.checkDatabase ?? checkDatabaseConnection;

  const app = express();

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

  app.use(express.json());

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

  app.use('/v1', createHealthRouter({ checkDatabase }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
