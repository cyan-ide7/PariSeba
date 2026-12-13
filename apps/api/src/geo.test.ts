import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { InMemoryAuthStore } from './repositories/authStore.js';
import { InMemoryDomainStore } from './repositories/inMemoryDomainStore.js';
import { hashPassword } from './services/crypto.js';
import type { SmsSender } from './services/sms.js';

function createTestConfig() {
  return loadConfig({
    NODE_ENV: 'test',
    API_PORT: '4000',
    LOG_LEVEL: 'silent',
    CORS_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: 'postgresql://pariseva:pariseva@localhost:5432/pariseva',
    JWT_SECRET: 'test_jwt_secret_must_be_at_least_16_chars',
    SEED_ADMIN_EMAIL: 'admin@pariseva.local',
    SEED_ADMIN_PASSWORD: 'Admin@12345',
    SMTP_HOST: 'localhost',
    SMTP_PORT: '1025',
  });
}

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

async function createAndLoginAdmin(
  app: ReturnType<typeof createApp>,
  authStore: InMemoryAuthStore,
  email = 'catalog-admin@pariseva.local',
): Promise<string> {
  const password = 'Admin@12345';
  const passwordHash = await hashPassword(password);
  await authStore.createAdminUser({ email, passwordHash, roles: ['catalog'] });
  const loginRes = await request(app).post('/v1/admin/auth/login').send({ email, password });
  expect(loginRes.status).toBe(200);
  return loginRes.body.accessToken as string;
}

async function loginCustomer(
  app: ReturnType<typeof createApp>,
  smsSender: CapturingSmsSender,
  phone = '+919876543210',
): Promise<string> {
  const reqRes = await request(app).post('/v1/auth/otp/request').send({ phone, role: 'customer' });
  expect(reqRes.status).toBe(200);
  const otp = smsSender.latestOtpFor(phone);
  const verifyRes = await request(app)
    .post('/v1/auth/otp/verify')
    .send({ phone, otp, role: 'customer' });
  expect(verifyRes.status).toBe(200);
  return verifyRes.body.accessToken as string;
}

function createMockGeoFetch(): typeof fetch {
  return async (input) => {
    const url = new URL(String(input));
    const jsonResponse = (body: unknown) =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });

    if (url.pathname.endsWith('/reverse')) {
      return jsonResponse({
        display_name: 'Esplanade, Kolkata, 700001',
        lat: '22.5675',
        lon: '88.3522',
        address: { road: 'Jawaharlal Nehru Road', city: 'Kolkata', postcode: '700001' },
      });
    }

    const postalcode = url.searchParams.get('postalcode');
    if (postalcode) {
      if (postalcode === '560001') {
        return jsonResponse([
          {
            place_id: 560001,
            display_name: '560001, Bengaluru, Karnataka, India',
            lat: '12.9716',
            lon: '77.5946',
            address: {
              postcode: '560001',
              city: 'Bengaluru',
              state_district: 'Bengaluru Urban',
              state: 'Karnataka',
              country_code: 'in',
            },
          },
        ]);
      }
      if (postalcode === '700001') {
        return jsonResponse([
          {
            place_id: 700001,
            display_name: '700001, Kolkata, West Bengal, India',
            lat: '22.5726',
            lon: '88.3639',
            address: {
              postcode: '700001',
              city: 'Kolkata',
              state_district: 'Kolkata',
              state: 'West Bengal',
              country_code: 'in',
            },
          },
        ]);
      }
      return jsonResponse([]);
    }

    const q = (url.searchParams.get('q') ?? '').toLowerCase();

    if (q.includes('zzzfakecity') || q.includes('nowhere fake street')) {
      return jsonResponse([]);
    }

    if (q === 'kolkata' || q === 'calcutta') {
      return jsonResponse([
        {
          place_id: 201,
          display_name: 'Kolkata, West Bengal, India',
          name: 'Kolkata',
          class: 'boundary',
          type: 'administrative',
          addresstype: 'city',
          lat: '22.5726',
          lon: '88.3639',
          address: {
            city: 'Kolkata',
            state: 'West Bengal',
            country_code: 'in',
          },
        },
      ]);
    }

    if (q === 'bengaluru' || q === 'bangalore') {
      return jsonResponse([
        {
          place_id: 202,
          display_name: 'Bengaluru, Karnataka, India',
          name: 'Bengaluru',
          class: 'boundary',
          type: 'administrative',
          addresstype: 'city',
          lat: '12.9716',
          lon: '77.5946',
          address: {
            city: 'Bangalore',
            state: 'Karnataka',
            country_code: 'in',
          },
        },
      ]);
    }

    if (q === 'howrah') {
      return jsonResponse([
        {
          place_id: 203,
          display_name: 'Howrah, West Bengal, India',
          name: 'Howrah',
          class: 'place',
          type: 'city',
          addresstype: 'city',
          lat: '22.5958',
          lon: '88.2636',
          address: {
            city: 'Howrah',
            state: 'West Bengal',
            country_code: 'in',
          },
        },
      ]);
    }

    if (q.includes('mg road') && q.includes('560001')) {
      return jsonResponse([
        {
          place_id: 301,
          display_name: 'Mahatma Gandhi Road, Bengaluru, Karnataka, 560001, India',
          lat: '12.9756',
          lon: '77.6066',
          address: {
            road: 'Mahatma Gandhi Road',
            city: 'Bengaluru',
            postcode: '560001',
            country_code: 'in',
          },
        },
      ]);
    }

    if (q.includes('park street')) {
      return jsonResponse([
        {
          place_id: 101,
          display_name: 'Park Street, Kolkata, 700016',
          lat: '22.5519',
          lon: '88.3526',
          address: { road: 'Park Street', city: 'Kolkata', postcode: '700016' },
        },
      ]);
    }

    return jsonResponse([]);
  };
}

