import { ApiClientError, LanguageCode, ProviderOnboardingStatus } from '@pariseva/shared';
import { describe, expect, it, vi } from 'vitest';
import { getPartnerApiUrl } from './config';
import {
  executeWithTokenRefresh,
  extractErrorMessage,
  getOnboardingStatusKey,
  validateAndBuildProfileUpdate,
  validateOtpInput,
  validatePhoneInput,
} from './helpers';
import { formatTemplate, getTranslations, LANGUAGE_OPTIONS, TRANSLATIONS } from './i18n';

describe('Partner App config', () => {
  it('defaults to localhost:4000', () => {
    expect(getPartnerApiUrl({})).toBe('http://localhost:4000');
  });

  it('uses EXPO_PUBLIC_API_URL when configured', () => {
    expect(getPartnerApiUrl({ EXPO_PUBLIC_API_URL: 'http://10.0.2.2:4000' })).toBe(
      'http://10.0.2.2:4000',
    );
  });
});

describe('Partner App i18n', () => {
  it('exposes English, Hindi, and Bengali language options', () => {
    expect(LANGUAGE_OPTIONS.map((opt) => opt.code)).toEqual(['en', 'hi', 'bn']);
  });

  it('provides non-empty translations for all keys in en, hi, and bn', () => {
    const languages: LanguageCode[] = ['en', 'hi', 'bn'];
    const baseKeys = Object.keys(TRANSLATIONS.en).sort();

    for (const lang of languages) {
      const dict = getTranslations(lang);
      expect(Object.keys(dict).sort()).toEqual(baseKeys);
      for (const key of baseKeys) {
        const value = dict[key as keyof typeof dict];
        expect(typeof value).toBe('string');
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('uses the expected draft onboarding badge text in English', () => {
    expect(getTranslations('en').onboardingStatusDraft).toBe('Draft — KYC opens in Step 3');
  });

  it('formats template placeholders cleanly', () => {
    expect(formatTemplate('Resend OTP in {{seconds}}s', { seconds: 25 })).toBe('Resend OTP in 25s');
    expect(formatTemplate('Sent to {{phone}}', { phone: '+919876543210' })).toBe(
      'Sent to +919876543210',
    );
  });
});

describe('Partner App helpers', () => {
  it('validates and normalizes Indian mobile numbers', () => {
    expect(validatePhoneInput('9876543210')).toEqual({ ok: true, value: '+919876543210' });
    expect(validatePhoneInput(' +91 98765-43210 ')).toEqual({
      ok: true,
      value: '+919876543210',
    });
    expect(validatePhoneInput('1234567890')).toEqual({ ok: false, errorKey: 'invalidPhoneError' });
    expect(validatePhoneInput('98765')).toEqual({ ok: false, errorKey: 'invalidPhoneError' });
  });

  it('validates 6-digit OTP inputs', () => {
    expect(validateOtpInput(' 123456 ')).toEqual({ ok: true, value: '123456' });
    expect(validateOtpInput('12345')).toEqual({ ok: false, errorKey: 'invalidOtpError' });
    expect(validateOtpInput('12ab56')).toEqual({ ok: false, errorKey: 'invalidOtpError' });
  });

  it('validates and builds profile update payloads', () => {
    expect(validateAndBuildProfileUpdate('  Asha Devi  ', '')).toEqual({
      ok: true,
      value: { fullName: 'Asha Devi', email: null },
    });
    expect(validateAndBuildProfileUpdate('Raju', 'raju@example.com')).toEqual({
      ok: true,
      value: { fullName: 'Raju', email: 'raju@example.com' },
    });
    expect(validateAndBuildProfileUpdate('   ', 'raju@example.com')).toEqual({
      ok: false,
      errorKey: 'invalidNameError',
    });
    expect(validateAndBuildProfileUpdate('Raju', 'not-an-email')).toEqual({
      ok: false,
      errorKey: 'invalidEmailError',
    });
  });

  it('maps every onboarding status to a valid translation key', () => {
    const statuses: ProviderOnboardingStatus[] = [
      'draft',
      'submitted',
      'under_review',
      'approved',
      'rejected',
      'active',
      'suspended',
    ];
    const en = getTranslations('en');

    for (const status of statuses) {
      const key = getOnboardingStatusKey(status);
      expect(en[key]).toBeTruthy();
    }
    expect(en[getOnboardingStatusKey('draft')]).toBe('Draft — KYC opens in Step 3');
  });

  it('executes authenticated operations without refreshing when access token is valid', async () => {
    const refreshTokens = vi.fn();
    const onTokensRefreshed = vi.fn();
    const onRefreshFailed = vi.fn();
    const operation = vi.fn().mockResolvedValue({ ok: true });

    const result = await executeWithTokenRefresh({
      tokens: { accessToken: 'access-1', refreshToken: 'refresh-1' },
      refreshTokens,
      onTokensRefreshed,
      onRefreshFailed,
      operation,
    });

    expect(result).toEqual({ ok: true });
    expect(operation).toHaveBeenCalledWith('access-1');
    expect(refreshTokens).not.toHaveBeenCalled();
    expect(onTokensRefreshed).not.toHaveBeenCalled();
    expect(onRefreshFailed).not.toHaveBeenCalled();
  });

  it('refreshes tokens and retries once when operation throws 401', async () => {
    const refreshTokens = vi
      .fn()
      .mockResolvedValue({ accessToken: 'access-2', refreshToken: 'refresh-2' });
    const onTokensRefreshed = vi.fn();
    const onRefreshFailed = vi.fn();
    const operation = vi
      .fn()
      .mockRejectedValueOnce(
        new ApiClientError(401, { code: 'UNAUTHORIZED', message: 'Token expired' }),
      )
      .mockResolvedValueOnce({ userId: 'u-1' });

    const result = await executeWithTokenRefresh({
      tokens: { accessToken: 'access-1', refreshToken: 'refresh-1' },
      refreshTokens,
      onTokensRefreshed,
      onRefreshFailed,
      operation,
    });

    expect(result).toEqual({ userId: 'u-1' });
    expect(refreshTokens).toHaveBeenCalledWith('refresh-1');
    expect(onTokensRefreshed).toHaveBeenCalledWith({
      accessToken: 'access-2',
      refreshToken: 'refresh-2',
    });
    expect(operation).toHaveBeenNthCalledWith(1, 'access-1');
    expect(operation).toHaveBeenNthCalledWith(2, 'access-2');
    expect(onRefreshFailed).not.toHaveBeenCalled();
  });

  it('calls onRefreshFailed and rethrows when token refresh fails', async () => {
    const refreshError = new ApiClientError(401, {
      code: 'INVALID_REFRESH_TOKEN',
      message: 'Refresh expired',
    });
    const refreshTokens = vi.fn().mockRejectedValue(refreshError);
    const onTokensRefreshed = vi.fn();
    const onRefreshFailed = vi.fn();
    const operation = vi
      .fn()
      .mockRejectedValue(
        new ApiClientError(401, { code: 'UNAUTHORIZED', message: 'Token expired' }),
      );

    await expect(
      executeWithTokenRefresh({
        tokens: { accessToken: 'access-1', refreshToken: 'refresh-1' },
        refreshTokens,
        onTokensRefreshed,
        onRefreshFailed,
        operation,
      }),
    ).rejects.toThrow('Refresh expired');

    expect(onTokensRefreshed).not.toHaveBeenCalled();
    expect(onRefreshFailed).toHaveBeenCalledTimes(1);
  });

  it('does not attempt refresh on non-401 errors', async () => {
    const refreshTokens = vi.fn();
    const onTokensRefreshed = vi.fn();
    const onRefreshFailed = vi.fn();
    const operation = vi
      .fn()
      .mockRejectedValue(new ApiClientError(429, { code: 'OTP_RATE_LIMITED', message: 'Slow' }));

    await expect(
      executeWithTokenRefresh({
        tokens: { accessToken: 'access-1', refreshToken: 'refresh-1' },
        refreshTokens,
        onTokensRefreshed,
        onRefreshFailed,
        operation,
      }),
    ).rejects.toThrow('Slow');

    expect(refreshTokens).not.toHaveBeenCalled();
    expect(onRefreshFailed).not.toHaveBeenCalled();
  });

  it('extracts error messages from ApiClientError, Error, and unknown errors', () => {
    expect(
      extractErrorMessage(
        new ApiClientError(400, { code: 'VALIDATION_ERROR', message: 'Bad phone' }),
        'Fallback',
      ),
    ).toBe('Bad phone');
    expect(extractErrorMessage(new Error('Network down'), 'Fallback')).toBe('Network down');
    expect(extractErrorMessage('weird', 'Fallback')).toBe('Fallback');
  });
});
