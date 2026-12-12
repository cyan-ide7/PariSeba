import {
  ApiClientError,
  AuthTokensResponse,
  Gender,
  LanguageCode,
  OtpCodeSchema,
  ParisevaApiClient,
  PhoneSchema,
  UpdateMeBody,
  UpdateMeBodySchema,
} from '@pariseva/shared';

export type CustomerScreen = 'language' | 'login' | 'profile';

export class SessionExpiredError extends Error {
  constructor(message = 'Session expired') {
    super(message);
    this.name = 'SessionExpiredError';
  }
}

/**
 * Determines which screen to show once boot storage & session checks finish.
 */
export function resolveInitialScreen(
  hasSavedLanguage: boolean,
  isAuthenticated: boolean,
): CustomerScreen {
  if (!hasSavedLanguage) {
    return 'language';
  }
  return isAuthenticated ? 'profile' : 'login';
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

export interface AuthRefreshContext {
  createClient: (accessToken?: string) => ParisevaApiClient;
  tokens: AuthTokensResponse;
  onTokensRefreshed: (nextTokens: AuthTokensResponse) => Promise<void>;
  onSessionExpired: () => Promise<void>;
}

/**
 * Executes an authenticated API operation and refreshes tokens once on 401 Unauthorized.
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
      const publicClient = ctx.createClient();
      nextTokens = await publicClient.refreshTokens({ refreshToken: ctx.tokens.refreshToken });
    } catch {
      await ctx.onSessionExpired();
      throw new SessionExpiredError();
    }

    await ctx.onTokensRefreshed(nextTokens);
    return await operation(ctx.createClient(nextTokens.accessToken));
  }
}
