import type {
  AdminSubRole,
  Gender,
  LanguageCode,
  MobileRole,
  PrimaryRole,
  ProviderOnboardingStatus,
  UserStatus,
} from '@pariseva/shared';
import { Prisma, PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';

export interface UserRecord {
  id: string;
  phone: string | null;
  email: string | null;
  passwordHash: string | null;
  primaryRole: PrimaryRole;
  status: UserStatus;
  preferredLanguage: LanguageCode;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminUserWithRoles extends UserRecord {
  roles: AdminSubRole[];
}

export interface OtpRequestRecord {
  id: string;
  phone: string;
  role: MobileRole;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface CustomerProfileRecord {
  userId: string;
  fullName: string;
  email: string | null;
  gender: Gender | null;
  termsAcceptedAt: Date | null;
  updatedAt: Date;
}

export interface ProviderProfileRecord {
  userId: string;
  fullName: string;
  email: string | null;
  onboardingStatus: ProviderOnboardingStatus;
  termsAcceptedAt: Date | null;
  updatedAt: Date;
}

export interface AuditLogRecord {
  id: string;
  actorUserId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: unknown;
  requestId: string | null;
  createdAt: Date;
}

export interface AuthStore {
  countRecentOtpRequests(phone: string, since: Date): Promise<number>;
  createOtpRequest(input: {
    phone: string;
    role: MobileRole;
    codeHash: string;
    expiresAt: Date;
    createdAt?: Date;
  }): Promise<OtpRequestRecord>;
  findLatestActiveOtpRequest(phone: string, role: MobileRole): Promise<OtpRequestRecord | null>;
  incrementOtpAttempts(id: string): Promise<OtpRequestRecord>;
  consumeOtpRequest(id: string, consumedAt: Date): Promise<void>;

  findUserById(id: string): Promise<UserRecord | null>;
  findUserByPhone(phone: string): Promise<UserRecord | null>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  createMobileUser(input: {
    phone: string;
    role: MobileRole;
    preferredLanguage?: LanguageCode;
  }): Promise<UserRecord>;
  updateUserPreferredLanguage(userId: string, preferredLanguage: LanguageCode): Promise<UserRecord>;

  getCustomerProfile(userId: string): Promise<CustomerProfileRecord | null>;
  upsertCustomerProfile(
    userId: string,
    data: {
      fullName?: string;
      email?: string | null;
      gender?: Gender | null;
      termsAcceptedAt?: Date;
    },
  ): Promise<CustomerProfileRecord>;

  getProviderProfile(userId: string): Promise<ProviderProfileRecord | null>;
  upsertProviderProfile(
    userId: string,
    data: {
      fullName?: string;
      email?: string | null;
      termsAcceptedAt?: Date;
    },
  ): Promise<ProviderProfileRecord>;
  listProviders(
    status?: ProviderOnboardingStatus,
  ): Promise<Array<{ user: UserRecord; profile: ProviderProfileRecord }>>;
  updateProviderOnboardingStatus(
    userId: string,
    status: ProviderOnboardingStatus,
    termsAcceptedAt?: Date,
  ): Promise<ProviderProfileRecord | null>;

  createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
  }): Promise<RefreshTokenRecord>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  revokeRefreshToken(id: string, revokedAt: Date): Promise<void>;
  revokeRefreshTokenFamily(familyId: string, revokedAt: Date): Promise<void>;
  rotateRefreshToken(input: {
    oldTokenId: string;
    userId: string;
    newTokenHash: string;
    familyId: string;
    expiresAt: Date;
    now: Date;
  }): Promise<RefreshTokenRecord>;

  getAdminRoles(userId: string): Promise<AdminSubRole[]>;
  listAdminUsers(
    page: number,
    limit: number,
  ): Promise<{ items: AdminUserWithRoles[]; total: number }>;
  createAdminUser(input: {
    email: string;
    passwordHash: string;
    roles: AdminSubRole[];
  }): Promise<AdminUserWithRoles>;
  updateAdminUser(
    id: string,
    input: { status?: UserStatus; roles?: AdminSubRole[] },
  ): Promise<AdminUserWithRoles | null>;

  createAuditLog(input: {
    actorUserId: string | null;
    actorRole: string;
    action: string;
    targetType: string;
    targetId?: string | null;
    metadata?: unknown;
    requestId?: string | null;
  }): Promise<AuditLogRecord>;
  listAuditLogs(page: number, limit: number): Promise<{ items: AuditLogRecord[]; total: number }>;
}

export class PrismaAuthStore implements AuthStore {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async countRecentOtpRequests(phone: string, since: Date): Promise<number> {
    return this.prisma.otpRequest.count({
      where: {
        phone,
        createdAt: { gte: since },
      },
    });
  }

  async createOtpRequest(input: {
    phone: string;
    role: MobileRole;
    codeHash: string;
    expiresAt: Date;
    createdAt?: Date;
  }): Promise<OtpRequestRecord> {
    return this.prisma.otpRequest.create({
      data: {
        phone: input.phone,
        role: input.role,
        codeHash: input.codeHash,
        expiresAt: input.expiresAt,
        ...(input.createdAt ? { createdAt: input.createdAt } : {}),
      },
    });
  }

  async findLatestActiveOtpRequest(
    phone: string,
    role: MobileRole,
  ): Promise<OtpRequestRecord | null> {
    return this.prisma.otpRequest.findFirst({
      where: {
        phone,
        role,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async incrementOtpAttempts(id: string): Promise<OtpRequestRecord> {
    return this.prisma.otpRequest.update({
      where: { id },
      data: {
        attempts: { increment: 1 },
      },
    });
  }

  async consumeOtpRequest(id: string, consumedAt: Date): Promise<void> {
    await this.prisma.otpRequest.update({
      where: { id },
      data: { consumedAt },
    });
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async findUserByPhone(phone: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { phone } });
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  }

  async createMobileUser(input: {
    phone: string;
    role: MobileRole;
    preferredLanguage?: LanguageCode;
  }): Promise<UserRecord> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          phone: input.phone,
          primaryRole: input.role,
          status: 'active',
          preferredLanguage: input.preferredLanguage ?? 'en',
        },
      });

      if (input.role === 'customer') {
        await tx.customerProfile.create({
          data: {
            userId: user.id,
            fullName: '',
          },
        });
      } else {
        await tx.providerProfile.create({
          data: {
            userId: user.id,
            fullName: '',
            onboardingStatus: 'draft',
          },
        });
      }

      return user;
    });
  }

  async updateUserPreferredLanguage(
    userId: string,
    preferredLanguage: LanguageCode,
  ): Promise<UserRecord> {
    return this.prisma.user.update({
      where: { id: userId },
      data: { preferredLanguage },
    });
  }

  async getCustomerProfile(userId: string): Promise<CustomerProfileRecord | null> {
    return this.prisma.customerProfile.findUnique({ where: { userId } });
  }

  async upsertCustomerProfile(
    userId: string,
    data: {
      fullName?: string;
      email?: string | null;
      gender?: Gender | null;
      termsAcceptedAt?: Date;
    },
  ): Promise<CustomerProfileRecord> {
    const updateData: Prisma.CustomerProfileUpdateInput = {};
    if (data.fullName !== undefined) updateData.fullName = data.fullName;
    if (data.email !== undefined) updateData.email = data.email;
    if (data.gender !== undefined) updateData.gender = data.gender;
    if (data.termsAcceptedAt !== undefined) updateData.termsAcceptedAt = data.termsAcceptedAt;

    return this.prisma.customerProfile.upsert({
      where: { userId },
      update: updateData,
      create: {
        userId,
        fullName: data.fullName ?? '',
        email: data.email ?? null,
        gender: data.gender ?? null,
        termsAcceptedAt: data.termsAcceptedAt ?? null,
      },
    });
  }

  async getProviderProfile(userId: string): Promise<ProviderProfileRecord | null> {
    return this.prisma.providerProfile.findUnique({ where: { userId } });
  }

  async upsertProviderProfile(
    userId: string,
    data: {
      fullName?: string;
      email?: string | null;
      termsAcceptedAt?: Date;
    },
  ): Promise<ProviderProfileRecord> {
    const updateData: Prisma.ProviderProfileUpdateInput = {};
    if (data.fullName !== undefined) updateData.fullName = data.fullName;
    if (data.email !== undefined) updateData.email = data.email;
    if (data.termsAcceptedAt !== undefined) updateData.termsAcceptedAt = data.termsAcceptedAt;

    return this.prisma.providerProfile.upsert({
      where: { userId },
      update: updateData,
      create: {
        userId,
        fullName: data.fullName ?? '',
        email: data.email ?? null,
        onboardingStatus: 'draft',
        termsAcceptedAt: data.termsAcceptedAt ?? null,
      },
    });
  }

  async listProviders(
    status?: ProviderOnboardingStatus,
  ): Promise<Array<{ user: UserRecord; profile: ProviderProfileRecord }>> {
    const rows = await this.prisma.providerProfile.findMany({
      where: status ? { onboardingStatus: status } : undefined,
      include: { user: true },
      orderBy: { user: { createdAt: 'desc' } },
    });

    return rows.map((row) => ({
      user: row.user,
      profile: {
        userId: row.userId,
        fullName: row.fullName,
        email: row.email,
        onboardingStatus: row.onboardingStatus,
        termsAcceptedAt: row.termsAcceptedAt,
        updatedAt: row.updatedAt,
      },
    }));
  }

  async updateProviderOnboardingStatus(
    userId: string,
    status: ProviderOnboardingStatus,
    termsAcceptedAt?: Date,
  ): Promise<ProviderProfileRecord | null> {
    const existing = await this.prisma.providerProfile.findUnique({ where: { userId } });
    if (!existing) {
      return null;
    }

    return this.prisma.providerProfile.update({
      where: { userId },
      data: {
        onboardingStatus: status,
        ...(termsAcceptedAt !== undefined ? { termsAcceptedAt } : {}),
      },
    });
  }

  async createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
  }): Promise<RefreshTokenRecord> {
    return this.prisma.refreshToken.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        familyId: input.familyId,
        expiresAt: input.expiresAt,
      },
    });
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return this.prisma.refreshToken.findUnique({ where: { tokenHash } });
  }

  async revokeRefreshToken(id: string, revokedAt: Date): Promise<void> {
    await this.prisma.refreshToken.update({
      where: { id },
      data: { revokedAt },
    });
  }

  async revokeRefreshTokenFamily(familyId: string, revokedAt: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        familyId,
        revokedAt: null,
      },
      data: { revokedAt },
    });
  }

  async rotateRefreshToken(input: {
    oldTokenId: string;
    userId: string;
    newTokenHash: string;
    familyId: string;
    expiresAt: Date;
    now: Date;
  }): Promise<RefreshTokenRecord> {
    return this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { id: input.oldTokenId },
        data: { revokedAt: input.now },
      });

      return tx.refreshToken.create({
        data: {
          userId: input.userId,
          tokenHash: input.newTokenHash,
          familyId: input.familyId,
          expiresAt: input.expiresAt,
        },
      });
    });
  }

  async getAdminRoles(userId: string): Promise<AdminSubRole[]> {
    const rows = await this.prisma.adminRole.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => row.role);
  }

  async listAdminUsers(
    page: number,
    limit: number,
  ): Promise<{ items: AdminUserWithRoles[]; total: number }> {
    const where: Prisma.UserWhereInput = { primaryRole: 'admin' };
    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        include: {
          adminRoles: {
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: users.map((user) => ({
        id: user.id,
        phone: user.phone,
        email: user.email,
        passwordHash: user.passwordHash,
        primaryRole: user.primaryRole,
        status: user.status,
        preferredLanguage: user.preferredLanguage,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        roles: user.adminRoles.map((r) => r.role),
      })),
      total,
    };
  }

  async createAdminUser(input: {
    email: string;
    passwordHash: string;
    roles: AdminSubRole[];
  }): Promise<AdminUserWithRoles> {
    const uniqueRoles = Array.from(new Set(input.roles));
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email.toLowerCase(),
          passwordHash: input.passwordHash,
          primaryRole: 'admin',
          status: 'active',
          preferredLanguage: 'en',
        },
      });

      if (uniqueRoles.length > 0) {
        await tx.adminRole.createMany({
          data: uniqueRoles.map((role) => ({
            userId: user.id,
            role,
          })),
        });
      }

      return {
        ...user,
        roles: uniqueRoles,
      };
    });
  }

  async updateAdminUser(
    id: string,
    input: { status?: UserStatus; roles?: AdminSubRole[] },
  ): Promise<AdminUserWithRoles | null> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { id },
        include: { adminRoles: true },
      });

      if (!existing || existing.primaryRole !== 'admin') {
        return null;
      }

      const updatedUser =
        input.status !== undefined
          ? await tx.user.update({
              where: { id },
              data: { status: input.status },
            })
          : existing;

      let nextRoles: AdminSubRole[];
      if (input.roles !== undefined) {
        nextRoles = Array.from(new Set(input.roles));
        await tx.adminRole.deleteMany({ where: { userId: id } });
        if (nextRoles.length > 0) {
          await tx.adminRole.createMany({
            data: nextRoles.map((role) => ({
              userId: id,
              role,
            })),
          });
        }
      } else {
        nextRoles = existing.adminRoles.map((r) => r.role);
      }

      return {
        id: updatedUser.id,
        phone: updatedUser.phone,
        email: updatedUser.email,
        passwordHash: updatedUser.passwordHash,
        primaryRole: updatedUser.primaryRole,
        status: updatedUser.status,
        preferredLanguage: updatedUser.preferredLanguage,
        createdAt: updatedUser.createdAt,
        updatedAt: updatedUser.updatedAt,
        roles: nextRoles,
      };
    });
  }

  async createAuditLog(input: {
    actorUserId: string | null;
    actorRole: string;
    action: string;
    targetType: string;
    targetId?: string | null;
    metadata?: unknown;
    requestId?: string | null;
  }): Promise<AuditLogRecord> {
    return this.prisma.auditLog.create({
      data: {
        actorUserId: input.actorUserId,
        actorRole: input.actorRole,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
        metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
        requestId: input.requestId ?? null,
      },
    });
  }

  async listAuditLogs(
    page: number,
    limit: number,
  ): Promise<{ items: AuditLogRecord[]; total: number }> {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.auditLog.count(),
    ]);

    return { items, total };
  }
}

