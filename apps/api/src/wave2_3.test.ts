import {
  BookingDetailSchema,
  BookingExtraSchema,
  CashSettlementSchema,
  ChecklistSchema,
  CouponSchema,
  DashboardSummarySchema,
  DataRequestSchema,
  InvoiceSchema,
  PaymentRecordSchema,
  PayoutSummarySchema,
  PlatformSettingsSchema,
  ProviderEarningsResponseSchema,
  ProviderJobSummarySchema,
  RatingSchema,
  RefundSchema,
  ReportSummaryRowSchema,
  SosAlertSchema,
  TicketSchema,
} from '@pariseva/shared';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createLogger } from './logger.js';
import { InMemoryAuthStore } from './repositories/authStore.js';
import { InMemoryDomainStore } from './repositories/inMemoryDomainStore.js';
import { hashPassword } from './services/crypto.js';
import { LocalFileStorage } from './services/files.js';
import { generateGstInvoicePdf } from './services/invoice.js';
import { InMemoryJobQueue } from './services/jobs.js';
import type { PushPayload, PushSender } from './services/notifications.js';
import { assertBalancedLedger, buildBalancedBookingLedger } from './services/paymentProvider.js';
import { attachTrackingSocketServer, TrackingRealtimePublisher } from './services/realtime.js';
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

class CapturingPushSender implements PushSender {
  public readonly payloads: PushPayload[] = [];

  async sendPush(payload: PushPayload): Promise<void> {
    this.payloads.push(payload);
  }
}

let tempUploadDir: string;

beforeAll(async () => {
  tempUploadDir = await mkdtemp(join(tmpdir(), 'pariseva-wave23-test-'));
});

afterAll(async () => {
  if (tempUploadDir) {
    await rm(tempUploadDir, { recursive: true, force: true });
  }
});

function setupTestEnv(
  options: { rateLimit?: { windowMs: number; maxRequests: number } | false } = {},
) {
  const config = loadConfig({
    NODE_ENV: 'test',
    API_PORT: '4000',
    LOG_LEVEL: 'silent',
    CORS_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: 'postgresql://pariseva:pariseva@localhost:5432/pariseva',
    SMTP_HOST: 'localhost',
    SMTP_PORT: '1025',
    JWT_SECRET: 'wave23_test_jwt_secret_minimum_16_chars',
    ENCRYPTION_KEY: 'wave23_test_enc_secret_minimum_16_chars',
    UPLOAD_DIR: tempUploadDir,
    SEED_ADMIN_EMAIL: 'admin@pariseva.local',
    SEED_ADMIN_PASSWORD: 'Admin@12345',
  });

  const logger = createLogger('silent');
  const authStore = new InMemoryAuthStore();
  const domainStore = new InMemoryDomainStore({
    authStore,
    encryptionSecret: config.ENCRYPTION_KEY,
  });
  const smsSender = new CapturingSmsSender();
  const pushSender = new CapturingPushSender();
  const fileStorage = new LocalFileStorage(tempUploadDir);
  const jobQueue = new InMemoryJobQueue({
    deps: { domainStore, pushSender, fileStorage, logger },
    autoProcessImmediate: true,
  });
  const realtime = new TrackingRealtimePublisher();

  const app = createApp({
    config,
    logger,
    authStore,
    domainStore,
    smsSender,
    pushSender,
    fileStorage,
    jobQueue,
    realtime,
    rateLimit: options.rateLimit,
    checkDatabase: async () => true,
  });

  return { app, config, logger, authStore, domainStore, smsSender, pushSender, jobQueue, realtime };
}

async function loginMobile(
  app: ReturnType<typeof createApp>,
  smsSender: CapturingSmsSender,
  phone: string,
  role: 'customer' | 'provider',
) {
  const reqRes = await request(app).post('/v1/auth/otp/request').send({ phone, role });
  expect(reqRes.status).toBe(200);
  const otp = smsSender.latestOtpFor(phone.startsWith('+') ? phone : `+91${phone}`);
  const verifyRes = await request(app).post('/v1/auth/otp/verify').send({ phone, otp, role });
  expect(verifyRes.status).toBe(200);
  return {
    accessToken: verifyRes.body.accessToken as string,
    userId: verifyRes.body.user.id as string,
  };
}

async function loginAdmin(
  app: ReturnType<typeof createApp>,
  authStore: InMemoryAuthStore,
  email: string,
  roles: Array<'super_admin' | 'operations' | 'support' | 'finance' | 'catalog' | 'verifier'>,
) {
  const password = 'Admin@12345';
  const passwordHash = await hashPassword(password);
  const created = await authStore.createAdminUser({ email, passwordHash, roles });
  const res = await request(app).post('/v1/admin/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return {
    accessToken: res.body.accessToken as string,
    userId: created.id,
  };
}

