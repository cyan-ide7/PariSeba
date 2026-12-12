import {
  ApiClientError,
  GenderSchema,
  LanguageCodeSchema,
  ParisevaApiClient,
} from '@pariseva/shared';
import { describe, expect, it, vi } from 'vitest';
import { getCustomerApiUrl } from './config';
import {
  buildProfileUpdatePayload,
  executeWithAuthRefresh,
  extractErrorMessage,
  formatCooldown,
  getDisplayName,
  isUnauthorizedError,
  normalizeAndValidatePhone,
  resolveInitialScreen,
  SessionExpiredError,
  validateOtpCode,
} from './helpers';
import { getTranslations, SUPPORTED_LANGUAGES, translations } from './i18n';

describe('Customer App config', () => {
  it('defaults to localhost:4000', () => {
    expect(getCustomerApiUrl({})).toBe('http://localhost:4000');
  });

  it('uses EXPO_PUBLIC_API_URL when configured', () => {
    expect(getCustomerApiUrl({ EXPO_PUBLIC_API_URL: 'http://10.0.2.2:4000' })).toBe(
      'http://10.0.2.2:4000',
    );
  });
});

describe('Customer App i18n', () => {
  it('defines metadata for all supported language codes', () => {
    const codes = SUPPORTED_LANGUAGES.map((item) => item.code);
    expect(codes).toEqual(LanguageCodeSchema.options);
  });

  it('provides non-empty translations for en, hi, and bn with matching keys', () => {
    const enKeys = Object.keys(translations.en).sort();

    for (const code of LanguageCodeSchema.options) {
      const dict = getTranslations(code);
      expect(Object.keys(dict).sort()).toEqual(enKeys);
      expect(dict.languageTitle.length).toBeGreaterThan(0);
      expect(dict.sendOtp.length).toBeGreaterThan(0);
      expect(dict.termsConsent.length).toBeGreaterThan(0);
      expect(dict.saveProfile.length).toBeGreaterThan(0);
      expect(dict.logout.length).toBeGreaterThan(0);

      for (const gender of GenderSchema.options) {
        expect(dict.genderOptions[gender].length).toBeGreaterThan(0);
      }
    }
  });
});