/**
 * Deterministic in-memory AuthStore for fast unit and Supertest tests without
 * requiring a running PostgreSQL instance.
 */
export class InMemoryAuthStore implements AuthStore {
  private readonly users = new Map<string, UserRecord>();
  private readonly otpRequests = new Map<string, OtpRequestRecord>();
  private readonly refreshTokens = new Map<string, RefreshTokenRecord>();
  private readonly customerProfiles = new Map<string, CustomerProfileRecord>();
  private readonly providerProfiles = new Map<string, ProviderProfileRecord>();
  private readonly adminRoles = new Map<string, AdminSubRole[]>();
  private readonly auditLogs: AuditLogRecord[] = [];

  async countRecentOtpRequests(phone: string, since: Date): Promise<number> {
    let count = 0;
    for (const record of this.otpRequests.values()) {
      if (record.phone === phone && record.createdAt.getTime() >= since.getTime()) {
        count += 1;
      }
    }
    return count;
  }

  async createOtpRequest(input: {
    phone: string;
    role: MobileRole;
    codeHash: string;
    expiresAt: Date;
    createdAt?: Date;
  }): Promise<OtpRequestRecord> {
    const record: OtpRequestRecord = {
      id: randomUUID(),
      phone: input.phone,
      role: input.role,
      codeHash: input.codeHash,
      attempts: 0,
      expiresAt: input.expiresAt,
      consumedAt: null,
      createdAt: input.createdAt ?? new Date(),
    };
    this.otpRequests.set(record.id, record);
    return { ...record };
  }

