import {
  AddressSchema,
  AreaCheckResponseSchema,
  AvailableSlotSchema,
  BannerSchema,
  BookingDetailSchema,
  BookingSummarySchema,
  CategorySchema,
  FileRecordSchema,
  NotificationSchema,
  ProviderDocumentSchema,
  ProviderStatusResponseSchema,
  RateCardItemSchema,
  ServiceAreaSchema,
  ServiceDetailSchema,
  ServiceSummarySchema,
  SlotRuleSchema,
} from '@pariseva/shared';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { InMemoryAuthStore } from './repositories/authStore.js';
import { InMemoryDomainStore } from './repositories/inMemoryDomainStore.js';
import { hashPassword } from './services/crypto.js';
import {
  decryptSensitive,
  encryptSensitive,
  maskBankAccountNumber,
  maskDocumentNumber,
  signFileUrl,
  verifyFileToken,
} from './services/encryption.js';
import { LocalFileStorage } from './services/files.js';
import type { PushPayload, PushSender } from './services/notifications.js';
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
  tempUploadDir = await mkdtemp(join(tmpdir(), 'pariseva-wave1-test-'));
});

afterAll(async () => {
  if (tempUploadDir) {
    await rm(tempUploadDir, { recursive: true, force: true });
  }
});

function setupWave1TestApp() {
  const config = loadConfig({
    NODE_ENV: 'test',
    API_PORT: '4000',
    LOG_LEVEL: 'silent',
    CORS_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: 'postgresql://pariseva:pariseva@localhost:5432/pariseva',
    SMTP_HOST: 'localhost',
    SMTP_PORT: '1025',
    JWT_SECRET: 'wave1_test_jwt_secret_minimum_16_chars',
    ENCRYPTION_KEY: 'wave1_test_enc_secret_minimum_16_chars',
    UPLOAD_DIR: tempUploadDir,
    SEED_ADMIN_EMAIL: 'admin@pariseva.local',
    SEED_ADMIN_PASSWORD: 'Admin@12345',
  });

  const authStore = new InMemoryAuthStore();
  const domainStore = new InMemoryDomainStore({
    authStore,
    encryptionSecret: config.ENCRYPTION_KEY,
  });
  const smsSender = new CapturingSmsSender();
  const pushSender = new CapturingPushSender();
  const fileStorage = new LocalFileStorage(tempUploadDir);

  const app = createApp({
    config,
    authStore,
    domainStore,
    smsSender,
    pushSender,
    fileStorage,
    checkDatabase: async () => true,
  });

  return { app, authStore, domainStore, smsSender, pushSender, config };
}

async function loginMobileUser(
  app: ReturnType<typeof createApp>,
  smsSender: CapturingSmsSender,
  phone: string,
  role: 'customer' | 'provider',
): Promise<{ accessToken: string; userId: string }> {
  const reqRes = await request(app).post('/v1/auth/otp/request').send({ phone, role });
  expect(reqRes.status).toBe(200);
  const otp = smsSender.latestOtpFor(phone.startsWith('+') ? phone : `+91${phone}`);
  const verifyRes = await request(app).post('/v1/auth/otp/verify').send({ phone, otp, role });
  expect(verifyRes.status).toBe(200);
  return {
    accessToken: verifyRes.body.accessToken,
    userId: verifyRes.body.user.id,
  };
}

async function createAndLoginAdmin(
  app: ReturnType<typeof createApp>,
  authStore: InMemoryAuthStore,
  email: string,
  roles: Array<'super_admin' | 'operations' | 'support' | 'finance' | 'catalog' | 'verifier'>,
): Promise<{ accessToken: string; userId: string }> {
  const password = 'Admin@12345';
  const passwordHash = await hashPassword(password);
  const created = await authStore.createAdminUser({ email, passwordHash, roles });
  const loginRes = await request(app).post('/v1/admin/auth/login').send({ email, password });
  expect(loginRes.status).toBe(200);
  return {
    accessToken: loginRes.body.accessToken,
    userId: created.id,
  };
}

