import type { HealthResponse } from '@pariseva/shared';
import { Router } from 'express';

export interface HealthRouterDeps {
  checkDatabase: () => Promise<boolean>;
  version?: string;
}

export function createHealthRouter(deps: HealthRouterDeps): Router {
  const router = Router();
  const version = deps.version ?? '0.1.0';

  router.get('/health', async (_req, res, next) => {
    try {
      const dbConnected = await deps.checkDatabase();
      const payload: HealthResponse = {
        status: dbConnected ? 'ok' : 'degraded',
        service: 'pariseva-api',
        version,
        timestamp: new Date().toISOString(),
        database: dbConnected ? 'connected' : 'disconnected',
      };
      res.status(dbConnected ? 200 : 503).json(payload);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