  async findLatestActiveOtpRequest(
    phone: string,
    role: MobileRole,
  ): Promise<OtpRequestRecord | null> {
    let latest: OtpRequestRecord | null = null;
    for (const record of this.otpRequests.values()) {
      if (record.phone === phone && record.role === role && record.consumedAt === null) {
        if (!latest || record.createdAt.getTime() >= latest.createdAt.getTime()) {
          latest = record;
        }
      }
    }
    return latest ? { ...latest } : null;
  }

  async incrementOtpAttempts(id: string): Promise<OtpRequestRecord> {
    const existing = this.otpRequests.get(id);
    if (!existing) {
      throw new Error(`OTP request ${id} not found`);
    }
    const updated: OtpRequestRecord = {
      ...existing,
      attempts: existing.attempts + 1,
    };
    this.otpRequests.set(id, updated);
    return { ...updated };
  }

  async consumeOtpRequest(id: string, consumedAt: Date): Promise<void> {
    const existing = this.otpRequests.get(id);
    if (!existing) {
      return;
    }
    this.otpRequests.set(id, { ...existing, consumedAt });
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const user = this.users.get(id);
    return user ? { ...user } : null;
  }

  async findUserByPhone(phone: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (user.phone === phone) {
        return { ...user };
      }
    }
    return null;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.toLowerCase();
    for (const user of this.users.values()) {
      if (user.email === normalized) {
        return { ...user };
      }
    }
    return null;
  }

  async createMobileUser(input: {
    phone: string;
    role: MobileRole;
    preferredLanguage?: LanguageCode;
  }): Promise<UserRecord> {
    const now = new Date();
    const user: UserRecord = {
      id: randomUUID(),
      phone: input.phone,
      email: null,
      passwordHash: null,
      primaryRole: input.role,
      status: 'active',
      preferredLanguage: input.preferredLanguage ?? 'en',
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);

    if (input.role === 'customer') {
      this.customerProfiles.set(user.id, {
        userId: user.id,
        fullName: '',
        email: null,
        gender: null,
        termsAcceptedAt: null,
        updatedAt: now,
      });
    } else {
      this.providerProfiles.set(user.id, {
        userId: user.id,
        fullName: '',
        email: null,
        onboardingStatus: 'draft',
        termsAcceptedAt: null,
        updatedAt: now,
      });
    }

    return { ...user };
  }

  async updateUserPreferredLanguage(
    userId: string,
    preferredLanguage: LanguageCode,
  ): Promise<UserRecord> {
    const existing = this.users.get(userId);
    if (!existing) {
      throw new Error(`User ${userId} not found`);
    }
    const updated: UserRecord = {
      ...existing,
      preferredLanguage,
      updatedAt: new Date(),
    };
    this.users.set(userId, updated);
    return { ...updated };
  }

  async getCustomerProfile(userId: string): Promise<CustomerProfileRecord | null> {
    const profile = this.customerProfiles.get(userId);
    return profile ? { ...profile } : null;
  }

  async upsertCustomerProfile(
    userId: string,
    data: {
      fullName?: string;
      email?: string | null;
      gender?: Gender | null;
      termsAcceptedAt?: Date;
    },
  ): Promise<CustomerProfileRecord> {
    const existing = this.customerProfiles.get(userId);
    const updated: CustomerProfileRecord = {
      userId,
      fullName: data.fullName !== undefined ? data.fullName : (existing?.fullName ?? ''),
      email: data.email !== undefined ? data.email : (existing?.email ?? null),
      gender: data.gender !== undefined ? data.gender : (existing?.gender ?? null),
      termsAcceptedAt:
        data.termsAcceptedAt !== undefined
          ? data.termsAcceptedAt
          : (existing?.termsAcceptedAt ?? null),
      updatedAt: new Date(),
    };
    this.customerProfiles.set(userId, updated);
    return { ...updated };
  }

  async getProviderProfile(userId: string): Promise<ProviderProfileRecord | null> {
    const profile = this.providerProfiles.get(userId);
    return profile ? { ...profile } : null;
  }

  async upsertProviderProfile(
    userId: string,
    data: {
      fullName?: string;
      email?: string | null;
      termsAcceptedAt?: Date;
    },
  ): Promise<ProviderProfileRecord> {
    const existing = this.providerProfiles.get(userId);
    const updated: ProviderProfileRecord = {
      userId,
      fullName: data.fullName !== undefined ? data.fullName : (existing?.fullName ?? ''),
      email: data.email !== undefined ? data.email : (existing?.email ?? null),
      onboardingStatus: existing?.onboardingStatus ?? 'draft',
      termsAcceptedAt:
        data.termsAcceptedAt !== undefined
          ? data.termsAcceptedAt
          : (existing?.termsAcceptedAt ?? null),
      updatedAt: new Date(),
    };
    this.providerProfiles.set(userId, updated);
    return { ...updated };
  }

  async listProviders(
    status?: ProviderOnboardingStatus,
  ): Promise<Array<{ user: UserRecord; profile: ProviderProfileRecord }>> {
    const results: Array<{ user: UserRecord; profile: ProviderProfileRecord }> = [];
    for (const profile of this.providerProfiles.values()) {
      if (status && profile.onboardingStatus !== status) {
        continue;
      }
      const user = this.users.get(profile.userId);
      if (user) {
        results.push({ user: { ...user }, profile: { ...profile } });
      }
    }
    return results.sort((a, b) => b.user.createdAt.getTime() - a.user.createdAt.getTime());
  }

  async updateProviderOnboardingStatus(
    userId: string,
    status: ProviderOnboardingStatus,
    termsAcceptedAt?: Date,
  ): Promise<ProviderProfileRecord | null> {
    const existing = this.providerProfiles.get(userId);
    if (!existing) {
      return null;
    }
    const updated: ProviderProfileRecord = {
      ...existing,
      onboardingStatus: status,
      termsAcceptedAt: termsAcceptedAt ?? existing.termsAcceptedAt,
      updatedAt: new Date(),
    };
    this.providerProfiles.set(userId, updated);
    return { ...updated };
  }

  async createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
  }): Promise<RefreshTokenRecord> {
    const record: RefreshTokenRecord = {
      id: randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      familyId: input.familyId,
      expiresAt: input.expiresAt,
      revokedAt: null,
      createdAt: new Date(),
    };
    this.refreshTokens.set(record.id, record);
    return { ...record };
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    for (const token of this.refreshTokens.values()) {
      if (token.tokenHash === tokenHash) {
        return { ...token };
      }
    }
    return null;
  }

  async revokeRefreshToken(id: string, revokedAt: Date): Promise<void> {
    const existing = this.refreshTokens.get(id);
    if (!existing) {
      return;
    }
    this.refreshTokens.set(id, { ...existing, revokedAt });
  }

  async revokeRefreshTokenFamily(familyId: string, revokedAt: Date): Promise<void> {
    for (const [id, token] of this.refreshTokens.entries()) {
      if (token.familyId === familyId && token.revokedAt === null) {
        this.refreshTokens.set(id, { ...token, revokedAt });
      }
    }
  }

  async rotateRefreshToken(input: {
    oldTokenId: string;
    userId: string;
    newTokenHash: string;
    familyId: string;
    expiresAt: Date;
    now: Date;
  }): Promise<RefreshTokenRecord> {
    await this.revokeRefreshToken(input.oldTokenId, input.now);
    return this.createRefreshToken({
      userId: input.userId,
      tokenHash: input.newTokenHash,
      familyId: input.familyId,
      expiresAt: input.expiresAt,
    });
  }

  async getAdminRoles(userId: string): Promise<AdminSubRole[]> {
    return [...(this.adminRoles.get(userId) ?? [])];
  }

  async listAdminUsers(
    page: number,
    limit: number,
  ): Promise<{ items: AdminUserWithRoles[]; total: number }> {
    const allAdmins = Array.from(this.users.values())
      .filter((user) => user.primaryRole === 'admin')
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((user) => ({
        ...user,
        roles: [...(this.adminRoles.get(user.id) ?? [])],
      }));

    const start = (page - 1) * limit;
    return {
      items: allAdmins.slice(start, start + limit),
      total: allAdmins.length,
    };
  }

  async createAdminUser(input: {
    email: string;
    passwordHash: string;
    roles: AdminSubRole[];
  }): Promise<AdminUserWithRoles> {
    const normalizedEmail = input.email.toLowerCase();
    const now = new Date();
    const user: UserRecord = {
      id: randomUUID(),
      phone: null,
      email: normalizedEmail,
      passwordHash: input.passwordHash,
      primaryRole: 'admin',
      status: 'active',
      preferredLanguage: 'en',
      createdAt: now,
      updatedAt: now,
    };
    const uniqueRoles = Array.from(new Set(input.roles));
    this.users.set(user.id, user);
    this.adminRoles.set(user.id, uniqueRoles);

    return {
      ...user,
      roles: [...uniqueRoles],
    };
  }

  async updateAdminUser(
    id: string,
    input: { status?: UserStatus; roles?: AdminSubRole[] },
  ): Promise<AdminUserWithRoles | null> {
    const existing = this.users.get(id);
    if (!existing || existing.primaryRole !== 'admin') {
      return null;
    }

    const updatedUser: UserRecord = {
      ...existing,
      status: input.status ?? existing.status,
      updatedAt: new Date(),
    };
    this.users.set(id, updatedUser);

    let nextRoles = [...(this.adminRoles.get(id) ?? [])];
    if (input.roles !== undefined) {
      nextRoles = Array.from(new Set(input.roles));
      this.adminRoles.set(id, nextRoles);
    }

    return {
      ...updatedUser,
      roles: [...nextRoles],
    };
  }

  async createAuditLog(input: {
    actorUserId: string | null;
    actorRole: string;
    action: string;
    targetType: string;
    targetId?: string | null;
    metadata?: unknown;
    requestId?: string | null;
  }): Promise<AuditLogRecord> {
    const record: AuditLogRecord = {
      id: randomUUID(),
      actorUserId: input.actorUserId,
      actorRole: input.actorRole,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      metadata: input.metadata ?? {},
      requestId: input.requestId ?? null,
      createdAt: new Date(),
    };
    this.auditLogs.push(record);
    return { ...record };
  }

  async listAuditLogs(
    page: number,
    limit: number,
  ): Promise<{ items: AuditLogRecord[]; total: number }> {
    const sorted = [...this.auditLogs].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
    const start = (page - 1) * limit;
    return {
      items: sorted.slice(start, start + limit).map((item) => ({ ...item })),
      total: sorted.length,
    };
  }
}
