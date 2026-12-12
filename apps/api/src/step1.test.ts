import {
  AdminLoginResponseSchema,
  AdminUserListResponseSchema,
  AdminUserResponseSchema,
  AuditLogListResponseSchema,
  MeResponseSchema,
  OtpRequestResponseSchema,
  OtpVerifyResponseSchema,
} from '@pariseva/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { InMemoryAuthStore } from './repositories/authStore.js';
import { hashPassword, sha256Hex } from './services/crypto.js';
import type { SmsSender } from './services/sms.js';

class CapturingSmsSender implements SmsSender {
  public readonly messages: Array<{ phone: string; otp: string }> = [];

  async sendOtp(phone: string, otp: string): Promise<void> {
    this.messages.push({ phone, otp });
  }

  latestOtpFor(phone: string): string {
    const match = [...this.messages].reverse().find((msg) => msg.phone === phone);
    if (!match) {
      throw new Error(`No OTP captured for ${phone}`);
    }
    return match.otp;
  }
}

function createTestConfig() {
  return loadConfig({
    NODE_ENV: 'test',
    API_PORT: '4000',
    LOG_LEVEL: 'silent',
    CORS_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: 'postgresql://pariseva:pariseva@localhost:5432/pariseva',
    SMTP_HOST: 'localhost',
    SMTP_PORT: '1025',
    JWT_SECRET: 'test_jwt_secret_minimum_16_chars',
    SEED_ADMIN_EMAIL: 'admin@pariseva.local',
    SEED_ADMIN_PASSWORD: 'Admin@12345',
  });
}

function setupTestApp() {
  const authStore = new InMemoryAuthStore();
  const smsSender = new CapturingSmsSender();
  const config = createTestConfig();
  const app = createApp({
    config,
    authStore,
    smsSender,
    checkDatabase: async () => true,
  });

  return { app, authStore, smsSender, config };
}

describe('Step 1 Config Validation', () => {
  it('provides dev fallbacks in non-production and requires JWT_SECRET in production', () => {
    const devConfig = loadConfig({ NODE_ENV: 'development' });
    expect(devConfig.JWT_SECRET.length).toBeGreaterThanOrEqual(16);
    expect(devConfig.SEED_ADMIN_EMAIL).toBe('admin@pariseva.local');
    expect(devConfig.SEED_ADMIN_PASSWORD).toBe('Admin@12345');

    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
    expect(() => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'too_short' })).toThrow();
  });
});

