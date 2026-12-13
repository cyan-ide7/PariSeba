import {
  ApiClientError,
  LanguageCode,
  ProviderDocument,
  ProviderJobSummary,
  ProviderOnboardingStatus,
  ServiceArea,
} from '@pariseva/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

const expoLocationMocks = vi.hoisted(() => ({
  requestForegroundPermissionsAsync: vi.fn(),
  getCurrentPositionAsync: vi.fn(),
}));

vi.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: expoLocationMocks.requestForegroundPermissionsAsync,
  getCurrentPositionAsync: expoLocationMocks.getCurrentPositionAsync,
}));

import { getPartnerApiUrl } from './config';
import { syncPushDeviceToken } from './push';
import {
  buildJobStatusUpdateBody,
  buildMapsUrl,
  buildTelUrl,
  doesStatusRequireOtp,
  executeWithTokenRefresh,
  extractCoordinatesFromSnapshot,
  extractCustomerPhoneFromSnapshot,
  extractErrorMessage,
  filterActiveAreas,
  formatAddressSnapshot,
  formatAreaDisplay,
  formatJobDistanceLabel,
  formatJobLocality,
  formatJobPayoutBreakdown,
  formatPaise,
  getHeaderStatusBadgeMode,
  getJobStatusLabelKey,
  getKycUploadProgress,
  getMissingKycDocTypes,
  getNextJobExecutionStatus,
  getOnboardingStatusKey,
  getProfileFieldFromErrorKey,
  hasActiveAcceptedJob,
  isActiveJobInProgressError,
  shouldShowProfileKycBadge,
  shouldShowVerificationTracker,
  TOAST_AUTO_DISMISS_MS,
  validateAndBuildProfileUpdate,
  validateBankAccountInput,
  validateJobExecutionOtp,
  validateOnboardingStep1,
  validateOnboardingStep2,
  validateOtpInput,
  validatePhoneInput,
  validatePincodeInput,
} from './helpers';
import { formatTemplate, getTranslations, LANGUAGE_OPTIONS, TRANSLATIONS } from './i18n';
import { getDeviceCoordinates } from './location';
import {
  clearOfflineQueue,
  enqueueJobStatusAction,
  flushOfflineQueue,
  generateClientEventId,
  isLikelyOfflineError,
  loadOfflineQueue,
  OfflineQueueStorage,
  removeOfflineQueueItem,
} from './offlineQueue';

