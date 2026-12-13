import { z } from 'zod';

export const ProviderTierSchema = z.enum(['bronze', 'silver', 'gold']);
export type ProviderTier = z.infer<typeof ProviderTierSchema>;

export const CreateRatingBodySchema = z.object({
  serviceStars: z.number().int().min(1).max(5),
  providerStars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});
export type CreateRatingBody = z.infer<typeof CreateRatingBodySchema>;

export const RatingSchema = CreateRatingBodySchema.extend({
  id: z.string().uuid(),
  bookingId: z.string().uuid(),
  customerId: z.string().uuid(),
  providerId: z.string().uuid(),
  isHidden: z.boolean(),
  createdAt: z.string().datetime(),
});
export type Rating = z.infer<typeof RatingSchema>;

export const ModerateRatingBodySchema = z.object({
  isHidden: z.boolean(),
});
export type ModerateRatingBody = z.infer<typeof ModerateRatingBodySchema>;

export const TicketStatusSchema = z.enum(['open', 'in_progress', 'resolved', 'closed']);
export type TicketStatus = z.infer<typeof TicketStatusSchema>;

export const TicketPrioritySchema = z.enum(['low', 'normal', 'high', 'urgent']);
export type TicketPriority = z.infer<typeof TicketPrioritySchema>;

export const CreateTicketBodySchema = z.object({
  bookingId: z.string().uuid().nullable().optional(),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(3).max(2000),
  priority: TicketPrioritySchema.default('normal'),
  attachmentFileIds: z.array(z.string().uuid()).max(5).optional(),
});
export type CreateTicketBody = z.infer<typeof CreateTicketBodySchema>;

export const TicketMessageSchema = z.object({
  id: z.string().uuid(),
  ticketId: z.string().uuid(),
  senderUserId: z.string().uuid(),
  isInternalNote: z.boolean(),
  body: z.string(),
  createdAt: z.string().datetime(),
});
export type TicketMessage = z.infer<typeof TicketMessageSchema>;

export const TicketSchema = z.object({
  id: z.string().uuid(),
  bookingId: z.string().uuid().nullable(),
  createdByUserId: z.string().uuid(),
  assignedAdminId: z.string().uuid().nullable(),
  subject: z.string(),
  status: TicketStatusSchema,
  priority: TicketPrioritySchema,
  createdAt: z.string().datetime(),
  messages: z.array(TicketMessageSchema).optional(),
});
export type Ticket = z.infer<typeof TicketSchema>;

export const CreateTicketMessageBodySchema = z.object({
  body: z.string().trim().min(1).max(2000),
  isInternalNote: z.boolean().default(false),
});
export type CreateTicketMessageBody = z.infer<typeof CreateTicketMessageBodySchema>;

export const TicketActionTypeSchema = z.enum([
  'manual_refund',
  'reservice_booking',
  'provider_warning',
  'provider_suspend',
]);
export type TicketActionType = z.infer<typeof TicketActionTypeSchema>;

export const CreateTicketActionBodySchema = z.object({
  actionType: TicketActionTypeSchema,
  amountPaise: z.number().int().positive().optional(),
  reason: z.string().trim().max(300).optional(),
});
export type CreateTicketActionBody = z.infer<typeof CreateTicketActionBodySchema>;

export const CouponSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  discountType: z.enum(['flat', 'percent']),
  value: z.number().int().positive(),
  maxDiscountPaise: z.number().int().nonnegative().nullable(),
  minOrderPaise: z.number().int().nonnegative(),
  perUserLimit: z.number().int().positive(),
  totalLimit: z.number().int().positive(),
  startsAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  isActive: z.boolean(),
});
export type Coupon = z.infer<typeof CouponSchema>;

export const CreateCouponBodySchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .transform((s) => s.toUpperCase()),
  discountType: z.enum(['flat', 'percent']),
  value: z.number().int().positive(),
  maxDiscountPaise: z.number().int().nonnegative().nullable().optional(),
  minOrderPaise: z.number().int().nonnegative().default(0),
  perUserLimit: z.number().int().positive().default(1),
  totalLimit: z.number().int().positive().default(100),
  startsAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  isActive: z.boolean().default(true),
});
export type CreateCouponBody = z.infer<typeof CreateCouponBodySchema>;

export const DashboardSummarySchema = z.object({
  todayBookingsByStatus: z.record(z.number().int().nonnegative()),
  unassignedJobs: z.number().int().nonnegative(),
  activeProviders: z.number().int().nonnegative(),
  openTickets: z.number().int().nonnegative(),
  openSosAlerts: z.number().int().nonnegative(),
});
export type DashboardSummary = z.infer<typeof DashboardSummarySchema>;

export const ReportSummaryRowSchema = z.object({
  summaryDate: z.string(),
  areaName: z.string(),
  categoryName: z.string(),
  totalBookings: z.number().int(),
  completedBookings: z.number().int(),
  cancelledBookings: z.number().int(),
  totalValuePaise: z.number().int(),
  commissionPaise: z.number().int(),
  cashCollectedPaise: z.number().int(),
});
export type ReportSummaryRow = z.infer<typeof ReportSummaryRowSchema>;

export const PlatformSettingsSchema = z.object({
  cancellationFreeWindowMinutes: z.number().int().nonnegative(),
  defaultCommissionBps: z.number().int().min(0).max(5000),
  silverMinJobs: z.number().int().nonnegative(),
  silverMinRating: z.number().min(1).max(5),
  goldMinJobs: z.number().int().nonnegative(),
  goldMinRating: z.number().min(1).max(5),
});
export type PlatformSettings = z.infer<typeof PlatformSettingsSchema>;

export const DataRequestSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  requestType: z.enum(['export', 'delete']),
  status: z.enum(['requested', 'processing', 'completed']),
  createdAt: z.string().datetime(),
});
export type DataRequest = z.infer<typeof DataRequestSchema>;