describe('Step 1 Mobile OTP Auth & Token Rotation', () => {
  it('completes customer OTP request + verify without leaking OTP in HTTP body', async () => {
    const { app, smsSender } = setupTestApp();

    const reqRes = await request(app)
      .post('/v1/auth/otp/request')
      .send({ phone: '9876543210', role: 'customer' });

    expect(reqRes.status).toBe(200);
    expect(OtpRequestResponseSchema.parse(reqRes.body)).toEqual({
      expiresInSeconds: 300,
      resendCooldownSeconds: 30,
    });

    const otp = smsSender.latestOtpFor('+919876543210');
    expect(otp).toMatch(/^\d{6}$/);
    expect(JSON.stringify(reqRes.body)).not.toContain(otp);

    const verifyRes = await request(app).post('/v1/auth/otp/verify').send({
      phone: '9876543210',
      otp,
      role: 'customer',
      preferredLanguage: 'bn',
    });

    expect(verifyRes.status).toBe(200);
    const parsedVerify = OtpVerifyResponseSchema.parse(verifyRes.body);
    expect(parsedVerify.isNewUser).toBe(true);
    expect(parsedVerify.user.phone).toBe('+919876543210');
    expect(parsedVerify.user.primaryRole).toBe('customer');
    expect(parsedVerify.user.preferredLanguage).toBe('bn');

    // Second OTP login for same customer marks isNewUser=false
    await request(app)
      .post('/v1/auth/otp/request')
      .send({ phone: '+919876543210', role: 'customer' });
    const otp2 = smsSender.latestOtpFor('+919876543210');

    const verifyRes2 = await request(app).post('/v1/auth/otp/verify').send({
      phone: '+919876543210',
      otp: otp2,
      role: 'customer',
    });
    expect(verifyRes2.status).toBe(200);
    expect(verifyRes2.body.isNewUser).toBe(false);
  });

  it('completes provider OTP signup and prevents cross-role login', async () => {
    const { app, smsSender } = setupTestApp();

    await request(app).post('/v1/auth/otp/request').send({ phone: '9123456789', role: 'provider' });
    const providerOtp = smsSender.latestOtpFor('+919123456789');

    const verifyProvider = await request(app).post('/v1/auth/otp/verify').send({
      phone: '9123456789',
      otp: providerOtp,
      role: 'provider',
    });

    expect(verifyProvider.status).toBe(200);
    expect(verifyProvider.body.isNewUser).toBe(true);
    expect(verifyProvider.body.user.primaryRole).toBe('provider');

    const meRes = await request(app)
      .get('/v1/me')
      .set('Authorization', `Bearer ${verifyProvider.body.accessToken}`);
    expect(meRes.status).toBe(200);
    const parsedMe = MeResponseSchema.parse(meRes.body);
    expect(parsedMe.providerProfile?.onboardingStatus).toBe('draft');

    // Same phone attempting customer login should be rejected
    await request(app).post('/v1/auth/otp/request').send({ phone: '9123456789', role: 'customer' });
    const crossOtp = smsSender.latestOtpFor('+919123456789');
    const crossVerify = await request(app).post('/v1/auth/otp/verify').send({
      phone: '9123456789',
      otp: crossOtp,
      role: 'customer',
    });
    expect(crossVerify.status).toBe(403);
    expect(crossVerify.body.code).toBe('ROLE_MISMATCH');
  });

  it('enforces 5 OTP requests/hour/phone rate limit (6th returns 429 OTP_RATE_LIMITED)', async () => {
    const { app } = setupTestApp();

    for (let i = 0; i < 5; i += 1) {
      const res = await request(app)
        .post('/v1/auth/otp/request')
        .send({ phone: '9800000001', role: 'customer' });
      expect(res.status).toBe(200);
    }

    const sixth = await request(app)
      .post('/v1/auth/otp/request')
      .send({ phone: '9800000001', role: 'customer' });
    expect(sixth.status).toBe(429);
    expect(sixth.body.code).toBe('OTP_RATE_LIMITED');
  });

  it('enforces 5 max OTP verification attempts and rejects expired OTPs', async () => {
    const { app, authStore, smsSender } = setupTestApp();

    await request(app).post('/v1/auth/otp/request').send({ phone: '9800000002', role: 'customer' });
    const validOtp = smsSender.latestOtpFor('+919800000002');
    const wrongOtp = validOtp === '000000' ? '999999' : '000000';

    for (let i = 0; i < 5; i += 1) {
      const attemptRes = await request(app).post('/v1/auth/otp/verify').send({
        phone: '+919800000002',
        otp: wrongOtp,
        role: 'customer',
      });
      expect(attemptRes.status).toBe(401);
      expect(attemptRes.body.code).toBe('INVALID_OTP');
    }

    // 6th attempt even with valid OTP is locked out
    const lockedRes = await request(app).post('/v1/auth/otp/verify').send({
      phone: '+919800000002',
      otp: validOtp,
      role: 'customer',
    });
    expect(lockedRes.status).toBe(429);
    expect(lockedRes.body.code).toBe('OTP_MAX_ATTEMPTS');

    // Expired OTP check
    await authStore.createOtpRequest({
      phone: '+919800000003',
      role: 'customer',
      codeHash: sha256Hex('123456'),
      expiresAt: new Date(Date.now() - 10_000),
    });

    const expiredRes = await request(app).post('/v1/auth/otp/verify').send({
      phone: '+919800000003',
      otp: '123456',
      role: 'customer',
    });
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.code).toBe('OTP_EXPIRED');
  });

  it('rotates refresh tokens and revokes entire family on token reuse', async () => {
    const { app, smsSender } = setupTestApp();

    await request(app).post('/v1/auth/otp/request').send({ phone: '9800000004', role: 'customer' });
    const otp = smsSender.latestOtpFor('+919800000004');
    const loginRes = await request(app).post('/v1/auth/otp/verify').send({
      phone: '9800000004',
      otp,
      role: 'customer',
    });
    const token1: string = loginRes.body.refreshToken;

    // Rotate token1 -> token2
    const refresh1 = await request(app).post('/v1/auth/refresh').send({ refreshToken: token1 });
    expect(refresh1.status).toBe(200);
    const token2: string = refresh1.body.refreshToken;
    expect(token2).toBeTruthy();
    expect(token2).not.toBe(token1);

    // Reuse already-rotated token1 -> 401 TOKEN_REUSE_DETECTED and revokes family
    const reuseRes = await request(app).post('/v1/auth/refresh').send({ refreshToken: token1 });
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.code).toBe('TOKEN_REUSE_DETECTED');

    // token2 (in the same family) must now also be revoked
    const token2AfterReuse = await request(app)
      .post('/v1/auth/refresh')
      .send({ refreshToken: token2 });
    expect(token2AfterReuse.status).toBe(401);
    expect(token2AfterReuse.body.code).toBe('TOKEN_REUSE_DETECTED');
  });

  it('logs out by revoking refresh token', async () => {
    const { app, smsSender } = setupTestApp();

    await request(app).post('/v1/auth/otp/request').send({ phone: '9800000005', role: 'customer' });
    const otp = smsSender.latestOtpFor('+919800000005');
    const loginRes = await request(app).post('/v1/auth/otp/verify').send({
      phone: '9800000005',
      otp,
      role: 'customer',
    });

    const logoutRes = await request(app)
      .post('/v1/auth/logout')
      .send({ refreshToken: loginRes.body.refreshToken });
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body).toEqual({ success: true });

    const secondLogout = await request(app)
      .post('/v1/auth/logout')
      .send({ refreshToken: loginRes.body.refreshToken });
    expect(secondLogout.status).toBe(401);
    expect(secondLogout.body.code).toBe('INVALID_REFRESH_TOKEN');
  });
});

