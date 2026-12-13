import {
  ApiClientError,
  AuthTokensResponse,
  JobExecutionStatus,
  JobStatusUpdateBody,
  JobStatusUpdateBodySchema,
  OtpCodeSchema,
  PhoneSchema,
  PincodeSchema,
  ProviderBankAccountInput,
  ProviderBankAccountInputSchema,
  ProviderDocType,
  ProviderDocument,
  ProviderJobSummary,
  ProviderOnboardingStatus,
  ServiceArea,
  UpdateMeBody,
  UpdateMeBodySchema,
} from '@pariseva/shared';
import { formatTemplate, PartnerTranslations, TranslationKey } from './i18n';

export type ValidationResult<T, E extends TranslationKey> =
  { ok: true; value: T } | { ok: false; errorKey: E };

export function validatePhoneInput(
  rawPhone: string,
): ValidationResult<string, 'invalidPhoneError'> {
  const parsed = PhoneSchema.safeParse(rawPhone);
  if (!parsed.success) {
    return { ok: false, errorKey: 'invalidPhoneError' };
  }
  return { ok: true, value: parsed.data };
}

export function validateOtpInput(rawOtp: string): ValidationResult<string, 'invalidOtpError'> {
  const parsed = OtpCodeSchema.safeParse(rawOtp);
  if (!parsed.success) {
    return { ok: false, errorKey: 'invalidOtpError' };
  }
  return { ok: true, value: parsed.data };
}

export function validatePincodeInput(
  rawPincode: string,
): ValidationResult<string, 'kycInvalidPincodeError'> {
  const parsed = PincodeSchema.safeParse(rawPincode);
  if (!parsed.success) {
    return { ok: false, errorKey: 'kycInvalidPincodeError' };
  }
  return { ok: true, value: parsed.data };
}

export function validateAndBuildProfileUpdate(
  fullName: string,
  email: string,
): ValidationResult<UpdateMeBody, 'invalidNameError' | 'invalidEmailError'> {
  const trimmedName = fullName.trim();
  const nameParsed = UpdateMeBodySchema.pick({ fullName: true }).safeParse({
    fullName: trimmedName,
  });
  if (!nameParsed.success || !trimmedName) {
    return { ok: false, errorKey: 'invalidNameError' };
  }

  const trimmedEmail = email.trim();
  const normalizedEmail = trimmedEmail.length === 0 ? null : trimmedEmail;
  const emailParsed = UpdateMeBodySchema.pick({ email: true }).safeParse({
    email: normalizedEmail,
  });
  if (!emailParsed.success) {
    return { ok: false, errorKey: 'invalidEmailError' };
  }

  return {
    ok: true,
    value: {
      fullName: trimmedName,
      email: normalizedEmail,
    },
  };
}

const ONBOARDING_STATUS_KEYS: Record<ProviderOnboardingStatus, TranslationKey> = {
  draft: 'onboardingStatusDraft',
  submitted: 'onboardingStatusSubmitted',
  under_review: 'onboardingStatusUnderReview',
  approved: 'onboardingStatusApproved',
  rejected: 'onboardingStatusRejected',
  active: 'onboardingStatusActive',
  suspended: 'onboardingStatusSuspended',
};

export function getOnboardingStatusKey(status: ProviderOnboardingStatus): TranslationKey {
  return ONBOARDING_STATUS_KEYS[status];
}

export const REQUIRED_KYC_DOC_TYPES: readonly ProviderDocType[] = [
  'aadhaar',
  'pan',
  'address_proof',
  'bank_proof',
] as const;

export function getMissingKycDocTypes(documents: ProviderDocument[]): ProviderDocType[] {
  const presentTypes = new Set(documents.map((doc) => doc.docType));
  return REQUIRED_KYC_DOC_TYPES.filter((docType) => !presentTypes.has(docType));
}

export type OnboardingWizardStep = 1 | 2 | 3 | 4;

export function validateOnboardingStep1(
  fullName: string,
  selectedCategoryIds: string[],
): ValidationResult<
  { fullName: string; categoryIds: string[] },
  'invalidNameError' | 'kycSelectCategoryError'
> {
  const trimmedName = fullName.trim();
  const nameParsed = UpdateMeBodySchema.pick({ fullName: true }).safeParse({
    fullName: trimmedName,
  });
  if (!nameParsed.success || !trimmedName) {
    return { ok: false, errorKey: 'invalidNameError' };
  }
  if (selectedCategoryIds.length === 0) {
    return { ok: false, errorKey: 'kycSelectCategoryError' };
  }
  return {
    ok: true,
    value: {
      fullName: trimmedName,
      categoryIds: selectedCategoryIds,
    },
  };
}

