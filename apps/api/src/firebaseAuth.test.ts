import { AuthConfigResponseSchema, OtpVerifyResponseSchema } from '@pariseva/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { HttpError } from './middleware/errorHandler.js';
import { InMemoryAuthStore } from './repositories/authStore.js';
import { InMemoryDomainStore } from './repositories/domainStore.js';
import {
  resolveFirebaseServiceAccount,
  type FirebaseIdTokenVerifier,
} from './services/firebaseAuth.js';

function createBaseEnv(overrides: Record<string, string> = {}) {
  return {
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
    ...overrides,
  };
}

class StubFirebaseVerifier implements FirebaseIdTokenVerifier {
  constructor(private readonly validTokens: ReadonlyMap<string, string>) {}

  async verifyPhoneIdToken(idToken: string) {
    const phone = this.validTokens.get(idToken);
    if (!phone) {
      throw new HttpError(401, 'INVALID_FIREBASE_TOKEN', 'Invalid or expired Firebase token');
    }
    return {
      uid: `firebase-${phone}`,
      phoneNumber: phone,
    };
  }
}

describe('Firebase Phone Auth configuration and routes', () => {
  it('validates Firebase config requirements and parses service accounts', () => {
    expect(() => loadConfig(createBaseEnv({ OTP_PROVIDER: 'firebase' }))).toThrow(
      /FIREBASE_SERVICE_ACCOUNT_JSON/,
    );

    const cfg = loadConfig(
      createBaseEnv({
        OTP_PROVIDER: 'firebase',
        FIREBASE_PROJECT_ID: 'pariseva-prod',
        FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@pariseva-prod.iam.gserviceaccount.com',
        FIREBASE_PRIVATE_KEY: 'line1\\nline2',
      }),
    );
    expect(cfg.OTP_PROVIDER).toBe('firebase');

    const svc = resolveFirebaseServiceAccount({
      projectId: cfg.FIREBASE_PROJECT_ID,
      clientEmail: cfg.FIREBASE_CLIENT_EMAIL,
      privateKey: cfg.FIREBASE_PRIVATE_KEY,
    });
    expect(svc).toEqual({
      projectId: 'pariseva-prod',
      clientEmail: 'firebase-adminsdk@pariseva-prod.iam.gserviceaccount.com',
      privateKey: 'line1\nline2',
    });

    const fromJson = resolveFirebaseServiceAccount({
      serviceAccountJson: JSON.stringify({
        project_id: 'pariseva-json',
        client_email: 'svc@pariseva-json.iam.gserviceaccount.com',
        private_key: 'a\\nb',
      }),
    });
    expect(fromJson?.projectId).toBe('pariseva-json');
    expect(fromJson?.privateKey).toBe('a\nb');
  });

  it('reports auth config and supports Firebase Phone Auth login, language sync, and role checks', async () => {
    const authStore = new InMemoryAuthStore();
    const config = loadConfig(
      createBaseEnv({
        OTP_PROVIDER: 'firebase',
        FIREBASE_PROJECT_ID: 'pariseva-test',
        FIREBASE_CLIENT_EMAIL: 'admin@pariseva-test.iam.gserviceaccount.com',
        FIREBASE_PRIVATE_KEY: 'test-key',
      }),
    );
    const domainStore = new InMemoryDomainStore({
      authStore,
      encryptionSecret: config.ENCRYPTION_KEY,
    });
    const verifier = new StubFirebaseVerifier(
      new Map([
        ['valid_customer_firebase_token_123456', '+919876543210'],
        ['valid_provider_firebase_token_123456', '+919876500001'],
      ]),
    );

    const app = createApp({
      config,
      authStore,
      domainStore,
      checkDatabase: async () => true,
      firebaseVerifier: verifier,
      rateLimit: false,
    });

    // 1. Auth config advertises firebase mode
    const configRes = await request(app).get('/v1/auth/config').expect(200);
    expect(AuthConfigResponseSchema.parse(configRes.body)).toEqual({
      otpProvider: 'firebase',
      firebasePhoneAuthEnabled: true,
    });

    // 2. Server OTP request is blocked when Firebase mode is enabled
    const blockedOtp = await request(app)
      .post('/v1/auth/otp/request')
      .send({ phone: '9876543210', role: 'customer' })
      .expect(400);
    expect(blockedOtp.body.code).toBe('FIREBASE_OTP_REQUIRED');

    // 3. Invalid Firebase token is rejected
    const invalidRes = await request(app)
      .post('/v1/auth/firebase/verify')
      .send({ idToken: 'bad_firebase_token_value_1234567', role: 'customer' })
      .expect(401);
    expect(invalidRes.body.code).toBe('INVALID_FIREBASE_TOKEN');

    // 4. First-time customer login via Firebase token creates customer & returns tokens
    const firstSignIn = await request(app)
      .post('/v1/auth/firebase/verify')
      .send({
        idToken: 'valid_customer_firebase_token_123456',
        role: 'customer',
        preferredLanguage: 'hi',
      })
      .expect(200);
    const parsedFirst = OtpVerifyResponseSchema.parse(firstSignIn.body);
    expect(parsedFirst.isNewUser).toBe(true);
    expect(parsedFirst.user.phone).toBe('+919876543210');
    expect(parsedFirst.user.primaryRole).toBe('customer');
    expect(parsedFirst.user.preferredLanguage).toBe('hi');

    // Verify issued Pariseva accessToken works on /v1/me
    const meRes = await request(app)
      .get('/v1/me')
      .set('Authorization', `Bearer ${parsedFirst.accessToken}`)
      .expect(200);
    expect(meRes.body.user.id).toBe(parsedFirst.user.id);

    // 5. Repeat sign-in updates language and returns isNewUser=false
    const repeatSignIn = await request(app)
      .post('/v1/auth/firebase/verify')
      .send({
        idToken: 'valid_customer_firebase_token_123456',
        role: 'customer',
        preferredLanguage: 'bn',
      })
      .expect(200);
    const parsedRepeat = OtpVerifyResponseSchema.parse(repeatSignIn.body);
    expect(parsedRepeat.isNewUser).toBe(false);
    expect(parsedRepeat.user.preferredLanguage).toBe('bn');

    // 6. Role mismatch is blocked
    const mismatchRes = await request(app)
      .post('/v1/auth/firebase/verify')
      .send({
        idToken: 'valid_customer_firebase_token_123456',
        role: 'provider',
      })
      .expect(403);
    expect(mismatchRes.body.code).toBe('ROLE_MISMATCH');

    // 7. Provider sign-in succeeds for a distinct phone
    const providerSignIn = await request(app)
      .post('/v1/auth/firebase/verify')
      .send({
        idToken: 'valid_provider_firebase_token_123456',
        role: 'provider',
      })
      .expect(200);
    expect(providerSignIn.body.user.primaryRole).toBe('provider');
  });

  it('returns 503 when /v1/auth/firebase/verify is called without Firebase configured', async () => {
    const authStore = new InMemoryAuthStore();
    const config = loadConfig(createBaseEnv({ OTP_PROVIDER: 'log' }));
    const domainStore = new InMemoryDomainStore({
      authStore,
      encryptionSecret: config.ENCRYPTION_KEY,
    });
    const app = createApp({
      config,
      authStore,
      domainStore,
      checkDatabase: async () => true,
      rateLimit: false,
    });

    const configRes = await request(app).get('/v1/auth/config').expect(200);
    expect(configRes.body).toEqual({
      otpProvider: 'server',
      firebasePhoneAuthEnabled: false,
    });

    const res = await request(app)
      .post('/v1/auth/firebase/verify')
      .send({ idToken: 'some_token_without_firebase_config_123', role: 'customer' })
      .expect(503);
    expect(res.body.code).toBe('FIREBASE_AUTH_NOT_CONFIGURED');

    // Non-in_app provider never exposes testOtp
    const logOtp = await request(app)
      .post('/v1/auth/otp/request')
      .send({ phone: '9876543210', role: 'customer' })
      .expect(200);
    expect(logOtp.body.testOtp).toBeUndefined();
  });

  it('returns testOtp on /v1/auth/otp/request when OTP_PROVIDER=in_app and verifies any phone', async () => {
    const authStore = new InMemoryAuthStore();
    const config = loadConfig(createBaseEnv({ OTP_PROVIDER: 'in_app' }));
    const domainStore = new InMemoryDomainStore({
      authStore,
      encryptionSecret: config.ENCRYPTION_KEY,
    });
    const app = createApp({
      config,
      authStore,
      domainStore,
      checkDatabase: async () => true,
      rateLimit: false,
    });

    const configRes = await request(app).get('/v1/auth/config').expect(200);
    expect(AuthConfigResponseSchema.parse(configRes.body)).toEqual({
      otpProvider: 'server',
      firebasePhoneAuthEnabled: false,
      inAppOtpEnabled: true,
    });

    const otpReq = await request(app)
      .post('/v1/auth/otp/request')
      .send({ phone: '9606006563', role: 'provider' })
      .expect(200);
    const parsedReq = otpReq.body as { testOtp?: string; expiresInSeconds: number };
    expect(parsedReq.testOtp).toMatch(/^\d{6}$/);

    const verifyRes = await request(app)
      .post('/v1/auth/otp/verify')
      .send({
        phone: '9606006563',
        otp: parsedReq.testOtp,
        role: 'provider',
        preferredLanguage: 'en',
      })
      .expect(200);
    const verified = OtpVerifyResponseSchema.parse(verifyRes.body);
    expect(verified.user.phone).toBe('+919606006563');
    expect(verified.user.primaryRole).toBe('provider');
  });
});
