import { z } from 'zod';

export const PrimaryRoleSchema = z.enum(['customer', 'provider', 'admin']);
export type PrimaryRole = z.infer<typeof PrimaryRoleSchema>;

export const MobileRoleSchema = z.enum(['customer', 'provider']);
export type MobileRole = z.infer<typeof MobileRoleSchema>;

export const AdminSubRoleSchema = z.enum([
  'super_admin',
  'operations',
  'support',
  'finance',
  'catalog',
  'verifier',
]);
export type AdminSubRole = z.infer<typeof AdminSubRoleSchema>;

export const UserStatusSchema = z.enum(['active', 'suspended']);
export type UserStatus = z.infer<typeof UserStatusSchema>;

export const LanguageCodeSchema = z.enum(['en', 'hi', 'bn']);
export type LanguageCode = z.infer<typeof LanguageCodeSchema>;

export const GenderSchema = z.enum(['female', 'male', 'other', 'prefer_not_to_say']);
export type Gender = z.infer<typeof GenderSchema>;

// Normalize Indian mobile numbers to +91XXXXXXXXXX or accept E.164
export const PhoneSchema = z
  .string()
  .trim()
  .transform((val) => {
    const digits = val.replace(/[\s-]/g, '');
    if (/^[6-9]\d{9}$/.test(digits)) {
      return `+91${digits}`;
    }
    return digits;
  })
  .refine((val) => /^\+91[6-9]\d{9}$/.test(val), {
    message: 'Enter a valid 10-digit Indian mobile number (e.g. 9876543210 or +919876543210)',
  });

export const OtpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'OTP must be a 6-digit code');

export const OtpRequestBodySchema = z.object({
  phone: PhoneSchema,
  role: MobileRoleSchema,
});
export type OtpRequestBody = z.infer<typeof OtpRequestBodySchema>;

export const OtpRequestResponseSchema = z.object({
  expiresInSeconds: z.number().int().positive(),
  resendCooldownSeconds: z.number().int().positive(),
  testOtp: OtpCodeSchema.optional(),
});
export type OtpRequestResponse = z.infer<typeof OtpRequestResponseSchema>;

export const OtpVerifyBodySchema = z.object({
  phone: PhoneSchema,
  otp: OtpCodeSchema,
  role: MobileRoleSchema,
  preferredLanguage: LanguageCodeSchema.optional(),
});
export type OtpVerifyBody = z.infer<typeof OtpVerifyBodySchema>;

export const UserSummarySchema = z.object({
  id: z.string().uuid(),
  phone: z.string().nullable(),
  email: z.string().email().nullable(),
  primaryRole: PrimaryRoleSchema,
  status: UserStatusSchema,
  preferredLanguage: LanguageCodeSchema,
  createdAt: z.string().datetime(),
});
export type UserSummary = z.infer<typeof UserSummarySchema>;

export const AuthTokensResponseSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
});
export type AuthTokensResponse = z.infer<typeof AuthTokensResponseSchema>;

export const OtpVerifyResponseSchema = AuthTokensResponseSchema.extend({
  user: UserSummarySchema,
  isNewUser: z.boolean(),
});
export type OtpVerifyResponse = z.infer<typeof OtpVerifyResponseSchema>;

export const AuthConfigResponseSchema = z.object({
  otpProvider: z.enum(['firebase', 'server']),
  firebasePhoneAuthEnabled: z.boolean(),
  inAppOtpEnabled: z.boolean().optional(),
});
export type AuthConfigResponse = z.infer<typeof AuthConfigResponseSchema>;

export const FirebaseAuthVerifyBodySchema = z.object({
  idToken: z.string().trim().min(20, 'Firebase ID token is required'),
  role: MobileRoleSchema,
  preferredLanguage: LanguageCodeSchema.optional(),
});
export type FirebaseAuthVerifyBody = z.infer<typeof FirebaseAuthVerifyBodySchema>;

export const RefreshTokenBodySchema = z.object({
  refreshToken: z.string().min(1),
});
export type RefreshTokenBody = z.infer<typeof RefreshTokenBodySchema>;

export const LogoutBodySchema = z.object({
  refreshToken: z.string().min(1),
});
export type LogoutBody = z.infer<typeof LogoutBodySchema>;

export const LogoutResponseSchema = z.object({
  success: z.literal(true),
});
export type LogoutResponse = z.infer<typeof LogoutResponseSchema>;

export const CustomerProfileSchema = z.object({
  userId: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email().nullable(),
  gender: GenderSchema.nullable(),
  termsAcceptedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
});
export type CustomerProfile = z.infer<typeof CustomerProfileSchema>;

export const ProviderOnboardingStatusSchema = z.enum([
  'draft',
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'active',
  'suspended',
]);
export type ProviderOnboardingStatus = z.infer<typeof ProviderOnboardingStatusSchema>;

export const ProviderProfileSchema = z.object({
  userId: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email().nullable(),
  onboardingStatus: ProviderOnboardingStatusSchema,
  termsAcceptedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
});
export type ProviderProfile = z.infer<typeof ProviderProfileSchema>;

export const MeResponseSchema = z.object({
  user: UserSummarySchema,
  customerProfile: CustomerProfileSchema.nullable().optional(),
  providerProfile: ProviderProfileSchema.nullable().optional(),
  adminRoles: z.array(AdminSubRoleSchema).optional(),
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const UpdateMeBodySchema = z.object({
  fullName: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().email().nullable().optional(),
  gender: GenderSchema.nullable().optional(),
  preferredLanguage: LanguageCodeSchema.optional(),
  acceptTerms: z.boolean().optional(),
});
export type UpdateMeBody = z.infer<typeof UpdateMeBodySchema>;