export function validateOnboardingStep2(
  selectedAreaIds: string[],
): ValidationResult<string[], 'kycSelectAreaError'> {
  if (selectedAreaIds.length === 0) {
    return { ok: false, errorKey: 'kycSelectAreaError' };
  }
  return { ok: true, value: selectedAreaIds };
}

export function filterActiveAreas(areas: ServiceArea[], query: string): ServiceArea[] {
  const active = areas.filter((area) => area.isActive);
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return active;
  }
  return active.filter((area) => {
    if (area.name.toLowerCase().includes(needle)) {
      return true;
    }
    if (area.areaType.toLowerCase().includes(needle)) {
      return true;
    }
    return (area.pincodes ?? []).some((pin) => pin.toLowerCase().includes(needle));
  });
}

const AREA_TYPE_LABELS: Record<ServiceArea['areaType'], string> = {
  city: 'City',
  town: 'Town',
  village: 'Village',
};

export function formatAreaDisplay(area: ServiceArea): {
  title: string;
  typeLabel: string;
  pincodesText: string;
} {
  return {
    title: area.name,
    typeLabel: AREA_TYPE_LABELS[area.areaType],
    pincodesText: (area.pincodes ?? []).join(', '),
  };
}

export function getKycUploadProgress(documents: ProviderDocument[]): {
  uploadedCount: number;
  totalCount: number;
  allUploaded: boolean;
  hasRejected: boolean;
} {
  const docsByType = new Map<ProviderDocType, ProviderDocument>();
  for (const doc of documents) {
    docsByType.set(doc.docType, doc);
  }
  const uploadedCount = REQUIRED_KYC_DOC_TYPES.filter((type) => docsByType.has(type)).length;
  const hasRejected = REQUIRED_KYC_DOC_TYPES.some(
    (type) => docsByType.get(type)?.status === 'rejected',
  );
  return {
    uploadedCount,
    totalCount: REQUIRED_KYC_DOC_TYPES.length,
    allUploaded: uploadedCount === REQUIRED_KYC_DOC_TYPES.length,
    hasRejected,
  };
}

export function shouldShowVerificationTracker(status: ProviderOnboardingStatus): boolean {
  return (
    status === 'submitted' ||
    status === 'under_review' ||
    status === 'approved' ||
    status === 'rejected'
  );
}

export function validateBankAccountInput(input: {
  accountHolder: string;
  accountNumber: string;
  ifsc: string;
  upiId: string;
}): ValidationResult<ProviderBankAccountInput, 'kycInvalidBankError'> {
  const trimmedUpi = input.upiId.trim();
  const parsed = ProviderBankAccountInputSchema.safeParse({
    accountHolder: input.accountHolder.trim(),
    accountNumber: input.accountNumber.trim(),
    ifsc: input.ifsc.trim().toUpperCase(),
    upiId: trimmedUpi.length > 0 ? trimmedUpi : null,
  });

  if (!parsed.success) {
    return { ok: false, errorKey: 'kycInvalidBankError' };
  }
  return { ok: true, value: parsed.data };
}

/**
 * Formats integer paise into Indian Rupee currency string (e.g. 50000 -> "₹500.00").
 */
export function formatPaise(paise: number): string {
  const safePaise = Number.isFinite(paise) ? Math.round(paise) : 0;
  const sign = safePaise < 0 ? '-' : '';
  const abs = Math.abs(safePaise);
  const rupees = Math.floor(abs / 100);
  const remPaise = abs % 100;
  return `${sign}₹${rupees.toLocaleString('en-IN')}.${String(remPaise).padStart(2, '0')}`;
}

export const JOB_STATUS_SEQUENCE: readonly JobExecutionStatus[] = [
  'on_the_way',
  'arrived',
  'in_progress',
  'completed',
] as const;

const NEXT_JOB_STATUS_MAP: Record<string, JobExecutionStatus> = {
  assigned: 'on_the_way',
  on_the_way: 'arrived',
  arrived: 'in_progress',
  in_progress: 'completed',
};

export function getNextJobExecutionStatus(currentStatus: string): JobExecutionStatus | null {
  return NEXT_JOB_STATUS_MAP[currentStatus] ?? null;
}

export function doesStatusRequireOtp(nextStatus: JobExecutionStatus): boolean {
  return nextStatus === 'in_progress' || nextStatus === 'completed';
}

