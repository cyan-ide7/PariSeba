import {
  AvailableProviderSummarySchema,
  BookingDetailSchema,
  ProviderServiceCatalogItemSchema,
  ServiceDetailSchema,
  ServiceSummarySchema,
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
  tempUploadDir = await mkdtemp(join(tmpdir(), 'pariseva-offerings-test-'));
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
    JWT_SECRET: 'offerings_test_jwt_secret_16chars',
    ENCRYPTION_KEY: 'offerings_test_enc_secret_16chars',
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

  return { app, authStore, domainStore, smsSender, pushSender };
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
  categoryIds: string[];
  fullName: string;
}) {
  const { app, smsSender, verifierToken, phone, areaId, categoryIds, fullName } = params;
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
      categoryIds,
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

describe('Wave 1 Partner Service Offerings, Bounds & Single-Service Booking', () => {
  it('rejects quantity > 1 with 400 on POST /v1/bookings and validates admin price bounds', async () => {
    const { app, authStore, smsSender } = setupTestEnv();
    const admin = await loginAdmin(app, authStore, 'bounds-admin@pariseva.local');
    const customer = await loginMobile(app, smsSender, '9860000001', 'customer');

    const areaRes = await request(app)
      .post('/v1/admin/areas')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'New Town', areaType: 'city', pincodes: ['700156'] });
    const areaId = areaRes.body.id as string;

    const catRes = await request(app)
      .post('/v1/admin/categories')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ slug: `plumb-${randomUUID().slice(0, 6)}`, nameEn: 'Plumbing', commissionBps: 1500 });
    const categoryId = catRes.body.id as string;

    // Invalid bounds (maxPricePaise < minPricePaise) -> 400
    const badServiceRes = await request(app)
      .post('/v1/admin/services')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        categoryId,
        slug: 'bad-bounds-svc',
        nameEn: 'Bad Bounds',
        description: 'Should fail validation',
        minPricePaise: 60000,
        maxPricePaise: 40000,
      });
    expect(badServiceRes.status).toBe(400);

    const svcRes = await request(app)
      .post('/v1/admin/services')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        categoryId,
        slug: `tap-fix-${randomUUID().slice(0, 6)}`,
        nameEn: 'Tap Replacement',
        description: 'Replace leaking tap',
        durationMinutes: 45,
        gstRateBps: 1800,
        visitingChargePaise: 5000,
        minPricePaise: 25000,
        maxPricePaise: 60000,
      });
    expect(svcRes.status).toBe(201);
    const service = ServiceDetailSchema.parse(svcRes.body);
    expect(service.minPricePaise).toBe(25000);
    expect(service.maxPricePaise).toBe(60000);

    await request(app)
      .put('/v1/admin/service-prices')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ serviceId: service.id, areaId, basePricePaise: 35000, isActive: true });

    await request(app)
      .post('/v1/admin/slot-rules')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        areaId,
        categoryId,
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '17:00',
        slotMinutes: 60,
        capacity: 5,
      });

    const addrRes = await request(app)
      .post('/v1/addresses')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        label: 'home',
        pincode: '700156',
        houseNo: 'AA-12',
        street: 'Action Area I',
        lat: 22.58,
        lng: 88.46,
        isDefault: true,
      });
    expect(addrRes.status).toBe(201);

    const qty2Res = await request(app)
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        addressId: addrRes.body.id,
        categoryId,
        slotDate: '2026-12-14',
        slotStart: '10:00',
        slotEnd: '11:00',
        items: [{ serviceId: service.id, quantity: 2, optionIds: [] }],
      });
    expect(qty2Res.status).toBe(400);
  });

  it('enforces category and min/max price guardrails on GET/PUT /v1/provider/services and saves offerings', async () => {
    const { app, authStore, smsSender } = setupTestEnv();
    const admin = await loginAdmin(app, authStore, 'prov-svc-admin@pariseva.local');

    const areaRes = await request(app)
      .post('/v1/admin/areas')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'Ballygunge', areaType: 'city', pincodes: ['700019'] });
    const areaId = areaRes.body.id as string;

    const elecCatRes = await request(app)
      .post('/v1/admin/categories')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        slug: `elec-${randomUUID().slice(0, 6)}`,
        nameEn: 'Electrical',
        commissionBps: 2000,
      });
    const elecCategoryId = elecCatRes.body.id as string;

    const cleanCatRes = await request(app)
      .post('/v1/admin/categories')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ slug: `clean-${randomUUID().slice(0, 6)}`, nameEn: 'Cleaning', commissionBps: 1500 });
    const cleanCategoryId = cleanCatRes.body.id as string;

    const fanSvcRes = await request(app)
      .post('/v1/admin/services')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        categoryId: elecCategoryId,
        slug: `fan-${randomUUID().slice(0, 6)}`,
        nameEn: 'Ceiling Fan Installation',
        description: 'Install ceiling fan',
        durationMinutes: 60,
        minPricePaise: 30000,
        maxPricePaise: 70000,
      });
    const fanServiceId = fanSvcRes.body.id as string;

    const sofaSvcRes = await request(app)
      .post('/v1/admin/services')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        categoryId: cleanCategoryId,
        slug: `sofa-${randomUUID().slice(0, 6)}`,
        nameEn: 'Sofa Shampooing',
        description: 'Deep clean sofa',
        durationMinutes: 90,
        minPricePaise: 50000,
        maxPricePaise: 120000,
      });
    const sofaServiceId = sofaSvcRes.body.id as string;

    // Provider only enables Electrical category
    const provider = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: admin.accessToken,
      phone: '9861000001',
      areaId,
      categoryIds: [elecCategoryId],
      fullName: 'Arjun Sen',
    });

    // GET /v1/provider/services lists only Electrical services
    const initialListRes = await request(app)
      .get('/v1/provider/services')
      .set('Authorization', `Bearer ${provider.accessToken}`);
    expect(initialListRes.status).toBe(200);
    const initialCatalog = z.array(ProviderServiceCatalogItemSchema).parse(initialListRes.body);
    expect(initialCatalog).toHaveLength(1);
    expect(initialCatalog[0]!.serviceId).toBe(fanServiceId);
    expect(initialCatalog[0]!.minPricePaise).toBe(30000);
    expect(initialCatalog[0]!.maxPricePaise).toBe(70000);
    expect(initialCatalog[0]!.offering).toBeNull();

    // Attempt to save offering for Cleaning service (not enabled) -> 400 CATEGORY_NOT_ENABLED
    const wrongCatRes = await request(app)
      .put('/v1/provider/services')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({
        offerings: [
          {
            serviceId: sofaServiceId,
            customPricePaise: 80000,
            isActive: true,
          },
        ],
      });
    expect(wrongCatRes.status).toBe(400);
    expect(wrongCatRes.body.code).toBe('CATEGORY_NOT_ENABLED');

    // Attempt below minPricePaise -> 400 PRICE_OUT_OF_BOUNDS
    const belowMinRes = await request(app)
      .put('/v1/provider/services')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({
        offerings: [
          {
            serviceId: fanServiceId,
            customPricePaise: 20000,
            isActive: true,
          },
        ],
      });
    expect(belowMinRes.status).toBe(400);
    expect(belowMinRes.body.code).toBe('PRICE_OUT_OF_BOUNDS');

    // Attempt above maxPricePaise -> 400 PRICE_OUT_OF_BOUNDS
    const aboveMaxRes = await request(app)
      .put('/v1/provider/services')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({
        offerings: [
          {
            serviceId: fanServiceId,
            customPricePaise: 90000,
            isActive: true,
          },
        ],
      });
    expect(aboveMaxRes.status).toBe(400);
    expect(aboveMaxRes.body.code).toBe('PRICE_OUT_OF_BOUNDS');

    // Valid save -> 200
    const saveRes = await request(app)
      .put('/v1/provider/services')
      .set('Authorization', `Bearer ${provider.accessToken}`)
      .send({
        offerings: [
          {
            serviceId: fanServiceId,
            customPricePaise: 42000,
            customDurationMinutes: 40,
            customNotes: 'Includes regulator check & copper wiring inspection',
            isActive: true,
          },
        ],
      });
    expect(saveRes.status).toBe(200);
    const savedCatalog = z.array(ProviderServiceCatalogItemSchema).parse(saveRes.body);
    expect(savedCatalog[0]!.offering).toMatchObject({
      serviceId: fanServiceId,
      customPricePaise: 42000,
      customDurationMinutes: 40,
      customNotes: 'Includes regulator check & copper wiring inspection',
      isActive: true,
    });

    // Public catalog endpoints reflect minPartnerPricePaise and activeProvidersCount
    const listServicesRes = await request(app).get(
      `/v1/catalog/services?categoryId=${elecCategoryId}&areaId=${areaId}`,
    );
    expect(listServicesRes.status).toBe(200);
    const summaries = z.array(ServiceSummarySchema).parse(listServicesRes.body);
    expect(summaries[0]!.minPartnerPricePaise).toBe(42000);
    expect(summaries[0]!.activeProvidersCount).toBe(1);

    const detailRes = await request(app).get(
      `/v1/catalog/services/${fanServiceId}?areaId=${areaId}`,
    );
    expect(detailRes.status).toBe(200);
    const detail = ServiceDetailSchema.parse(detailRes.body);
    expect(detail.minPartnerPricePaise).toBe(42000);
    expect(detail.activeProvidersCount).toBe(1);
  });

  it('returns partner custom pricing/duration/highlights in GET /v1/catalog/providers?serviceIds=... and snapshots custom price in POST /v1/bookings', async () => {
    const { app, authStore, smsSender } = setupTestEnv();
    const admin = await loginAdmin(app, authStore, 'booking-custom-admin@pariseva.local');
    const customer = await loginMobile(app, smsSender, '9860000002', 'customer');

    const areaRes = await request(app)
      .post('/v1/admin/areas')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'Behala', areaType: 'city', pincodes: ['700034'] });
    const areaId = areaRes.body.id as string;

    const catRes = await request(app)
      .post('/v1/admin/categories')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ slug: `ac-${randomUUID().slice(0, 6)}`, nameEn: 'AC Service', commissionBps: 2000 });
    const categoryId = catRes.body.id as string;

    const svcRes = await request(app)
      .post('/v1/admin/services')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        categoryId,
        slug: `ac-jet-${randomUUID().slice(0, 6)}`,
        nameEn: 'Split AC Jet Wash',
        description: 'High pressure jet cleaning',
        durationMinutes: 60,
        gstRateBps: 1800,
        visitingChargePaise: 5000,
        minPricePaise: 30000,
        maxPricePaise: 80000,
      });
    const serviceId = svcRes.body.id as string;

    const optRes = await request(app)
      .post(`/v1/admin/services/${serviceId}/options`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Drain Pipe Flush',
        optionType: 'addon',
        priceDeltaPaise: 5000,
        durationDeltaMinutes: 15,
      });
    const optionId = optRes.body.id as string;

    // Deliberately DO NOT create an admin ServicePrice row yet to verify fallback + preferredProvider pricing
    await request(app)
      .post('/v1/admin/slot-rules')
      .set('Authorization', `Bearer ${admin.accessToken}`)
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
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        label: 'home',
        pincode: '700034',
        houseNo: '18B',
        street: 'Diamond Harbour Rd',
        lat: 22.498,
        lng: 88.312,
        isDefault: true,
      });
    expect(addrRes.status).toBe(201);
    const addressId = addrRes.body.id as string;

    // Unpriced service (no ServicePrice and no active partner offering) -> 400 SERVICE_NOT_PRICED_FOR_AREA
    const unpricedBookRes = await request(app)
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
    expect(unpricedBookRes.status).toBe(400);
    expect(unpricedBookRes.body.code).toBe('SERVICE_NOT_PRICED_FOR_AREA');

    // Onboard 3 partners: p1 (custom offering), p2 (custom offering higher), p3 (disabled offering)
    const p1 = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: admin.accessToken,
      phone: '9861000011',
      areaId,
      categoryIds: [categoryId],
      fullName: 'Vikram Roy',
    });
    const p2 = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: admin.accessToken,
      phone: '9861000012',
      areaId,
      categoryIds: [categoryId],
      fullName: 'Sourav Ghosh',
    });
    const p3 = await onboardAndActivateProvider({
      app,
      smsSender,
      verifierToken: admin.accessToken,
      phone: '9861000013',
      areaId,
      categoryIds: [categoryId],
      fullName: 'Inactive Offering Partner',
    });

    for (const p of [p1, p2, p3]) {
      await request(app)
        .post('/v1/provider/online')
        .set('Authorization', `Bearer ${p.accessToken}`)
        .send({ isOnline: true });
    }

    await request(app)
      .put('/v1/provider/services')
      .set('Authorization', `Bearer ${p1.accessToken}`)
      .send({
        offerings: [
          {
            serviceId,
            customPricePaise: 45000,
            customDurationMinutes: 50,
            customNotes: 'Eco-safe foam coil wash',
            isActive: true,
          },
        ],
      });

    await request(app)
      .put('/v1/provider/services')
      .set('Authorization', `Bearer ${p2.accessToken}`)
      .send({
        offerings: [
          {
            serviceId,
            customPricePaise: 55000,
            customDurationMinutes: 45,
            customNotes: 'Includes nitrogen pressure check',
            isActive: true,
          },
        ],
      });

    await request(app)
      .put('/v1/provider/services')
      .set('Authorization', `Bearer ${p3.accessToken}`)
      .send({
        offerings: [
          {
            serviceId,
            customPricePaise: 40000,
            isActive: false,
          },
        ],
      });

    // GET /v1/catalog/providers?serviceIds=... excludes p3 and returns p1 & p2 custom offerings
    const providersRes = await request(app).get(
      `/v1/catalog/providers?areaId=${areaId}&categoryId=${categoryId}&serviceIds=${serviceId}&slotDate=2026-12-14&slotStart=10:00`,
    );
    expect(providersRes.status).toBe(200);
    const providers = z.array(AvailableProviderSummarySchema).parse(providersRes.body);
    expect(providers).toHaveLength(2);
    expect(providers.some((p) => p.providerId === p3.userId)).toBe(false);

    const p1Summary = providers.find((p) => p.providerId === p1.userId)!;
    expect(p1Summary.estimatedSubtotalPaise).toBe(45000);
    expect(p1Summary.customDurationMinutes).toBe(50);
    expect(p1Summary.customHighlights).toEqual(['Eco-safe foam coil wash']);
    expect(p1Summary.serviceOfferings).toEqual([
      {
        serviceId,
        customPricePaise: 45000,
        customDurationMinutes: 50,
        customNotes: 'Eco-safe foam coil wash',
      },
    ]);

    const p2Summary = providers.find((p) => p.providerId === p2.userId)!;
    expect(p2Summary.estimatedSubtotalPaise).toBe(55000);
    expect(p2Summary.customDurationMinutes).toBe(45);
    expect(p2Summary.customHighlights).toEqual(['Includes nitrogen pressure check']);

    // Booking with preferredProviderId = p2 + addon option (5000)
    // base 55000 + addon 5000 = 60000 subtotal; + 5000 visiting = 65000 taxable; 18% GST = 11700; total = 76700; commission 20% of 60000 = 12000
    const bookRes = await request(app)
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        addressId,
        categoryId,
        slotDate: '2026-12-14',
        slotStart: '10:00',
        slotEnd: '11:00',
        preferredProviderId: p2.userId,
        items: [{ serviceId, quantity: 1, optionIds: [optionId] }],
      });
    expect(bookRes.status).toBe(201);
    const booking = BookingDetailSchema.parse(bookRes.body);
    expect(booking.items[0]!.unitPricePaise).toBe(60000);
    expect(booking.subtotalPaise).toBe(60000);
    expect(booking.visitingChargePaise).toBe(5000);
    expect(booking.gstPaise).toBe(11700);
    expect(booking.totalPaise).toBe(76700);
    expect(booking.commissionPaise).toBe(12000);

    // Booking WITHOUT preferredProviderId falls back to lowest active offering in area (p1 = 45000)
    const fallbackBookRes = await request(app)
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
    expect(fallbackBookRes.status).toBe(201);
    const fallbackBooking = BookingDetailSchema.parse(fallbackBookRes.body);
    expect(fallbackBooking.subtotalPaise).toBe(45000);
  });
});