describe('Wave 1 Encryption & Signed URL Service', () => {
  it('encrypts/decrypts sensitive PII, masks numbers, and verifies short-lived HMAC file tokens', () => {
    const secret = 'test_encryption_secret_32_characters';
    const rawAadhaar = '123456789012';
    const encrypted = encryptSensitive(rawAadhaar, secret);
    expect(encrypted).not.toContain(rawAadhaar);
    expect(decryptSensitive(encrypted, secret)).toBe(rawAadhaar);
    expect(maskDocumentNumber('aadhaar', rawAadhaar)).toBe('XXXXXXXX9012');
    expect(maskBankAccountNumber('987654321098')).toEqual({
      last4: '1098',
      masked: 'XXXXXXXX1098',
    });

    const fileId = '00000000-0000-4000-8000-000000000123';
    const now = 1_700_000_000_000;
    const signed = signFileUrl({ fileId, secret, expiresInSeconds: 60, nowMs: now });
    expect(verifyFileToken(signed.token, fileId, secret, now + 30_000)).toBe(true);
    expect(verifyFileToken(signed.token, fileId, secret, now + 61_000)).toBe(false);
    expect(verifyFileToken(signed.token, '00000000-0000-4000-8000-000000000999', secret, now)).toBe(
      false,
    );
  });
});