async function onboardAndActivateProvider(params: {
  app: ReturnType<typeof createApp>;
  smsSender: CapturingSmsSender;
  verifierToken: string;
  phone: string;
  areaId: string;
  categoryId: string;
  fullName?: string;
}) {
  const { app, smsSender, verifierToken, phone, areaId, categoryId, fullName } = params;
  const prov = await loginMobile(app, smsSender, phone, 'provider');
  if (fullName) {
    await request(app)
      .patch('/v1/me')
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ fullName, acceptTerms: true });
  }

  await request(app)
    .put('/v1/provider/preferences')
    .set('Authorization', `Bearer ${prov.accessToken}`)
    .send({
      areaIds: [areaId],
      categoryIds: [categoryId],
      bankAccount: {
        accountHolder: fullName ?? 'Partner',
        accountNumber: '123456789012',
        ifsc: 'SBIN0001234',
      },
    });

  const fileRes = await request(app)
    .post('/v1/files')
    .set('Authorization', `Bearer ${prov.accessToken}`)
    .send({
      fileName: 'aadhaar.pdf',
      mimeType: 'application/pdf',
      visibility: 'private',
      base64Data: Buffer.from('%PDF-1.4 sample').toString('base64'),
    });
  expect(fileRes.status).toBe(201);

  const docRes = await request(app)
    .post('/v1/provider/documents')
    .set('Authorization', `Bearer ${prov.accessToken}`)
    .send({
      docType: 'aadhaar',
      fileId: fileRes.body.id,
      documentNumber: '123456789012',
    });
  expect(docRes.status).toBe(201);

  const subRes = await request(app)
    .post('/v1/provider/submit')
    .set('Authorization', `Bearer ${prov.accessToken}`)
    .send({ acceptPartnerTerms: true });
  expect(subRes.status).toBe(200);

  const revRes = await request(app)
    .post(`/v1/admin/providers/${prov.userId}/documents/${docRes.body.id}/review`)
    .set('Authorization', `Bearer ${verifierToken}`)
    .send({ decision: 'approved' });
  expect(revRes.status).toBe(200);

  const actRes = await request(app)
    .post(`/v1/admin/providers/${prov.userId}/activate`)
    .set('Authorization', `Bearer ${verifierToken}`)
    .send({ reason: 'Approved' });
  expect(actRes.status).toBe(200);

  return prov;
}

async function seedCatalogAndBooking(
  env: ReturnType<typeof setupTestEnv>,
  superToken: string,
  customerToken: string,
  options: { couponCode?: string } = {},
) {
  const { app } = env;
  const areaRes = await request(app)
    .post('/v1/admin/areas')
    .set('Authorization', `Bearer ${superToken}`)
    .send({ name: 'Kolkata South', areaType: 'city', pincodes: ['700029'] });
  const areaId = areaRes.body.id as string;

  const catRes = await request(app)
    .post('/v1/admin/categories')
    .set('Authorization', `Bearer ${superToken}`)
    .send({ slug: `cat-${randomUUID().slice(0, 6)}`, nameEn: 'Plumbing', commissionBps: 2000 });
  const categoryId = catRes.body.id as string;

  const svcRes = await request(app)
    .post('/v1/admin/services')
    .set('Authorization', `Bearer ${superToken}`)
    .send({
      categoryId,
      slug: `svc-${randomUUID().slice(0, 6)}`,
      nameEn: 'Pipe Repair',
      description: 'Fix leaking pipe',
      durationMinutes: 60,
      gstRateBps: 1800,
      visitingChargePaise: 0,
    });
  const serviceId = svcRes.body.id as string;

  await request(app)
    .put('/v1/admin/service-prices')
    .set('Authorization', `Bearer ${superToken}`)
    .send({ serviceId, areaId, basePricePaise: 100000, isActive: true });

  await request(app)
    .post('/v1/admin/slot-rules')
    .set('Authorization', `Bearer ${superToken}`)
    .send({
      areaId,
      categoryId,
      dayOfWeek: 1,
      startTime: '10:00',
      endTime: '14:00',
      slotMinutes: 60,
      capacity: 10,
    });

  const addrRes = await request(app)
    .post('/v1/addresses')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      label: 'home',
      pincode: '700029',
      houseNo: '15B',
      street: 'Rashbehari Ave',
      lat: 22.517,
      lng: 88.353,
      isDefault: true,
    });
  expect(addrRes.status).toBe(201);

  const bookRes = await request(app)
    .post('/v1/bookings')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      addressId: addrRes.body.id,
      categoryId,
      slotDate: '2026-12-14',
      slotStart: '10:00',
      slotEnd: '11:00',
      items: [{ serviceId, quantity: 1, optionIds: [] }],
      ...(options.couponCode ? { couponCode: options.couponCode } : {}),
    });

  return { areaId, categoryId, serviceId, addressId: addrRes.body.id as string, bookRes };
}

