import {
  AdminLoginBodySchema,
  AdminSubRole,
  CreateAdminUserBodySchema,
  UpdateAdminUserBodySchema,
} from '@pariseva/shared';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { requireAdminRole, requireAuth } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import {
  issueSessionTokens,
  toAdminUserSummary,
  toAuditLogEntry,
  toUserSummary,
} from '../../services/authHelpers.js';
import { hashPassword, verifyPassword } from '../../services/crypto.js';

const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const UuidParamSchema = z.string().uuid();

function formatActorRole(roles: AdminSubRole[]): string {
  return roles.length > 0 ? roles.join(',') : 'admin';
}

function getRequestId(req: Request): string | null {
  if (req.id !== undefined && req.id !== null) {
    return String(req.id);
  }
  const header = req.headers['x-request-id'];
  return typeof header === 'string' && header.length > 0 ? header : null;
}

export interface AdminRouterDeps {
  authStore: AuthStore;
  jwtSecret: string;
}

export function createAdminRouter(deps: AdminRouterDeps): Router {
  const router = Router();
  const { authStore, jwtSecret } = deps;
  const authenticate = requireAuth({ authStore, jwtSecret });

  router.post('/auth/login', async (req, res, next) => {
    try {
      const { email, password } = AdminLoginBodySchema.parse(req.body);
      const normalizedEmail = email.toLowerCase();

      const user = await authStore.findUserByEmail(normalizedEmail);
      if (!user || user.primaryRole !== 'admin' || !user.passwordHash) {
        throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }

      const validPassword = await verifyPassword(password, user.passwordHash);
      if (!validPassword) {
        throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }

      if (user.status !== 'active') {
        throw new HttpError(403, 'USER_SUSPENDED', 'Admin account is suspended');
      }

      const adminRoles = await authStore.getAdminRoles(user.id);
      const tokens = await issueSessionTokens({
        authStore,
        jwtSecret,
        user,
        adminRoles,
      });

      await authStore.createAuditLog({
        actorUserId: user.id,
        actorRole: formatActorRole(adminRoles),
        action: 'ADMIN_LOGIN',
        targetType: 'user',
        targetId: user.id,
        metadata: { email: user.email },
        requestId: getRequestId(req),
      });

      res.status(200).json({
        ...tokens,
        user: toUserSummary(user),
        adminRoles,
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/users', authenticate, requireAdminRole('super_admin'), async (req, res, next) => {
    try {
      const { page, limit } = PaginationQuerySchema.parse(req.query);
      const { items, total } = await authStore.listAdminUsers(page, limit);

      res.status(200).json({
        items: items.map(toAdminUserSummary),
        total,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/users', authenticate, requireAdminRole('super_admin'), async (req, res, next) => {
    try {
      if (!req.auth) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
      }

      const body = CreateAdminUserBodySchema.parse(req.body);
      const normalizedEmail = body.email.toLowerCase();

      const existing = await authStore.findUserByEmail(normalizedEmail);
      if (existing) {
        throw new HttpError(
          409,
          'EMAIL_ALREADY_EXISTS',
          'An account with this email already exists',
        );
      }

      const passwordHash = await hashPassword(body.password);
      const created = await authStore.createAdminUser({
        email: normalizedEmail,
        passwordHash,
        roles: body.roles,
      });

      await authStore.createAuditLog({
        actorUserId: req.auth.userId,
        actorRole: formatActorRole(req.auth.adminRoles),
        action: 'ADMIN_USER_CREATED',
        targetType: 'user',
        targetId: created.id,
        metadata: { email: created.email, roles: created.roles },
        requestId: getRequestId(req),
      });

      res.status(201).json({
        user: toAdminUserSummary(created),
      });
    } catch (error) {
      next(error);
    }
  });

  router.patch(
    '/users/:id',
    authenticate,
    requireAdminRole('super_admin'),
    async (req, res, next) => {
      try {
        if (!req.auth) {
          throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
        }

        const userId = UuidParamSchema.parse(req.params.id);
        const body = UpdateAdminUserBodySchema.parse(req.body);

        const updated = await authStore.updateAdminUser(userId, body);
        if (!updated) {
          throw new HttpError(404, 'USER_NOT_FOUND', 'Admin user not found');
        }

        await authStore.createAuditLog({
          actorUserId: req.auth.userId,
          actorRole: formatActorRole(req.auth.adminRoles),
          action: 'ADMIN_USER_UPDATED',
          targetType: 'user',
          targetId: updated.id,
          metadata: {
            ...(body.status !== undefined ? { status: body.status } : {}),
            ...(body.roles !== undefined ? { roles: updated.roles } : {}),
          },
          requestId: getRequestId(req),
        });

        res.status(200).json({
          user: toAdminUserSummary(updated),
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/audit-logs',
    authenticate,
    requireAdminRole('super_admin', 'operations'),
    async (req, res, next) => {
      try {
        const { page, limit } = PaginationQuerySchema.parse(req.query);
        const { items, total } = await authStore.listAuditLogs(page, limit);

        res.status(200).json({
          items: items.map(toAuditLogEntry),
          total,
        });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