describe('Wave 1 Step 2: Areas, Catalog Search & File RBAC', () => {
  it('supports admin catalog setup, area pincode checks, and English + local language search', async () => {
    const { app, authStore } = setupWave1TestApp();
    const { accessToken: catalogToken } = await createAndLoginAdmin(
      app,
      authStore,
      'catalog@pariseva.local',
      ['catalog'],
    );

    const areaRes = await request(app)
      .post('/v1/admin/areas')
      .set('Authorization', `Bearer ${catalogToken}`)
      .send({
        name: 'Kolkata Central',
        areaType: 'city',
        isActive: true,
        pincodes: ['700001'],
      });
    expect(areaRes.status).toBe(201);
    const area = ServiceAreaSchema.parse(areaRes.body);

    const pinRes = await request(app)
      .post('/v1/admin/pincodes')
      .set('Authorization', `Bearer ${catalogToken}`)
      .send({ areaId: area.id, pincode: '700019', isActive: true });
    expect(pinRes.status).toBe(201);

    const checkGood = await request(app).get('/v1/areas/check?pincode=700019');
    expect(checkGood.status).toBe(200);
    const parsedGood = AreaCheckResponseSchema.parse(checkGood.body);
    expect(parsedGood.serviceable).toBe(true);
    expect(parsedGood.area?.id).toBe(area.id);

    const checkBad = await request(app).get('/v1/areas/check?pincode=999999');
    expect(checkBad.status).toBe(200);
    expect(AreaCheckResponseSchema.parse(checkBad.body)).toEqual({
      serviceable: false,
      pincode: '999999',
      area: null,
    });

    const catRes = await request(app)
      .post('/v1/admin/categories')
      .set('Authorization', `Bearer ${catalogToken}`)
      .send({
        slug: 'home-cleaning',
        nameEn: 'Home Cleaning',
        nameLocal: 'হোম ক্লিনিং',
        commissionBps: 1500,
        sortOrder: 1,
      });
    expect(catRes.status).toBe(201);
    const category = CategorySchema.parse(catRes.body);

    const svcRes = await request(app)
      .post('/v1/admin/services')
      .set('Authorization', `Bearer ${catalogToken}`)
      .send({
        categoryId: category.id,
        slug: 'bathroom-deep-cleaning',
        nameEn: 'Bathroom Deep Cleaning',
        nameLocal: 'বাথরুম ডিপ ক্লিনিং',
        description: 'Tile descaling and sanitization',
        inclusions: ['Tile scrubbing'],
        exclusions: ['Grouting repair'],
        faqs: [{ question: 'Supplies?', answer: 'Included' }],
        durationMinutes: 60,
        gstRateBps: 1800,
        visitingChargePaise: 4900,
      });
    expect(svcRes.status).toBe(201);
    const service = ServiceDetailSchema.parse(svcRes.body);

    const priceRes = await request(app)
      .put('/v1/admin/service-prices')
      .set('Authorization', `Bearer ${catalogToken}`)
      .send({
        serviceId: service.id,
        areaId: area.id,
        basePricePaise: 49900,
        isActive: true,
      });
    expect(priceRes.status).toBe(200);

    const rateRes = await request(app)
      .post('/v1/admin/rate-card')
      .set('Authorization', `Bearer ${catalogToken}`)
      .send({
        categoryId: category.id,
        title: 'Drain Trap Cleaning',
        unit: 'unit',
        pricePaise: 12000,
      });
    expect(rateRes.status).toBe(201);
    expect(RateCardItemSchema.parse(rateRes.body).pricePaise).toBe(12000);

    const bannerRes = await request(app)
      .post('/v1/admin/banners')
      .set('Authorization', `Bearer ${catalogToken}`)
      .send({
        title: 'Monsoon Cleaning Sale',
        targetType: 'category',
        targetId: category.id,
        areaId: area.id,
      });
    expect(bannerRes.status).toBe(201);
    expect(BannerSchema.parse(bannerRes.body).title).toBe('Monsoon Cleaning Sale');

    // Search in English
    const searchEn = await request(app).get(`/v1/catalog/search?q=Bathroom&areaId=${area.id}`);
    expect(searchEn.status).toBe(200);
    const enItems = z.array(ServiceSummarySchema).parse(searchEn.body);
    expect(enItems).toHaveLength(1);
    expect(enItems[0]?.areaPricePaise).toBe(49900);

    // Search in local Bengali script
    const searchLocal = await request(app).get(
      `/v1/catalog/search?q=${encodeURIComponent('বাথরুম')}&areaId=${area.id}`,
    );
    expect(searchLocal.status).toBe(200);
    const localItems = z.array(ServiceSummarySchema).parse(searchLocal.body);
    expect(localItems).toHaveLength(1);
    expect(localItems[0]?.id).toBe(service.id);

    // Verify catalog mutations wrote audit logs
    const logs = await authStore.listAuditLogs(1, 20);
    expect(logs.items.some((l) => l.action === 'ADMIN_SERVICE_CREATED')).toBe(true);
  });

  it('rejects oversized or invalid MIME uploads and enforces private file RBAC', async () => {
    const { app, authStore, smsSender } = setupWave1TestApp();
    const owner = await loginMobileUser(app, smsSender, '9876543210', 'provider');
    const otherUser = await loginMobileUser(app, smsSender, '9876543211', 'customer');
    const verifier = await createAndLoginAdmin(app, authStore, 'verifier@pariseva.local', [
      'verifier',
    ]);
    const catalogAdmin = await createAndLoginAdmin(app, authStore, 'cat2@pariseva.local', [
      'catalog',
    ]);

    // Reject invalid MIME type
    const badMimeRes = await request(app)
      .post('/v1/files')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        fileName: 'script.sh',
        mimeType: 'application/x-sh',
        visibility: 'private',
        base64Data: Buffer.from('echo hi').toString('base64'),
      });
    expect(badMimeRes.status).toBe(400);

    // Reject file > 5MB
    const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 10, 0x41);
    const oversizedRes = await request(app)
      .post('/v1/files')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        fileName: 'huge.jpg',
        mimeType: 'image/jpeg',
        visibility: 'private',
        base64Data: oversizedBuffer.toString('base64'),
      });
    expect(oversizedRes.status).toBe(413);
    expect(oversizedRes.body.code).toBe('FILE_TOO_LARGE');

    // Upload valid private PNG
    const pngBytes = Buffer.from('fake-png-content-1234');
    const uploadRes = await request(app)
      .post('/v1/files')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        fileName: 'aadhaar.png',
        mimeType: 'image/png',
        visibility: 'private',
        base64Data: pngBytes.toString('base64'),
      });
    expect(uploadRes.status).toBe(201);
    const fileRecord = FileRecordSchema.parse(uploadRes.body);

    // Unauthenticated request -> 401
    const unauthGet = await request(app).get(`/v1/files/${fileRecord.id}`);
    expect(unauthGet.status).toBe(401);

    // Another user -> 403
    const otherGet = await request(app)
      .get(`/v1/files/${fileRecord.id}`)
      .set('Authorization', `Bearer ${otherUser.accessToken}`);
    expect(otherGet.status).toBe(403);

    // Non-verifier admin (catalog) -> 403
    const catalogGet = await request(app)
      .get(`/v1/files/${fileRecord.id}`)
      .set('Authorization', `Bearer ${catalogAdmin.accessToken}`);
    expect(catalogGet.status).toBe(403);

    // Owner -> 200
    const ownerGet = await request(app)
      .get(`/v1/files/${fileRecord.id}`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(ownerGet.status).toBe(200);
    expect(ownerGet.body).toEqual(pngBytes);

    // Verifier signed URL -> 200 without Bearer header
    const signedUrlRes = await request(app)
      .get(`/v1/admin/files/${fileRecord.id}/signed-url`)
      .set('Authorization', `Bearer ${verifier.accessToken}`);
    expect(signedUrlRes.status).toBe(200);
    expect(signedUrlRes.body.url).toContain(`/v1/files/${fileRecord.id}?token=`);

    const signedFetch = await request(app).get(signedUrlRes.body.url);
    expect(signedFetch.status).toBe(200);
    expect(signedFetch.body).toEqual(pngBytes);

    // Public file -> accessible without auth
    const pubUpload = await request(app)
      .post('/v1/files')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        fileName: 'banner.webp',
        mimeType: 'image/webp',
        visibility: 'public',
        base64Data: Buffer.from('public-webp').toString('base64'),
      });
    expect(pubUpload.status).toBe(201);
    const pubFetch = await request(app).get(pubUpload.body.url);
    expect(pubFetch.status).toBe(200);
  });
});

