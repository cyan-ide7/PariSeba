import {
  ApiClientError,
  AuthTokensResponse,
  AvailableSlot,
  BookingDetail,
  CreateAddressBody,
  CreateAddressBodySchema,
  Gender,
  GeoPlace,
  LanguageCode,
  OtpCodeSchema,
  ParisevaApiClient,
  PhoneSchema,
  PincodeSchema,
  ServiceDetail,
  ServiceOption,
  UpdateMeBody,
  UpdateMeBodySchema,
} from '@pariseva/shared';

export type CustomerScreen = 'login' | 'welcome' | 'main';
export type CustomerTab = 'home' | 'cart' | 'bookings' | 'support' | 'profile';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: number;
  type: ToastType;
  text: string;
}

export type ShowToastFn = (type: ToastType, text: string) => void;

export type AuthedRunner = <T>(operation: (client: ParisevaApiClient) => Promise<T>) => Promise<T>;

export class SessionExpiredError extends Error {
  constructor(message = 'Session expired') {
    super(message);
    this.name = 'SessionExpiredError';
  }
}

/**
 * Checks whether the customer still needs to enter their name on the first-time welcome step.
 */
export function needsWelcomeName(fullName: string | null | undefined): boolean {
  const trimmed = fullName?.trim() ?? '';
  return trimmed.length === 0 || trimmed.toLowerCase() === 'customer';
}

/**
 * Determines which screen to show once boot storage & session checks finish.
 */
export function resolveInitialScreen(
  isAuthenticated: boolean,
  needsWelcome = false,
): CustomerScreen {
  if (!isAuthenticated) {
    return 'login';
  }
  return needsWelcome ? 'welcome' : 'main';
}

/**
 * Determines whether to show the 1-step name welcome screen or Home right after OTP verify.
 */
export function resolvePostOtpScreen(
  isNewUser: boolean,
  fullName: string | null | undefined,
): CustomerScreen {
  return isNewUser || needsWelcomeName(fullName) ? 'welcome' : 'main';
}

/**
 * Validates and normalizes an Indian mobile number using the shared PhoneSchema.
 */
export function normalizeAndValidatePhone(
  rawPhone: string,
): { ok: true; phone: string } | { ok: false } {
  const parsed = PhoneSchema.safeParse(rawPhone);
  return parsed.success ? { ok: true, phone: parsed.data } : { ok: false };
}

/**
 * Validates a 6-digit numeric OTP using the shared OtpCodeSchema.
 */
export function validateOtpCode(rawOtp: string): { ok: true; otp: string } | { ok: false } {
  const parsed = OtpCodeSchema.safeParse(rawOtp);
  return parsed.success ? { ok: true, otp: parsed.data } : { ok: false };
}

/**
 * Validates a 6-digit Indian postal pincode using the shared PincodeSchema.
 */
export function validatePincode(rawPincode: string): { ok: true; pincode: string } | { ok: false } {
  const parsed = PincodeSchema.safeParse(rawPincode);
  return parsed.success ? { ok: true, pincode: parsed.data } : { ok: false };
}

export interface ProfileFormInput {
  fullName: string;
  email: string;
  gender: Gender | null;
  preferredLanguage: LanguageCode;
}

/**
 * Validates profile inputs and constructs a PATCH /v1/me payload matching UpdateMeBodySchema.
 */
export function buildProfileUpdatePayload(
  input: ProfileFormInput,
): { ok: true; body: UpdateMeBody } | { ok: false; field: 'fullName' | 'email' } {
  const trimmedName = input.fullName.trim();
  if (trimmedName.length === 0 || trimmedName.length > 120) {
    return { ok: false, field: 'fullName' };
  }

  const trimmedEmail = input.email.trim();
  const normalizedEmail = trimmedEmail.length === 0 ? null : trimmedEmail;

  const parsed = UpdateMeBodySchema.safeParse({
    fullName: trimmedName,
    email: normalizedEmail,
    gender: input.gender,
    preferredLanguage: input.preferredLanguage,
  });

  if (!parsed.success) {
    return { ok: false, field: 'email' };
  }

  return { ok: true, body: parsed.data };
}

export interface AddressFormInput {
  label: 'home' | 'work' | 'other';
  pincode: string;
  city?: string;
  houseNo: string;
  landmark: string;
  street: string;
  lat: number | string;
  lng: number | string;
  isDefault: boolean;
}

