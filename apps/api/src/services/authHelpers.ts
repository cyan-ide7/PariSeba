import type {
  AdminSubRole,
  AdminUserSummary,
  AuditLogEntry,
  CustomerProfile,
  MeResponse,
  ProviderProfile,
  UserSummary,
} from '@pariseva/shared';
import { randomUUID } from 'node:crypto';
import type {
  AdminUserWithRoles,
  AuditLogRecord,
  AuthStore,
  CustomerProfileRecord,
  ProviderProfileRecord,
  UserRecord,
} from '../repositories/authStore.js';
import { generateRefreshToken, sha256Hex, signAccessToken } from './crypto.js';

export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function toUserSummary(user: UserRecord): UserSummary {
  return {
    id: user.id,
    phone: user.phone,
    email: user.email,
    primaryRole: user.primaryRole,
    status: user.status,
    preferredLanguage: user.preferredLanguage,
    createdAt: user.createdAt.toISOString(),
  };
}

export function toCustomerProfile(profile: CustomerProfileRecord): CustomerProfile {
  return {
    userId: profile.userId,
    fullName: profile.fullName,
    email: profile.email,
    gender: profile.gender,
    termsAcceptedAt: profile.termsAcceptedAt ? profile.termsAcceptedAt.toISOString() : null,
    updatedAt: profile.updatedAt.toISOString(),
  };
}

export function toProviderProfile(profile: ProviderProfileRecord): ProviderProfile {
  return {
    userId: profile.userId,
    fullName: profile.fullName,
    email: profile.email,
    onboardingStatus: profile.onboardingStatus,
    termsAcceptedAt: profile.termsAcceptedAt ? profile.termsAcceptedAt.toISOString() : null,
    updatedAt: profile.updatedAt.toISOString(),
  };
}

export function toAdminUserSummary(user: AdminUserWithRoles): AdminUserSummary {
  if (!user.email) {
    throw new Error(`Admin user ${user.id} is missing an email address`);
  }
  return {
    id: user.id,
    email: user.email,
    status: user.status,
    roles: user.roles,
    createdAt: user.createdAt.toISOString(),
  };
}

export function toAuditLogEntry(log: AuditLogRecord): AuditLogEntry {
  return {
    id: log.id,
    actorUserId: log.actorUserId,
    actorRole: log.actorRole,
    action: log.action,
    targetType: log.targetType,
    targetId: log.targetId,
    metadata: log.metadata,
    requestId: log.requestId,
    createdAt: log.createdAt.toISOString(),
  };
}

export async function buildMeResponse(authStore: AuthStore, user: UserRecord): Promise<MeResponse> {
  const response: MeResponse = {
    user: toUserSummary(user),
  };

  if (user.primaryRole === 'customer') {
    const profile = await authStore.getCustomerProfile(user.id);
    response.customerProfile = profile ? toCustomerProfile(profile) : null;
  } else if (user.primaryRole === 'provider') {
    const profile = await authStore.getProviderProfile(user.id);
    response.providerProfile = profile ? toProviderProfile(profile) : null;
  } else if (user.primaryRole === 'admin') {
    response.adminRoles = await authStore.getAdminRoles(user.id);
  }

  return response;
}

export async function issueSessionTokens(params: {
  authStore: AuthStore;
  jwtSecret: string;
  user: UserRecord;
  adminRoles: AdminSubRole[];
  familyId?: string;
}): Promise<{ accessToken: string; refreshToken: string }> {
  const accessToken = await signAccessToken(
    {
      sub: params.user.id,
      role: params.user.primaryRole,
      adminRoles: params.adminRoles,
    },
    params.jwtSecret,
  );

  const refreshToken = generateRefreshToken();
  const tokenHash = sha256Hex(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

  await params.authStore.createRefreshToken({
    userId: params.user.id,
    tokenHash,
    familyId: params.familyId ?? randomUUID(),
    expiresAt,
  });

  return { accessToken, refreshToken };
}
