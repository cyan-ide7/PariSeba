export interface FirebaseConfirmationHandle {
  confirm: (
    verificationCode: string,
  ) => Promise<{ user: { getIdToken: (forceRefresh?: boolean) => Promise<string> } } | null>;
}

export interface FirebaseAuthInstance {
  signInWithPhoneNumber: (phoneNumber: string) => Promise<FirebaseConfirmationHandle>;
}

export type FirebaseAuthFactory = () => FirebaseAuthInstance;

export interface RequestFirebaseOtpOptions {
  platformOs?: string;
  authFactory?: FirebaseAuthFactory;
}

export interface ModularFirebaseAuthModule {
  default?: FirebaseAuthFactory;
  getAuth?: () => unknown;
  signInWithPhoneNumber?: (
    auth: unknown,
    phoneNumber: string,
  ) => Promise<FirebaseConfirmationHandle>;
}

export function isFirebaseOtpEnvEnabled(env?: Record<string, string | undefined>): boolean {
  const raw = env ? env.EXPO_PUBLIC_OTP_PROVIDER : process.env.EXPO_PUBLIC_OTP_PROVIDER;
  return raw?.trim().toLowerCase() === 'firebase';
}

export function mapFirebaseAuthError(error: unknown, fallback: string): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  if (code === 'auth/invalid-phone-number') {
    return 'Enter a valid +91 Indian mobile number.';
  }
  if (code === 'auth/invalid-verification-code') {
    return 'Invalid 6-digit OTP code. Please check and try again.';
  }
  if (code === 'auth/code-expired' || code === 'auth/session-expired') {
    return 'OTP has expired. Please tap Resend OTP.';
  }
  if (code === 'auth/too-many-requests' || code === 'auth/quota-exceeded') {
    return 'Too many OTP attempts from Firebase. Please wait and try again.';
  }
  if (code === 'auth/app-not-authorized' || code === 'auth/missing-client-identifier') {
    return 'Firebase Phone Auth is not authorized for this app build (check SHA-1/SHA-256 and google-services.json).';
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export function resolveFirebaseAuthFactory(
  mod: ModularFirebaseAuthModule | null | undefined,
): FirebaseAuthFactory {
  if (typeof mod?.default === 'function') {
    return mod.default;
  }
  if (typeof mod?.getAuth === 'function' && typeof mod?.signInWithPhoneNumber === 'function') {
    const getAuthFn = mod.getAuth;
    const signInFn = mod.signInWithPhoneNumber;
    return () => ({
      signInWithPhoneNumber: (phoneNumber: string) => signInFn(getAuthFn(), phoneNumber),
    });
  }
  throw new Error('Firebase native Auth module is unavailable in this build.');
}

async function resolveDefaultAuthFactory(): Promise<FirebaseAuthFactory> {
  const mod = (await import('@react-native-firebase/auth')) as unknown as ModularFirebaseAuthModule;
  return resolveFirebaseAuthFactory(mod);
}

/** Sends an SMS OTP through Firebase Phone Auth on native Android/iOS builds. */
export async function requestFirebasePhoneOtp(
  phone: string,
  options: RequestFirebaseOtpOptions = {},
): Promise<FirebaseConfirmationHandle> {
  const os = options.platformOs ?? 'web';
  if (os !== 'android' && os !== 'ios') {
    throw new Error('Firebase native Phone Auth requires an Android or iOS native app build.');
  }

  const factory = options.authFactory ?? (await resolveDefaultAuthFactory());
  return await factory().signInWithPhoneNumber(phone);
}

/** Confirms the SMS OTP with Firebase and returns a signed Firebase ID token. */
export async function confirmFirebasePhoneOtp(
  confirmation: FirebaseConfirmationHandle,
  otp: string,
): Promise<string> {
  const credential = await confirmation.confirm(otp);
  if (!credential?.user || typeof credential.user.getIdToken !== 'function') {
    throw new Error('Firebase verification did not return a user session.');
  }
  const idToken = await credential.user.getIdToken(true);
  if (!idToken) {
    throw new Error('Failed to retrieve Firebase verification token.');
  }
  return idToken;
}
