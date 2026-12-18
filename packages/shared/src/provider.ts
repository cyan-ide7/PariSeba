import { z } from 'zod';
import { ProviderOnboardingStatusSchema } from './auth.js';

export const ProviderDocTypeSchema = z.enum(['aadhaar', 'pan', 'address_proof', 'bank_proof']);
export type ProviderDocType = z.infer<typeof ProviderDocTypeSchema>;

export const ProviderDocStatusSchema = z.enum(['pending', 'approved', 'rejected']);
export type ProviderDocStatus = z.infer<typeof ProviderDocStatusSchema>;

export const ProviderDocumentSchema = z.object({
  id: z.string().uuid(),
  providerId: z.string().uuid(),
  docType: ProviderDocTypeSchema,
  fileId: z.string().uuid(),
  maskedNumber: z.string().nullable(),
  status: ProviderDocStatusSchema,
  rejectionReason: z.string().nullable(),
  reviewedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type ProviderDocument = z.infer<typeof ProviderDocumentSchema>;

export const UploadProviderDocumentBodySchema = z.object({
  docType: ProviderDocTypeSchema,
  fileId: z.string().uuid(),
  documentNumber: z.string().trim().min(4).max(32).optional(),
});
export type UploadProviderDocumentBody = z.infer<typeof UploadProviderDocumentBodySchema>;

export const ProviderBankAccountInputSchema = z.object({
  accountHolder: z.string().trim().min(2).max(120),
  accountNumber: z.string().trim().min(6).max(24),
  ifsc: z
    .string()
    .trim()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/i, 'Invalid IFSC code'),
  upiId: z.string().trim().max(100).nullable().optional(),
});
export type ProviderBankAccountInput = z.infer<typeof ProviderBankAccountInputSchema>;

export const ProviderBankAccountSummarySchema = z.object({
  accountHolder: z.string(),
  accountLast4: z.string(),
  ifsc: z.string(),
  upiIdMasked: z.string().nullable(),
});
export type ProviderBankAccountSummary = z.infer<typeof ProviderBankAccountSummarySchema>;

export const ProviderPreferencesBodySchema = z.object({
  areaIds: z.array(z.string().uuid()).min(1),
  categoryIds: z.array(z.string().uuid()).min(1),
  bankAccount: ProviderBankAccountInputSchema.optional(),
});
export type ProviderPreferencesBody = z.infer<typeof ProviderPreferencesBodySchema>;

export const SubmitProviderKycBodySchema = z.object({
  acceptPartnerTerms: z.literal(true),
});
export type SubmitProviderKycBody = z.infer<typeof SubmitProviderKycBodySchema>;

export const ProviderStatusResponseSchema = z.object({
  providerId: z.string().uuid(),
  fullName: z.string(),
  onboardingStatus: ProviderOnboardingStatusSchema,
  isOnline: z.boolean(),
  documents: z.array(ProviderDocumentSchema),
  bankAccount: ProviderBankAccountSummarySchema.nullable(),
  areaIds: z.array(z.string().uuid()),
  categoryIds: z.array(z.string().uuid()),
});
export type ProviderStatusResponse = z.infer<typeof ProviderStatusResponseSchema>;

export const ReviewProviderDocumentBodySchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  rejectionReason: z.string().trim().max(500).optional(),
});
export type ReviewProviderDocumentBody = z.infer<typeof ReviewProviderDocumentBodySchema>;

export const ProviderAdminActionBodySchema = z.object({
  reason: z.string().trim().max(500).optional(),
});
export type ProviderAdminActionBody = z.infer<typeof ProviderAdminActionBodySchema>;

export const AdminProviderSummarySchema = z.object({
  userId: z.string().uuid(),
  phone: z.string().nullable(),
  fullName: z.string(),
  onboardingStatus: ProviderOnboardingStatusSchema,
  documentsCount: z.number().int().nonnegative(),
  tier: z.enum(['bronze', 'silver', 'gold']),
  avgRating: z.number(),
  completedJobs: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
});
export type AdminProviderSummary = z.infer<typeof AdminProviderSummarySchema>;

export const DevicePlatformSchema = z.enum(['android', 'ios', 'web']);
export type DevicePlatform = z.infer<typeof DevicePlatformSchema>;

export const RegisterDeviceTokenBodySchema = z.object({
  platform: DevicePlatformSchema,
  fcmToken: z.string().trim().min(8).max(512),
});
export type RegisterDeviceTokenBody = z.infer<typeof RegisterDeviceTokenBodySchema>;

export const NotificationSchema = z.object({
  id: z.string().uuid(),
  channel: z.enum(['push', 'in_app']),
  title: z.string(),
  body: z.string(),
  data: z.unknown(),
  readAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type NotificationItem = z.infer<typeof NotificationSchema>;

export const ProviderOnlineBodySchema = z.object({
  isOnline: z.boolean(),
});
export type ProviderOnlineBody = z.infer<typeof ProviderOnlineBodySchema>;

export const ProviderJobSummarySchema = z.object({
  offerId: z.string().uuid().nullable().optional(),
  bookingId: z.string().uuid(),
  bookingCode: z.string(),
  status: z.string(),
  categoryName: z.string(),
  areaName: z.string(),
  slotDate: z.string(),
  slotStart: z.string(),
  slotEnd: z.string(),
  addressText: z.string(),
  localityLabel: z.string().optional(),
  distanceKm: z.number().nullable().optional(),
  subtotalPaise: z.number().int().optional(),
  visitingChargePaise: z.number().int().optional(),
  commissionPaise: z.number().int().optional(),
  gstPaise: z.number().int().optional(),
  providerEarningPaise: z.number().int(),
  totalPaise: z.number().int(),
});
export type ProviderJobSummary = z.infer<typeof ProviderJobSummarySchema>;

export const AvailableProviderServiceOfferingSchema = z.object({
  serviceId: z.string().uuid(),
  customPricePaise: z.number().int().nonnegative(),
  customDurationMinutes: z.number().int().positive().nullable(),
  customNotes: z.string().nullable(),
});
export type AvailableProviderServiceOffering = z.infer<
  typeof AvailableProviderServiceOfferingSchema
>;

export const AvailableProviderSummarySchema = z.object({
  providerId: z.string().uuid(),
  fullName: z.string(),
  tier: z.enum(['bronze', 'silver', 'gold']),
  avgRating: z.number(),
  completedJobs: z.number().int().nonnegative(),
  reliabilityPercent: z.number().min(0).max(100),
  originAreaName: z.string().nullable(),
  distanceKm: z.number().nullable(),
  isOnline: z.boolean(),
  estimatedSubtotalPaise: z.number().int().nonnegative().nullable().optional(),
  customDurationMinutes: z.number().int().positive().nullable().optional(),
  customHighlights: z.array(z.string()).optional(),
  serviceOfferings: z.array(AvailableProviderServiceOfferingSchema).optional(),
});
export type AvailableProviderSummary = z.infer<typeof AvailableProviderSummarySchema>;

export const ProviderEarningsResponseSchema = z.object({
  totalEarnedPaise: z.number().int(),
  commissionDeductedPaise: z.number().int(),
  cashHeldByProviderPaise: z.number().int(),
  netPayableToProviderPaise: z.number().int(),
  providerOwesPlatformPaise: z.number().int(),
  completedJobs: z.number().int().nonnegative(),
});
export type ProviderEarningsResponse = z.infer<typeof ProviderEarningsResponseSchema>;
