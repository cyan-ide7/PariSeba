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
  ProviderServiceCatalogItem,
  ServiceArea,
  UpdateMeBody,
  UpdateMeBodySchema,
  UpsertProviderServiceItem,
  UpsertProviderServiceItemSchema,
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

/**
 * Converts integer paise into a clean rupee string suitable for text inputs (e.g. 50000 -> "500", 50050 -> "500.50").
 */
export function paiseToRupeesInput(paise: number | null | undefined): string {
  if (typeof paise !== 'number' || !Number.isFinite(paise) || paise < 0) {
    return '';
  }
  const rounded = Math.round(paise);
  if (rounded % 100 === 0) {
    return String(rounded / 100);
  }
  return (rounded / 100).toFixed(2);
}

/**
 * Parses a rupee input string into integer paise, returning null when empty or invalid.
 */
export function rupeesInputToPaise(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || !/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const rupees = Number(trimmed);
  if (!Number.isFinite(rupees) || rupees < 0) {
    return null;
  }
  return Math.round(rupees * 100);
}

/**
 * Formats optional Admin-configured min/max price bounds into a localized guidance string.
 */
export function formatServicePriceBounds(
  minPricePaise: number | null | undefined,
  maxPricePaise: number | null | undefined,
  t: Pick<
    PartnerTranslations,
    'servicesBoundsBothTemplate' | 'servicesBoundsMinTemplate' | 'servicesBoundsMaxTemplate'
  >,
): string | null {
  const hasMin = typeof minPricePaise === 'number' && Number.isFinite(minPricePaise);
  const hasMax = typeof maxPricePaise === 'number' && Number.isFinite(maxPricePaise);
  if (hasMin && hasMax) {
    return formatTemplate(t.servicesBoundsBothTemplate, {
      min: formatPaise(minPricePaise as number),
      max: formatPaise(maxPricePaise as number),
    });
  }
  if (hasMin) {
    return formatTemplate(t.servicesBoundsMinTemplate, {
      min: formatPaise(minPricePaise as number),
    });
  }
  if (hasMax) {
    return formatTemplate(t.servicesBoundsMaxTemplate, {
      max: formatPaise(maxPricePaise as number),
    });
  }
  return null;
}

export interface ServiceOfferingDraft {
  serviceId: string;
  isActive: boolean;
  priceRupees: string;
  durationMinutes: string;
  customNotes: string;
}

export interface ServiceDraftFieldErrors {
  priceError?: string;
  durationError?: string;
  notesError?: string;
}

export type ServiceCatalogValidationTexts = Pick<
  PartnerTranslations,
  | 'servicesInvalidPriceError'
  | 'servicesPriceBelowMinError'
  | 'servicesPriceAboveMaxError'
  | 'servicesInvalidDurationError'
  | 'servicesNotesTooLongError'
>;

/**
 * Builds editable form drafts from the backend `getProviderServices()` catalog response.
 */
export function createInitialServiceDrafts(
  items: ProviderServiceCatalogItem[],
): Record<string, ServiceOfferingDraft> {
  const drafts: Record<string, ServiceOfferingDraft> = {};
  for (const item of items) {
    const offering = item.offering;
    drafts[item.serviceId] = {
      serviceId: item.serviceId,
      isActive: offering ? offering.isActive : false,
      priceRupees: offering
        ? paiseToRupeesInput(offering.customPricePaise)
        : paiseToRupeesInput(item.minPricePaise),
      durationMinutes: offering?.customDurationMinutes
        ? String(offering.customDurationMinutes)
        : String(item.durationMinutes),
      customNotes: offering?.customNotes ?? '',
    };
  }
  return drafts;
}

/**
 * Validates one service offering draft against Admin price bounds and shared schema limits.
 */