describe('Wave 2 Step 5: Atomic Dispatch, Concurrency & Provider Onboarding Guard', () => {
  it('blocks unapproved providers (403) and allows exactly 1 of 10 concurrent providers to accept a booking', async () => {
    const env = setupTestEnv();
    const { app, authStore, smsSender } = env;
    const superAdmin = await loginAdmin(app, authStore, 'super-w2@pariseva.local', ['super_admin']);
    const customer = await loginMobile(app, smsSender, '9800000001', 'customer');

    // Create an unapproved (draft) provider
    const unapprovedProvider = await loginMobile(app, smsSender, '9800000099', 'provider');

    const { areaId, categoryId, bookRes } = await seedCatalogAndBooking(
      env,
      superAdmin.accessToken,
      customer.accessToken,
    );
    expect(bookRes.status).toBe(201);
    const booking = BookingDetailSchema.parse(bookRes.body);

    // Unapproved provider cannot list jobs or accept jobs -> 403
    const unapprovedList = await request(app)
      .get('/v1/provider/jobs')
      .set('Authorization', `Bearer ${unapprovedProvider.accessToken}`);
    expect(unapprovedList.status).toBe(403);

    const unapprovedAccept = await request(app)
      .post(`/v1/provider/jobs/${booking.id}/accept`)
      .set('Authorization', `Bearer ${unapprovedProvider.accessToken}`);
    expect(unapprovedAccept.status).toBe(403);

    // Activate 10 providers and set all 10 online
    const providers = [];
    for (let i = 0; i < 10; i += 1) {
      const prov = await onboardAndActivateProvider({
        app,
        smsSender,
        verifierToken: superAdmin.accessToken,
        phone: `98100000${String(i).padStart(2, '0')}`,
        areaId,
        categoryId,
        fullName: `Partner ${i}`,
      });
      const onlineRes = await request(app)
        .post('/v1/provider/online')
        .set('Authorization', `Bearer ${prov.accessToken}`)
        .send({ isOnline: true });
      expect(onlineRes.status).toBe(200);
      expect(onlineRes.body.isOnline).toBe(true);
      providers.push(prov);
    }

    // All 10 providers see the open job
    const feedRes = await request(app)
      .get('/v1/provider/jobs')
      .set('Authorization', `Bearer ${providers[0]!.accessToken}`);
    expect(feedRes.status).toBe(200);
    const jobsFeed = z.array(ProviderJobSummarySchema).parse(feedRes.body);
    expect(jobsFeed.some((j) => j.bookingId === booking.id)).toBe(true);

    // 10 concurrent accept calls -> exactly 1 gets 200, 9 get 409
    const acceptResults = await Promise.all(
      providers.map((p) =>
        request(app)
          .post(`/v1/provider/jobs/${booking.id}/accept`)
          .set('Authorization', `Bearer ${p.accessToken}`),
      ),
    );

    const okResults = acceptResults.filter((r) => r.status === 200);
    const conflictResults = acceptResults.filter((r) => r.status === 409);
    expect(okResults).toHaveLength(1);
    expect(conflictResults).toHaveLength(9);

    const acceptedBooking = BookingDetailSchema.parse(okResults[0]!.body);
    expect(acceptedBooking.status).toBe('assigned');
    expect(acceptedBooking.providerId).not.toBeNull();
  });

  it('supports admin unassigned queue and admin assignment with notifications', async () => {
    const env = setupTestEnv();
    const { app, authStore, smsSender, pushSender } = env;
    const superAdmin = await loginAdmin(app, authStore, 'ops-w2@pariseva.local', ['super_admin']);
    const customer = await loginMobile(app, smsSender, '9800000002', 'customer');

    const { areaId, categoryId, bookRes } = await seedCatalogAndBooking(
      env,
      superAdmin.accessToken,
      customer.accessToken,
    );
    const booking = BookingDetailSchema.parse(bookRes.body);

    const unassignedRes = await request(app)
      .get('/v1/admin/dispatch/unassigned')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`);
    expect(unassignedRes.status).toBe(200);
    expect(unassignedRes.body.some((b: { id: string }) => b.id === booking.id)).toBe(true);

    const prov = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: superAdmin.accessToken,
      phone: '9822000011',
      areaId,
      categoryId,
      fullName: 'Assigned Partner',
    });

    const prevPayloads = pushSender.payloads.length;
    const assignRes = await request(app)
      .post(`/v1/admin/bookings/${booking.id}/assign`)
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({ providerId: prov.userId, reason: 'Manual ops dispatch' });
    expect(assignRes.status).toBe(200);
    expect(BookingDetailSchema.parse(assignRes.body).providerId).toBe(prov.userId);
    expect(pushSender.payloads.length - prevPayloads).toBeGreaterThanOrEqual(2);
  });
});

describe('Wave 2 Step 6: Execution OTPs, Offline Idempotency, Extras, SOS & Socket.IO', () => {
  it('enforces start/end OTPs, clientEventId idempotency, extras approval, SOS & checklists', async () => {
    const env = setupTestEnv();
    const { app, authStore, smsSender } = env;
    const superAdmin = await loginAdmin(app, authStore, 'exec-w2@pariseva.local', ['super_admin']);
    const customer = await loginMobile(app, smsSender, '9800000003', 'customer');

    const { areaId, categoryId, serviceId, bookRes } = await seedCatalogAndBooking(
      env,
      superAdmin.accessToken,
      customer.accessToken,
    );
    const booking = BookingDetailSchema.parse(bookRes.body);
    const startOtp = booking.startOtp!;
    const endOtp = booking.endOtp!;

    const prov = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: superAdmin.accessToken,
      phone: '9833000011',
      areaId,
      categoryId,
      fullName: 'Exec Partner',
    });

    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/accept`)
      .set('Authorization', `Bearer ${prov.accessToken}`);

    // Checklist creation
    const chkRes = await request(app)
      .post('/v1/admin/checklists')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({ serviceId, items: ['Check water valve', 'Test pressure'] });
    expect(chkRes.status).toBe(201);
    expect(ChecklistSchema.parse(chkRes.body).items).toHaveLength(2);

    // on_the_way with clientEventId idempotency
    const eventId = randomUUID();
    const r1 = await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'on_the_way', clientEventId: eventId });
    expect(r1.status).toBe(200);
    expect(r1.body.status).toBe('on_the_way');

    // Replay same clientEventId -> 200 idempotent!
    const r1Replay = await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'on_the_way', clientEventId: eventId });
    expect(r1Replay.status).toBe(200);
    expect(r1Replay.body.status).toBe('on_the_way');

    // arrived
    const r2 = await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'arrived' });
    expect(r2.status).toBe(200);

    // Missing start OTP rejected -> 400
    const missingStartOtp = await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'in_progress' });
    expect(missingStartOtp.status).toBe(400);

    // Wrong start OTP rejected -> 400
    const wrongStartOtp = await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'in_progress', otp: startOtp === '0000' ? '9999' : '0000' });
    expect(wrongStartOtp.status).toBe(400);

    // Valid start OTP -> in_progress
    const r3 = await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'in_progress', otp: startOtp });
    expect(r3.status).toBe(200);
    expect(r3.body.status).toBe('in_progress');

    // Add & approve booking extra
    const extraRes = await request(app)
      .post(`/v1/bookings/${booking.id}/extras`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ title: 'Brass Elbow', quantity: 2, unitPricePaise: 5000 });
    expect(extraRes.status).toBe(201);
    const extra = BookingExtraSchema.parse(extraRes.body);

    const approveExtra = await request(app)
      .post(`/v1/bookings/${booking.id}/extras/${extra.id}/respond`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ decision: 'approved' });
    expect(approveExtra.status).toBe(200);
    expect(approveExtra.body.status).toBe('approved');

    // Trigger SOS & resolve
    const sosRes = await request(app)
      .post('/v1/sos')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ bookingId: booking.id, lat: 22.52, lng: 88.35, note: 'Urgent help' });
    expect(sosRes.status).toBe(201);
    const sos = SosAlertSchema.parse(sosRes.body);

    const resolveRes = await request(app)
      .post(`/v1/admin/sos/${sos.id}/resolve`)
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({ status: 'resolved' });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.status).toBe('resolved');

    // Wrong end OTP rejected -> 400
    const wrongEndOtp = await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'completed', otp: endOtp === '1111' ? '2222' : '1111' });
    expect(wrongEndOtp.status).toBe(400);

    // Valid end OTP + checklist responses -> completed
    const r4 = await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({
        status: 'completed',
        otp: endOtp,
        checklistResponses: { 'Check water valve': true, 'Test pressure': true },
      });
    expect(r4.status).toBe(200);
    expect(r4.body.status).toBe('completed');
    expect(r4.body.extrasPaise).toBe(10000);
  });

  it('enforces Socket.IO /tracking JWT auth, booking room authorization, and broadcasts location:ping', async () => {
    const env = setupTestEnv();
    const { app, config, logger, authStore, domainStore, smsSender, realtime } = env;
    const superAdmin = await loginAdmin(app, authStore, 'sock-w2@pariseva.local', ['super_admin']);
    const customer = await loginMobile(app, smsSender, '9800000004', 'customer');
    const outsider = await loginMobile(app, smsSender, '9800000005', 'customer');

    const { areaId, categoryId, bookRes } = await seedCatalogAndBooking(
      env,
      superAdmin.accessToken,
      customer.accessToken,
    );
    const booking = BookingDetailSchema.parse(bookRes.body);
    const prov = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: superAdmin.accessToken,
      phone: '9833000099',
      areaId,
      categoryId,
      fullName: 'Socket Partner',
    });
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/accept`)
      .set('Authorization', `Bearer ${prov.accessToken}`);

    const httpServer = createServer(app);
    const socketSrv = attachTrackingSocketServer(httpServer, {
      jwtSecret: config.JWT_SECRET,
      authStore,
      domainStore,
      logger,
      publisher: realtime,
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}/tracking`;

    let custSocket: ClientSocket | null = null;
    let outsiderSocket: ClientSocket | null = null;
    let provSocket: ClientSocket | null = null;

    try {
      custSocket = ioClient(baseUrl, {
        auth: { token: customer.accessToken },
        transports: ['websocket'],
      });
      outsiderSocket = ioClient(baseUrl, {
        auth: { token: outsider.accessToken },
        transports: ['websocket'],
      });
      provSocket = ioClient(baseUrl, {
        auth: { token: prov.accessToken },
        transports: ['websocket'],
      });

      await Promise.all([
        new Promise<void>((res) => custSocket!.on('connect', () => res())),
        new Promise<void>((res) => outsiderSocket!.on('connect', () => res())),
        new Promise<void>((res) => provSocket!.on('connect', () => res())),
      ]);

      // Outsider cannot join booking room
      const outsiderJoin = await new Promise<{ ok: boolean; code?: string }>((res) =>
        outsiderSocket!.emit('join:booking', { bookingId: booking.id }, res),
      );
      expect(outsiderJoin.ok).toBe(false);
      expect(outsiderJoin.code).toBe('FORBIDDEN');

      // Customer joins booking room
      const custJoin = await new Promise<{ ok: boolean }>((res) =>
        custSocket!.emit('join:booking', { bookingId: booking.id }, res),
      );
      expect(custJoin.ok).toBe(true);

      const locationPromise = new Promise<{ bookingId: string; lat: number; lng: number }>(
        (resolve) => {
          custSocket!.once('provider:location', (payload) => resolve(payload));
        },
      );

      // Provider sends location:ping
      const pingAck = await new Promise<{ ok: boolean }>((res) =>
        provSocket!.emit('location:ping', { bookingId: booking.id, lat: 22.525, lng: 88.361 }, res),
      );
      expect(pingAck.ok).toBe(true);

      const receivedLoc = await locationPromise;
      expect(receivedLoc.bookingId).toBe(booking.id);
      expect(receivedLoc.lat).toBe(22.525);
      expect(receivedLoc.lng).toBe(88.361);
    } finally {
      custSocket?.disconnect();
      outsiderSocket?.disconnect();
      provSocket?.disconnect();
      await socketSrv.io.close();
      httpServer.close();
    }
  });
});

