import { describe, expect, it } from 'vitest';
import {
  AdminLoginBodySchema,
  createApiClient,
  OtpRequestBodySchema,
  PhoneSchema,
} from './index.js';

describe('@pariseva/shared Step 1 auth & admin contracts', () => {
  it('normalizes 10-digit Indian mobile numbers to +91 format', () => {
    expect(PhoneSchema.parse('9876543210')).toBe('+919876543210');
    expect(PhoneSchema.parse('+91 98765-43210')).toBe('+919876543210');
    expect(() => PhoneSchema.parse('12345')).toThrow();
  });

  it('validates OTP request and admin login payloads', () => {
    expect(OtpRequestBodySchema.parse({ phone: '9876543210', role: 'customer' })).toEqual({
      phone: '+919876543210',
      role: 'customer',
    });
    expect(() =>
      AdminLoginBodySchema.parse({ email: 'not-an-email', password: 'short' }),
    ).toThrow();
  });

  it('calls Step 1 endpoints via ParisevaApiClient', async () => {
    const calls: string[] = [];
    const client = createApiClient('http://localhost:4000', {
      getHeaders: () => ({ Authorization: 'Bearer token-123' }),
      fetchImpl: async (url, init) => {
        calls.push(`${init?.method} ${url}`);
        if (String(url).endsWith('/v1/auth/otp/request')) {
          return new Response(
            JSON.stringify({ expiresInSeconds: 300, resendCooldownSeconds: 30 }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      },
    });

    const otpRes = await client.requestOtp({ phone: '+919876543210', role: 'provider' });
    expect(otpRes.expiresInSeconds).toBe(300);

    const logoutRes = await client.logout({ refreshToken: 'refresh-abc' });
    expect(logoutRes.success).toBe(true);
    expect(calls).toEqual([
      'POST http://localhost:4000/v1/auth/otp/request',
      'POST http://localhost:4000/v1/auth/logout',
    ]);
  });
});
