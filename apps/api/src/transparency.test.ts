import {
  AvailableProviderSummarySchema,
  BookingDetailSchema,
  ProviderJobSummarySchema,
} from '@pariseva/shared';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createLogger } from './logger.js';
import { InMemoryAuthStore } from './repositories/authStore.js';
import { computeReliabilityPercent, haversineKm } from './repositories/domainHelpers.js';
import { InMemoryDomainStore } from './repositories/inMemoryDomainStore.js';
import { hashPassword } from './services/crypto.js';
import { LocalFileStorage } from './services/files.js';
import { InMemoryJobQueue } from './services/jobs.js';
import type { PushPayload, PushSender } from './services/notifications.js';
import { TrackingRealtimePublisher } from './services/realtime.js';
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
  tempUploadDir = await mkdtemp(join(tmpdir(), 'pariseva-transparency-test-'));
});

afterAll(async () => {
  if (tempUploadDir) {
    await rm(tempUploadDir, { recursive: true, force: true });
  }
});

function setupTestEnv() {
  const config = loadConfig({
    NODE_ENV: 'test',
    API_PORT: '4000',
    LOG_LEVEL: 'silent',
    CORS_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: 'postgresql://pariseva:pariseva@localhost:5432/pariseva',
    SMTP_HOST: 'localhost',
    SMTP_PORT: '1025',
    JWT_SECRET: 'transparency_test_jwt_secret_16chars',
    ENCRYPTION_KEY: 'transparency_test_enc_secret_16chars',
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
    rateLimit: false,
    checkDatabase: async () => true,
  });

  return { app, authStore, domainStore, smsSender, pushSender, jobQueue };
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
) {
  const password = 'Admin@12345';
  const passwordHash = await hashPassword(password);
  const created = await authStore.createAdminUser({ email, passwordHash, roles: ['super_admin'] });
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
  fullName: string;
}) {
  const { app, smsSender, verifierToken, phone, areaId, categoryId, fullName } = params;
  const prov = await loginMobile(app, smsSender, phone, 'provider');
  await request(app)
    .patch('/v1/me')
    .set('Authorization', `Bearer ${prov.accessToken}`)
    .send({ fullName, acceptTerms: true });

  await request(app)
    .put('/v1/provider/preferences')
    .set('Authorization', `Bearer ${prov.accessToken}`)
    .send({
      areaIds: [areaId],
      categoryIds: [categoryId],
      bankAccount: {
        accountHolder: fullName,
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

  await request(app)
    .post('/v1/provider/submit')
    .set('Authorization', `Bearer ${prov.accessToken}`)
    .send({ acceptPartnerTerms: true });

  await request(app)
    .post(`/v1/admin/providers/${prov.userId}/documents/${docRes.body.id}/review`)
    .set('Authorization', `Bearer ${verifierToken}`)
    .send({ decision: 'approved' });

  const actRes = await request(app)
    .post(`/v1/admin/providers/${prov.userId}/activate`)
    .set('Authorization', `Bearer ${verifierToken}`)
    .send({ reason: 'Verified' });
  expect(actRes.status).toBe(200);

  return prov;
}

async function seedCatalog(
  app: ReturnType<typeof createApp>,
  adminToken: string,
  customerToken: string,
) {
  const areaRes = await request(app)
    .post('/v1/admin/areas')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Salt Lake', areaType: 'city', pincodes: ['700091'] });
  const areaId = areaRes.body.id as string;

  const catRes = await request(app)
    .post('/v1/admin/categories')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ slug: `elec-${randomUUID().slice(0, 6)}`, nameEn: 'Electrical', commissionBps: 2000 });
  const categoryId = catRes.body.id as string;

  const svcRes = await request(app)
    .post('/v1/admin/services')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      categoryId,
      slug: `fan-${randomUUID().slice(0, 6)}`,
      nameEn: 'Ceiling Fan Repair',
      description: 'Repair ceiling fan motor and capacitor',
      durationMinutes: 60,
      gstRateBps: 1800,
      visitingChargePaise: 5000,
    });
  const serviceId = svcRes.body.id as string;

  await request(app)
    .put('/v1/admin/service-prices')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ serviceId, areaId, basePricePaise: 50000, isActive: true });

  await request(app)
    .post('/v1/admin/slot-rules')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      areaId,
      categoryId,
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '17:00',
      slotMinutes: 60,
      capacity: 10,
    });

  const addrRes = await request(app)
    .post('/v1/addresses')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      label: 'home',
      pincode: '700091',
      houseNo: 'BF-42',
      landmark: 'Near Webel More',
      street: 'Salt Lake Sector V',
      lat: 22.5726,
      lng: 88.4339,
      isDefault: true,
    });
  expect(addrRes.status).toBe(201);

  return { areaId, categoryId, serviceId, addressId: addrRes.body.id as string };
}