describe('Step 1 /v1/me Profile Endpoints', () => {
  it('requires auth and updates customer profile and language', async () => {
    const { app, smsSender } = setupTestApp();

    const unauth = await request(app).get('/v1/me');
    expect(unauth.status).toBe(401);
    expect(unauth.body.code).toBe('UNAUTHORIZED');

    await request(app).post('/v1/auth/otp/request').send({ phone: '9800000006', role: 'customer' });
    const otp = smsSender.latestOtpFor('+919800000006');
    const verifyRes = await request(app).post('/v1/auth/otp/verify').send({
      phone: '9800000006',
      otp,
      role: 'customer',
    });
    const accessToken: string = verifyRes.body.accessToken;

    const getRes = await request(app).get('/v1/me').set('Authorization', `Bearer ${accessToken}`);
    expect(getRes.status).toBe(200);
    expect(MeResponseSchema.parse(getRes.body).customerProfile?.fullName).toBe('');

    const patchRes = await request(app)
      .patch('/v1/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        fullName: 'Ananya Sen',
        email: 'ananya@example.com',
        gender: 'female',
        preferredLanguage: 'hi',
        acceptTerms: true,
      });

    expect(patchRes.status).toBe(200);
    const updatedMe = MeResponseSchema.parse(patchRes.body);
    expect(updatedMe.user.preferredLanguage).toBe('hi');
    expect(updatedMe.customerProfile?.fullName).toBe('Ananya Sen');
    expect(updatedMe.customerProfile?.email).toBe('ananya@example.com');
    expect(updatedMe.customerProfile?.gender).toBe('female');
    expect(updatedMe.customerProfile?.termsAcceptedAt).toBeTruthy();
  });
});

