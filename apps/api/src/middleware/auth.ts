import type { AdminSubRole, PrimaryRole } from '@pariseva/shared';
import type { RequestHandler } from 'express';
import type { AuthStore } from '../repositories/authStore.js';
import { verifyAccessToken } from '../services/crypto.js';
import { HttpError } from './errorHandler.js';

export interface AuthContext {
  userId: string;
  role: PrimaryRole;
  adminRoles: AdminSubRole[];
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}

export interface RequireAuthDeps {
  jwtSecret: string;
  authStore: AuthStore;
}

/**
 * Verifies the Bearer JWT access token and attaches `req.auth` for active users.
 */
export function requireAuth(deps: RequireAuthDeps): RequestHandler {
  return async (req, _res, next) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Missing or invalid authorization header');
      }

      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Missing bearer token');
      }

      let payload;
      try {
        payload = await verifyAccessToken(token, deps.jwtSecret);
      } catch {
        throw new HttpError(401, 'UNAUTHORIZED', 'Invalid or expired access token');
      }

      const user = await deps.authStore.findUserById(payload.sub);
      if (!user) {
        throw new HttpError(401, 'UNAUTHORIZED', 'User account no longer exists');
      }

      if (user.status !== 'active') {
        throw new HttpError(403, 'USER_SUSPENDED', 'User account is suspended');
      }

      const adminRoles =
        user.primaryRole === 'admin' ? await deps.authStore.getAdminRoles(user.id) : [];

      req.auth = {
        userId: user.id,
        role: user.primaryRole,
        adminRoles,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Ensures the authenticated user has one of the allowed primary roles.
 */
export function requireRole(...roles: PrimaryRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(new HttpError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    if (!roles.includes(req.auth.role)) {
      next(new HttpError(403, 'FORBIDDEN', 'Insufficient role permissions'));
      return;
    }

    next();
  };
}

/**
 * Ensures the authenticated user is an admin with at least one of the required sub-roles.
 */
export function requireAdminRole(...subRoles: AdminSubRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(new HttpError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    if (req.auth.role !== 'admin') {
      next(new HttpError(403, 'FORBIDDEN', 'Admin access required'));
      return;
    }

    const hasRequiredSubRole = req.auth.adminRoles.some((role) => subRoles.includes(role));
    if (!hasRequiredSubRole) {
      next(new HttpError(403, 'FORBIDDEN', 'Insufficient admin role permissions'));
      return;
    }

    next();
  };
}
