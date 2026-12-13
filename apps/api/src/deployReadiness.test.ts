import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createLogger } from './logger.js';
import { InMemoryAuthStore } from './repositories/authStore.js';
import { InMemoryDomainStore } from './repositories/inMemoryDomainStore.js';
import {
  createPushSender,
  DevLogPushSender,
  ExpoPushSender,
  isExpoPushToken,
} from './services/notifications.js';
import {
  createSmsSender,
  DevLogSmsSender,
  TelegramSmsSender,
  TextbeltSmsSender,
  TwoFactorSmsSender,
  WebhookSmsSender,
} from './services/sms.js';

const testLogger = createLogger('silent');

describe('Production Readiness: Free OTP & Push Senders', () => {
  it('detects valid Expo push tokens', () => {
    expect(isExpoPushToken('ExponentPushToken[abc123XYZ]')).toBe(true);
    expect(isExpoPushToken('ExpoPushToken[abc123XYZ]')).toBe(true);
    expect(isExpoPushToken('dev-fcm-token-12345')).toBe(false);
  });

  it('sends Telegram OTP payload to Telegram Bot API', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const sender = new TelegramSmsSender('bot-token-123', '-100999', testLogger, fetchMock);
    await sender.sendOtp('+919876543210', '654321');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.telegram.org/botbot-token-123/sendMessage');
    const body = JSON.parse(String(init?.body)) as { chat_id: string; text: string };
    expect(body.chat_id).toBe('-100999');
    expect(body.text).toContain('+919876543210');
    expect(body.text).toContain('654321');
  });

  it('sends 2Factor, Textbelt, and Webhook OTP requests', async () => {
    const ok2Factor = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ Status: 'Success' }), { status: 200 }));
    await new TwoFactorSmsSender('2f-key', testLogger, 'PARISEVA_OTP', ok2Factor).sendOtp(
      '+919876543210',
      '112233',
    );
    expect(ok2Factor.mock.calls[0]![0]).toContain(
      'https://2factor.in/API/V1/2f-key/SMS/%2B919876543210/112233/PARISEVA_OTP',
    );

    const okTextbelt = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
    await new TextbeltSmsSender(
      'textbelt',
      'https://textbelt.com/text',
      testLogger,
      okTextbelt,
    ).sendOtp('+919876543210', '445566');
    expect(okTextbelt.mock.calls[0]![0]).toBe('https://textbelt.com/text');

    const okWebhook = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    await new WebhookSmsSender(
      'https://sms-gw.local/send',
      testLogger,
      'secret-tok',
      okWebhook,
    ).sendOtp('+919876543210', '778899');
    const [, whInit] = okWebhook.mock.calls[0]!;
    expect((whInit?.headers as Record<string, string>).Authorization).toBe('Bearer secret-tok');
  });

  it('selects configured SMS and Push senders via factories and validates config', () => {
    const devSms = createSmsSender(
      {
        OTP_PROVIDER: 'log',
        TEXTBELT_URL: 'https://textbelt.com/text',
      },
      testLogger,
    );
    expect(devSms).toBeInstanceOf(DevLogSmsSender);

    const devPush = createPushSender({ PUSH_PROVIDER: 'log' }, testLogger);
    expect(devPush).toBeInstanceOf(DevLogPushSender);

    const expoPush = createPushSender(
      { PUSH_PROVIDER: 'expo', EXPO_ACCESS_TOKEN: 'exp-tok' },
      testLogger,
    );
    expect(expoPush).toBeInstanceOf(ExpoPushSender);

    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'super_secure_jwt_secret_key_for_testing_32chars',
        OTP_PROVIDER: 'telegram',
      }),
    ).toThrow(/TELEGRAM_BOT_TOKEN/);

    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'pariseva_local_dev_jwt_secret_change_in_prod_32chars',
      }),
    ).toThrow(/JWT_SECRET must be changed/);

    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'super_secure_jwt_secret_key_for_testing_32chars',
        CORS_ORIGIN: '*',
      }),
    ).toThrow(/CORS_ORIGIN cannot contain wildcard/);
  });

  it('dispatches real Expo push payloads only for valid Expo tokens', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ data: [{ status: 'ok', id: 'ticket-1' }] }), { status: 200 }),
      );
    const sender = new ExpoPushSender(testLogger, 'expo-tok-1', fetchMock);
    await sender.sendPush({
      userId: 'user-1',
      title: 'New Booking',
      body: 'Job assigned nearby',
      data: { bookingId: 'b-1' },
      tokens: ['dev-token-ignore', 'ExponentPushToken[valid123]'],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://exp.host/--/api/v2/push/send');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer expo-tok-1');
    const payload = JSON.parse(String(init?.body)) as Array<{ to: string; title: string }>;
    expect(payload).toHaveLength(1);
    expect(payload[0]?.to).toBe('ExponentPushToken[valid123]');
    expect(payload[0]?.title).toBe('New Booking');
  });
});

describe('Reverse Proxy IP & Auth Rate Limiting', () => {
  it('isolates auth rate limits by X-Forwarded-For IP behind reverse proxy', async () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      TRUST_PROXY: '1',
      AUTH_RATE_LIMIT_MAX: '2',
      AUTH_RATE_LIMIT_WINDOW_MS: '60000',
    });
    const authStore = new InMemoryAuthStore();
    const app = createApp({
      config,
      logger: testLogger,
      authStore,
      domainStore: new InMemoryDomainStore({
        authStore,
        encryptionSecret: config.ENCRYPTION_KEY,
      }),
      checkDatabase: async () => true,
    });

    // 2 requests from client IP 203.0.113.10 succeed (different phones to bypass per-phone DB limit)
    const r1 = await request(app)
      .post('/v1/auth/otp/request')
      .set('X-Forwarded-For', '203.0.113.10')
      .send({ phone: '9876500001', role: 'customer' });
    expect(r1.status).toBe(200);

    const r2 = await request(app)
      .post('/v1/auth/otp/request')
      .set('X-Forwarded-For', '203.0.113.10')
      .send({ phone: '9876500002', role: 'customer' });
    expect(r2.status).toBe(200);

    // 3rd request from same forwarded IP is rate-limited
    const r3 = await request(app)
      .post('/v1/auth/otp/request')
      .set('X-Forwarded-For', '203.0.113.10')
      .send({ phone: '9876500003', role: 'customer' });
    expect(r3.status).toBe(429);
    expect(r3.body.code).toBe('RATE_LIMITED');

    // Request from a different client IP 198.51.100.77 is unaffected
    const rOtherIp = await request(app)
      .post('/v1/auth/otp/request')
      .set('X-Forwarded-For', '198.51.100.77')
      .send({ phone: '9876500004', role: 'customer' });
    expect(rOtherIp.status).toBe(200);

    // Admin login endpoint is also rate-limited per IP
    const a1 = await request(app)
      .post('/v1/admin/auth/login')
      .set('X-Forwarded-For', '203.0.113.99')
      .send({ email: 'admin@pariseva.local', password: 'wrongpassword' });
    expect(a1.status).toBe(401);

    const a2 = await request(app)
      .post('/v1/admin/auth/login')
      .set('X-Forwarded-For', '203.0.113.99')
      .send({ email: 'admin@pariseva.local', password: 'wrongpassword' });
    expect(a2.status).toBe(401);

    const a3 = await request(app)
      .post('/v1/admin/auth/login')
      .set('X-Forwarded-For', '203.0.113.99')
      .send({ email: 'admin@pariseva.local', password: 'wrongpassword' });
    expect(a3.status).toBe(429);
    expect(a3.body.code).toBe('RATE_LIMITED');
  });
});
