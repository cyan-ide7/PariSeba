import { AdminSubRole, AdminSubRoleSchema, UserSummary, UserSummarySchema } from '@pariseva/shared';
import { z } from 'zod';

const STORAGE_KEYS = {
  accessToken: 'pariseva_admin_access_token',
  refreshToken: 'pariseva_admin_refresh_token',
  user: 'pariseva_admin_user',
  adminRoles: 'pariseva_admin_roles',
} as const;

const AdminRolesArraySchema = z.array(AdminSubRoleSchema);

export interface AdminSession {
  accessToken: string;
  refreshToken: string;
  user: UserSummary;
  adminRoles: AdminSubRole[];
}

function getStorage(): Storage | null {
  if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
    return null;
  }
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function saveAuthSession(session: AdminSession): void {
  const storage = getStorage();
  if (!storage) return;

  storage.setItem(STORAGE_KEYS.accessToken, session.accessToken);
  storage.setItem(STORAGE_KEYS.refreshToken, session.refreshToken);
  storage.setItem(STORAGE_KEYS.user, JSON.stringify(session.user));
  storage.setItem(STORAGE_KEYS.adminRoles, JSON.stringify(session.adminRoles));
}

export function clearAuthSession(): void {
  const storage = getStorage();
  if (!storage) return;

  storage.removeItem(STORAGE_KEYS.accessToken);
  storage.removeItem(STORAGE_KEYS.refreshToken);
  storage.removeItem(STORAGE_KEYS.user);
  storage.removeItem(STORAGE_KEYS.adminRoles);
}

export function loadAuthSession(): AdminSession | null {
  const storage = getStorage();
  if (!storage) return null;

  const accessToken = storage.getItem(STORAGE_KEYS.accessToken);
  const refreshToken = storage.getItem(STORAGE_KEYS.refreshToken);
  const rawUser = storage.getItem(STORAGE_KEYS.user);
  const rawRoles = storage.getItem(STORAGE_KEYS.adminRoles);

  if (!accessToken || !refreshToken || !rawUser || !rawRoles) {
    return null;
  }

  try {
    const parsedUser = UserSummarySchema.safeParse(JSON.parse(rawUser));
    const parsedRoles = AdminRolesArraySchema.safeParse(JSON.parse(rawRoles));

    if (!parsedUser.success || !parsedRoles.success) {
      clearAuthSession();
      return null;
    }

    return {
      accessToken,
      refreshToken,
      user: parsedUser.data,
      adminRoles: parsedRoles.data,
    };
  } catch {
    clearAuthSession();
    return null;
  }
}

function decodeBase64Url(input: string): string {
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  return globalThis.atob(padded);
}

export function parseJwtExpiryMs(accessToken: string): number | null {
  const parts = accessToken.split('.');
  if (parts.length !== 3 || !parts[1]) {
    return null;
  }

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1])) as { exp?: unknown };
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
      return null;
    }
    return payload.exp * 1000;
  } catch {
    return null;
  }
}

export function isTokenExpiringSoon(
  accessToken: string,
  bufferSeconds = 30,
  nowMs = Date.now(),
): boolean {
  const expMs = parseJwtExpiryMs(accessToken);
  if (expMs === null) {
    return false;
  }
  return expMs - bufferSeconds * 1000 <= nowMs;
}