describe('Wave 2 Step 7: Double-Entry Ledger, PDF Invoice, Payouts & Finance RBAC', () => {
  it('enforces balanced ledger entries, valid PDF invoice, payout matching earnings, and finance RBAC', async () => {
    const linesCash = buildBalancedBookingLedger({
      totalPaise: 118000,
      commissionPaise: 20000,
      gstPaise: 18000,
      method: 'cash',
    });
    expect(() => assertBalancedLedger(linesCash)).not.toThrow();

    const env = setupTestEnv();
    const { app, authStore, domainStore, smsSender } = env;
    const superAdmin = await loginAdmin(app, authStore, 'fin-super@pariseva.local', [
      'super_admin',
    ]);
    const opsAdmin = await loginAdmin(app, authStore, 'fin-ops@pariseva.local', ['operations']);
    const financeAdmin = await loginAdmin(app, authStore, 'fin-only@pariseva.local', ['finance']);
    const customer = await loginMobile(app, smsSender, '9800000006', 'customer');

    const { areaId, categoryId, bookRes } = await seedCatalogAndBooking(
      env,
      superAdmin.accessToken,
      customer.accessToken,
    );
    const booking = BookingDetailSchema.parse(bookRes.body);

    const prov = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: superAdmin.accessToken,
      phone: '9844000011',
      areaId,
      categoryId,
      fullName: 'Finance Partner',
    });

    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/accept`)
      .set('Authorization', `Bearer ${prov.accessToken}`);
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'on_the_way' });
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'arrived' });
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'in_progress', otp: booking.startOtp });
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'completed', otp: booking.endOtp });

    // Record UPI payment & customer confirm
    const recPayRes = await request(app)
      .post(`/v1/provider/jobs/${booking.id}/payment`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ method: 'upi', amountPaise: booking.totalPaise });
    expect(recPayRes.status).toBe(201);
    expect(PaymentRecordSchema.parse(recPayRes.body).status).toBe('collected_by_provider');

    const confPayRes = await request(app)
      .post(`/v1/bookings/${booking.id}/payment/confirm`)
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(confPayRes.status).toBe(200);
    expect(PaymentRecordSchema.parse(confPayRes.body).status).toBe('confirmed_by_customer');

    // Verify ledger entries balance
    const ledger = await domainStore.listBookingLedgerEntries(booking.id);
    expect(ledger.length).toBeGreaterThanOrEqual(2);
    const totalDebits = ledger
      .filter((e) => e.direction === 'debit')
      .reduce((s, e) => s + e.amountPaise, 0);
    const totalCredits = ledger
      .filter((e) => e.direction === 'credit')
      .reduce((s, e) => s + e.amountPaise, 0);
    expect(totalDebits).toBe(totalCredits);
    expect(totalDebits).toBe(booking.totalPaise);

    // JSON Invoice + PDF Invoice (%PDF header)
    const invJsonRes = await request(app)
      .get(`/v1/bookings/${booking.id}/invoice`)
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(invJsonRes.status).toBe(200);
    expect(InvoiceSchema.parse(invJsonRes.body).totalPaise).toBe(booking.totalPaise);

    const invPdfRes = await request(app)
      .get(`/v1/bookings/${booking.id}/invoice?format=pdf`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(invPdfRes.status).toBe(200);
    expect(invPdfRes.headers['content-type']).toContain('application/pdf');
    expect((invPdfRes.body as Buffer).subarray(0, 4).toString('ascii')).toBe('%PDF');

    // Direct PDF helper check
    const pdfBuf = await generateGstInvoicePdf({
      invoiceNumber: 'INV-TEST-1',
      issuedAt: new Date().toISOString(),
      bookingCode: booking.bookingCode,
      items: [
        { title: 'Pipe Repair', quantity: 1, unitPricePaise: 100000, lineTotalPaise: 100000 },
      ],
      subtotalPaise: 100000,
      discountPaise: 0,
      visitingChargePaise: 0,
      extrasPaise: 0,
      gstPaise: 18000,
      totalPaise: 118000,
      gstBreakup: {
        taxableValuePaise: 100000,
        cgstPaise: 9000,
        sgstPaise: 9000,
        totalGstPaise: 18000,
      },
    });
    expect(pdfBuf.subarray(0, 4).toString('ascii')).toBe('%PDF');

    // Provider earnings check
    const earnRes = await request(app)
      .get('/v1/provider/earnings')
      .set('Authorization', `Bearer ${prov.accessToken}`);
    expect(earnRes.status).toBe(200);
    const earnings = ProviderEarningsResponseSchema.parse(earnRes.body);
    expect(earnings.totalEarnedPaise).toBe(100000);
    expect(earnings.commissionDeductedPaise).toBe(20000);
    expect(earnings.netPayableToProviderPaise).toBe(80000);

    // Non-finance admin rejected from payout run -> 403
    const opsPayoutRes = await request(app)
      .post('/v1/admin/payouts/run')
      .set('Authorization', `Bearer ${opsAdmin.accessToken}`)
      .send({
        periodStart: new Date(Date.now() - 86_400_000).toISOString(),
        periodEnd: new Date(Date.now() + 86_400_000).toISOString(),
      });
    expect(opsPayoutRes.status).toBe(403);

    // Finance admin runs payout -> matches provider earnings!
    const runPayoutRes = await request(app)
      .post('/v1/admin/payouts/run')
      .set('Authorization', `Bearer ${financeAdmin.accessToken}`)
      .send({
        periodStart: new Date(Date.now() - 86_400_000).toISOString(),
        periodEnd: new Date(Date.now() + 86_400_000).toISOString(),
      });
    expect(runPayoutRes.status).toBe(201);
    const payout = PayoutSummarySchema.parse(runPayoutRes.body);
    expect(payout.items).toHaveLength(1);
    expect(payout.items![0]!.netPaise).toBe(earnings.netPayableToProviderPaise);

    // CSV export + mark paid + cash settlement + refund
    const csvRes = await request(app)
      .get(`/v1/admin/payouts/${payout.id}/export`)
      .set('Authorization', `Bearer ${financeAdmin.accessToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('providerId,grossPaise,commissionPaise');
    expect(csvRes.text).toContain(prov.userId);

    const paidRes = await request(app)
      .post(`/v1/admin/payouts/${payout.id}/mark-paid`)
      .set('Authorization', `Bearer ${financeAdmin.accessToken}`)
      .send({ bankReference: 'NEFT-123456' });
    expect(paidRes.status).toBe(200);
    expect(paidRes.body.status).toBe('paid');

    const settleRes = await request(app)
      .post('/v1/admin/settlements')
      .set('Authorization', `Bearer ${financeAdmin.accessToken}`)
      .send({ providerId: prov.userId, amountPaise: 5000, reference: 'CASH-DEP-1' });
    expect(settleRes.status).toBe(201);
    expect(CashSettlementSchema.parse(settleRes.body).amountPaise).toBe(5000);

    const refundRes = await request(app)
      .post('/v1/admin/refunds')
      .set('Authorization', `Bearer ${financeAdmin.accessToken}`)
      .send({ bookingId: booking.id, amountPaise: 10000, reason: 'Partial goodwill refund' });
    expect(refundRes.status).toBe(201);
    expect(RefundSchema.parse(refundRes.body).status).toBe('completed');
  });
});

