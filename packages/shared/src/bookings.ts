import { z } from 'zod';

export const AddressLabelSchema = z.enum(['home', 'work', 'other']);
export type AddressLabel = z.infer<typeof AddressLabelSchema>;

export const AddressSchema = z.object({
  id: z.string().uuid(),
  customerId: z.string().uuid(),
  label: AddressLabelSchema,
  areaId: z.string().uuid(),
  pincode: z.string(),
  houseNo: z.string(),
  landmark: z.string().nullable(),
  street: z.string(),
  lat: z.number(),
  lng: z.number(),
  isDefault: z.boolean(),
});
export type Address = z.infer<typeof AddressSchema>;

export const CreateAddressBodySchema = z.object({
  label: AddressLabelSchema.default('home'),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
  city: z.string().trim().max(120).optional(),
  houseNo: z.string().trim().min(1).max(80),
  landmark: z.string().trim().max(120).nullable().optional(),
  street: z.string().trim().min(2).max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isDefault: z.boolean().default(false),
});
export type CreateAddressBody = z.infer<typeof CreateAddressBodySchema>;

export const SlotRuleSchema = z.object({
  id: z.string().uuid(),
  areaId: z.string().uuid(),
  categoryId: z.string().uuid(),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string(),
  endTime: z.string(),
  slotMinutes: z.number().int().positive(),
  capacity: z.number().int().positive(),
  isActive: z.boolean(),
});
export type SlotRule = z.infer<typeof SlotRuleSchema>;

export const CreateSlotRuleBodySchema = z.object({
  areaId: z.string().uuid(),
  categoryId: z.string().uuid(),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  slotMinutes: z.number().int().min(30).max(240).default(60),
  capacity: z.number().int().min(1).max(500).default(5),
  isActive: z.boolean().default(true),
});
export type CreateSlotRuleBody = z.infer<typeof CreateSlotRuleBodySchema>;

export const AvailableSlotSchema = z.object({
  slotStart: z.string(),
  slotEnd: z.string(),
  remainingCapacity: z.number().int().nonnegative(),
});
export type AvailableSlot = z.infer<typeof AvailableSlotSchema>;

export const BookingStatusSchema = z.enum([
  'requested',
  'confirmed',
  'assigned',
  'on_the_way',
  'arrived',
  'in_progress',
  'completed',
  'cancelled',
]);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;

export const BookingItemInputSchema = z.object({
  serviceId: z.string().uuid(),
  quantity: z.number().int().min(1).max(20).default(1),
  optionIds: z.array(z.string().uuid()).default([]),
});
export type BookingItemInput = z.infer<typeof BookingItemInputSchema>;

export const CreateBookingBodySchema = z.object({
  addressId: z.string().uuid(),
  categoryId: z.string().uuid(),
  slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slotStart: z.string().regex(/^\d{2}:\d{2}$/),
  slotEnd: z.string().regex(/^\d{2}:\d{2}$/),
  items: z.array(BookingItemInputSchema).min(1),
  couponCode: z.string().trim().max(40).optional(),
  preferredProviderId: z.string().uuid().optional(),
  notes: z.string().trim().max(1000).optional(),
  issuePhotoFileIds: z.array(z.string().uuid()).max(5).optional(),
  customerId: z.string().uuid().optional(),
});
export type CreateBookingBody = z.infer<typeof CreateBookingBodySchema>;

export const BookingExtraSchema = z.object({
  id: z.string().uuid(),
  bookingId: z.string().uuid(),
  rateCardItemId: z.string().uuid().nullable(),
  title: z.string(),
  quantity: z.number().int().positive(),
  unitPricePaise: z.number().int().nonnegative(),
  status: z.enum(['pending', 'approved', 'rejected']),
  respondedAt: z.string().datetime().nullable(),
});
export type BookingExtra = z.infer<typeof BookingExtraSchema>;

export const BookingSummarySchema = z.object({
  id: z.string().uuid(),
  bookingCode: z.string(),
  customerId: z.string().uuid(),
  providerId: z.string().uuid().nullable(),
  areaId: z.string().uuid(),
  categoryId: z.string().uuid(),
  slotDate: z.string(),
  slotStart: z.string(),
  slotEnd: z.string(),
  status: BookingStatusSchema,
  subtotalPaise: z.number().int(),
  discountPaise: z.number().int(),
  visitingChargePaise: z.number().int(),
  extrasPaise: z.number().int(),
  gstPaise: z.number().int(),
  totalPaise: z.number().int(),
  commissionPaise: z.number().int(),
  createdAt: z.string().datetime(),
});
export type BookingSummary = z.infer<typeof BookingSummarySchema>;