describe('Marketplace Transparency & Partner Safeguards', () => {
  it('computes Haversine distance rounded to 1 decimal and reliability percent cleanly', () => {
    expect(haversineKm(22.5726, 88.4339, 22.5726, 88.4339)).toBe(0);
    const dist = haversineKm(22.5726, 88.4339, 22.5411, 88.3639);
    expect(dist).toBeGreaterThan(7);
    expect(dist).toBeLessThan(9);

    expect(computeReliabilityPercent({ completedJobs: 0 })).toBe(100);
    expect(computeReliabilityPercent({ completedJobs: 48, declinedCount: 1 })).toBe(98);
    expect(computeReliabilityPercent({ completedJobs: 0, penaltyCount: 3 })).toBe(50);
  });

  it('GET /v1/bookings/:id enforces stage-based OTP visibility for customer and hides both from provider', async () => {
    const { app, authStore, smsSender } = setupTestEnv();
    const admin = await loginAdmin(app, authStore, 'otp-admin@pariseva.local');
    const customer = await loginMobile(app, smsSender, '9870000001', 'customer');
    const { areaId, categoryId, serviceId, addressId } = await seedCatalog(
      app,
      admin.accessToken,
      customer.accessToken,
    );

    const provider = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: admin.accessToken,
      phone: '9871000001',
      areaId,
      categoryId,
      fullName: 'OTP Test Partner',
    });

    const bookRes = await request(app)
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        addressId,
        categoryId,
        slotDate: '2026-12-14',
        slotStart: '10:00',
        slotEnd: '11:00',
        items: [{ serviceId, quantity: 1, optionIds: [] }],
      });
    expect(bookRes.status).toBe(201);
    const created = BookingDetailSchema.parse(bookRes.body);
    const expectedStartOtp = created.startOtp!;
    const expectedEndOtp = created.endOtp!;

    // Confirmed: customer GET hides both OTPs
    const confirmedCust = await request(app)
      .get(`/v1/bookings/${created.id}`)
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(confirmedCust.status).toBe(200);
    expect(confirmedCust.body.startOtp).toBeNull();
    expect(confirmedCust.body.endOtp).toBeNull();

    // Accept -> assigned
    await request(app)
      .post(`/v1/provider/jobs/${created.id}/accept`)
      .set('Authorization', `Bearer ${provider.accessToken}`);

    const assignedCust = await request(app)
      .get(`/v1/bookings/${created.id}`)
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(assignedCust.body.startOtp).toBeNull();
    expect(assignedCust.body.endOtp).toBeNull();

    const assignedProv = await request(app)
      .get(`/v1/bookings/${created.id}`)
      .set('Authorization', `Bearer ${provider.accessToken}`);
    expect(assignedProv.body.startOtp).toBeUndefined();
    expect(assignedProv.body.endOtp).toBeUndefined();

    // on_the_way -> startOtp revealed to customer, endOtp hidden, provider sees neither
    await request(app)
      .post(`/v1/provider/jobs/${created.id}/status`)
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ status: 'on_the_way' });

    const onTheWayCust = await request(app)
      .get(`/v1/bookings/${created.id}`)
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(onTheWayCust.body.startOtp).toBe(expectedStartOtp);
    expect(onTheWayCust.body.endOtp).toBeNull();

    const onTheWayProv = await request(app)
      .get(`/v1/bookings/${created.id}`)
      .set('Authorization', `Bearer ${provider.accessToken}`);
    expect(onTheWayProv.body.startOtp).toBeUndefined();
    expect(onTheWayProv.body.endOtp).toBeUndefined();

    // arrived -> startOtp revealed to customer, endOtp hidden
    await request(app)
      .post(`/v1/provider/jobs/${created.id}/status`)
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ status: 'arrived' });

    const arrivedCust = await request(app)
      .get(`/v1/bookings/${created.id}`)
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(arrivedCust.body.startOtp).toBe(expectedStartOtp);
    expect(arrivedCust.body.endOtp).toBeNull();

    // in_progress -> startOtp hidden, endOtp revealed to customer; provider still sees neither
    await request(app)
      .post(`/v1/provider/jobs/${created.id}/status`)
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ status: 'in_progress', otp: expectedStartOtp });

    const inProgressCust = await request(app)
      .get(`/v1/bookings/${created.id}`)
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(inProgressCust.body.startOtp).toBeNull();
    expect(inProgressCust.body.endOtp).toBe(expectedEndOtp);

    const inProgressProv = await request(app)
      .get(`/v1/bookings/${created.id}`)
      .set('Authorization', `Bearer ${provider.accessToken}`);
    expect(inProgressProv.body.startOtp).toBeUndefined();
    expect(inProgressProv.body.endOtp).toBeUndefined();

    // completed -> both hidden again
    await request(app)
      .post(`/v1/provider/jobs/${created.id}/status`)
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ status: 'completed', otp: expectedEndOtp });

    const completedCust = await request(app)
      .get(`/v1/bookings/${created.id}`)
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(completedCust.body.startOtp).toBeNull();
    expect(completedCust.body.endOtp).toBeNull();
  });

  it('locks POST /v1/provider/online { isOnline: false } with 409 ACTIVE_JOB_IN_PROGRESS while job is active', async () => {
    const { app, authStore, smsSender } = setupTestEnv();
    const admin = await loginAdmin(app, authStore, 'lock-admin@pariseva.local');
    const customer = await loginMobile(app, smsSender, '9870000002', 'customer');
    const { areaId, categoryId, serviceId, addressId } = await seedCatalog(
      app,
      admin.accessToken,
      customer.accessToken,
    );

    const provider = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: admin.accessToken,
      phone: '9871000002',
      areaId,
      categoryId,
      fullName: 'Lock Partner',
    });

    await request(app)
      .post('/v1/provider/online')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ isOnline: true });

    const bookRes = await request(app)
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        addressId,
        categoryId,
        slotDate: '2026-12-14',
        slotStart: '10:00',
        slotEnd: '11:00',
        items: [{ serviceId, quantity: 1, optionIds: [] }],
      });
    const booking = BookingDetailSchema.parse(bookRes.body);

    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/accept`)
      .set('Authorization', `Bearer ${provider.accessToken}`);

    // Blocked while assigned
    const offlineWhileAssigned = await request(app)
      .post('/v1/provider/online')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ isOnline: false });
    expect(offlineWhileAssigned.status).toBe(409);
    expect(offlineWhileAssigned.body.code).toBe('ACTIVE_JOB_IN_PROGRESS');

    // Progress to in_progress -> still blocked
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ status: 'on_the_way' });
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ status: 'arrived' });
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ status: 'in_progress', otp: booking.startOtp });

    const offlineWhileInProgress = await request(app)
      .post('/v1/provider/online')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ isOnline: false });
    expect(offlineWhileInProgress.status).toBe(409);
    expect(offlineWhileInProgress.body.code).toBe('ACTIVE_JOB_IN_PROGRESS');

    // Complete job -> going offline succeeds
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ status: 'completed', otp: booking.endOtp });

    const offlineAfterComplete = await request(app)
      .post('/v1/provider/online')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ isOnline: false });
    expect(offlineAfterComplete.status).toBe(200);
    expect(offlineAfterComplete.body.isOnline).toBe(false);
  });

  it('GET /v1/provider/jobs and schedule return deterministic distanceKm, localityLabel, and payout breakup', async () => {
    const { app, authStore, domainStore, smsSender } = setupTestEnv();
    const admin = await loginAdmin(app, authStore, 'card-admin@pariseva.local');
    const customer = await loginMobile(app, smsSender, '9870000003', 'customer');
    const { areaId, categoryId, serviceId, addressId } = await seedCatalog(
      app,
      admin.accessToken,
      customer.accessToken,
    );

    const provider = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: admin.accessToken,
      phone: '9871000003',
      areaId,
      categoryId,
      fullName: 'Card Partner',
    });

    await request(app)
      .post('/v1/provider/online')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ isOnline: true });

    // Create first booking to record a real location ping for the provider
    const seedBookRes = await request(app)
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        addressId,
        categoryId,
        slotDate: '2026-12-14',
        slotStart: '09:00',
        slotEnd: '10:00',
        items: [{ serviceId, quantity: 1, optionIds: [] }],
      });
    const seedBooking = BookingDetailSchema.parse(seedBookRes.body);

    // Before any location ping, distanceKm should be null
    const jobsBeforeLoc = await request(app)
      .get('/v1/provider/jobs')
      .set('Authorization', `Bearer ${provider.accessToken}`);
    expect(jobsBeforeLoc.status).toBe(200);
    const parsedBefore = z.array(ProviderJobSummarySchema).parse(jobsBeforeLoc.body);
    expect(parsedBefore[0]!.distanceKm).toBeNull();
    expect(parsedBefore[0]!.localityLabel).toBe('Salt Lake Sector V, Near Webel More, 700091');

    await request(app)
      .post(`/v1/provider/jobs/${seedBooking.id}/accept`)
      .set('Authorization', `Bearer ${provider.accessToken}`);

    // Provider pings from Ballygunge (approx 8 km from Salt Lake Sector V)
    await domainStore.recordLocationPing({
      providerId: provider.userId,
      bookingId: seedBooking.id,
      lat: 22.528,
      lng: 88.365,
    });

    // Second open booking in a later slot
    const openBookRes = await request(app)
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        addressId,
        categoryId,
        slotDate: '2026-12-14',
        slotStart: '12:00',
        slotEnd: '13:00',
        items: [{ serviceId, quantity: 1, optionIds: [] }],
      });
    const openBooking = BookingDetailSchema.parse(openBookRes.body);

    const jobsAfterLoc = await request(app)
      .get('/v1/provider/jobs')
      .set('Authorization', `Bearer ${provider.accessToken}`);
    expect(jobsAfterLoc.status).toBe(200);
    const openJob = z
      .array(ProviderJobSummarySchema)
      .parse(jobsAfterLoc.body)
      .find((j) => j.bookingId === openBooking.id)!;

    expect(openJob.localityLabel).toBe('Salt Lake Sector V, Near Webel More, 700091');
    expect(openJob.distanceKm).toBe(haversineKm(22.528, 88.365, 22.5726, 88.4339));
    expect(openJob.subtotalPaise).toBe(50000);
    expect(openJob.visitingChargePaise).toBe(5000);
    expect(openJob.commissionPaise).toBe(10000);
    expect(openJob.gstPaise).toBe(openBooking.gstPaise);
    expect(openJob.totalPaise).toBe(openBooking.totalPaise);
    expect(openJob.providerEarningPaise).toBe(
      openBooking.totalPaise - openBooking.gstPaise - openBooking.commissionPaise,
    );

    const scheduleRes = await request(app)
      .get('/v1/provider/schedule')
      .set('Authorization', `Bearer ${provider.accessToken}`);
    expect(scheduleRes.status).toBe(200);
    const schedJob = z
      .array(ProviderJobSummarySchema)
      .parse(scheduleRes.body)
      .find((j) => j.bookingId === seedBooking.id)!;
    expect(schedJob.distanceKm).toBe(haversineKm(22.528, 88.365, 22.5726, 88.4339));
    expect(schedJob.commissionPaise).toBe(10000);
  });

  it('GET /v1/catalog/providers returns experience, reliability, origin area & distance, and supports preferredProviderId', async () => {
    const { app, authStore, domainStore, smsSender } = setupTestEnv();
    const admin = await loginAdmin(app, authStore, 'cat-prov-admin@pariseva.local');
    const customer = await loginMobile(app, smsSender, '9870000004', 'customer');
    const { areaId, categoryId, serviceId, addressId } = await seedCatalog(
      app,
      admin.accessToken,
      customer.accessToken,
    );

    const p1 = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: admin.accessToken,
      phone: '9871000011',
      areaId,
      categoryId,
      fullName: 'Ramesh Kumar',
    });
    const p2 = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: admin.accessToken,
      phone: '9871000012',
      areaId,
      categoryId,
      fullName: 'Suresh Das',
    });

    await request(app)
      .post('/v1/provider/online')
      .set('Authorization', `Bearer ${p1.accessToken}`)
      .send({ isOnline: true });
    await request(app)
      .post('/v1/provider/online')
      .set('Authorization', `Bearer ${p2.accessToken}`)
      .send({ isOnline: true });

    // Give p1 a completed job + rating and a location ping
    const b1Res = await request(app)
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        addressId,
        categoryId,
        slotDate: '2026-12-14',
        slotStart: '09:00',
        slotEnd: '10:00',
        items: [{ serviceId, quantity: 1, optionIds: [] }],
      });
    const b1 = BookingDetailSchema.parse(b1Res.body);
    await request(app)
      .post(`/v1/provider/jobs/${b1.id}/accept`)
      .set('Authorization', `Bearer ${p1.accessToken}`);
    await domainStore.recordLocationPing({
      providerId: p1.userId,
      bookingId: b1.id,
      lat: 22.575,
      lng: 88.43,
    });
    await request(app)
      .post(`/v1/provider/jobs/${b1.id}/status`)
      .set('Authorization', `Bearer ${p1.accessToken}`)
      .send({ status: 'on_the_way' });
    await request(app)
      .post(`/v1/provider/jobs/${b1.id}/status`)
      .set('Authorization', `Bearer ${p1.accessToken}`)
      .send({ status: 'arrived' });
    await request(app)
      .post(`/v1/provider/jobs/${b1.id}/status`)
      .set('Authorization', `Bearer ${p1.accessToken}`)
      .send({ status: 'in_progress', otp: b1.startOtp });
    await request(app)
      .post(`/v1/provider/jobs/${b1.id}/status`)
      .set('Authorization', `Bearer ${p1.accessToken}`)
      .send({ status: 'completed', otp: b1.endOtp });
    await request(app)
      .post(`/v1/bookings/${b1.id}/rating`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ serviceStars: 5, providerStars: 5, comment: 'Excellent' });

    // Book p1 for 11:00 so p1 is busy at 11:00
    const bBusyRes = await request(app)
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        addressId,
        categoryId,
        slotDate: '2026-12-14',
        slotStart: '11:00',
        slotEnd: '12:00',
        items: [{ serviceId, quantity: 1, optionIds: [] }],
      });
    await request(app)
      .post(`/v1/provider/jobs/${bBusyRes.body.id}/accept`)
      .set('Authorization', `Bearer ${p1.accessToken}`);

    // Query available providers for 10:00 (both available, p1 ranked #1 due to rating 5 > 0)
    const listRes = await request(app).get(
      `/v1/catalog/providers?areaId=${areaId}&categoryId=${categoryId}&slotDate=2026-12-14&slotStart=10:00&lat=22.5726&lng=88.4339`,
    );
    expect(listRes.status).toBe(200);
    const providers = z.array(AvailableProviderSummarySchema).parse(listRes.body);
    expect(providers).toHaveLength(2);
    expect(providers[0]!.providerId).toBe(p1.userId);
    expect(providers[0]!.completedJobs).toBe(1);
    expect(providers[0]!.avgRating).toBe(5);
    expect(providers[0]!.reliabilityPercent).toBe(100);
    expect(providers[0]!.originAreaName).toBe('Salt Lake');
    expect(providers[0]!.distanceKm).toBe(haversineKm(22.575, 88.43, 22.5726, 88.4339));
    expect(providers[0]!.isOnline).toBe(true);

    // Query at 11:00 -> p1 excluded due to clash, only p2 returned
    const listAt11Res = await request(app).get(
      `/v1/catalog/providers?areaId=${areaId}&categoryId=${categoryId}&slotDate=2026-12-14&slotStart=11:00`,
    );
    expect(listAt11Res.status).toBe(200);
    const at11 = z.array(AvailableProviderSummarySchema).parse(listAt11Res.body);
    expect(at11).toHaveLength(1);
    expect(at11[0]!.providerId).toBe(p2.userId);

    // Create booking with preferredProviderId = p2 -> dispatch sends offer to p2 first
    const prefBookRes = await request(app)
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        addressId,
        categoryId,
        slotDate: '2026-12-14',
        slotStart: '14:00',
        slotEnd: '15:00',
        preferredProviderId: p2.userId,
        items: [{ serviceId, quantity: 1, optionIds: [] }],
      });
    expect(prefBookRes.status).toBe(201);

    const p2JobsRes = await request(app)
      .get('/v1/provider/jobs')
      .set('Authorization', `Bearer ${p2.accessToken}`);
    const p2Job = z
      .array(ProviderJobSummarySchema)
      .parse(p2JobsRes.body)
      .find((j) => j.bookingId === prefBookRes.body.id);
    expect(p2Job?.offerId).toBeTruthy();

    const p1JobsRes = await request(app)
      .get('/v1/provider/jobs')
      .set('Authorization', `Bearer ${p1.accessToken}`);
    const p1Job = z
      .array(ProviderJobSummarySchema)
      .parse(p1JobsRes.body)
      .find((j) => j.bookingId === prefBookRes.body.id);
    // p1 did not get a dedicated job_offer because p2 was preferred
    expect(p1Job?.offerId ?? null).toBeNull();

    // Accept by p1 on bBusyRes -> check enriched providerInfo on GET /v1/bookings/:id
    const detailRes = await request(app)
      .get(`/v1/bookings/${bBusyRes.body.id}`)
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(detailRes.status).toBe(200);
    const detail = BookingDetailSchema.parse(detailRes.body);
    expect(detail.providerInfo).toMatchObject({
      id: p1.userId,
      fullName: 'Ramesh Kumar',
      completedJobs: 1,
      reliabilityPercent: 100,
      originAreaName: 'Salt Lake',
      distanceKm: haversineKm(22.575, 88.43, 22.5726, 88.4339),
    });
  });

  it('POST /v1/bookings/:id/reassign-request releases current provider, re-opens dispatch, and rejects in_progress', async () => {
    const { app, authStore, smsSender, pushSender } = setupTestEnv();
    const admin = await loginAdmin(app, authStore, 'reassign-admin@pariseva.local');
    const customer = await loginMobile(app, smsSender, '9870000005', 'customer');
    const { areaId, categoryId, serviceId, addressId } = await seedCatalog(
      app,
      admin.accessToken,
      customer.accessToken,
    );

    const p1 = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: admin.accessToken,
      phone: '9871000021',
      areaId,
      categoryId,
      fullName: 'Original Partner',
    });
    const p2 = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: admin.accessToken,
      phone: '9871000022',
      areaId,
      categoryId,
      fullName: 'Backup Partner',
    });

    await request(app)
      .post('/v1/provider/online')
      .set('Authorization', `Bearer ${p1.accessToken}`)
      .send({ isOnline: true });
    await request(app)
      .post('/v1/provider/online')
      .set('Authorization', `Bearer ${p2.accessToken}`)
      .send({ isOnline: true });

    const bookRes = await request(app)
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        addressId,
        categoryId,
        slotDate: '2026-12-14',
        slotStart: '10:00',
        slotEnd: '11:00',
        preferredProviderId: p1.userId,
        items: [{ serviceId, quantity: 1, optionIds: [] }],
      });
    const booking = BookingDetailSchema.parse(bookRes.body);

    // p1 accepts and marks on_the_way
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/accept`)
      .set('Authorization', `Bearer ${p1.accessToken}`);
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${p1.accessToken}`)
      .send({ status: 'on_the_way' });

    const prevPushCount = pushSender.payloads.length;

    // Customer requests a different provider while on_the_way
    const reassignRes = await request(app)
      .post(`/v1/bookings/${booking.id}/reassign-request`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ reason: 'Running very late', excludeCurrentProvider: true });
    expect(reassignRes.status).toBe(200);
    const reassigned = BookingDetailSchema.parse(reassignRes.body);
    expect(reassigned.status).toBe('requested');
    expect(reassigned.providerId).toBeNull();
    expect(reassigned.statusHistory.some((h) => h.reason === 'Running very late')).toBe(true);

    // Previous provider was notified and backup provider received new job offer
    const newPushes = pushSender.payloads.slice(prevPushCount);
    expect(newPushes.some((p) => p.userId === p1.userId)).toBe(true);
    expect(newPushes.some((p) => p.userId === p2.userId)).toBe(true);

    // p1 should no longer see the booking in open jobs; p2 sees it with an offerId
    const p1JobsAfter = z
      .array(ProviderJobSummarySchema)
      .parse(
        (
          await request(app)
            .get('/v1/provider/jobs')
            .set('Authorization', `Bearer ${p1.accessToken}`)
        ).body,
      );
    expect(p1JobsAfter.some((j) => j.bookingId === booking.id)).toBe(false);

    const p2JobsAfter = z
      .array(ProviderJobSummarySchema)
      .parse(
        (
          await request(app)
            .get('/v1/provider/jobs')
            .set('Authorization', `Bearer ${p2.accessToken}`)
        ).body,
      );
    expect(p2JobsAfter.some((j) => j.bookingId === booking.id)).toBe(true);

    // p2 accepts, arrives, and starts job (in_progress)
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/accept`)
      .set('Authorization', `Bearer ${p2.accessToken}`);
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${p2.accessToken}`)
      .send({ status: 'on_the_way' });
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${p2.accessToken}`)
      .send({ status: 'arrived' });
    await request(app)
      .post(`/v1/provider/jobs/${booking.id}/status`)
      .set('Authorization', `Bearer ${p2.accessToken}`)
      .send({ status: 'in_progress', otp: booking.startOtp });

    // Reassignment rejected (400) once job is in_progress
    const blockedReassign = await request(app)
      .post(`/v1/bookings/${booking.id}/reassign-request`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ reason: 'Changed mind' });
    expect(blockedReassign.status).toBe(400);
    expect(blockedReassign.body.code).toBe('BOOKING_NOT_REASSIGNABLE');
  });
});