describe('Wave 3 Steps 8–10: Ratings, Tiers, Support Actions, Coupons, Reports, Rate Limit & DPDP', () => {
  it('updates provider_stats & tier on rating, executes support actions, enforces coupon single-use, exports CSV reports & handles DPDP', async () => {
    const env = setupTestEnv();
    const { app, authStore, smsSender } = env;
    const superAdmin = await loginAdmin(app, authStore, 'w3-super@pariseva.local', ['super_admin']);
    const supportAdmin = await loginAdmin(app, authStore, 'w3-support@pariseva.local', ['support']);
    const customer = await loginMobile(app, smsSender, '9800000007', 'customer');

    // Update tier thresholds so 1 completed job + >= 4.0 rating promotes to silver
    const settingsRes = await request(app)
      .patch('/v1/admin/settings')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({ silverMinJobs: 1, silverMinRating: 4.0, goldMinJobs: 5, goldMinRating: 4.8 });
    expect(settingsRes.status).toBe(200);
    expect(PlatformSettingsSchema.parse(settingsRes.body).silverMinJobs).toBe(1);

    // Create single-use coupon
    const couponRes = await request(app)
      .post('/v1/admin/coupons')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({
        code: 'ONCE100',
        discountType: 'flat',
        value: 10000,
        minOrderPaise: 50000,
        perUserLimit: 1,
        totalLimit: 50,
        startsAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2028-12-31T00:00:00.000Z',
      });
    expect(couponRes.status).toBe(201);
    expect(CouponSchema.parse(couponRes.body).code).toBe('ONCE100');

    // Customer sees offer in /v1/offers
    const offersRes = await request(app).get('/v1/offers');
    expect(offersRes.status).toBe(200);
    expect(offersRes.body.some((c: { code: string }) => c.code === 'ONCE100')).toBe(true);

    // First booking using ONCE100 succeeds
    const { areaId, categoryId, serviceId, addressId, bookRes } = await seedCatalogAndBooking(
      env,
      superAdmin.accessToken,
      customer.accessToken,
      { couponCode: 'ONCE100' },
    );
    expect(bookRes.status).toBe(201);
    const booking = BookingDetailSchema.parse(bookRes.body);
    expect(booking.discountPaise).toBe(10000);

    // Second booking by same customer with ONCE100 rejected (single-use limit enforced)
    const secondCouponBook = await request(app)
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        addressId,
        categoryId,
        slotDate: '2026-12-14',
        slotStart: '11:00',
        slotEnd: '12:00',
        items: [{ serviceId, quantity: 1, optionIds: [] }],
        couponCode: 'ONCE100',
      });
    expect(secondCouponBook.status).toBe(400);
    expect(secondCouponBook.body.code).toBe('COUPON_USER_LIMIT_REACHED');

    // Complete booking with provider
    const prov = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: superAdmin.accessToken,
      phone: '9855000011',
      areaId,
      categoryId,
      fullName: 'Tier Partner',
    });
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/accept`)
      .set('Authorization', `Bearer ${prov.accessToken}`);
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'on_the_way' });
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'arrived' });
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'in_progress', otp: booking.startOtp });
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${prov.accessToken}`)
      .send({ status: 'completed', otp: booking.endOtp });

    // Customer rates booking -> provider_stats & tier updated to silver
    const ratingRes = await request(app)
      .post(`/v1/bookings/${booking.id}/rating`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ serviceStars: 5, providerStars: 5, comment: 'Great work!' });
    expect(ratingRes.status).toBe(201);
    const rating = RatingSchema.parse(ratingRes.body);

    const provListRes = await request(app)
      .get('/v1/admin/providers')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`);
    expect(provListRes.status).toBe(200);
    const ratedProv = provListRes.body.find((p: { userId: string }) => p.userId === prov.userId);
    expect(ratedProv.tier).toBe('silver');
    expect(ratedProv.avgRating).toBe(5);
    expect(ratedProv.completedJobs).toBe(1);

    // Support moderates rating & handles ticket with manual_refund + provider_suspend
    const modRes = await request(app)
      .patch(`/v1/admin/ratings/${rating.id}`)
      .set('Authorization', `Bearer ${supportAdmin.accessToken}`)
      .send({ isHidden: false });
    expect(modRes.status).toBe(200);

    const ticketRes = await request(app)
      .post('/v1/tickets')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        bookingId: booking.id,
        subject: 'Late arrival complaint',
        message: 'Partner arrived 40 mins late',
        priority: 'high',
      });
    expect(ticketRes.status).toBe(201);
    const ticket = TicketSchema.parse(ticketRes.body);

    const refundActionRes = await request(app)
      .post(`/v1/admin/tickets/${ticket.id}/actions`)
      .set('Authorization', `Bearer ${supportAdmin.accessToken}`)
      .send({ actionType: 'manual_refund', amountPaise: 5000, reason: 'Delay compensation' });
    expect(refundActionRes.status).toBe(200);
    expect(refundActionRes.body.success).toBe(true);

    const suspendActionRes = await request(app)
      .post(`/v1/admin/tickets/${ticket.id}/actions`)
      .set('Authorization', `Bearer ${supportAdmin.accessToken}`)
      .send({ actionType: 'provider_suspend', reason: 'Repeated SLA breach' });
    expect(suspendActionRes.status).toBe(200);

    const provStatusAfterSuspend = await request(app)
      .get('/v1/provider/status')
      .set('Authorization', `Bearer ${prov.accessToken}`);
    expect(provStatusAfterSuspend.body.onboardingStatus).toBe('suspended');

    // Dashboard & CSV Reports
    const dashRes = await request(app)
      .get('/v1/admin/dashboard')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`);
    expect(dashRes.status).toBe(200);
    DashboardSummarySchema.parse(dashRes.body);

    const reportJsonRes = await request(app)
      .get('/v1/admin/reports/summary')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`);
    expect(reportJsonRes.status).toBe(200);
    const reportRows = z.array(ReportSummaryRowSchema).parse(reportJsonRes.body);
    expect(reportRows.length).toBeGreaterThanOrEqual(1);

    const reportCsvRes = await request(app)
      .get('/v1/admin/reports/summary?format=csv')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`);
    expect(reportCsvRes.status).toBe(200);
    expect(reportCsvRes.headers['content-type']).toContain('text/csv');
    expect(reportCsvRes.text).toContain(
      'summaryDate,areaName,categoryName,totalBookings,completedBookings,cancelledBookings,totalValuePaise,commissionPaise,cashCollectedPaise',
    );
    expect(reportCsvRes.text).toContain('2026-12-14');

    // DPDP export & delete-request + legal docs
    const exportRes = await request(app)
      .post('/v1/me/export')
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(exportRes.status).toBe(201);
    expect(DataRequestSchema.parse(exportRes.body).requestType).toBe('export');

    const deleteRes = await request(app)
      .post('/v1/me/delete-request')
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(deleteRes.status).toBe(201);
    expect(DataRequestSchema.parse(deleteRes.body).requestType).toBe('delete');

    const privacyRes = await request(app).get('/v1/legal/privacy');
    expect(privacyRes.status).toBe(200);
    const termsRes = await request(app).get('/v1/legal/terms');
    expect(termsRes.status).toBe(200);
  });

  it('enforces sliding-window API rate limit (429)', async () => {
    const { app } = setupTestEnv({ rateLimit: { windowMs: 60_000, maxRequests: 3 } });
    for (let i = 0; i < 3; i += 1) {
      const ok = await request(app).get('/v1/offers');
      expect(ok.status).toBe(200);
    }
    const blocked = await request(app).get('/v1/offers');
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('RATE_LIMITED');
  });
});
