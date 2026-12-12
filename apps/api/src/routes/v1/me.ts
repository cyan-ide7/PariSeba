import { UpdateMeBodySchema } from '@pariseva/shared';
import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import { buildMeResponse } from '../../services/authHelpers.js';

export interface MeRouterDeps {
  authStore: AuthStore;
  jwtSecret: string;
}

export function createMeRouter(deps: MeRouterDeps): Router {
  const router = Router();
  const { authStore, jwtSecret } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });

  router.get('/', authenticate, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }

      const user = await authStore.findUserById(req.auth.userId);
      if (!user) {
        throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
      }

      const payload = await buildMeResponse(authStore, user);
      res.status(200).json(payload);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/', authenticate, async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }

      const body = UpdateMeBodySchema.parse(req.body);
      let user = await authStore.findUserById(req.auth.userId);
      if (!user) {
        throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
      }

      if (body.preferredLanguage !== undefined) {
        user = await authStore.updateUserPreferredLanguage(user.id, body.preferredLanguage);
      }

      const termsAcceptedAt = body.acceptTerms ? new Date() : undefined;

      if (user.primaryRole === 'customer') {
        await authStore.upsertCustomerProfile(user.id, {
          fullName: body.fullName,
          email: body.email,
          gender: body.gender,
          termsAcceptedAt,
        });
      } else if (user.primaryRole === 'provider') {
        await authStore.upsertProviderProfile(user.id, {
          fullName: body.fullName,
          email: body.email,
          termsAcceptedAt,
        });
      }

      const payload = await buildMeResponse(authStore, user);
      res.status(200).json(payload);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