describe('Areas & Geo Proxy Endpoints', () => {
  it('lists active service areas and caches Nominatim search + reverse responses', async () => {
    const authStore = new InMemoryAuthStore();
    const domainStore = new InMemoryDomainStore(authStore);
    await domainStore.createServiceArea({
      name: 'Kolkata Central',
      areaType: 'city',
      isActive: true,
      pincodes: ['700001'],
    });
    await domainStore.createServiceArea({
      name: 'Paused Area',
      areaType: 'town',
      isActive: false,
      pincodes: ['700099'],
    });

    let fetchCalls = 0;
    const app = createApp({
      config: createTestConfig(),
      authStore,
      domainStore,
      rateLimit: false,
      geoFetchImpl: async (url) => {
        fetchCalls += 1;
        if (String(url).includes('/search')) {
          return new Response(
            JSON.stringify([
              {
                place_id: 101,
                display_name: 'Park Street, Kolkata, 700016',
                lat: '22.5519',
                lon: '88.3526',
                address: { road: 'Park Street', city: 'Kolkata', postcode: '700016' },
              },
            ]),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            display_name: 'Esplanade, Kolkata, 700001',
            lat: '22.5675',
            lon: '88.3522',
            address: { road: 'Jawaharlal Nehru Road', city: 'Kolkata', postcode: '700001' },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    });

    const areasRes = await request(app).get('/v1/areas');
    expect(areasRes.status).toBe(200);
    expect(areasRes.body).toHaveLength(1);
    expect(areasRes.body[0].name).toBe('Kolkata Central');

    const searchRes1 = await request(app).get('/v1/geo/search?q=Park+Street');
    expect(searchRes1.status).toBe(200);
    expect(searchRes1.body[0]).toMatchObject({
      street: 'Park Street',
      city: 'Kolkata',
      pincode: '700016',
      lat: 22.5519,
      lng: 88.3526,
    });

    // Cached second call should not increment fetchCalls
    const searchRes2 = await request(app).get('/v1/geo/search?q=park+street');
    expect(searchRes2.status).toBe(200);
    expect(fetchCalls).toBe(1);

    const revRes = await request(app).get('/v1/geo/reverse?lat=22.5675&lng=88.3522');
    expect(revRes.status).toBe(200);
    expect(revRes.body).toMatchObject({
      city: 'Kolkata',
      pincode: '700001',
    });
    expect(fetchCalls).toBe(2);
  });

  it('validates cities and rejects unknown cities with 400 CITY_NOT_FOUND', async () => {
    const authStore = new InMemoryAuthStore();
    const domainStore = new InMemoryDomainStore(authStore);
    const app = createApp({
      config: createTestConfig(),
      authStore,
      domainStore,
      rateLimit: false,
      geoFetchImpl: createMockGeoFetch(),
    });
    const adminToken = await createAndLoginAdmin(app, authStore);

    const geoCityValid = await request(app).get('/v1/geo/validate-city?q=Kolkata');
    expect(geoCityValid.status).toBe(200);
    expect(geoCityValid.body).toMatchObject({
      valid: true,
      normalizedName: 'Kolkata',
      state: 'West Bengal',
    });

    const geoCityInvalid = await request(app).get('/v1/geo/validate-city?q=ZzzFakeCity');
    expect(geoCityInvalid.status).toBe(200);
    expect(geoCityInvalid.body).toMatchObject({
      valid: false,
      normalizedName: null,
    });

    const createBadArea = await request(app)
      .post('/v1/admin/areas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'ZzzFakeCity', areaType: 'city', isActive: true });
    expect(createBadArea.status).toBe(400);
    expect(createBadArea.body.code).toBe('CITY_NOT_FOUND');

    const createKolkata = await request(app)
      .post('/v1/admin/areas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Kolkata', areaType: 'city', isActive: true });
    expect(createKolkata.status).toBe(201);
    expect(createKolkata.body.name).toBe('Kolkata');
  });

  it('validates pincodes against expected city and blocks mismatches with 400 PINCODE_CITY_MISMATCH', async () => {
    const authStore = new InMemoryAuthStore();
    const domainStore = new InMemoryDomainStore(authStore);
    const app = createApp({
      config: createTestConfig(),
      authStore,
      domainStore,
      rateLimit: false,
      geoFetchImpl: createMockGeoFetch(),
    });
    const adminToken = await createAndLoginAdmin(app, authStore);

    const geoMismatch = await request(app).get(
      '/v1/geo/validate-pincode?pincode=560001&city=Kolkata',
    );
    expect(geoMismatch.status).toBe(200);
    expect(geoMismatch.body).toMatchObject({
      valid: true,
      pincode: '560001',
      matchesCity: false,
    });
    expect(geoMismatch.body.cities).toContain('Bengaluru');

    const geoAliasMatch = await request(app).get(
      '/v1/geo/validate-pincode?pincode=560001&city=Bangalore',
    );
    expect(geoAliasMatch.status).toBe(200);
    expect(geoAliasMatch.body.matchesCity).toBe(true);

    const createKolkata = await request(app)
      .post('/v1/admin/areas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Kolkata', areaType: 'city', isActive: true });
    expect(createKolkata.status).toBe(201);
    const kolkataId = createKolkata.body.id as string;

    const wrongPincodeRes = await request(app)
      .post('/v1/admin/pincodes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ areaId: kolkataId, pincode: '560001', isActive: true });
    expect(wrongPincodeRes.status).toBe(400);
    expect(wrongPincodeRes.body.code).toBe('PINCODE_CITY_MISMATCH');
    expect(wrongPincodeRes.body.message).toContain('Bengaluru');
    expect(wrongPincodeRes.body.message).toContain('Kolkata');

    const unknownPincodeRes = await request(app)
      .post('/v1/admin/pincodes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ areaId: kolkataId, pincode: '999999', isActive: true });
    expect(unknownPincodeRes.status).toBe(400);
    expect(unknownPincodeRes.body.code).toBe('INVALID_PINCODE');

    const rightPincodeRes = await request(app)
      .post('/v1/admin/pincodes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ areaId: kolkataId, pincode: '700001', isActive: true });
    expect(rightPincodeRes.status).toBe(201);
    expect(rightPincodeRes.body.pincode).toBe('700001');
  });

  it('supports editing service areas (PATCH) and removing wrong pincodes (DELETE) with audit log', async () => {
    const authStore = new InMemoryAuthStore();
    const domainStore = new InMemoryDomainStore(authStore);
    const app = createApp({
      config: createTestConfig(),
      authStore,
      domainStore,
      rateLimit: false,
      geoFetchImpl: createMockGeoFetch(),
    });
    const adminToken = await createAndLoginAdmin(app, authStore);

    const created = await request(app)
      .post('/v1/admin/areas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Kolkata', areaType: 'city', isActive: true, pincodes: ['700001'] });
    expect(created.status).toBe(201);
    const areaId = created.body.id as string;

    const badPatch = await request(app)
      .patch(`/v1/admin/areas/${areaId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'ZzzFakeCity' });
    expect(badPatch.status).toBe(400);
    expect(badPatch.body.code).toBe('CITY_NOT_FOUND');

    const patchRes = await request(app)
      .patch(`/v1/admin/areas/${areaId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Howrah', areaType: 'town' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body).toMatchObject({
      id: areaId,
      name: 'Howrah',
      areaType: 'town',
    });

    const delRes = await request(app)
      .delete(`/v1/admin/areas/${areaId}/pincodes/700001`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body).toEqual({ success: true });

    const delAgainRes = await request(app)
      .delete(`/v1/admin/areas/${areaId}/pincodes/700001`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delAgainRes.status).toBe(404);
    expect(delAgainRes.body.code).toBe('PINCODE_NOT_FOUND');

    const logs = await authStore.listAuditLogs(1, 20);
    expect(logs.items.some((entry) => entry.action === 'ADMIN_PINCODE_REMOVED')).toBe(true);
  });

  it('resolves city-only service areas (no pincodes) via both ?city and ?pincode checks', async () => {
    const authStore = new InMemoryAuthStore();
    const domainStore = new InMemoryDomainStore(authStore);
    const app = createApp({
      config: createTestConfig(),
      authStore,
      domainStore,
      rateLimit: false,
      geoFetchImpl: createMockGeoFetch(),
    });
    const adminToken = await createAndLoginAdmin(app, authStore);

    const createBengaluru = await request(app)
      .post('/v1/admin/areas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Bangalore', areaType: 'city', isActive: true });
    expect(createBengaluru.status).toBe(201);
    expect(createBengaluru.body.name).toBe('Bengaluru');
    expect(createBengaluru.body.pincodes).toEqual([]);

    const checkByCity = await request(app).get('/v1/areas/check?city=Bengaluru');
    expect(checkByCity.status).toBe(200);
    expect(checkByCity.body.serviceable).toBe(true);
    expect(checkByCity.body.area.name).toBe('Bengaluru');

    const checkByAlias = await request(app).get('/v1/areas/check?city=Bangalore');
    expect(checkByAlias.status).toBe(200);
    expect(checkByAlias.body.serviceable).toBe(true);
    expect(checkByAlias.body.area.name).toBe('Bengaluru');

    const checkByPincode = await request(app).get('/v1/areas/check?pincode=560001');
    expect(checkByPincode.status).toBe(200);
    expect(checkByPincode.body.serviceable).toBe(true);
    expect(checkByPincode.body.pincode).toBe('560001');
    expect(checkByPincode.body.area.name).toBe('Bengaluru');
  });

  it('verifies typed customer addresses and rejects non-existent addresses with 400 ADDRESS_NOT_FOUND', async () => {
    const authStore = new InMemoryAuthStore();
    const domainStore = new InMemoryDomainStore(authStore);
    const smsSender = new CapturingSmsSender();
    const app = createApp({
      config: createTestConfig(),
      authStore,
      domainStore,
      smsSender,
      rateLimit: false,
      geoFetchImpl: createMockGeoFetch(),
    });
    const adminToken = await createAndLoginAdmin(app, authStore);
    const customerToken = await loginCustomer(app, smsSender);

    // City-only Bengaluru area (no pincodes assigned)
    const createBengaluru = await request(app)
      .post('/v1/admin/areas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Bengaluru', areaType: 'city', isActive: true });
    expect(createBengaluru.status).toBe(201);

    const fakeAddrRes = await request(app)
      .post('/v1/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        label: 'home',
        pincode: '560001',
        houseNo: '42',
        street: 'Nowhere Fake Street 999',
        lat: 12.9716,
        lng: 77.5946,
        isDefault: true,
      });
    expect(fakeAddrRes.status).toBe(400);
    expect(fakeAddrRes.body.code).toBe('ADDRESS_NOT_FOUND');

    const validAddrRes = await request(app)
      .post('/v1/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        label: 'home',
        pincode: '560001',
        houseNo: '12A',
        street: 'MG Road',
        lat: 12.9756,
        lng: 77.6066,
        isDefault: true,
      });
    expect(validAddrRes.status).toBe(201);
    expect(validAddrRes.body.areaId).toBe(createBengaluru.body.id);
    expect(validAddrRes.body.pincode).toBe('560001');
  });
});