describe('Wave 1 Step 3: Provider KYC Onboarding, Verifier RBAC & Notifications', () => {
  it('completes provider preferences, KYC upload, submit, verifier approval & push notification while blocking non-verifiers', async () => {
    const { app, authStore, smsSender, pushSender } = setupWave1TestApp();
    const catalogAdmin = await createAndLoginAdmin(app, authStore, 'cat-kyc@pariseva.local', [
      'catalog',
    ]);
    const verifier = await createAndLoginAdmin(app, authStore, 'verifier-kyc@pariseva.local', [
      'verifier',
    ]);

    const areaRes = await request(app)
      .post('/v1/admin/areas')
      .set('Authorization', `Bearer ${catalogAdmin.accessToken}`)
      .send({ name: 'Salt Lake', areaType: 'city', pincodes: ['700091'] });
    const areaId = areaRes.body.id;

    const catRes = await request(app)
      .post('/v1/admin/categories')
      .set('Authorization', `Bearer ${catalogAdmin.accessToken}`)
      .send({ slug: 'plumbing', nameEn: 'Plumbing' });
    const categoryId = catRes.body.id;

    const provider = await loginMobileUser(app, smsSender, '9830011223', 'provider');

    // Register device token for push notifications
    const tokenRes = await request(app)
      .post('/v1/devices/token')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ platform: 'android', fcmToken: 'fcm_test_token_123456' });
    expect(tokenRes.status).toBe(200);

    // Update preferences + encrypted bank account
    const prefRes = await request(app)
      .put('/v1/provider/preferences')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({
        areaIds: [areaId],
        categoryIds: [categoryId],
        bankAccount: {
          accountHolder: 'Ramesh Das',
          accountNumber: '123456789012',
          ifsc: 'SBIN0001234',
          upiId: 'ramesh.das@upi',
        },
      });
    expect(prefRes.status).toBe(200);
    const prefStatus = ProviderStatusResponseSchema.parse(prefRes.body);
    expect(prefStatus.bankAccount?.accountLast4).toBe('9012');
    expect(prefStatus.bankAccount?.upiIdMasked).toBe('ra***@upi');

    // Upload private Aadhaar document
    const fileRes = await request(app)
      .post('/v1/files')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({
        fileName: 'aadhaar.pdf',
        mimeType: 'application/pdf',
        visibility: 'private',
        base64Data: Buffer.from('%PDF-1.4 sample').toString('base64'),
      });
    expect(fileRes.status).toBe(201);

    const docRes = await request(app)
      .post('/v1/provider/documents')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({
        docType: 'aadhaar',
        fileId: fileRes.body.id,
        documentNumber: '123456789012',
      });
    expect(docRes.status).toBe(201);
    const doc = ProviderDocumentSchema.parse(docRes.body);
    expect(doc.maskedNumber).toBe('XXXXXXXX9012');
    expect(doc.status).toBe('pending');

    // Submit KYC
    const submitRes = await request(app)
      .post('/v1/provider/submit')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({ acceptPartnerTerms: true });
    expect(submitRes.status).toBe(200);
    expect(ProviderStatusResponseSchema.parse(submitRes.body).onboardingStatus).toBe('submitted');

    // Non-verifier admin (catalog) cannot list or approve providers -> 403
    const nonVerifierList = await request(app)
      .get('/v1/admin/providers')
      .set('Authorization', `Bearer ${catalogAdmin.accessToken}`);
    expect(nonVerifierList.status).toBe(403);

    const nonVerifierReview = await request(app)
      .post(`/v1/admin/providers/${provider.userId}/documents/${doc.id}/review`)
      .set('Authorization', `Bearer ${catalogAdmin.accessToken}`)
      .send({ decision: 'approved' });
    expect(nonVerifierReview.status).toBe(403);

    // Verifier lists & approves document
    const verifierList = await request(app)
      .get('/v1/admin/providers?status=submitted')
      .set('Authorization', `Bearer ${verifier.accessToken}`);
    expect(verifierList.status).toBe(200);
    expect(verifierList.body).toHaveLength(1);

    const reviewRes = await request(app)
      .post(`/v1/admin/providers/${provider.userId}/documents/${doc.id}/review`)
      .set('Authorization', `Bearer ${verifier.accessToken}`)
      .send({ decision: 'approved' });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.status).toBe('approved');

    // Verifier activates provider
    const activateRes = await request(app)
      .post(`/v1/admin/providers/${provider.userId}/activate`)
      .set('Authorization', `Bearer ${verifier.accessToken}`)
      .send({ reason: 'All docs verified' });
    expect(activateRes.status).toBe(200);
    expect(ProviderStatusResponseSchema.parse(activateRes.body).onboardingStatus).toBe('active');

    // Push notifications were dispatched & persisted
    expect(pushSender.payloads.length).toBeGreaterThanOrEqual(2);
    expect(pushSender.payloads[pushSender.payloads.length - 1]?.tokens).toContain(
      'fcm_test_token_123456',
    );

    const notifRes = await request(app)
      .get('/v1/notifications')
      .set('Authorization', `Bearer ${provider.accessToken}`);
    expect(notifRes.status).toBe(200);
    const notifications = z.array(NotificationSchema).parse(notifRes.body);
    expect(notifications.length).toBe(2);
    expect(notifications[0]?.title).toBe('Partner Account Activated');

    const readRes = await request(app)
      .post(`/v1/notifications/${notifications[0]!.id}/read`)
      .set('Authorization', `Bearer ${provider.accessToken}`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.readAt).not.toBeNull();
  });
});