function createMemoryQueueStorage(initialRaw: string | null = null): OfflineQueueStorage {
  let raw = initialRaw;
  return {
    async readQueueRaw() {
      return raw;
    },
    async writeQueueRaw(nextRaw: string) {
      raw = nextRaw;
    },
  };
}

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
  it('exposes English, Hindi, and Bengali language options with inline short labels', () => {
    expect(LANGUAGE_OPTIONS.map((opt) => opt.code)).toEqual(['en', 'hi', 'bn']);
    expect(LANGUAGE_OPTIONS.map((opt) => opt.shortLabel)).toEqual(['EN', 'हि', 'বাং']);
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
    expect(getTranslations('en').onboardingStatusDraft).toBe('Draft — Onboarding incomplete');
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

  it('validates 6-digit Indian pincodes', () => {
    expect(validatePincodeInput(' 700001 ')).toEqual({ ok: true, value: '700001' });
    expect(validatePincodeInput('70001')).toEqual({
      ok: false,
      errorKey: 'kycInvalidPincodeError',
    });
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
    expect(en[getOnboardingStatusKey('draft')]).toBe('Draft — Onboarding incomplete');
  });

  it('validates bank account inputs and checks missing KYC document types', () => {
    expect(
      validateBankAccountInput({
        accountHolder: 'Raju Das',
        accountNumber: '1234567890',
        ifsc: 'sbin0001234',
        upiId: 'raju@upi',
      }),
    ).toEqual({
      ok: true,
      value: {
        accountHolder: 'Raju Das',
        accountNumber: '1234567890',
        ifsc: 'SBIN0001234',
        upiId: 'raju@upi',
      },
    });

    expect(
      validateBankAccountInput({
        accountHolder: 'Raju Das',
        accountNumber: '123',
        ifsc: 'BAD',
        upiId: '',
      }),
    ).toEqual({ ok: false, errorKey: 'kycInvalidBankError' });

    const partialDocs: ProviderDocument[] = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        providerId: '22222222-2222-4222-8222-222222222222',
        docType: 'aadhaar',
        fileId: '33333333-3333-4333-8333-333333333333',
        maskedNumber: 'XXXX1234',
        status: 'pending',
        rejectionReason: null,
        reviewedAt: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    expect(getMissingKycDocTypes(partialDocs)).toEqual(['pan', 'address_proof', 'bank_proof']);
  });

  it('formats paise into Rupee currency strings', () => {
    expect(formatPaise(0)).toBe('₹0.00');
    expect(formatPaise(50000)).toBe('₹500.00');
    expect(formatPaise(12550)).toBe('₹125.50');
    expect(formatPaise(-2505)).toBe('-₹25.05');
  });

  it('resolves valid job status transitions and OTP requirements', () => {
    expect(getNextJobExecutionStatus('assigned')).toBe('on_the_way');
    expect(getNextJobExecutionStatus('on_the_way')).toBe('arrived');
    expect(getNextJobExecutionStatus('arrived')).toBe('in_progress');
    expect(getNextJobExecutionStatus('in_progress')).toBe('completed');
    expect(getNextJobExecutionStatus('completed')).toBeNull();
    expect(getNextJobExecutionStatus('cancelled')).toBeNull();

    expect(doesStatusRequireOtp('on_the_way')).toBe(false);
    expect(doesStatusRequireOtp('arrived')).toBe(false);
    expect(doesStatusRequireOtp('in_progress')).toBe(true);
    expect(doesStatusRequireOtp('completed')).toBe(true);

    expect(validateJobExecutionOtp('1234')).toEqual({ ok: true, value: '1234' });
    expect(validateJobExecutionOtp('123456')).toEqual({ ok: true, value: '123456' });
    expect(validateJobExecutionOtp('12')).toEqual({ ok: false, errorKey: 'invalidJobOtpError' });

    expect(getTranslations('en')[getJobStatusLabelKey('on_the_way')]).toBe('On the Way');
  });

  it('builds JobStatusUpdateBody payloads with OTP enforcement', () => {
    const onTheWay = buildJobStatusUpdateBody({
      nextStatus: 'on_the_way',
      clientEventId: '11111111-1111-4111-8111-111111111111',
    });
    expect(onTheWay).toEqual({
      ok: true,
      value: {
        status: 'on_the_way',
        clientEventId: '11111111-1111-4111-8111-111111111111',
      },
    });

    expect(buildJobStatusUpdateBody({ nextStatus: 'in_progress', otp: '' })).toEqual({
      ok: false,
      errorKey: 'jobOtpRequiredError',
    });

    expect(buildJobStatusUpdateBody({ nextStatus: 'completed', otp: 'ab' })).toEqual({
      ok: false,
      errorKey: 'invalidJobOtpError',
    });

    const completed = buildJobStatusUpdateBody({
      nextStatus: 'completed',
      otp: '9876',
      checklistResponses: { tools: true },
      beforePhotoFileIds: ['22222222-2222-4222-8222-222222222222'],
      afterPhotoFileIds: ['33333333-3333-4333-8333-333333333333'],
    });
    expect(completed).toEqual({
      ok: true,
      value: {
        status: 'completed',
        otp: '9876',
        checklistResponses: { tools: true },
        beforePhotoFileIds: ['22222222-2222-4222-8222-222222222222'],
        afterPhotoFileIds: ['33333333-3333-4333-8333-333333333333'],
      },
    });
  });

  it('builds tel/maps URLs and extracts snapshot metadata', () => {
    expect(buildTelUrl('+91 98765-43210')).toBe('tel:+919876543210');
    expect(buildMapsUrl(22.57, 88.36, 'Kolkata')).toBe(
      'https://www.google.com/maps/search/?api=1&query=22.57,88.36',
    );
    expect(buildMapsUrl(null, null, 'Salt Lake')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Salt%20Lake',
    );

    const snapshot = {
      houseNo: '12B',
      street: 'Park Street',
      pincode: '700016',
      contactPhone: '+919876543210',
      lat: 22.55,
      lng: 88.35,
    };
    expect(extractCustomerPhoneFromSnapshot(snapshot)).toBe('+919876543210');
    expect(extractCoordinatesFromSnapshot(snapshot)).toEqual({ lat: 22.55, lng: 88.35 });
    expect(formatAddressSnapshot(snapshot)).toBe('12B, Park Street, 700016');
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

  it('resolves profile field errors, toast duration, header badge mode, and profile KYC badge', () => {
    expect(TOAST_AUTO_DISMISS_MS).toBe(3500);
    expect(getProfileFieldFromErrorKey('invalidNameError')).toBe('fullName');
    expect(getProfileFieldFromErrorKey('invalidEmailError')).toBe('email');

    expect(getHeaderStatusBadgeMode('draft', false)).toBe('kyc');
    expect(getHeaderStatusBadgeMode('submitted', true)).toBe('kyc');
    expect(getHeaderStatusBadgeMode('active', true)).toBe('online');
    expect(getHeaderStatusBadgeMode('active', false)).toBe('offline');

    expect(shouldShowProfileKycBadge('draft')).toBe(true);
    expect(shouldShowProfileKycBadge('rejected')).toBe(true);
    expect(shouldShowProfileKycBadge('active')).toBe(false);
  });

  it('detects active accepted jobs that lock partner online status', () => {
    const makeJob = (status: string): ProviderJobSummary => ({
      bookingId: '11111111-1111-4111-8111-111111111111',
      bookingCode: 'PSV-1001',
      status,
      categoryName: 'AC Repair',
      areaName: 'Salt Lake',
      slotDate: '2026-12-15',
      slotStart: '10:00',
      slotEnd: '12:00',
      addressText: '12B Sector V, Kolkata',
      providerEarningPaise: 45000,
      totalPaise: 55000,
    });

    expect(hasActiveAcceptedJob([])).toBe(false);
    expect(hasActiveAcceptedJob([makeJob('completed'), makeJob('cancelled')])).toBe(false);
    expect(hasActiveAcceptedJob([makeJob('requested'), makeJob('confirmed')])).toBe(false);
    expect(hasActiveAcceptedJob([makeJob('assigned')])).toBe(true);
    expect(hasActiveAcceptedJob([makeJob('on_the_way')])).toBe(true);
    expect(hasActiveAcceptedJob([makeJob('arrived')])).toBe(true);
    expect(hasActiveAcceptedJob([makeJob('completed'), makeJob('in_progress')])).toBe(true);
  });

  it('identifies 409 ACTIVE_JOB_IN_PROGRESS errors cleanly', () => {
    expect(
      isActiveJobInProgressError(
        new ApiClientError(409, {
          code: 'ACTIVE_JOB_IN_PROGRESS',
          message: 'Complete active job first',
        }),
      ),
    ).toBe(true);
    expect(
      isActiveJobInProgressError(
        new ApiClientError(409, { code: 'CONFLICT', message: 'Other conflict' }),
      ),
    ).toBe(false);
    expect(
      isActiveJobInProgressError(
        new ApiClientError(400, { code: 'ACTIVE_JOB_IN_PROGRESS', message: 'Wrong status' }),
      ),
    ).toBe(false);
    expect(isActiveJobInProgressError(new Error('Network error'))).toBe(false);
  });

  it('formats deterministic distance, locality, and payout breakdown for job offer cards', () => {
    const en = getTranslations('en');
    const hi = getTranslations('hi');

    expect(formatJobDistanceLabel(3.42, en)).toBe('3.4 km away');
    expect(formatJobDistanceLabel(0, en)).toBe('0.0 km away');
    expect(formatJobDistanceLabel(null, en)).toBe('Distance pending');
    expect(formatJobDistanceLabel(undefined, en)).toBe('Distance pending');
    expect(formatJobDistanceLabel(-1, en)).toBe('Distance pending');
    expect(formatJobDistanceLabel(3.4, hi)).toBe('3.4 किमी दूर');

    expect(
      formatJobLocality({
        localityLabel: 'Sector V · Near Webel More',
        addressText: 'Flat 4B, Block EP, Sector V',
        areaName: 'Salt Lake',
      }),
    ).toBe('Sector V · Near Webel More (Salt Lake)');

    expect(
      formatJobLocality({
        localityLabel: 'Salt Lake Sector V · Near Webel More',
        addressText: 'Flat 4B, Block EP',
        areaName: 'Salt Lake',
      }),
    ).toBe('Salt Lake Sector V · Near Webel More');

    expect(
      formatJobLocality({
        localityLabel: undefined,
        addressText: '12B Park Street',
        areaName: 'Kolkata Central',
      }),
    ).toBe('12B Park Street (Kolkata Central)');

    expect(
      formatJobPayoutBreakdown({
        totalPaise: 59900,
        commissionPaise: 9900,
        providerEarningPaise: 50000,
      }),
    ).toEqual({
      customerTotalFormatted: '₹599.00',
      platformFeeFormatted: '-₹99.00',
      netPayoutFormatted: '₹500.00',
    });

    expect(
      formatJobPayoutBreakdown({
        totalPaise: 40000,
        commissionPaise: undefined,
        providerEarningPaise: 40000,
      }),
    ).toEqual({
      customerTotalFormatted: '₹400.00',
      platformFeeFormatted: '-₹0.00',
      netPayoutFormatted: '₹400.00',
    });
  });
});

describe('Partner App offline queue', () => {
  const bookingId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  it('generates valid UUID v4 clientEventIds and detects offline errors', () => {
    const id = generateClientEventId();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

    expect(isLikelyOfflineError(new Error('Network request failed'))).toBe(true);
    expect(
      isLikelyOfflineError(new ApiClientError(503, { code: 'UNAVAILABLE', message: 'Down' })),
    ).toBe(true);
    expect(
      isLikelyOfflineError(
        new ApiClientError(400, { code: 'BAD_REQUEST', message: 'Invalid OTP' }),
      ),
    ).toBe(false);
  });

  it('handles empty or corrupt storage payloads safely', async () => {
    expect(await loadOfflineQueue(createMemoryQueueStorage(null))).toEqual([]);
    expect(await loadOfflineQueue(createMemoryQueueStorage('{not-json'))).toEqual([]);
    expect(await loadOfflineQueue(createMemoryQueueStorage('[{"bad":true}]'))).toEqual([]);
  });

  it('enqueues JobStatusUpdateBody items with clientEventId and deduplicates', async () => {
    const storage = createMemoryQueueStorage();
    const fixedId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

    const first = await enqueueJobStatusAction(storage, bookingId, {
      status: 'on_the_way',
      clientEventId: fixedId,
    });
    expect(first.queue).toHaveLength(1);
    expect(first.item.id).toBe(fixedId);
    expect(first.item.body.clientEventId).toBe(fixedId);

    const dup = await enqueueJobStatusAction(storage, bookingId, {
      status: 'on_the_way',
      clientEventId: fixedId,
    });
    expect(dup.queue).toHaveLength(1);

    const second = await enqueueJobStatusAction(storage, bookingId, { status: 'arrived' });
    expect(second.queue).toHaveLength(2);
    expect(second.item.body.clientEventId).toBeTruthy();

    const loaded = await loadOfflineQueue(storage);
    expect(loaded.map((item) => item.body.status)).toEqual(['on_the_way', 'arrived']);
  });

  it('flushes queued actions in FIFO order and clears storage on full success', async () => {
    const storage = createMemoryQueueStorage();
    await enqueueJobStatusAction(storage, bookingId, { status: 'on_the_way' });
    await enqueueJobStatusAction(storage, bookingId, { status: 'arrived' });
    await enqueueJobStatusAction(storage, bookingId, { status: 'in_progress', otp: '1234' });

    const sentStatuses: string[] = [];
    const sender = vi.fn(async (_bId: string, body: { status: string; clientEventId?: string }) => {
      expect(body.clientEventId).toBeTruthy();
      sentStatuses.push(body.status);
    });

    const result = await flushOfflineQueue(storage, sender);
    expect(result).toEqual({
      flushedCount: 3,
      remainingCount: 0,
      failedItem: null,
      error: null,
    });
    expect(sentStatuses).toEqual(['on_the_way', 'arrived', 'in_progress']);
    expect(await loadOfflineQueue(storage)).toEqual([]);
  });

  it('stops on error, preserves remaining items in order, and retries cleanly', async () => {
    const storage = createMemoryQueueStorage();
    await enqueueJobStatusAction(storage, bookingId, { status: 'on_the_way' });
    await enqueueJobStatusAction(storage, bookingId, { status: 'arrived' });
    await enqueueJobStatusAction(storage, bookingId, { status: 'in_progress', otp: '4321' });

    const sender = vi
      .fn()
      .mockResolvedValueOnce({ ok: true })
      .mockRejectedValueOnce(new Error('Offline timeout'));

    const firstFlush = await flushOfflineQueue(storage, sender);
    expect(firstFlush.flushedCount).toBe(1);
    expect(firstFlush.remainingCount).toBe(2);
    expect(firstFlush.failedItem?.body.status).toBe('arrived');
    expect(firstFlush.failedItem?.attempts).toBe(1);
    expect(firstFlush.failedItem?.lastError).toBe('Offline timeout');

    const remaining = await loadOfflineQueue(storage);
    expect(remaining.map((item) => item.body.status)).toEqual(['arrived', 'in_progress']);

    const retrySender = vi.fn().mockResolvedValue({ ok: true });
    const secondFlush = await flushOfflineQueue(storage, retrySender);
    expect(secondFlush.flushedCount).toBe(2);
    expect(secondFlush.remainingCount).toBe(0);
    expect(retrySender).toHaveBeenCalledTimes(2);
    expect(await loadOfflineQueue(storage)).toEqual([]);
  });

  it('supports removing individual items and clearing the queue', async () => {
    const storage = createMemoryQueueStorage();
    const { item: item1 } = await enqueueJobStatusAction(storage, bookingId, {
      status: 'on_the_way',
    });
    await enqueueJobStatusAction(storage, bookingId, { status: 'arrived' });

    const afterRemove = await removeOfflineQueueItem(storage, item1.id);
    expect(afterRemove).toHaveLength(1);
    expect(afterRemove[0].body.status).toBe('arrived');

    await clearOfflineQueue(storage);
    expect(await loadOfflineQueue(storage)).toEqual([]);
  });
});

describe('Partner onboarding wizard & area helpers', () => {
  const sampleAreas: ServiceArea[] = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Kolkata Central',
      areaType: 'city',
      isActive: true,
      pincodes: ['700001', '700016'],
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Barasat',
      areaType: 'town',
      isActive: true,
      pincodes: ['700124'],
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: '33333333-3333-4333-8333-333333333333',
      name: 'Inactive Zone',
      areaType: 'village',
      isActive: false,
      pincodes: ['700999'],
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  it('validates onboarding Step 1 (full name and skill categories)', () => {
    expect(validateOnboardingStep1('   ', ['cat-1'])).toEqual({
      ok: false,
      errorKey: 'invalidNameError',
    });
    expect(validateOnboardingStep1('Ravi Kumar', [])).toEqual({
      ok: false,
      errorKey: 'kycSelectCategoryError',
    });
    expect(validateOnboardingStep1('  Ravi Kumar  ', ['cat-1', 'cat-2'])).toEqual({
      ok: true,
      value: { fullName: 'Ravi Kumar', categoryIds: ['cat-1', 'cat-2'] },
    });
  });

  it('validates onboarding Step 2 (at least one work area)', () => {
    expect(validateOnboardingStep2([])).toEqual({
      ok: false,
      errorKey: 'kycSelectAreaError',
    });
    expect(validateOnboardingStep2([sampleAreas[0].id])).toEqual({
      ok: true,
      value: [sampleAreas[0].id],
    });
  });

  it('filters active areas by name, type, or pincode and formats human-readable labels', () => {
    expect(filterActiveAreas(sampleAreas, '').map((a) => a.name)).toEqual([
      'Kolkata Central',
      'Barasat',
    ]);
    expect(filterActiveAreas(sampleAreas, '700124').map((a) => a.name)).toEqual(['Barasat']);
    expect(filterActiveAreas(sampleAreas, 'kolkata').map((a) => a.name)).toEqual([
      'Kolkata Central',
    ]);
    expect(filterActiveAreas(sampleAreas, '700999')).toEqual([]);

    const formatted = formatAreaDisplay(sampleAreas[0]);
    expect(formatted).toEqual({
      title: 'Kolkata Central',
      typeLabel: 'City',
      pincodesText: '700001, 700016',
    });
    expect(formatted.title).not.toContain('11111111');
  });

  it('computes KYC upload progress and verification tracker visibility', () => {
    const docs: ProviderDocument[] = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        providerId: '22222222-2222-4222-8222-222222222222',
        docType: 'aadhaar',
        fileId: '33333333-3333-4333-8333-333333333333',
        maskedNumber: 'XXXX1234',
        status: 'approved',
        rejectionReason: null,
        reviewedAt: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: '44444444-4444-4444-8444-444444444444',
        providerId: '22222222-2222-4222-8222-222222222222',
        docType: 'pan',
        fileId: '55555555-5555-4555-8555-555555555555',
        maskedNumber: 'ABCDE1234F',
        status: 'rejected',
        rejectionReason: 'Photo blurry',
        reviewedAt: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    expect(getKycUploadProgress(docs)).toEqual({
      uploadedCount: 2,
      totalCount: 4,
      allUploaded: false,
      hasRejected: true,
    });

    expect(shouldShowVerificationTracker('submitted')).toBe(true);
    expect(shouldShowVerificationTracker('under_review')).toBe(true);
    expect(shouldShowVerificationTracker('approved')).toBe(true);
    expect(shouldShowVerificationTracker('rejected')).toBe(true);
    expect(shouldShowVerificationTracker('draft')).toBe(false);
    expect(shouldShowVerificationTracker('active')).toBe(false);
  });
});

describe('Partner GPS location helper', () => {
  const originalNavigator = globalThis.navigator;

  afterEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
  });

  it('uses expo-location when foreground permission is granted', async () => {
    expoLocationMocks.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
    expoLocationMocks.getCurrentPositionAsync.mockResolvedValue({
      coords: { latitude: 22.61, longitude: 88.41 },
    });

    const coords = await getDeviceCoordinates(22.5, 88.3);
    expect(coords).toEqual({ lat: 22.61, lng: 88.41 });
  });

  it('falls back to navigator.geolocation when expo-location permission is denied', async () => {
    expoLocationMocks.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        geolocation: {
          getCurrentPosition: (
            success: (pos: { coords: { latitude: number; longitude: number } }) => void,
          ) => {
            success({ coords: { latitude: 22.58, longitude: 88.38 } });
          },
        },
      },
      configurable: true,
    });

    const coords = await getDeviceCoordinates(22.5, 88.3);
    expect(coords).toEqual({ lat: 22.58, lng: 88.38 });
  });

  it('falls back to snapshot or default coordinates when GPS is unavailable', async () => {
    expoLocationMocks.requestForegroundPermissionsAsync.mockRejectedValue(new Error('No GPS'));
    Object.defineProperty(globalThis, 'navigator', {
      value: undefined,
      configurable: true,
    });

    expect(await getDeviceCoordinates(22.54, 88.34)).toEqual({ lat: 22.54, lng: 88.34 });
    expect(await getDeviceCoordinates()).toEqual({ lat: 22.5726, lng: 88.3639 });
  });
});

