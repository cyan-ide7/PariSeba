import {
  ApiClientError,
  AuthTokensResponse,
  OtpCodeSchema,
  PhoneSchema,
  ProviderOnboardingStatus,
  UpdateMeBody,
  UpdateMeBodySchema,
} from '@pariseva/shared';
import { TranslationKey } from './i18n';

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
