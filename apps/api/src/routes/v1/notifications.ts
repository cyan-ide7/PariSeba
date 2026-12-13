import { RegisterDeviceTokenBodySchema } from '@pariseva/shared';
import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import type { DomainStore } from '../../repositories/domainStore.js';
import { UuidParamSchema } from '../../services/requestHelpers.js';

export interface NotificationsRouterDeps {
  authStore: AuthStore;
  domainStore: DomainStore;
  jwtSecret: string;
}

export function createNotificationsRouter(deps: NotificationsRouterDeps): Router {
  const router = Router();
  const { authStore, domainStore, jwtSecret } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });

  router.post('/devices/token', authenticate, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const body = RegisterDeviceTokenBodySchema.parse(req.body);
      await domainStore.registerDeviceToken({
        userId: req.auth.userId,
        platform: body.platform,
        fcmToken: body.fcmToken,
      });
      res.status(200).json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  router.get('/notifications', authenticate, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const notifications = await domainStore.listNotifications(req.auth.userId);
      res.status(200).json(notifications);
    } catch (error) {
      next(error);
    }
  });

  router.post('/notifications/:id/read', authenticate, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const id = UuidParamSchema.parse(req.params.id);
      const updated = await domainStore.markNotificationRead(req.auth.userId, id);
      if (!updated) {
        throw new HttpError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
      }
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