describe('Wave 1 Step 4: Addresses, Atomic Slots & Price Snapshot Immutability', () => {
  it('enforces slot capacity under concurrent requests and preserves booking price snapshot when catalog price changes', async () => {
    const { app, authStore, domainStore, smsSender } = setupWave1TestApp();
    const superAdmin = await createAndLoginAdmin(app, authStore, 'super-bk@pariseva.local', [
      'super_admin',
    ]);

    // Setup area, category, service, option, price, and slot rule (capacity = 1)
    const areaRes = await request(app)
      .post('/v1/admin/areas')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({ name: 'Howrah', areaType: 'city', pincodes: ['711101'] });
    const areaId = areaRes.body.id;

    const catRes = await request(app)
      .post('/v1/admin/categories')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({ slug: 'ac-repair', nameEn: 'AC Repair', commissionBps: 2000 });
    const categoryId = catRes.body.id;

    const svcRes = await request(app)
      .post('/v1/admin/services')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({
        categoryId,
        slug: 'split-ac-service',
        nameEn: 'Split AC Jet Service',
        description: 'Foam jet coil cleaning',
        durationMinutes: 60,
        gstRateBps: 1800,
        visitingChargePaise: 5000,
      });
    const serviceId = svcRes.body.id;

    const optRes = await request(app)
      .post(`/v1/admin/services/${serviceId}/options`)
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({
        name: 'Anti-rust coating',
        optionType: 'addon',
        priceDeltaPaise: 10000,
        durationDeltaMinutes: 15,
      });
    const optionId = optRes.body.id;

    await request(app)
      .put('/v1/admin/service-prices')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({ serviceId, areaId, basePricePaise: 50000, isActive: true });

    // Slot rule for Monday (dayOfWeek = 1) e.g. 2026-12-14 is a Monday!
    const slotDate = '2026-12-14';
    const ruleRes = await request(app)
      .post('/v1/admin/slot-rules')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({
        areaId,
        categoryId,
        dayOfWeek: 1,
        startTime: '10:00',
        endTime: '12:00',
        slotMinutes: 60,
        capacity: 1,
      });
    expect(ruleRes.status).toBe(201);
    expect(SlotRuleSchema.parse(ruleRes.body).capacity).toBe(1);

    // Seed a coupon for testing discount calculation
    domainStore.addCouponForTest({
      code: 'SAVE100',
      discountType: 'flat',
      value: 10000,
      maxDiscountPaise: null,
      minOrderPaise: 20000,
      perUserLimit: 1,
      totalLimit: 10,
      startsAt: new Date('2026-01-01T00:00:00.000Z'),
      expiresAt: new Date('2028-01-01T00:00:00.000Z'),
      isActive: true,
    });

    const customer1 = await loginMobileUser(app, smsSender, '9811111111', 'customer');
    const customer2 = await loginMobileUser(app, smsSender, '9822222222', 'customer');

    // Non-serviceable pincode rejected
    const badAddrRes = await request(app)
      .post('/v1/addresses')
      .set('Authorization', `Bearer ${customer1.accessToken}`)
      .send({
        label: 'home',
        pincode: '999999',
        houseNo: '12A',
        street: 'MG Road',
        lat: 22.59,
        lng: 88.26,
      });
    expect(badAddrRes.status).toBe(400);

    const addr1Res = await request(app)
      .post('/v1/addresses')
      .set('Authorization', `Bearer ${customer1.accessToken}`)
      .send({
        label: 'home',
        pincode: '711101',
        houseNo: '12A',
        street: 'GT Road',
        lat: 22.59,
        lng: 88.26,
        isDefault: true,
      });
    expect(addr1Res.status).toBe(201);
    const addr1 = AddressSchema.parse(addr1Res.body);

    const addr2Res = await request(app)
      .post('/v1/addresses')
      .set('Authorization', `Bearer ${customer2.accessToken}`)
      .send({
        label: 'work',
        pincode: '711101',
        houseNo: '44B',
        street: 'Station Road',
        lat: 22.58,
        lng: 88.27,
      });
    expect(addr2Res.status).toBe(201);
    const addr2 = AddressSchema.parse(addr2Res.body);

    // Check available slots before booking
    const slotsBefore = await request(app).get(
      `/v1/slots?areaId=${areaId}&categoryId=${categoryId}&date=${slotDate}`,
    );
    expect(slotsBefore.status).toBe(200);
    const parsedSlots = z.array(AvailableSlotSchema).parse(slotsBefore.body);
    expect(parsedSlots).toEqual([
      { slotStart: '10:00', slotEnd: '11:00', remainingCapacity: 1 },
      { slotStart: '11:00', slotEnd: '12:00', remainingCapacity: 1 },
    ]);

    // Concurrent booking attempts for the exact same slot (capacity = 1)
    const [res1, res2] = await Promise.all([
      request(app)
        .post('/v1/bookings')
        .set('Authorization', `Bearer ${customer1.accessToken}`)
        .send({
          addressId: addr1.id,
          categoryId,
          slotDate,
          slotStart: '10:00',
          slotEnd: '11:00',
          items: [{ serviceId, quantity: 1, optionIds: [optionId] }],
          couponCode: 'SAVE100',
          notes: 'Bring ladder',
        }),
      request(app)
        .post('/v1/bookings')
        .set('Authorization', `Bearer ${customer2.accessToken}`)
        .send({
          addressId: addr2.id,
          categoryId,
          slotDate,
          slotStart: '10:00',
          slotEnd: '11:00',
          items: [{ serviceId, quantity: 1, optionIds: [] }],
        }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winnerRes = res1.status === 201 ? res1 : res2;
    const loserRes = res1.status === 201 ? res2 : res1;
    expect(loserRes.body.code).toBe('SLOT_FULL');

    const createdBooking = BookingDetailSchema.parse(winnerRes.body);
    expect(createdBooking.startOtp).toMatch(/^\d{4}$/);
    expect(createdBooking.endOtp).toMatch(/^\d{4}$/);
    const originalTotal = createdBooking.totalPaise;
    const originalUnitPrice = createdBooking.items[0]!.unitPricePaise;

    // Verify customer1's price calculation if customer1 won
    if (res1.status === 201) {
      // base 50000 + option 10000 = 60000 subtotal; -10000 coupon = 50000; +5000 visiting = 55000; 18% GST = 9900; total = 64900
      expect(createdBooking.subtotalPaise).toBe(60000);
      expect(createdBooking.discountPaise).toBe(10000);
      expect(createdBooking.visitingChargePaise).toBe(5000);
      expect(createdBooking.gstPaise).toBe(9900);
      expect(createdBooking.totalPaise).toBe(64900);
      expect(createdBooking.commissionPaise).toBe(10000); // 20% of 50000
    }

    // Mutate catalog price upward dramatically AFTER booking creation
    const updatePriceRes = await request(app)
      .put('/v1/admin/service-prices')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({ serviceId, areaId, basePricePaise: 999900, isActive: true });
    expect(updatePriceRes.status).toBe(200);

    // Fetch existing booking again -> price snapshot must remain immutable!
    const winnerToken = res1.status === 201 ? customer1.accessToken : customer2.accessToken;
    const fetchBooking = await request(app)
      .get(`/v1/bookings/${createdBooking.id}`)
      .set('Authorization', `Bearer ${winnerToken}`);
    expect(fetchBooking.status).toBe(200);
    const refetched = BookingDetailSchema.parse(fetchBooking.body);
    expect(refetched.totalPaise).toBe(originalTotal);
    expect(refetched.items[0]!.unitPricePaise).toBe(originalUnitPrice);

    // Reschedule winning booking to 11:00-12:00 frees up 10:00-11:00
    const rescheduleRes = await request(app)
      .post(`/v1/bookings/${createdBooking.id}/reschedule`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ slotDate, slotStart: '11:00', slotEnd: '12:00' });
    expect(rescheduleRes.status).toBe(200);
    expect(BookingDetailSchema.parse(rescheduleRes.body).slotStart).toBe('11:00');

    // Admin bookings list
    const adminListRes = await request(app)
      .get('/v1/admin/bookings?status=confirmed')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`);
    expect(adminListRes.status).toBe(200);
    expect(z.array(BookingSummarySchema).parse(adminListRes.body)).toHaveLength(1);

    // Cancel booking
    const cancelRes = await request(app)
      .post(`/v1/bookings/${createdBooking.id}/cancel`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ reason: 'Plans changed' });
    expect(cancelRes.status).toBe(200);
    expect(BookingDetailSchema.parse(cancelRes.body).status).toBe('cancelled');
  });
});