export function validateJobExecutionOtp(
  rawOtp: string,
): ValidationResult<string, 'invalidJobOtpError'> {
  const trimmed = rawOtp.trim();
  if (!/^\d{4,6}$/.test(trimmed)) {
    return { ok: false, errorKey: 'invalidJobOtpError' };
  }
  return { ok: true, value: trimmed };
}

export function buildJobStatusUpdateBody(params: {
  nextStatus: JobExecutionStatus;
  otp?: string;
  checklistResponses?: Record<string, boolean>;
  beforePhotoFileIds?: string[];
  afterPhotoFileIds?: string[];
  clientEventId?: string;
  occurredAt?: string;
}): ValidationResult<JobStatusUpdateBody, 'jobOtpRequiredError' | 'invalidJobOtpError'> {
  const {
    nextStatus,
    otp,
    checklistResponses,
    beforePhotoFileIds,
    afterPhotoFileIds,
    clientEventId,
    occurredAt,
  } = params;

  let validatedOtp: string | undefined;
  if (doesStatusRequireOtp(nextStatus)) {
    const trimmedOtp = (otp ?? '').trim();
    if (!trimmedOtp) {
      return { ok: false, errorKey: 'jobOtpRequiredError' };
    }
    const otpCheck = validateJobExecutionOtp(trimmedOtp);
    if (!otpCheck.ok) {
      return otpCheck;
    }
    validatedOtp = otpCheck.value;
  }

  const candidate: JobStatusUpdateBody = {
    status: nextStatus,
    ...(validatedOtp ? { otp: validatedOtp } : {}),
    ...(clientEventId ? { clientEventId } : {}),
    ...(occurredAt ? { occurredAt } : {}),
    ...(checklistResponses && Object.keys(checklistResponses).length > 0
      ? { checklistResponses }
      : {}),
    ...(beforePhotoFileIds && beforePhotoFileIds.length > 0 ? { beforePhotoFileIds } : {}),
    ...(afterPhotoFileIds && afterPhotoFileIds.length > 0 ? { afterPhotoFileIds } : {}),
  };

  const parsed = JobStatusUpdateBodySchema.safeParse(candidate);
  if (!parsed.success) {
    return { ok: false, errorKey: 'invalidJobOtpError' };
  }
  return { ok: true, value: parsed.data };
}

const JOB_STATUS_KEYS: Record<string, TranslationKey> = {
  requested: 'jobStatusRequested',
  confirmed: 'jobStatusConfirmed',
  assigned: 'jobStatusAssigned',
  on_the_way: 'jobStatusOnTheWay',
  arrived: 'jobStatusArrived',
  in_progress: 'jobStatusInProgress',
  completed: 'jobStatusCompleted',
  cancelled: 'jobStatusCancelled',
};

export function getJobStatusLabelKey(status: string): TranslationKey {
  return JOB_STATUS_KEYS[status] ?? 'jobStatusAssigned';
}

export function buildTelUrl(phone: string): string {
  const sanitized = phone.replace(/[\s()-]/g, '');
  return `tel:${sanitized}`;
}

export function buildMapsUrl(
  lat?: number | null,
  lng?: number | null,
  addressText?: string,
): string {
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
  ) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  const query = encodeURIComponent(addressText?.trim() || 'India');
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function extractCustomerPhoneFromSnapshot(snapshot: Record<string, unknown>): string | null {
  const candidates = [snapshot.phone, snapshot.contactPhone, snapshot.customerPhone];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length >= 6) {
      return candidate.trim();
    }
  }
  return null;
}

export function extractCoordinatesFromSnapshot(
  snapshot: Record<string, unknown>,
): { lat: number; lng: number } | null {
  const lat = snapshot.lat;
  const lng = snapshot.lng;
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
  ) {
    return { lat, lng };
  }
  return null;
}

export function formatAddressSnapshot(snapshot: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const key of ['houseNo', 'street', 'landmark', 'pincode']) {
    const val = snapshot[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      parts.push(val.trim());
    }
  }
  if (parts.length > 0) {
    return parts.join(', ');
  }
  if (typeof snapshot.addressText === 'string' && snapshot.addressText.trim().length > 0) {
    return snapshot.addressText.trim();
  }
  return '—';
}

export interface TokenRefreshRunnerOptions<T> {
  tokens: AuthTokensResponse;
  refreshTokens: (refreshToken: string) => Promise<AuthTokensResponse>;
  onTokensRefreshed: (tokens: AuthTokensResponse) => Promise<void> | void;
  onRefreshFailed: () => Promise<void> | void;
  operation: (accessToken: string) => Promise<T>;
}

