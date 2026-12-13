import { z } from 'zod';

export const PaymentMethodSchema = z.enum(['cash', 'upi', 'gateway']);
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;

export const PaymentStatusSchema = z.enum([
  'collected_by_provider',
  'confirmed_by_customer',
  'settled',
]);
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;

export const RecordPaymentBodySchema = z.object({
  method: z.enum(['cash', 'upi']),
  amountPaise: z.number().int().nonnegative(),
});
export type RecordPaymentBody = z.infer<typeof RecordPaymentBodySchema>;

export const PaymentRecordSchema = z.object({
  id: z.string().uuid(),
  bookingId: z.string().uuid(),
  providerId: z.string().uuid(),
  method: PaymentMethodSchema,
  amountPaise: z.number().int(),
  status: PaymentStatusSchema,
  collectedAt: z.string().datetime(),
  confirmedAt: z.string().datetime().nullable(),
});
export type PaymentRecord = z.infer<typeof PaymentRecordSchema>;

export const LedgerAccountSchema = z.enum([
  'customer_receivable',
  'provider_payable',
  'platform_commission',
  'gst_payable',
  'cash_held_by_provider',
  'provider_deduction',
  'refunds_payable',
]);
export type LedgerAccount = z.infer<typeof LedgerAccountSchema>;

export const LedgerEntrySchema = z.object({
  id: z.string().uuid(),
  bookingId: z.string().uuid().nullable(),
  payoutId: z.string().uuid().nullable(),
  account: LedgerAccountSchema,
  direction: z.enum(['debit', 'credit']),
  amountPaise: z.number().int().nonnegative(),
  entryType: z.string(),
  createdAt: z.string().datetime(),
});
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>;

export const InvoiceSchema = z.object({
  id: z.string().uuid(),
  bookingId: z.string().uuid(),
  invoiceNumber: z.string(),
  totalPaise: z.number().int(),
  gstBreakup: z.record(z.unknown()),
  issuedAt: z.string().datetime(),
});
export type Invoice = z.infer<typeof InvoiceSchema>;

export const PayoutStatusSchema = z.enum(['draft', 'approved', 'paid']);
export type PayoutStatus = z.infer<typeof PayoutStatusSchema>;

export const PayoutItemSchema = z.object({
  id: z.string().uuid(),
  payoutId: z.string().uuid(),
  providerId: z.string().uuid(),
  grossPaise: z.number().int(),
  commissionPaise: z.number().int(),
  cashDeductedPaise: z.number().int(),
  penaltiesPaise: z.number().int(),
  netPaise: z.number().int(),
});
export type PayoutItem = z.infer<typeof PayoutItemSchema>;

export const PayoutSummarySchema = z.object({
  id: z.string().uuid(),
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime(),
  status: PayoutStatusSchema,
  totalPaise: z.number().int(),
  bankReference: z.string().nullable(),
  paidAt: z.string().datetime().nullable(),
  items: z.array(PayoutItemSchema).optional(),
});
export type PayoutSummary = z.infer<typeof PayoutSummarySchema>;

export const RunPayoutBodySchema = z.object({
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime(),
});
export type RunPayoutBody = z.infer<typeof RunPayoutBodySchema>;

export const MarkPayoutPaidBodySchema = z.object({
  bankReference: z.string().trim().min(2).max(120),
});
export type MarkPayoutPaidBody = z.infer<typeof MarkPayoutPaidBodySchema>;

export const CreateCashSettlementBodySchema = z.object({
  providerId: z.string().uuid(),
  amountPaise: z.number().int().positive(),
  reference: z.string().trim().min(2).max(120),
});
export type CreateCashSettlementBody = z.infer<typeof CreateCashSettlementBodySchema>;

export const CashSettlementSchema = CreateCashSettlementBodySchema.extend({
  id: z.string().uuid(),
  settledAt: z.string().datetime(),
});
export type CashSettlement = z.infer<typeof CashSettlementSchema>;

export const CreateRefundBodySchema = z.object({
  bookingId: z.string().uuid(),
  amountPaise: z.number().int().positive(),
  reason: z.string().trim().min(2).max(300),
});
export type CreateRefundBody = z.infer<typeof CreateRefundBodySchema>;

export const RefundSchema = CreateRefundBodySchema.extend({
  id: z.string().uuid(),
  method: z.enum(['manual', 'gateway']),
  status: z.enum(['pending', 'completed']),
  createdAt: z.string().datetime(),
});
export type Refund = z.infer<typeof RefundSchema>;