describe('Partner Push Notification Token Registration', () => {
  it('registers Expo push token on Android and handles denied permission cleanly', async () => {
    const registerDeviceToken = vi.fn().mockResolvedValue({ success: true });
    const deniedNotifications = {
      AndroidImportance: { MAX: 5 },
      setNotificationHandler: vi.fn(),
      setNotificationChannelAsync: vi.fn().mockResolvedValue(null),
      getPermissionsAsync: vi.fn().mockResolvedValue({ status: 'denied' }),
      requestPermissionsAsync: vi.fn().mockResolvedValue({ status: 'denied' }),
      getExpoPushTokenAsync: vi.fn(),
    };

    const deniedToken = await syncPushDeviceToken(
      { registerDeviceToken },
      { platformOs: 'android', notificationsModule: deniedNotifications as never },
    );
    expect(deniedToken).toBeNull();
    expect(registerDeviceToken).not.toHaveBeenCalled();

    const grantedNotifications = {
      ...deniedNotifications,
      getPermissionsAsync: vi.fn().mockResolvedValue({ status: 'granted' }),
      getExpoPushTokenAsync: vi.fn().mockResolvedValue({ data: 'ExponentPushToken[part-456]' }),
    };

    const grantedToken = await syncPushDeviceToken(
      { registerDeviceToken },
      {
        platformOs: 'android',
        projectId: 'proj-2',
        notificationsModule: grantedNotifications as never,
      },
    );
    expect(grantedToken).toBe('ExponentPushToken[part-456]');
    expect(registerDeviceToken).toHaveBeenCalledWith({
      platform: 'android',
      fcmToken: 'ExponentPushToken[part-456]',
    });
  });
});
