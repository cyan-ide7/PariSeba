import { describe, expect, it } from 'vitest';
import {
  CreateBookingBodySchema,
  CreateCouponBodySchema,
  CreateServiceAreaBodySchema,
  PincodeSchema,
  ProviderBankAccountInputSchema,
  RecordPaymentBodySchema,
} from './index.js';

describe('@pariseva/shared full master contracts', () => {
  it('validates pincodes, service areas, and bank IFSC codes', () => {
    expect(PincodeSchema.parse('700001')).toBe('700001');
    expect(() => PincodeSchema.parse('7000')).toThrow();

    expect(
      CreateServiceAreaBodySchema.parse({
        name: 'Kolkata Central',
        areaType: 'city',
        pincodes: ['700001', '700016'],
      }).isActive,
    ).toBe(true);

    expect(() =>
      ProviderBankAccountInputSchema.parse({
        accountHolder: 'Ravi Kumar',
        accountNumber: '1234567890',
        ifsc: 'INVALID',
      }),
    ).toThrow();
  });

  it('enforces whole-paise integers for bookings, payments, and coupons', () => {
    expect(() => RecordPaymentBodySchema.parse({ method: 'cash', amountPaise: 499.5 })).toThrow();

    expect(
      CreateCouponBodySchema.parse({
        code: ' save50 ',
        discountType: 'flat',
        value: 5000,
        startsAt: '2026-12-10T00:00:00.000Z',
        expiresAt: '2026-12-31T23:59:59.000Z',
      }).code,
    ).toBe('SAVE50');

    const booking = CreateBookingBodySchema.parse({
      addressId: '11111111-1111-4111-8111-111111111111',
      categoryId: '22222222-2222-4222-8222-222222222222',
      slotDate: '2026-12-15',
      slotStart: '10:00',
      slotEnd: '11:00',
      items: [{ serviceId: '33333333-3333-4333-8333-333333333333', quantity: 2 }],
    });
    expect(booking.items[0]?.quantity).toBe(2);
  });
});