/**
 * Validates address form inputs and builds a CreateAddressBody payload.
 */
export function buildAddressPayload(
  input: AddressFormInput,
): { ok: true; body: CreateAddressBody } | { ok: false } {
  const lat = Number(input.lat);
  const lng = Number(input.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ok: false };
  }

  const trimmedLandmark = input.landmark.trim();
  const trimmedCity = input.city?.trim() ?? '';
  const parsed = CreateAddressBodySchema.safeParse({
    label: input.label,
    pincode: input.pincode,
    city: trimmedCity.length > 0 ? trimmedCity : undefined,
    houseNo: input.houseNo,
    landmark: trimmedLandmark.length > 0 ? trimmedLandmark : null,
    street: input.street,
    lat,
    lng,
    isDefault: input.isDefault,
  });

  return parsed.success ? { ok: true, body: parsed.data } : { ok: false };
}

/**
 * Builds a normalized geocoding query string from typed street, city, and pincode inputs.
 */
export function buildAddressSearchQuery(street: string, city: string, pincode: string): string {
  return [street, city, pincode]
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(', ');
}

export interface TypedAddressQuery {
  street?: string;
  city?: string;
  pincode?: string;
}

/**
 * Checks whether a geocoded place matches the customer's typed street, city, or pincode.
 */
export function doesPlaceMatchTypedAddress(
  place: Pick<GeoPlace, 'displayName' | 'street' | 'city' | 'pincode'>,
  typed: TypedAddressQuery,
): boolean {
  const haystack = [place.displayName, place.street, place.city, place.pincode]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join(' ')
    .toLowerCase();

  if (!haystack) {
    return false;
  }

  const typedPincode = typed.pincode?.trim() ?? '';
  const typedCity = typed.city?.trim().toLowerCase() ?? '';
  const typedStreet = typed.street?.trim().toLowerCase() ?? '';

  const pincodeMatches =
    /^\d{6}$/.test(typedPincode) &&
    (place.pincode?.trim() === typedPincode || haystack.includes(typedPincode));

  const cityMatches =
    typedCity.length >= 2 &&
    (place.city?.trim().toLowerCase() === typedCity || haystack.includes(typedCity));

  const streetTokens = typedStreet
    .split(/[\s,]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
  const streetMatches =
    streetTokens.length > 0 && streetTokens.some((token) => haystack.includes(token));

  if (typedCity.length >= 2 && !cityMatches && !pincodeMatches) {
    return false;
  }

  if (streetTokens.length > 0 && !streetMatches) {
    return false;
  }

  return pincodeMatches || cityMatches || streetMatches;
}

/**
 * Extracts a user-friendly error message from an API or runtime error.
 */
export function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError && err.message.trim().length > 0) {
    return err.message;
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return fallback;
}

/**
 * Checks whether an error represents an HTTP 401 Unauthorized API response.
 */
export function isUnauthorizedError(err: unknown): boolean {
  return err instanceof ApiClientError && err.status === 401;
}

/**
 * Formats resend cooldown seconds into a compact timer label.
 */
