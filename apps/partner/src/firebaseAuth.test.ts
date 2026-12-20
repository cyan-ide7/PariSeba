import { describe, expect, it, vi } from 'vitest';
import {
  confirmFirebasePhoneOtp,
  isFirebaseOtpEnvEnabled,
  mapFirebaseAuthError,
  requestFirebasePhoneOtp,
  resolveFirebaseAuthFactory,
} from './firebaseAuth';

describe('Partner Firebase Phone Auth helper', () => {
  it('reads EXPO_PUBLIC_OTP_PROVIDER cleanly', () => {
    expect(isFirebaseOtpEnvEnabled({ EXPO_PUBLIC_OTP_PROVIDER: 'firebase' })).toBe(true);
    expect(isFirebaseOtpEnvEnabled({ EXPO_PUBLIC_OTP_PROVIDER: '2factor' })).toBe(false);
  });

  it('requests OTP on Android/iOS and extracts Firebase ID token', async () => {
    const getIdToken = vi.fn().mockResolvedValue('partner_firebase_token_1234567890');
    const confirm = vi.fn().mockResolvedValue({ user: { getIdToken } });
    const signInWithPhoneNumber = vi.fn().mockResolvedValue({ confirm });

    const confirmation = await requestFirebasePhoneOtp('+919876500001', {
      platformOs: 'android',
      authFactory: () => ({ signInWithPhoneNumber }),
    });
    expect(signInWithPhoneNumber).toHaveBeenCalledWith('+919876500001');

    const token = await confirmFirebasePhoneOtp(confirmation, '654321');
    expect(confirm).toHaveBeenCalledWith('654321');
    expect(token).toBe('partner_firebase_token_1234567890');
  });

  it('maps common Firebase auth errors cleanly', () => {
    expect(mapFirebaseAuthError({ code: 'auth/too-many-requests' }, 'Fallback')).toContain(
      'Too many OTP attempts',
    );
    expect(mapFirebaseAuthError({ code: 'auth/app-not-authorized' }, 'Fallback')).toContain(
      'SHA-1/SHA-256',
    );
  });

  it('supports React Native Firebase v26+ modular exports (getAuth + signInWithPhoneNumber)', async () => {
    const fakeAuth = { app: '[DEFAULT]' };
    const confirm = vi.fn();
    const getAuth = vi.fn().mockReturnValue(fakeAuth);
    const signInWithPhoneNumber = vi.fn().mockResolvedValue({ confirm });

    const factory = resolveFirebaseAuthFactory({ getAuth, signInWithPhoneNumber });
    const confirmation = await requestFirebasePhoneOtp('+919876500001', {
      platformOs: 'android',
      authFactory: factory,
    });

    expect(getAuth).toHaveBeenCalledTimes(1);
    expect(signInWithPhoneNumber).toHaveBeenCalledWith(fakeAuth, '+919876500001');
    expect(confirmation.confirm).toBe(confirm);
  });
});
