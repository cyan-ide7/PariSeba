import { describe, expect, it, vi } from 'vitest';
import {
  confirmFirebasePhoneOtp,
  isFirebaseOtpEnvEnabled,
  mapFirebaseAuthError,
  requestFirebasePhoneOtp,
  resolveFirebaseAuthFactory,
} from './firebaseAuth';

describe('Customer Firebase Phone Auth helper', () => {
  it('reads EXPO_PUBLIC_OTP_PROVIDER cleanly', () => {
    expect(isFirebaseOtpEnvEnabled({ EXPO_PUBLIC_OTP_PROVIDER: 'firebase' })).toBe(true);
    expect(isFirebaseOtpEnvEnabled({ EXPO_PUBLIC_OTP_PROVIDER: 'log' })).toBe(false);
    expect(isFirebaseOtpEnvEnabled({})).toBe(false);
  });

  it('rejects non-native platforms and maps Firebase error codes', async () => {
    await expect(requestFirebasePhoneOtp('+919876543210', { platformOs: 'web' })).rejects.toThrow(
      /Android or iOS/,
    );

    expect(mapFirebaseAuthError({ code: 'auth/invalid-verification-code' }, 'Fallback')).toContain(
      'Invalid 6-digit OTP',
    );
    expect(mapFirebaseAuthError({ code: 'auth/code-expired' }, 'Fallback')).toContain('expired');
  });

  it('requests OTP on native platform and extracts verified Firebase ID token', async () => {
    const getIdToken = vi.fn().mockResolvedValue('firebase_jwt_token_1234567890');
    const confirm = vi.fn().mockResolvedValue({ user: { getIdToken } });
    const signInWithPhoneNumber = vi.fn().mockResolvedValue({ confirm });

    const confirmation = await requestFirebasePhoneOtp('+919876543210', {
      platformOs: 'android',
      authFactory: () => ({ signInWithPhoneNumber }),
    });
    expect(signInWithPhoneNumber).toHaveBeenCalledWith('+919876543210');

    const token = await confirmFirebasePhoneOtp(confirmation, '123456');
    expect(confirm).toHaveBeenCalledWith('123456');
    expect(getIdToken).toHaveBeenCalledWith(true);
    expect(token).toBe('firebase_jwt_token_1234567890');
  });

  it('supports React Native Firebase v26+ modular exports (getAuth + signInWithPhoneNumber)', async () => {
    const fakeAuth = { app: '[DEFAULT]' };
    const confirm = vi.fn();
    const getAuth = vi.fn().mockReturnValue(fakeAuth);
    const signInWithPhoneNumber = vi.fn().mockResolvedValue({ confirm });

    const factory = resolveFirebaseAuthFactory({ getAuth, signInWithPhoneNumber });
    const confirmation = await requestFirebasePhoneOtp('+919876543210', {
      platformOs: 'android',
      authFactory: factory,
    });

    expect(getAuth).toHaveBeenCalledTimes(1);
    expect(signInWithPhoneNumber).toHaveBeenCalledWith(fakeAuth, '+919876543210');
    expect(confirmation.confirm).toBe(confirm);
  });
});