export const BookingDetailSchema = BookingSummarySchema.extend({
  addressSnapshot: z.record(z.unknown()),
  notes: z.string().nullable(),
  startOtp: z.string().nullable().optional(),
  endOtp: z.string().nullable().optional(),
  providerInfo: z
    .object({
      id: z.string().uuid(),
      fullName: z.string(),
      phone: z.string().nullable(),
      avgRating: z.number(),
      tier: z.string(),
      completedJobs: z.number().int().nonnegative().optional(),
      reliabilityPercent: z.number().min(0).max(100).optional(),
      originAreaName: z.string().nullable().optional(),
      distanceKm: z.number().nullable().optional(),
    })
    .nullable()
    .optional(),
  items: z.array(
    z.object({
      id: z.string().uuid(),
      serviceId: z.string().uuid(),
      titleSnapshot: z.string(),
      quantity: z.number().int(),
      unitPricePaise: z.number().int(),
      lineTotalPaise: z.number().int(),
    }),
  ),
  extras: z.array(BookingExtraSchema),
  statusHistory: z.array(
    z.object({
      fromStatus: z.string().nullable(),
      toStatus: z.string(),
      reason: z.string().nullable(),
      createdAt: z.string().datetime(),
    }),
  ),
});
export type BookingDetail = z.infer<typeof BookingDetailSchema>;

export const CancelBookingBodySchema = z.object({
  reason: z.string().trim().min(2).max(300),
});
export type CancelBookingBody = z.infer<typeof CancelBookingBodySchema>;

export const RescheduleBookingBodySchema = z.object({
  slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slotStart: z.string().regex(/^\d{2}:\d{2}$/),
  slotEnd: z.string().regex(/^\d{2}:\d{2}$/),
});
export type RescheduleBookingBody = z.infer<typeof RescheduleBookingBodySchema>;

export const ReassignRequestBodySchema = z.object({
  reason: z.string().trim().min(2).max(300).optional(),
  excludeCurrentProvider: z.boolean().default(true),
});
export type ReassignRequestBody = z.infer<typeof ReassignRequestBodySchema>;

export const AdminAssignBookingBodySchema = z.object({
  providerId: z.string().uuid(),
  reason: z.string().trim().max(300).optional(),
});
export type AdminAssignBookingBody = z.infer<typeof AdminAssignBookingBodySchema>;

export const JobExecutionStatusSchema = z.enum([
  'on_the_way',
  'arrived',
  'in_progress',
  'completed',
]);
export type JobExecutionStatus = z.infer<typeof JobExecutionStatusSchema>;

export const JobStatusUpdateBodySchema = z.object({
  status: JobExecutionStatusSchema,
  otp: z
    .string()
    .trim()
    .regex(/^\d{4,6}$/)
    .optional(),
  clientEventId: z.string().uuid().optional(),
  occurredAt: z.string().datetime().optional(),
  checklistResponses: z.record(z.boolean()).optional(),
  beforePhotoFileIds: z.array(z.string().uuid()).optional(),
  afterPhotoFileIds: z.array(z.string().uuid()).optional(),
});
export type JobStatusUpdateBody = z.infer<typeof JobStatusUpdateBodySchema>;

export const LocationPingBodySchema = z.object({
  bookingId: z.string().uuid(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  recordedAt: z.string().datetime().optional(),
});
export type LocationPingBody = z.infer<typeof LocationPingBodySchema>;

export const CreateBookingExtraBodySchema = z.object({
  rateCardItemId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(2).max(140),
  quantity: z.number().int().min(1).max(50).default(1),
  unitPricePaise: z.number().int().nonnegative(),
});
export type CreateBookingExtraBody = z.infer<typeof CreateBookingExtraBodySchema>;

export const RespondBookingExtraBodySchema = z.object({
  decision: z.enum(['approved', 'rejected']),
});
export type RespondBookingExtraBody = z.infer<typeof RespondBookingExtraBodySchema>;

export const SosStatusSchema = z.enum(['open', 'acknowledged', 'resolved']);
export type SosStatus = z.infer<typeof SosStatusSchema>;

export const CreateSosBodySchema = z.object({
  bookingId: z.string().uuid(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  note: z.string().trim().max(500).optional(),
});
export type CreateSosBody = z.infer<typeof CreateSosBodySchema>;

export const SosAlertSchema = z.object({
  id: z.string().uuid(),
  bookingId: z.string().uuid(),
  userId: z.string().uuid(),
  lat: z.number(),
  lng: z.number(),
  status: SosStatusSchema,
  createdAt: z.string().datetime(),
});
export type SosAlert = z.infer<typeof SosAlertSchema>;

export const ChecklistSchema = z.object({
  id: z.string().uuid(),
  serviceId: z.string().uuid(),
  items: z.array(z.string()),
});
export type Checklist = z.infer<typeof ChecklistSchema>;

export const CreateChecklistBodySchema = z.object({
  serviceId: z.string().uuid(),
  items: z.array(z.string().trim().min(1)).min(1),
});
export type CreateChecklistBody = z.infer<typeof CreateChecklistBodySchema>;