describe('Step 1 Admin Auth, RBAC, User Management & Audit Logs', () => {
  it('enforces admin login, RBAC sub-roles, user CRUD, suspension, and audit logging', async () => {
    const { app, authStore, smsSender } = setupTestApp();

    const superPasswordHash = await hashPassword('SuperPass@123');
    await authStore.createAdminUser({
      email: 'super@pariseva.local',
      passwordHash: superPasswordHash,
      roles: ['super_admin'],
    });

    // Wrong password rejected
    const badLogin = await request(app)
      .post('/v1/admin/auth/login')
      .send({ email: 'super@pariseva.local', password: 'WrongPassword1' });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.code).toBe('INVALID_CREDENTIALS');

    // Valid super_admin login
    const superLogin = await request(app)
      .post('/v1/admin/auth/login')
      .set('X-Request-Id', 'req-login-1')
      .send({ email: 'super@pariseva.local', password: 'SuperPass@123' });
    expect(superLogin.status).toBe(200);
    const parsedLogin = AdminLoginResponseSchema.parse(superLogin.body);
    expect(parsedLogin.adminRoles).toEqual(['super_admin']);
    const superToken = parsedLogin.accessToken;

    // Create an operations admin user
    const createOpsRes = await request(app)
      .post('/v1/admin/users')
      .set('Authorization', `Bearer ${superToken}`)
      .set('X-Request-Id', 'req-create-ops')
      .send({
        email: 'ops@pariseva.local',
        password: 'OpsPassword@123',
        roles: ['operations'],
      });
    expect(createOpsRes.status).toBe(201);
    const createdOps = AdminUserResponseSchema.parse(createOpsRes.body);
    expect(createdOps.user.email).toBe('ops@pariseva.local');
    expect(createdOps.user.roles).toEqual(['operations']);

    // List admin users as super_admin
    const listAdminsRes = await request(app)
      .get('/v1/admin/users?page=1&limit=10')
      .set('Authorization', `Bearer ${superToken}`);
    expect(listAdminsRes.status).toBe(200);
    const adminList = AdminUserListResponseSchema.parse(listAdminsRes.body);
    expect(adminList.total).toBe(2);

    // Log in as operations admin
    const opsLogin = await request(app)
      .post('/v1/admin/auth/login')
      .send({ email: 'ops@pariseva.local', password: 'OpsPassword@123' });
    expect(opsLogin.status).toBe(200);
    const opsToken: string = opsLogin.body.accessToken;

    // operations role CANNOT access /v1/admin/users (GET, POST, PATCH)
    const opsGetUsers = await request(app)
      .get('/v1/admin/users')
      .set('Authorization', `Bearer ${opsToken}`);
    expect(opsGetUsers.status).toBe(403);
    expect(opsGetUsers.body.code).toBe('FORBIDDEN');

    const opsCreateUser = await request(app)
      .post('/v1/admin/users')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({
        email: 'support@pariseva.local',
        password: 'SupportPass@123',
        roles: ['support'],
      });
    expect(opsCreateUser.status).toBe(403);

    // operations role CAN access /v1/admin/audit-logs
    const opsAuditLogs = await request(app)
      .get('/v1/admin/audit-logs?page=1&limit=20')
      .set('Authorization', `Bearer ${opsToken}`);
    expect(opsAuditLogs.status).toBe(200);
    const parsedLogs = AuditLogListResponseSchema.parse(opsAuditLogs.body);
    expect(parsedLogs.items.some((log) => log.action === 'ADMIN_LOGIN')).toBe(true);
    expect(parsedLogs.items.some((log) => log.action === 'ADMIN_USER_CREATED')).toBe(true);

    // Customer cannot access admin routes
    await request(app).post('/v1/auth/otp/request').send({ phone: '9800000099', role: 'customer' });
    const customerOtp = smsSender.latestOtpFor('+919800000099');
    const customerVerify = await request(app).post('/v1/auth/otp/verify').send({
      phone: '9800000099',
      otp: customerOtp,
      role: 'customer',
    });
    const customerAuditRes = await request(app)
      .get('/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${customerVerify.body.accessToken}`);
    expect(customerAuditRes.status).toBe(403);

    // super_admin suspends operations admin -> writes ADMIN_USER_UPDATED & blocks ops token
    const patchOpsRes = await request(app)
      .patch(`/v1/admin/users/${createdOps.user.id}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ status: 'suspended', roles: ['operations', 'support'] });
    expect(patchOpsRes.status).toBe(200);
    expect(patchOpsRes.body.user.status).toBe('suspended');
    expect(patchOpsRes.body.user.roles).toEqual(['operations', 'support']);

    const opsAfterSuspend = await request(app)
      .get('/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${opsToken}`);
    expect(opsAfterSuspend.status).toBe(403);
    expect(opsAfterSuspend.body.code).toBe('USER_SUSPENDED');

    // Verify all audit actions recorded
    const finalLogsRes = await request(app)
      .get('/v1/admin/audit-logs?page=1&limit=20')
      .set('Authorization', `Bearer ${superToken}`);
    expect(finalLogsRes.status).toBe(200);
    const finalLogs = AuditLogListResponseSchema.parse(finalLogsRes.body);
    const actions = finalLogs.items.map((entry) => entry.action);
    expect(actions).toContain('ADMIN_LOGIN');
    expect(actions).toContain('ADMIN_USER_CREATED');
    expect(actions).toContain('ADMIN_USER_UPDATED');
  });
});