export function formatCooldown(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  if (mins === 0) {
    return `${secs}s`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Formats an integer amount in paise as a deterministic INR string (e.g. ₹499 or ₹499.50).
 */
export function formatPaise(paise: number): string {
  const safePaise = Math.round(paise);
  const sign = safePaise < 0 ? '-' : '';
  const abs = Math.abs(safePaise);
  const rupees = Math.floor(abs / 100);
  const remainder = abs % 100;
  const formattedRupees = formatIndianInteger(rupees);
  if (remainder === 0) {
    return `${sign}₹${formattedRupees}`;
  }
  return `${sign}₹${formattedRupees}.${remainder.toString().padStart(2, '0')}`;
}

function formatIndianInteger(value: number): string {
  const digits = String(value);
  if (digits.length <= 3) {
    return digits;
  }
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const grouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${grouped},${lastThree}`;
}

/**
 * Picks localized catalog text when available and language is not English.
 */
export function getLocalizedName(
  nameEn: string,
  nameLocal: string | null | undefined,
  language: LanguageCode,
): string {
  if (language !== 'en' && nameLocal && nameLocal.trim().length > 0) {
    return nameLocal.trim();
  }
  return nameEn;
}

/**
 * Returns the greeting display name from profile fullName, phone, or fallback.
 */
export function getDisplayName(
  fullName: string | null | undefined,
  phone: string | null | undefined,
  fallback: string,
): string {
  const trimmedName = fullName?.trim();
  if (trimmedName) {
    return trimmedName;
  }
  const trimmedPhone = phone?.trim();
  if (trimmedPhone) {
    return trimmedPhone;
  }
  return fallback;
}

export interface ServiceDetailPricing {
  unitPricePaise: number;
  subtotalPaise: number;
  visitingChargePaise: number;
  gstPaise: number;
  totalPaise: number;
  totalDurationMinutes: number;
}

/**
 * Computes live paise pricing and duration for a ServiceDetail with selected options and quantity.
 */
export function calculateServiceDetailPrice(
  service: Pick<
    ServiceDetail,
    'areaPricePaise' | 'visitingChargePaise' | 'gstRateBps' | 'durationMinutes'
  >,
  selectedOptions: readonly ServiceOption[],
  quantity: number,
): ServiceDetailPricing {
  const safeQty = Math.max(1, Math.min(20, Math.floor(quantity)));
  const basePrice = Math.max(0, service.areaPricePaise ?? 0);
  const optionsDelta = selectedOptions.reduce((sum, opt) => sum + opt.priceDeltaPaise, 0);
  const durationDelta = selectedOptions.reduce((sum, opt) => sum + opt.durationDeltaMinutes, 0);

  const unitPricePaise = Math.max(0, basePrice + optionsDelta);
  const subtotalPaise = unitPricePaise * safeQty;
  const visitingChargePaise = Math.max(0, service.visitingChargePaise);
  const taxable = subtotalPaise + visitingChargePaise;
  const gstPaise = Math.round((taxable * service.gstRateBps) / 10000);
  const totalPaise = taxable + gstPaise;
  const totalDurationMinutes = Math.max(15, service.durationMinutes + durationDelta);

  return {
    unitPricePaise,
    subtotalPaise,
    visitingChargePaise,
    gstPaise,
    totalPaise,
    totalDurationMinutes,
  };
}

export interface CheckoutPricingInput {
  unitPricePaise: number;
  quantity: number;
  visitingChargePaise: number;
  gstRateBps: number;
}

export interface CheckoutPricingSummary {
  subtotalPaise: number;
  visitingChargePaise: number;
  gstPaise: number;
  totalPaise: number;
}

/**
 * Computes direct checkout pricing summary (subtotal + visiting charge + GST) in whole paise.
 */
export function calculateCheckoutPricing(input: CheckoutPricingInput): CheckoutPricingSummary {
  const safeQty = Math.max(1, Math.min(20, Math.floor(input.quantity)));
  const subtotalPaise = Math.max(0, Math.round(input.unitPricePaise)) * safeQty;
  const visitingChargePaise = Math.max(0, Math.round(input.visitingChargePaise));
  const taxable = subtotalPaise + visitingChargePaise;
  const gstPaise = Math.round((taxable * input.gstRateBps) / 10000);
  const totalPaise = taxable + gstPaise;

  return {
    subtotalPaise,
    visitingChargePaise,
    gstPaise,
    totalPaise,
  };
}

/**
 * Formats a provider tier slug (bronze | silver | gold) for UI display.
 */
export function formatProviderTier(tier: string): string {
  const normalized = tier.trim().toLowerCase();
  if (normalized === 'bronze') {
    return 'Bronze';
  }
  if (normalized === 'silver') {
    return 'Silver';
  }
  if (normalized === 'gold') {
    return 'Gold';
  }
  if (!normalized) {
    return 'Partner';
  }
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export interface ProviderOriginFormatLabels {
  fromPrefix: string;
  kmAwaySuffix: string;
}

/**
 * Formats a provider's origin locality and distance (e.g. "From Salt Lake · 3.2 km away").
 */
export function formatProviderOriginAndDistance(
  originAreaName: string | null | undefined,
  distanceKm: number | null | undefined,
  labels: ProviderOriginFormatLabels,
): string | null {
  const area = originAreaName?.trim() ?? '';
  const hasDistance =
    typeof distanceKm === 'number' && Number.isFinite(distanceKm) && distanceKm >= 0;
  const distanceText = hasDistance
    ? `${Number(distanceKm.toFixed(1))} ${labels.kmAwaySuffix}`
    : null;

  if (area && distanceText) {
    return `${labels.fromPrefix} ${area} · ${distanceText}`;
  }
  if (area) {
    return `${labels.fromPrefix} ${area}`;
  }
  if (distanceText) {
    return distanceText;
  }
  return null;
}

/**
 * Formats a provider's completed job count (e.g. "48 jobs done").
 */
export function formatProviderExperience(completedJobs: number, jobsDoneSuffix: string): string {
  const safeJobs = Number.isFinite(completedJobs) ? Math.max(0, Math.floor(completedJobs)) : 0;
  return `${safeJobs} ${jobsDoneSuffix}`;
}

/**
 * Formats a provider's rating and reliability percentage (e.g. "★ 4.8 · 98% reliable").
 */
export function formatProviderReliability(
  avgRating: number,
  reliabilityPercent: number | null | undefined,
  reliableSuffix: string,
): string {
  const safeRating = Number.isFinite(avgRating) ? avgRating.toFixed(1) : '0.0';
  if (typeof reliabilityPercent === 'number' && Number.isFinite(reliabilityPercent)) {
    const clampedReliability = Math.max(0, Math.min(100, Math.round(reliabilityPercent)));
    return `★ ${safeRating} · ${clampedReliability}% ${reliableSuffix}`;
  }
  return `★ ${safeRating}`;
}

export interface ProviderSummaryFormatInput {
  tier: string;
  avgRating: number;
  completedJobs?: number | null;
  reliabilityPercent?: number | null;
  originAreaName?: string | null;
  distanceKm?: number | null;
}

export interface ProviderSummaryFormatLabels {
  fromPrefix: string;
  kmAwaySuffix: string;
  jobsDoneSuffix: string;
  reliableSuffix: string;
}

export interface FormattedProviderDetails {
  tierLabel: string;
  originDistanceText: string | null;
  experienceText: string | null;
  reliabilityText: string;
}

/**
 * Formats all transparency metrics for a provider card in Checkout or Booking Detail.
 */
export function formatProviderDetails(
  provider: ProviderSummaryFormatInput,
  labels: ProviderSummaryFormatLabels,
): FormattedProviderDetails {
  return {
    tierLabel: formatProviderTier(provider.tier),
    originDistanceText: formatProviderOriginAndDistance(
      provider.originAreaName,
      provider.distanceKm,
      {
        fromPrefix: labels.fromPrefix,
        kmAwaySuffix: labels.kmAwaySuffix,
      },
    ),
    experienceText:
      typeof provider.completedJobs === 'number'
        ? formatProviderExperience(provider.completedJobs, labels.jobsDoneSuffix)
        : null,
    reliabilityText: formatProviderReliability(
      provider.avgRating,
      provider.reliabilityPercent,
      labels.reliableSuffix,
    ),
  };
}

export type BookingOtpStage = 'pending_reveal' | 'start_otp' | 'end_otp' | 'none';

export interface BookingOtpDisplayState {
  stage: BookingOtpStage;
  startOtp: string | null;
  endOtp: string | null;
}

export interface BookingOtpStageLabels {
  startOtpHelper: string;
  endOtpHelper: string;
  otpPendingNote: string;
}

/**
 * Resolves which staged OTP (Start OTP, End OTP, or pending note) should be shown for a booking.
 */
export function getBookingOtpDisplayState(
  booking: Pick<BookingDetail, 'status' | 'startOtp' | 'endOtp'>,
): BookingOtpDisplayState {
  const startOtp = booking.startOtp?.trim() ? booking.startOtp.trim() : null;
  const endOtp = booking.endOtp?.trim() ? booking.endOtp.trim() : null;

  if (booking.status === 'in_progress') {
    if (endOtp) {
      return { stage: 'end_otp', startOtp: null, endOtp };
    }
    return { stage: 'none', startOtp: null, endOtp: null };
  }

  if (booking.status === 'completed' || booking.status === 'cancelled') {
    return { stage: 'none', startOtp: null, endOtp: null };
  }

  if (startOtp) {
    return { stage: 'start_otp', startOtp, endOtp: null };
  }

  if (
    booking.status === 'requested' ||
    booking.status === 'confirmed' ||
    booking.status === 'assigned' ||
    booking.status === 'on_the_way' ||
    booking.status === 'arrived'
  ) {
    return { stage: 'pending_reveal', startOtp: null, endOtp: null };
  }

  return { stage: 'none', startOtp: null, endOtp: null };
}

/**
 * Returns the localized helper message corresponding to the current OTP display stage.
 */
export function getBookingOtpStageLabel(
  stage: BookingOtpStage,
  labels: BookingOtpStageLabels,
): string | null {
  if (stage === 'start_otp') {
    return labels.startOtpHelper;
  }
  if (stage === 'end_otp') {
    return labels.endOtpHelper;
  }
  if (stage === 'pending_reveal') {
    return labels.otpPendingNote;
  }
  return null;
}

/**
 * Generates YYYY-MM-DD strings for the next `count` local calendar days.
 */
export function getUpcomingDates(count: number, startDate: Date = new Date()): string[] {
  const safeCount = Math.max(0, Math.floor(count));
  const dates: string[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    const next = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const yyyy = next.getFullYear();
    const mm = String(next.getMonth() + 1).padStart(2, '0');
    const dd = String(next.getDate()).padStart(2, '0');
    dates.push(`${yyyy}-${mm}-${dd}`);
  }
  return dates;
}

/**
 * Formats a slot start/end pair as a readable range string.
 */
export function formatSlotRange(slot: Pick<AvailableSlot, 'slotStart' | 'slotEnd'>): string {
  return `${slot.slotStart} – ${slot.slotEnd}`;
}

/**
 * Checks whether an available slot has remaining booking capacity.
 */
export function isSlotSelectable(slot: AvailableSlot): boolean {
  return slot.remainingCapacity > 0;
}

/**
 * Formats a human-friendly ETA string without exposing coordinates.
 */
export function formatPartnerEta(prefix: string, etaMinutes: number, suffix: string): string {
  const safeMins = Math.max(1, Math.round(etaMinutes));
  const joiner = prefix.endsWith('~') ? '' : ' ';
  return `${prefix}${joiner}${safeMins} ${suffix}`;
}

/**
 * Estimates travel ETA in minutes between two lat/lng coordinates assuming ~25 km/h urban speed.
 */
export function estimateEtaMinutes(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(toLat - fromLat);
  const dLng = toRad(toLng - fromLng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(fromLat)) * Math.cos(toRad(toLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceKm = earthRadiusKm * c;
  return Math.max(1, Math.round((distanceKm / 25) * 60));
}

/**
 * Safely extracts lat/lng coordinates from a booking addressSnapshot record.
 */
export function extractAddressCoords(addressSnapshot: Record<string, unknown> | null | undefined): {
  lat: number;
  lng: number;
} {
  const latRaw = addressSnapshot?.lat;
  const lngRaw = addressSnapshot?.lng;
  const lat = typeof latRaw === 'number' && Number.isFinite(latRaw) ? latRaw : 0;
  const lng = typeof lngRaw === 'number' && Number.isFinite(lngRaw) ? lngRaw : 0;
  return { lat, lng };
}

export interface AuthRefreshContext {
  createClient: (accessToken?: string) => ParisevaApiClient;
  tokens: AuthTokensResponse;
  refreshTokens?: (refreshToken: string) => Promise<AuthTokensResponse>;
  onTokensRefreshed: (nextTokens: AuthTokensResponse) => Promise<void>;
  onSessionExpired: () => Promise<void>;
}

function isAuthRejection(err: unknown): boolean {
  return err instanceof ApiClientError && (err.status === 401 || err.status === 403);
}

/**
 * Executes an authenticated API operation and refreshes tokens once on 401 Unauthorized.
 * Preserves stored tokens on transient network errors; expires session only on 401/403 refresh rejection.
 */
export async function executeWithAuthRefresh<T>(
  ctx: AuthRefreshContext,
  operation: (client: ParisevaApiClient) => Promise<T>,
): Promise<T> {
  try {
    return await operation(ctx.createClient(ctx.tokens.accessToken));
  } catch (err) {
    if (!isUnauthorizedError(err)) {
      throw err;
    }

    let nextTokens: AuthTokensResponse;
    try {
      nextTokens = ctx.refreshTokens
        ? await ctx.refreshTokens(ctx.tokens.refreshToken)
        : await ctx.createClient().refreshTokens({ refreshToken: ctx.tokens.refreshToken });
    } catch (refreshErr) {
      if (isAuthRejection(refreshErr)) {
        await ctx.onSessionExpired();
        throw new SessionExpiredError();
      }
      throw refreshErr;
    }

    await ctx.onTokensRefreshed(nextTokens);
    return await operation(ctx.createClient(nextTokens.accessToken));
  }
}
