import type { LedgerAccount, PaymentMethod } from '@pariseva/shared';

export interface CollectPaymentInput {
  bookingId: string;
  amountPaise: number;
  method: PaymentMethod;
}

export interface CollectPaymentResult {
  reference: string;
  status: 'collected' | 'confirmed';
}

export interface RefundPaymentInput {
  bookingId: string;
  amountPaise: number;
  reason: string;
}

export interface RefundPaymentResult {
  reference: string;
  status: 'pending' | 'completed';
}

/**
 * Plug-in interface for payment collection and refunds (manual cash/UPI vs online gateway).
 */
export interface PaymentProvider {
  readonly name: string;
  collectPayment(input: CollectPaymentInput): Promise<CollectPaymentResult>;
  refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult>;
}

/**
 * Default manual payment provider for cash and direct UPI collection workflows.
 */
export class ManualPaymentProvider implements PaymentProvider {
  public readonly name = 'manual';

  async collectPayment(input: CollectPaymentInput): Promise<CollectPaymentResult> {
    const prefix = input.method.toUpperCase();
    return {
      reference: `MAN-${prefix}-${input.bookingId.slice(0, 8)}-${Date.now()}`,
      status: 'collected',
    };
  }

  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    return {
      reference: `REF-MAN-${input.bookingId.slice(0, 8)}-${Date.now()}`,
      status: 'completed',
    };
  }
}

export interface DoubleEntryLine {
  account: LedgerAccount;
  direction: 'debit' | 'credit';
  amountPaise: number;
  entryType: string;
}

/**
 * Verifies that total debits equal total credits across a set of ledger lines.
 */
export function assertBalancedLedger(lines: DoubleEntryLine[]): void {
  let debits = 0;
  let credits = 0;
  for (const line of lines) {
    if (line.amountPaise < 0) {
      throw new Error(`Ledger line amount cannot be negative: ${line.amountPaise}`);
    }
    if (line.direction === 'debit') {
      debits += line.amountPaise;
    } else {
      credits += line.amountPaise;
    }
  }
  if (debits !== credits) {
    throw new Error(`Unbalanced ledger transaction: debits=${debits} credits=${credits}`);
  }
}

/**
 * Builds balanced double-entry ledger lines for a confirmed booking payment.
 * Guarantees sum(debits) === sum(credits).
 */
export function buildBalancedBookingLedger(input: {
  totalPaise: number;
  commissionPaise: number;
  gstPaise: number;
  method: PaymentMethod;
  entryType?: string;
}): DoubleEntryLine[] {
  const entryType = input.entryType ?? 'booking_payment_confirmed';
  const totalPaise = Math.max(0, Math.round(input.totalPaise));
  if (totalPaise === 0) {
    return [];
  }

  const gstCredit = Math.min(Math.max(0, Math.round(input.gstPaise)), totalPaise);
  const commissionCredit = Math.min(
    Math.max(0, Math.round(input.commissionPaise)),
    totalPaise - gstCredit,
  );
  const providerPayableCredit = totalPaise - gstCredit - commissionCredit;

  const debitAccount: LedgerAccount =
    input.method === 'cash' ? 'cash_held_by_provider' : 'customer_receivable';

  const lines: DoubleEntryLine[] = [
    {
      account: debitAccount,
      direction: 'debit',
      amountPaise: totalPaise,
      entryType,
    },
  ];

  if (providerPayableCredit > 0) {
    lines.push({
      account: 'provider_payable',
      direction: 'credit',
      amountPaise: providerPayableCredit,
      entryType,
    });
  }

  if (commissionCredit > 0) {
    lines.push({
      account: 'platform_commission',
      direction: 'credit',
      amountPaise: commissionCredit,
      entryType,
    });
  }

  if (gstCredit > 0) {
    lines.push({
      account: 'gst_payable',
      direction: 'credit',
      amountPaise: gstCredit,
      entryType,
    });
  }

  assertBalancedLedger(lines);
  return lines;
}