export async function executeWithTokenRefresh<T>(
  options: TokenRefreshRunnerOptions<T>,
): Promise<T> {
  const { tokens, refreshTokens, onTokensRefreshed, onRefreshFailed, operation } = options;

  try {
    return await operation(tokens.accessToken);
  } catch (err) {
    if (!(err instanceof ApiClientError) || err.status !== 401) {
      throw err;
    }

    let refreshed: AuthTokensResponse;
    try {
      refreshed = await refreshTokens(tokens.refreshToken);
    } catch (refreshErr) {
      await onRefreshFailed();
      throw refreshErr;
    }

    await onTokensRefreshed(refreshed);

    try {
      return await operation(refreshed.accessToken);
    } catch (retryErr) {
      if (retryErr instanceof ApiClientError && retryErr.status === 401) {
        await onRefreshFailed();
      }
      throw retryErr;
    }
  }
}

export function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError && error.message) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export const TOAST_AUTO_DISMISS_MS = 3500;

export type ProfileFieldError = 'fullName' | 'email' | null;

export function getProfileFieldFromErrorKey(
  errorKey: 'invalidNameError' | 'invalidEmailError',
): Exclude<ProfileFieldError, null> {
  return errorKey === 'invalidNameError' ? 'fullName' : 'email';
}

export type HeaderStatusBadgeMode = 'kyc' | 'online' | 'offline';

export function getHeaderStatusBadgeMode(
  onboardingStatus: ProviderOnboardingStatus,
  isOnline: boolean,
): HeaderStatusBadgeMode {
  if (onboardingStatus !== 'active') {
    return 'kyc';
  }
  return isOnline ? 'online' : 'offline';
}

export function shouldShowProfileKycBadge(onboardingStatus: ProviderOnboardingStatus): boolean {
  return onboardingStatus !== 'active';
}

const ACTIVE_ACCEPTED_JOB_STATUSES = new Set<string>([
  'assigned',
  'on_the_way',
  'arrived',
  'in_progress',
]);

/**
 * Returns true if the given booking status represents an active accepted job
 * that prevents the partner from going offline.
 */
export function isActiveAcceptedJobStatus(status: string): boolean {
  return ACTIVE_ACCEPTED_JOB_STATUSES.has(status);
}

/**
 * Returns true if any assigned job has status assigned, on_the_way, arrived, or in_progress.
 */
export function hasActiveAcceptedJob(jobs: ProviderJobSummary[]): boolean {
  return jobs.some((job) => isActiveAcceptedJobStatus(job.status));
}

/**
 * Returns true when the backend rejects going offline with 409 ACTIVE_JOB_IN_PROGRESS.
 */
export function isActiveJobInProgressError(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    error.status === 409 &&
    error.code === 'ACTIVE_JOB_IN_PROGRESS'
  );
}

/**
 * Formats partner-to-customer distance for deterministic job preview cards.
 */
export function formatJobDistanceLabel(
  distanceKm: number | null | undefined,
  t: Pick<PartnerTranslations, 'distanceAwayTemplate' | 'distancePendingLabel'>,
): string {
  if (typeof distanceKm !== 'number' || !Number.isFinite(distanceKm) || distanceKm < 0) {
    return t.distancePendingLabel;
  }
  return formatTemplate(t.distanceAwayTemplate, { km: distanceKm.toFixed(1) });
}

/**
 * Formats job locality preferring localityLabel (with areaName) before falling back to addressText.
 */
export function formatJobLocality(
  job: Pick<ProviderJobSummary, 'localityLabel' | 'addressText' | 'areaName'>,
): string {
  const baseLocality = job.localityLabel?.trim() || job.addressText.trim();
  const areaName = job.areaName.trim();
  if (!baseLocality) {
    return areaName;
  }
  if (!areaName || baseLocality.toLowerCase().includes(areaName.toLowerCase())) {
    return baseLocality;
  }
  return `${baseLocality} (${areaName})`;
}

export interface JobPayoutBreakdown {
  customerTotalFormatted: string;
  platformFeeFormatted: string;
  netPayoutFormatted: string;
}

/**
 * Formats customer total, platform fee deduction, and net partner payout for upfront job cards.
 */
export function formatJobPayoutBreakdown(
  job: Pick<ProviderJobSummary, 'totalPaise' | 'commissionPaise' | 'providerEarningPaise'>,
): JobPayoutBreakdown {
  const safeCommissionPaise = Math.max(0, job.commissionPaise ?? 0);
  return {
    customerTotalFormatted: formatPaise(job.totalPaise),
    platformFeeFormatted: `-${formatPaise(safeCommissionPaise)}`,
    netPayoutFormatted: formatPaise(job.providerEarningPaise),
  };
}