export function validateServiceOfferingDraft(
  item: ProviderServiceCatalogItem,
  draft: ServiceOfferingDraft,
  t: ServiceCatalogValidationTexts,
):
  | { ok: true; payload: UpsertProviderServiceItem | null }
  | { ok: false; errors: ServiceDraftFieldErrors } {
  const hasExistingOffering = item.offering !== null;
  const trimmedNotes = draft.customNotes.trim();
  const trimmedDuration = draft.durationMinutes.trim();

  if (!draft.isActive && !hasExistingOffering) {
    return { ok: true, payload: null };
  }

  const errors: ServiceDraftFieldErrors = {};

  let parsedPaise = rupeesInputToPaise(draft.priceRupees);
  if (!draft.isActive && hasExistingOffering && parsedPaise === null) {
    parsedPaise = item.offering!.customPricePaise;
  }

  if (parsedPaise === null) {
    errors.priceError = t.servicesInvalidPriceError;
  } else if (draft.isActive) {
    if (
      typeof item.minPricePaise === 'number' &&
      Number.isFinite(item.minPricePaise) &&
      parsedPaise < item.minPricePaise
    ) {
      errors.priceError = formatTemplate(t.servicesPriceBelowMinError, {
        min: formatPaise(item.minPricePaise),
      });
    } else if (
      typeof item.maxPricePaise === 'number' &&
      Number.isFinite(item.maxPricePaise) &&
      parsedPaise > item.maxPricePaise
    ) {
      errors.priceError = formatTemplate(t.servicesPriceAboveMaxError, {
        max: formatPaise(item.maxPricePaise),
      });
    }
  }

  let parsedDuration: number | null = null;
  if (trimmedDuration.length > 0) {
    if (!/^\d+$/.test(trimmedDuration)) {
      errors.durationError = t.servicesInvalidDurationError;
    } else {
      const minutes = Number.parseInt(trimmedDuration, 10);
      if (minutes < 1 || minutes > 480) {
        errors.durationError = t.servicesInvalidDurationError;
      } else {
        parsedDuration = minutes;
      }
    }
  }

  if (trimmedNotes.length > 500) {
    errors.notesError = t.servicesNotesTooLongError;
  }

  if (errors.priceError || errors.durationError || errors.notesError) {
    return { ok: false, errors };
  }

  const candidate: UpsertProviderServiceItem = {
    serviceId: item.serviceId,
    customPricePaise: parsedPaise!,
    customDurationMinutes: parsedDuration,
    customNotes: trimmedNotes.length > 0 ? trimmedNotes : null,
    isActive: draft.isActive,
  };

  const schemaResult = UpsertProviderServiceItemSchema.safeParse(candidate);
  if (!schemaResult.success) {
    return {
      ok: false,
      errors: { priceError: t.servicesInvalidPriceError },
    };
  }

  return { ok: true, payload: schemaResult.data };
}

/**
 * Validates all service drafts and constructs the `offerings` array for `updateProviderServices`.
 */
export function validateAndBuildServiceOfferingsPayload(
  items: ProviderServiceCatalogItem[],
  drafts: Record<string, ServiceOfferingDraft>,
  t: ServiceCatalogValidationTexts,
):
  | { ok: true; offerings: UpsertProviderServiceItem[] }
  | {
      ok: false;
      fieldErrors: Record<string, ServiceDraftFieldErrors>;
      firstErrorServiceId: string;
    } {
  const offerings: UpsertProviderServiceItem[] = [];
  const fieldErrors: Record<string, ServiceDraftFieldErrors> = {};
  let firstErrorServiceId = '';

  for (const item of items) {
    const draft = drafts[item.serviceId] ?? {
      serviceId: item.serviceId,
      isActive: false,
      priceRupees: '',
      durationMinutes: String(item.durationMinutes),
      customNotes: '',
    };

    const result = validateServiceOfferingDraft(item, draft, t);
    if (!result.ok) {
      fieldErrors[item.serviceId] = result.errors;
      if (!firstErrorServiceId) {
        firstErrorServiceId = item.serviceId;
      }
    } else if (result.payload) {
      offerings.push(result.payload);
    }
  }

  if (firstErrorServiceId) {
    return { ok: false, fieldErrors, firstErrorServiceId };
  }

  return { ok: true, offerings };
}

export interface ProviderServiceCategoryGroup {
  categoryId: string;
  categoryName: string;
  items: ProviderServiceCatalogItem[];
}

/**
 * Groups Admin-defined catalog services cleanly by category while preserving order.
 */
export function groupProviderServicesByCategory(
  items: ProviderServiceCatalogItem[],
): ProviderServiceCategoryGroup[] {
  const groups = new Map<string, ProviderServiceCategoryGroup>();
  for (const item of items) {
    const categoryId = item.categoryId;
    const categoryName = item.categoryName?.trim() || 'Services';
    const existing = groups.get(categoryId);
    if (existing) {
      existing.items.push(item);
    } else {
      groups.set(categoryId, {
        categoryId,
        categoryName,
        items: [item],
      });
    }
  }
  return Array.from(groups.values());
}

/**
 * Counts how many Admin-defined services the partner currently offers as active.
 */
export function countActivePricedServices(items: ProviderServiceCatalogItem[]): number {
  return items.filter((item) => item.offering?.isActive).length;
}