describe('Customer App helpers', () => {
  it('resolves initial screen based on saved language and auth state', () => {
    expect(resolveInitialScreen(false, false)).toBe('language');
    expect(resolveInitialScreen(false, true)).toBe('language');
    expect(resolveInitialScreen(true, false)).toBe('login');
    expect(resolveInitialScreen(true, true)).toBe('profile');
  });

  it('normalizes and validates Indian mobile numbers', () => {
    expect(normalizeAndValidatePhone('9876543210')).toEqual({ ok: true, phone: '+919876543210' });
    expect(normalizeAndValidatePhone('+91 98765-43210')).toEqual({
      ok: true,
      phone: '+919876543210',
    });
    expect(normalizeAndValidatePhone('1234567890')).toEqual({ ok: false });
    expect(normalizeAndValidatePhone('98765')).toEqual({ ok: false });
  });

  it('validates 6-digit OTP codes', () => {
    expect(validateOtpCode(' 123456 ')).toEqual({ ok: true, otp: '123456' });
    expect(validateOtpCode('12345')).toEqual({ ok: false });
    expect(validateOtpCode('12ab56')).toEqual({ ok: false });
  });

  it('builds valid PATCH /v1/me payloads and rejects invalid inputs', () => {
    expect(
      buildProfileUpdatePayload({
        fullName: '  Asha Devi ',
        email: '',
        gender: 'female',
        preferredLanguage: 'hi',
      }),
    ).toEqual({
      ok: true,
      body: {
        fullName: 'Asha Devi',
        email: null,
        gender: 'female',
        preferredLanguage: 'hi',
      },
    });

    expect(
      buildProfileUpdatePayload({
        fullName: '   ',
        email: 'asha@example.com',
        gender: null,
        preferredLanguage: 'en',
      }),
    ).toEqual({ ok: false, field: 'fullName' });

    expect(
      buildProfileUpdatePayload({
        fullName: 'Asha',
        email: 'not-an-email',
        gender: null,
        preferredLanguage: 'bn',
      }),
    ).toEqual({ ok: false, field: 'email' });
  });

  it('formats resend cooldown seconds and display names', () => {
    expect(formatCooldown(30)).toBe('30s');
    expect(formatCooldown(75)).toBe('1:15');
    expect(formatCooldown(-5)).toBe('0s');

    expect(getDisplayName('Rohan Sen', '+919876543210', 'Customer')).toBe('Rohan Sen');
    expect(getDisplayName('', '+919876543210', 'Customer')).toBe('+919876543210');
    expect(getDisplayName(null, null, 'Customer')).toBe('Customer');
  });

  it('extracts error messages and identifies 401 errors', () => {
    const unauthorized = new ApiClientError(401, {
      code: 'UNAUTHORIZED',
      message: 'Token expired',
    });
    expect(isUnauthorizedError(unauthorized)).toBe(true);
    expect(isUnauthorizedError(new Error('Network down'))).toBe(false);
    expect(extractErrorMessage(unauthorized, 'Fallback')).toBe('Token expired');
    expect(extractErrorMessage('unknown', 'Fallback')).toBe('Fallback');
  });

  it('refreshes tokens once on 401 and retries the operation', async () => {
    const onTokensRefreshed = vi.fn().mockResolvedValue(undefined);
    const onSessionExpired = vi.fn().mockResolvedValue(undefined);
    const refreshedPair = { accessToken: 'new-access', refreshToken: 'new-refresh' };

    const operation = vi
      .fn<(client: ParisevaApiClient) => Promise<string>>()
      .mockRejectedValueOnce(new ApiClientError(401, { code: 'UNAUTHORIZED', message: 'Expired' }))
      .mockResolvedValueOnce('ok-profile');

    const mockRefresh = vi.fn().mockResolvedValue(refreshedPair);
    const createClient = (token?: string) =>
      ({
        token,
        refreshTokens: mockRefresh,
      }) as unknown as ParisevaApiClient;

    const result = await executeWithAuthRefresh(
      {
        createClient,
        tokens: { accessToken: 'old-access', refreshToken: 'old-refresh' },
        onTokensRefreshed,
        onSessionExpired,
      },
      operation,
    );

    expect(result).toBe('ok-profile');
    expect(mockRefresh).toHaveBeenCalledWith({ refreshToken: 'old-refresh' });
    expect(onTokensRefreshed).toHaveBeenCalledWith(refreshedPair);
    expect(onSessionExpired).not.toHaveBeenCalled();
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('clears session and throws SessionExpiredError when refresh fails', async () => {
    const onTokensRefreshed = vi.fn().mockResolvedValue(undefined);
    const onSessionExpired = vi.fn().mockResolvedValue(undefined);

    const createClient = () =>
      ({
        refreshTokens: vi
          .fn()
          .mockRejectedValue(
            new ApiClientError(401, { code: 'INVALID_REFRESH_TOKEN', message: 'Revoked' }),
          ),
      }) as unknown as ParisevaApiClient;

    await expect(
      executeWithAuthRefresh(
        {
          createClient,
          tokens: { accessToken: 'old-access', refreshToken: 'bad-refresh' },
          onTokensRefreshed,
          onSessionExpired,
        },
        async () => {
          throw new ApiClientError(401, { code: 'UNAUTHORIZED', message: 'Expired' });
        },
      ),
    ).rejects.toBeInstanceOf(SessionExpiredError);

    expect(onTokensRefreshed).not.toHaveBeenCalled();
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('rethrows non-401 errors without attempting token refresh', async () => {
    const onTokensRefreshed = vi.fn().mockResolvedValue(undefined);
    const onSessionExpired = vi.fn().mockResolvedValue(undefined);
    const refreshTokens = vi.fn();

    await expect(
      executeWithAuthRefresh(
        {
          createClient: () => ({ refreshTokens }) as unknown as ParisevaApiClient,
          tokens: { accessToken: 'access', refreshToken: 'refresh' },
          onTokensRefreshed,
          onSessionExpired,
        },
        async () => {
          throw new ApiClientError(500, { code: 'SERVER_ERROR', message: 'Boom' });
        },
      ),
    ).rejects.toThrow('Boom');

    expect(refreshTokens).not.toHaveBeenCalled();
    expect(onTokensRefreshed).not.toHaveBeenCalled();
    expect(onSessionExpired).not.toHaveBeenCalled();
  });
});
