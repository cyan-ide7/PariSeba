import {
  AddressLabelSchema,
  ApiClientError,
  BookingStatusSchema,
  GenderSchema,
  LanguageCodeSchema,
  ParisevaApiClient,
  ServiceDetail,
  ServiceOption,
  TicketPrioritySchema,
  TicketStatusSchema,
} from '@pariseva/shared';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  useWindowDimensions: () => ({ width: 390, height: 844 }),
}));

import { showLocalOtpNotification, syncPushDeviceToken } from './push';
import {
  addItemToCart,
  calculateCartCheckoutPricing,
  calculateCartItemUnitPaise,
  calculateCartSubtotalPaise,
  clearCartState,
  ConfirmedTimeslot,
  getCartItemCount,
  getCartItemKey,
  isConfirmedSlotValid,
  isServiceInCart,
  parseStoredCartJson,
  removeCartItem,
  removeServiceFromCart,
  replaceCartWithItem,
  setCartConfirmedSlot,
  updateCartItemQuantity,
  updateCartItemsAreaPricing,
} from './cart';
import { computeResponsiveLayout, getGridItemWidth } from './responsive';
import { hasValidMapCoords } from './components/osmMapTypes';
import { getCustomerApiUrl } from './config';
import {
  buildAddressPayload,
  buildAddressSearchQuery,
  buildProfileUpdatePayload,
  calculateCheckoutPricing,
  calculateServiceDetailPrice,
  doesPlaceMatchTypedAddress,
  estimateEtaMinutes,
  executeWithAuthRefresh,
  extractAddressCoords,
  extractErrorMessage,
  formatCooldown,
  formatPaise,
  formatPartnerEta,
  formatProviderDetails,
  formatProviderExperience,
  formatProviderOriginAndDistance,
  formatProviderReliability,
  formatProviderTier,
  formatSlotRange,
  getBookingOtpDisplayState,
  getBookingOtpStageLabel,
  getDisplayName,
  getLocalizedName,
  getUpcomingDates,
  isSlotSelectable,
  isUnauthorizedError,
  needsWelcomeName,
  normalizeAndValidatePhone,
  resolveInitialScreen,
  resolvePostOtpScreen,
  SessionExpiredError,
  validateOtpCode,
  validatePincode,
} from './helpers';
import { getTranslations, SUPPORTED_LANGUAGES, translations } from './i18n';

describe('Customer App config', () => {
  it('defaults to localhost:4000', () => {
    expect(getCustomerApiUrl({})).toBe('http://localhost:4000');
  });

  it('uses EXPO_PUBLIC_API_URL when configured', () => {
    expect(getCustomerApiUrl({ EXPO_PUBLIC_API_URL: 'http://10.0.2.2:4000' })).toBe(
      'http://10.0.2.2:4000',
    );
  });
});

describe('Customer App i18n', () => {
  it('defines metadata for all supported language codes', () => {
    const codes = SUPPORTED_LANGUAGES.map((item) => item.code);
    expect(codes).toEqual(LanguageCodeSchema.options);
    expect(SUPPORTED_LANGUAGES.map((item) => item.shortLabel)).toEqual(['EN', 'हि', 'বাং']);
  });

  it('provides non-empty translations for en, hi, and bn with matching keys', () => {
    const enKeys = Object.keys(translations.en).sort();

    for (const code of LanguageCodeSchema.options) {
      const dict = getTranslations(code);
      expect(Object.keys(dict).sort()).toEqual(enKeys);
      expect(dict.languageTitle.length).toBeGreaterThan(0);
      expect(dict.welcomeTitle.length).toBeGreaterThan(0);
      expect(dict.footerHealthLabel.length).toBeGreaterThan(0);
      expect(dict.useCurrentLocation.length).toBeGreaterThan(0);
      expect(dict.mapPickerHint.length).toBeGreaterThan(0);
      expect(dict.pinpointOnMapMode.length).toBeGreaterThan(0);
      expect(dict.typeAddressMode.length).toBeGreaterThan(0);
      expect(dict.cityLabel.length).toBeGreaterThan(0);
      expect(dict.cityPlaceholder.length).toBeGreaterThan(0);
      expect(dict.verifyOnMapButton.length).toBeGreaterThan(0);
      expect(dict.verifyingOnMap.length).toBeGreaterThan(0);
      expect(dict.verifiedOnMapLabel.length).toBeGreaterThan(0);
      expect(dict.addressNotFoundError.length).toBeGreaterThan(0);
      expect(dict.addressNotFoundError.toLowerCase()).not.toContain('lat');
      expect(dict.addressNotFoundError.toLowerCase()).not.toContain('lng');
      expect(dict.partnerEtaPrefix.length).toBeGreaterThan(0);
      expect(dict.partnerEtaSuffix.length).toBeGreaterThan(0);
      expect(dict.invalidAddressError.toLowerCase()).not.toContain('lat');
      expect(dict.invalidAddressError.toLowerCase()).not.toContain('lng');
      expect(dict.sendOtp.length).toBeGreaterThan(0);
      expect(dict.termsConsent.length).toBeGreaterThan(0);
      expect(dict.saveProfile.length).toBeGreaterThan(0);
      expect(dict.logout.length).toBeGreaterThan(0);
      expect(dict.bookNow.length).toBeGreaterThan(0);
      expect(dict.addToCart.length).toBeGreaterThan(0);
      expect(dict.tabCart.length).toBeGreaterThan(0);
      expect(dict.confirmTimeslotButton.length).toBeGreaterThan(0);
      expect(dict.timeslotConfirmedLabel.length).toBeGreaterThan(0);
      expect(dict.proceedToCheckoutButton.length).toBeGreaterThan(0);
      expect(dict.placeBookingButton.length).toBeGreaterThan(0);
      expect(dict.chooseProviderTitle.length).toBeGreaterThan(0);
      expect(dict.fastestAvailableProvider.length).toBeGreaterThan(0);
      expect(dict.providerFromPrefix.length).toBeGreaterThan(0);
      expect(dict.providerComingFromPrefix.length).toBeGreaterThan(0);
      expect(dict.providerKmAwaySuffix.length).toBeGreaterThan(0);
      expect(dict.providerJobsDoneSuffix.length).toBeGreaterThan(0);
      expect(dict.providerReliableSuffix.length).toBeGreaterThan(0);
      expect(dict.payAfterServiceNote.length).toBeGreaterThan(0);
      expect(dict.startOtpHelper.length).toBeGreaterThan(0);
      expect(dict.endOtpHelper.length).toBeGreaterThan(0);
      expect(dict.otpPendingNote.length).toBeGreaterThan(0);
      expect(dict.requestDifferentProviderButton.length).toBeGreaterThan(0);
      expect(dict.confirmReassignButton.length).toBeGreaterThan(0);
      expect(dict.reassignSuccessToast.length).toBeGreaterThan(0);
      expect(dict.exportDataButton.length).toBeGreaterThan(0);
      expect(dict.deleteAccountButton.length).toBeGreaterThan(0);
      expect(dict.deliveringToPrefix.length).toBeGreaterThan(0);
      expect(dict.heroHeadline.length).toBeGreaterThan(0);
      expect(dict.fromPricePrefix.length).toBeGreaterThan(0);
      expect(dict.addServiceButton.length).toBeGreaterThan(0);
      expect(dict.addedServiceButton.length).toBeGreaterThan(0);
      expect(dict.verifiedBadge.length).toBeGreaterThan(0);
      expect(dict.partnerHighlightsTitle.length).toBeGreaterThan(0);
      expect(dict.partnerCustomQuoteLabel.length).toBeGreaterThan(0);

      for (const gender of GenderSchema.options) {
        expect(dict.genderOptions[gender].length).toBeGreaterThan(0);
      }
      for (const status of BookingStatusSchema.options) {
        expect(dict.bookingStatusLabels[status].length).toBeGreaterThan(0);
      }
      for (const label of AddressLabelSchema.options) {
        expect(dict.addressLabels[label].length).toBeGreaterThan(0);
      }
      for (const priority of TicketPrioritySchema.options) {
        expect(dict.ticketPriorityLabels[priority].length).toBeGreaterThan(0);
      }
      for (const status of TicketStatusSchema.options) {
        expect(dict.ticketStatusLabels[status].length).toBeGreaterThan(0);
      }
      expect(dict.extraStatusLabels.pending.length).toBeGreaterThan(0);
      expect(dict.extraStatusLabels.approved.length).toBeGreaterThan(0);
      expect(dict.extraStatusLabels.rejected.length).toBeGreaterThan(0);
    }
  });
});

describe('Customer App helpers', () => {
  it('resolves initial and post-OTP screens without a blocking language gate', () => {
    expect(resolveInitialScreen(false)).toBe('login');
    expect(resolveInitialScreen(false, true)).toBe('login');
    expect(resolveInitialScreen(true, false)).toBe('main');
    expect(resolveInitialScreen(true, true)).toBe('welcome');

    expect(needsWelcomeName('')).toBe(true);
    expect(needsWelcomeName('   ')).toBe(true);
    expect(needsWelcomeName('Customer')).toBe(true);
    expect(needsWelcomeName('customer')).toBe(true);
    expect(needsWelcomeName('Asha Devi')).toBe(false);

    expect(resolvePostOtpScreen(true, 'Asha Devi')).toBe('welcome');
    expect(resolvePostOtpScreen(false, 'Customer')).toBe('welcome');
    expect(resolvePostOtpScreen(false, '')).toBe('welcome');
    expect(resolvePostOtpScreen(false, 'Asha Devi')).toBe('main');
  });

  it('normalizes and validates Indian mobile numbers', () => {
    expect(normalizeAndValidatePhone('9876543210')).toEqual({ ok: true, phone: '+919876543210' });
    expect(normalizeAndValidatePhone('+91 98765-43210')).toEqual({
      ok: true,
      phone: '+919876543210',
    });
    expect(normalizeAndValidatePhone('1234567890')).toEqual({ ok: false });
    expect(normalizeAndValidatePhone('98765')).toEqual({ ok: false });
  });

  it('validates 6-digit OTP codes and pincodes', () => {
    expect(validateOtpCode(' 123456 ')).toEqual({ ok: true, otp: '123456' });
    expect(validateOtpCode('12345')).toEqual({ ok: false });
    expect(validateOtpCode('12ab56')).toEqual({ ok: false });

    expect(validatePincode(' 700001 ')).toEqual({ ok: true, pincode: '700001' });
    expect(validatePincode('70001')).toEqual({ ok: false });
    expect(validatePincode('70000a')).toEqual({ ok: false });
  });

  it('builds valid PATCH /v1/me payloads and rejects invalid inputs', () => {
    expect(
      buildProfileUpdatePayload({
        fullName: '  Asha Devi ',
        email: '',
        gender: 'female',
        preferredLanguage: 'hi',
      }),
    ).toEqual({
      ok: true,
      body: {
        fullName: 'Asha Devi',
        email: null,
        gender: 'female',
        preferredLanguage: 'hi',
      },
    });

    expect(
      buildProfileUpdatePayload({
        fullName: '   ',
        email: 'asha@example.com',
        gender: null,
        preferredLanguage: 'en',
      }),
    ).toEqual({ ok: false, field: 'fullName' });

    expect(
      buildProfileUpdatePayload({
        fullName: 'Asha',
        email: 'not-an-email',
        gender: null,
        preferredLanguage: 'bn',
      }),
    ).toEqual({ ok: false, field: 'email' });
  });

  it('validates and builds address creation payloads', () => {
    expect(
      buildAddressPayload({
        label: 'home',
        pincode: '700001',
        houseNo: '4B',
        landmark: '  Near Park ',
        street: 'MG Road',
        lat: '22.5726',
        lng: '88.3639',
        isDefault: true,
      }),
    ).toEqual({
      ok: true,
      body: {
        label: 'home',
        pincode: '700001',
        houseNo: '4B',
        landmark: 'Near Park',
        street: 'MG Road',
        lat: 22.5726,
        lng: 88.3639,
        isDefault: true,
      },
    });

    expect(
      buildAddressPayload({
        label: 'home',
        pincode: '700001',
        houseNo: '4B',
        landmark: '  Near Park ',
        street: 'MG Road',
        lat: 22.5726,
        lng: 88.3639,
        isDefault: true,
      }),
    ).toEqual({
      ok: true,
      body: {
        label: 'home',
        pincode: '700001',
        houseNo: '4B',
        landmark: 'Near Park',
        street: 'MG Road',
        lat: 22.5726,
        lng: 88.3639,
        isDefault: true,
      },
    });

    expect(
      buildAddressPayload({
        label: 'work',
        pincode: '700091',
        city: '  Kolkata ',
        houseNo: '4B',
        landmark: '',
        street: 'Salt Lake Sector 5',
        lat: 22.5726,
        lng: 88.4312,
        isDefault: false,
      }),
    ).toEqual({
      ok: true,
      body: {
        label: 'work',
        pincode: '700091',
        city: 'Kolkata',
        houseNo: '4B',
        landmark: null,
        street: 'Salt Lake Sector 5',
        lat: 22.5726,
        lng: 88.4312,
        isDefault: false,
      },
    });

    expect(
      buildAddressPayload({
        label: 'home',
        pincode: '700001',
        city: '   ',
        houseNo: '4B',
        landmark: '  Near Park ',
        street: 'MG Road',
        lat: 22.5726,
        lng: 88.3639,
        isDefault: true,
      }),
    ).toEqual({
      ok: true,
      body: {
        label: 'home',
        pincode: '700001',
        houseNo: '4B',
        landmark: 'Near Park',
        street: 'MG Road',
        lat: 22.5726,
        lng: 88.3639,
        isDefault: true,
      },
    });

    expect(
      buildAddressPayload({
        label: 'work',
        pincode: '123',
        houseNo: '4B',
        landmark: '',
        street: 'MG Road',
        lat: '22.5',
        lng: '88.3',
        isDefault: false,
      }),
    ).toEqual({ ok: false });

    expect(
      buildAddressPayload({
        label: 'other',
        pincode: '700001',
        houseNo: '4B',
        landmark: '',
        street: 'MG Road',
        lat: 'not-a-number',
        lng: '88.3',
        isDefault: false,
      }),
    ).toEqual({ ok: false });
  });

  it('builds geocoding search queries and matches typed addresses against GeoPlace results', () => {
    expect(buildAddressSearchQuery('  MG Road ', ' Kolkata ', ' 700001 ')).toBe(
      'MG Road, Kolkata, 700001',
    );
    expect(buildAddressSearchQuery('Park Street', '', '700016')).toBe('Park Street, 700016');
    expect(buildAddressSearchQuery('', '  ', '')).toBe('');

    expect(
      doesPlaceMatchTypedAddress(
        {
          displayName: 'MG Road, Kolkata, West Bengal, 700001',
          street: 'MG Road',
          city: 'Kolkata',
          pincode: '700001',
        },
        { street: 'MG Road', city: 'Kolkata', pincode: '700001' },
      ),
    ).toBe(true);

    expect(
      doesPlaceMatchTypedAddress(
        {
          displayName: 'MG Road, Kolkata, West Bengal, 700007',
          street: 'MG Road',
          city: 'Kolkata',
          pincode: '700007',
        },
        { street: 'MG Road', city: 'Kolkata', pincode: '700001' },
      ),
    ).toBe(true);

    expect(
      doesPlaceMatchTypedAddress(
        {
          displayName: 'Kolkata, West Bengal, 700001',
          street: null,
          city: 'Kolkata',
          pincode: '700001',
        },
        { street: 'Zzzbogus999', city: 'Kolkata', pincode: '700001' },
      ),
    ).toBe(false);

    expect(
      doesPlaceMatchTypedAddress(
        {
          displayName: 'MG Road, Bengaluru, Karnataka, 560001',
          street: 'MG Road',
          city: 'Bengaluru',
          pincode: '560001',
        },
        { street: 'MG Road', city: 'Atlantis', pincode: '999999' },
      ),
    ).toBe(false);
  });

  it('formats paise into INR currency strings deterministically', () => {
    expect(formatPaise(0)).toBe('₹0');
    expect(formatPaise(49900)).toBe('₹499');
    expect(formatPaise(49950)).toBe('₹499.50');
    expect(formatPaise(125000)).toBe('₹1,250');
    expect(formatPaise(12500005)).toBe('₹1,25,000.05');
    expect(formatPaise(-5000)).toBe('-₹50');
  });

  it('picks localized catalog names and display names', () => {
    expect(getLocalizedName('AC Repair', 'एसी मरम्मत', 'en')).toBe('AC Repair');
    expect(getLocalizedName('AC Repair', 'एसी मरम्मत', 'hi')).toBe('एसी मरम्मत');
    expect(getLocalizedName('AC Repair', null, 'bn')).toBe('AC Repair');

    expect(getDisplayName('Rohan Sen', '+919876543210', 'Customer')).toBe('Rohan Sen');
    expect(getDisplayName('', '+919876543210', 'Customer')).toBe('+919876543210');
    expect(getDisplayName(null, null, 'Customer')).toBe('Customer');
  });

  it('calculates live service detail pricing with options, quantity, visiting charge, and GST', () => {
    const options: ServiceOption[] = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        serviceId: '22222222-2222-4222-8222-222222222222',
        name: 'Split AC',
        optionType: 'variant',
        priceDeltaPaise: 10000,
        durationDeltaMinutes: 15,
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        serviceId: '22222222-2222-4222-8222-222222222222',
        name: 'Foam Wash',
        optionType: 'addon',
        priceDeltaPaise: 5000,
        durationDeltaMinutes: 10,
      },
    ];

    const pricing = calculateServiceDetailPrice(
      {
        areaPricePaise: 50000,
        visitingChargePaise: 5000,
        gstRateBps: 1800,
        durationMinutes: 45,
      },
      options,
      2,
    );

    expect(pricing).toEqual({
      unitPricePaise: 65000,
      subtotalPaise: 130000,
      visitingChargePaise: 5000,
      gstPaise: 24300,
      totalPaise: 159300,
      totalDurationMinutes: 70,
    });
  });

  it('calculates direct checkout pricing without coupons accurately', () => {
    expect(
      calculateCheckoutPricing({
        unitPricePaise: 60000,
        quantity: 1,
        visitingChargePaise: 5000,
        gstRateBps: 1800,
      }),
    ).toEqual({
      subtotalPaise: 60000,
      visitingChargePaise: 5000,
      gstPaise: 11700,
      totalPaise: 76700,
    });

    expect(
      calculateCheckoutPricing({
        unitPricePaise: 25000,
        quantity: 2,
        visitingChargePaise: 0,
        gstRateBps: 1800,
      }),
    ).toEqual({
      subtotalPaise: 50000,
      visitingChargePaise: 0,
      gstPaise: 9000,
      totalPaise: 59000,
    });
  });

  it('formats provider transparency cards and handles optional metrics', () => {
    expect(formatProviderTier('bronze')).toBe('Bronze');
    expect(formatProviderTier('silver')).toBe('Silver');
    expect(formatProviderTier('gold')).toBe('Gold');

    expect(
      formatProviderOriginAndDistance('Salt Lake', 3.24, {
        fromPrefix: translations.en.providerFromPrefix,
        kmAwaySuffix: translations.en.providerKmAwaySuffix,
      }),
    ).toBe('From Salt Lake · 3.2 km away');

    expect(
      formatProviderOriginAndDistance('Salt Lake', 3.0, {
        fromPrefix: translations.en.providerComingFromPrefix,
        kmAwaySuffix: translations.en.providerKmAwaySuffix,
      }),
    ).toBe('Coming from Salt Lake · 3 km away');

    expect(
      formatProviderOriginAndDistance(null, 4.5, {
        fromPrefix: translations.en.providerFromPrefix,
        kmAwaySuffix: translations.en.providerKmAwaySuffix,
      }),
    ).toBe('4.5 km away');

    expect(
      formatProviderOriginAndDistance(null, null, {
        fromPrefix: translations.en.providerFromPrefix,
        kmAwaySuffix: translations.en.providerKmAwaySuffix,
      }),
    ).toBeNull();

    expect(formatProviderExperience(48, translations.en.providerJobsDoneSuffix)).toBe(
      '48 jobs done',
    );
    expect(formatProviderReliability(4.8, 98, translations.en.providerReliableSuffix)).toBe(
      '★ 4.8 · 98% reliable',
    );
    expect(formatProviderReliability(4.5, undefined, translations.en.providerReliableSuffix)).toBe(
      '★ 4.5',
    );

    expect(
      formatProviderDetails(
        {
          tier: 'gold',
          avgRating: 4.9,
          completedJobs: 120,
          reliabilityPercent: 99,
          originAreaName: 'New Town',
          distanceKm: 2.6,
        },
        {
          fromPrefix: translations.en.providerFromPrefix,
          kmAwaySuffix: translations.en.providerKmAwaySuffix,
          jobsDoneSuffix: translations.en.providerJobsDoneSuffix,
          reliableSuffix: translations.en.providerReliableSuffix,
        },
      ),
    ).toEqual({
      tierLabel: 'Gold',
      originDistanceText: 'From New Town · 2.6 km away',
      experienceText: '120 jobs done',
      reliabilityText: '★ 4.9 · 99% reliable',
    });
  });

  it('resolves staged OTP display states and helper labels by booking status', () => {
    const labels = {
      startOtpHelper: translations.en.startOtpHelper,
      endOtpHelper: translations.en.endOtpHelper,
      otpPendingNote: translations.en.otpPendingNote,
    };

    for (const status of ['requested', 'confirmed', 'assigned'] as const) {
      const state = getBookingOtpDisplayState({ status, startOtp: null, endOtp: null });
      expect(state).toEqual({ stage: 'pending_reveal', startOtp: null, endOtp: null });
      expect(getBookingOtpStageLabel(state.stage, labels)).toBe(translations.en.otpPendingNote);
    }

    const onTheWayWithOtp = getBookingOtpDisplayState({
      status: 'on_the_way',
      startOtp: '4829',
      endOtp: null,
    });
    expect(onTheWayWithOtp).toEqual({ stage: 'start_otp', startOtp: '4829', endOtp: null });
    expect(getBookingOtpStageLabel(onTheWayWithOtp.stage, labels)).toBe(
      translations.en.startOtpHelper,
    );

    const arrivedWithOtp = getBookingOtpDisplayState({
      status: 'arrived',
      startOtp: '4829',
      endOtp: null,
    });
    expect(arrivedWithOtp).toEqual({ stage: 'start_otp', startOtp: '4829', endOtp: null });
    expect(getBookingOtpStageLabel(arrivedWithOtp.stage, labels)).toBe(
      translations.en.startOtpHelper,
    );

    const inProgressWithEndOtp = getBookingOtpDisplayState({
      status: 'in_progress',
      startOtp: '4829',
      endOtp: '9137',
    });
    expect(inProgressWithEndOtp).toEqual({ stage: 'end_otp', startOtp: null, endOtp: '9137' });
    expect(getBookingOtpStageLabel(inProgressWithEndOtp.stage, labels)).toBe(
      translations.en.endOtpHelper,
    );

    for (const status of ['completed', 'cancelled'] as const) {
      const finishedState = getBookingOtpDisplayState({
        status,
        startOtp: '4829',
        endOtp: '9137',
      });
      expect(finishedState).toEqual({ stage: 'none', startOtp: null, endOtp: null });
      expect(getBookingOtpStageLabel(finishedState.stage, labels)).toBeNull();
    }
  });

  it('generates upcoming dates, formats slots, and estimates ETA', () => {
    const start = new Date(2026, 11, 12);
    expect(getUpcomingDates(3, start)).toEqual(['2026-12-12', '2026-12-13', '2026-12-14']);
    expect(formatSlotRange({ slotStart: '09:00', slotEnd: '10:00' })).toBe('09:00 – 10:00');
    expect(isSlotSelectable({ slotStart: '09:00', slotEnd: '10:00', remainingCapacity: 2 })).toBe(
      true,
    );
    expect(isSlotSelectable({ slotStart: '09:00', slotEnd: '10:00', remainingCapacity: 0 })).toBe(
      false,
    );

    expect(estimateEtaMinutes(22.5726, 88.3639, 22.5726, 88.3639)).toBe(1);
    expect(estimateEtaMinutes(22.5726, 88.3639, 22.62, 88.42)).toBeGreaterThan(5);
    expect(extractAddressCoords({ lat: 22.5, lng: 88.3 })).toEqual({ lat: 22.5, lng: 88.3 });
    expect(extractAddressCoords(null)).toEqual({ lat: 0, lng: 0 });
    expect(hasValidMapCoords(22.5726, 88.3639)).toBe(true);
    expect(hasValidMapCoords(0, 0)).toBe(false);
    expect(hasValidMapCoords(null, 88.3639)).toBe(false);
    expect(
      formatPartnerEta(translations.en.partnerEtaPrefix, 8, translations.en.partnerEtaSuffix),
    ).toBe('Partner is ~8 mins away');
    expect(
      formatPartnerEta(translations.hi.partnerEtaPrefix, 5, translations.hi.partnerEtaSuffix),
    ).toBe('पार्टनर लगभग 5 मिनट दूर हैं');
  });

  it('formats resend cooldown seconds', () => {
    expect(formatCooldown(30)).toBe('30s');
    expect(formatCooldown(75)).toBe('1:15');
    expect(formatCooldown(-5)).toBe('0s');
  });

  it('extracts error messages and identifies 401 errors', () => {
    const unauthorized = new ApiClientError(401, {
      code: 'UNAUTHORIZED',
      message: 'Token expired',
    });
    expect(isUnauthorizedError(unauthorized)).toBe(true);
    expect(isUnauthorizedError(new Error('Network down'))).toBe(false);
    expect(extractErrorMessage(unauthorized, 'Fallback')).toBe('Token expired');
    expect(extractErrorMessage('unknown', 'Fallback')).toBe('Fallback');
  });

  it('refreshes tokens once on 401 and retries the operation', async () => {
    const onTokensRefreshed = vi.fn().mockResolvedValue(undefined);
    const onSessionExpired = vi.fn().mockResolvedValue(undefined);
    const refreshedPair = { accessToken: 'new-access', refreshToken: 'new-refresh' };

    const operation = vi
      .fn<(client: ParisevaApiClient) => Promise<string>>()
      .mockRejectedValueOnce(new ApiClientError(401, { code: 'UNAUTHORIZED', message: 'Expired' }))
      .mockResolvedValueOnce('ok-profile');

    const mockRefresh = vi.fn().mockResolvedValue(refreshedPair);
    const createClient = (token?: string) =>
      ({
        token,
        refreshTokens: mockRefresh,
      }) as unknown as ParisevaApiClient;

    const result = await executeWithAuthRefresh(
      {
        createClient,
        tokens: { accessToken: 'old-access', refreshToken: 'old-refresh' },
        onTokensRefreshed,
        onSessionExpired,
      },
      operation,
    );

    expect(result).toBe('ok-profile');
    expect(mockRefresh).toHaveBeenCalledWith({ refreshToken: 'old-refresh' });
    expect(onTokensRefreshed).toHaveBeenCalledWith(refreshedPair);
    expect(onSessionExpired).not.toHaveBeenCalled();
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('clears session and throws SessionExpiredError when refresh fails', async () => {
    const onTokensRefreshed = vi.fn().mockResolvedValue(undefined);
    const onSessionExpired = vi.fn().mockResolvedValue(undefined);

    const createClient = () =>
      ({
        refreshTokens: vi
          .fn()
          .mockRejectedValue(
            new ApiClientError(401, { code: 'INVALID_REFRESH_TOKEN', message: 'Revoked' }),
          ),
      }) as unknown as ParisevaApiClient;

    await expect(
      executeWithAuthRefresh(
        {
          createClient,
          tokens: { accessToken: 'old-access', refreshToken: 'bad-refresh' },
          onTokensRefreshed,
          onSessionExpired,
        },
        async () => {
          throw new ApiClientError(401, { code: 'UNAUTHORIZED', message: 'Expired' });
        },
      ),
    ).rejects.toBeInstanceOf(SessionExpiredError);

    expect(onTokensRefreshed).not.toHaveBeenCalled();
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('rethrows non-401 errors without attempting token refresh', async () => {
    const onTokensRefreshed = vi.fn().mockResolvedValue(undefined);
    const onSessionExpired = vi.fn().mockResolvedValue(undefined);
    const refreshTokens = vi.fn();

    await expect(
      executeWithAuthRefresh(
        {
          createClient: () => ({ refreshTokens }) as unknown as ParisevaApiClient,
          tokens: { accessToken: 'access', refreshToken: 'refresh' },
          onTokensRefreshed,
          onSessionExpired,
        },
        async () => {
          throw new ApiClientError(500, { code: 'SERVER_ERROR', message: 'Boom' });
        },
      ),
    ).rejects.toThrow('Boom');

    expect(refreshTokens).not.toHaveBeenCalled();
    expect(onTokensRefreshed).not.toHaveBeenCalled();
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('preserves stored session on transient network error during token refresh', async () => {
    const onTokensRefreshed = vi.fn().mockResolvedValue(undefined);
    const onSessionExpired = vi.fn().mockResolvedValue(undefined);

    const createClient = () =>
      ({
        refreshTokens: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
      }) as unknown as ParisevaApiClient;

    await expect(
      executeWithAuthRefresh(
        {
          createClient,
          tokens: { accessToken: 'old-access', refreshToken: 'valid-refresh' },
          onTokensRefreshed,
          onSessionExpired,
        },
        async () => {
          throw new ApiClientError(401, { code: 'UNAUTHORIZED', message: 'Expired' });
        },
      ),
    ).rejects.toThrow('Failed to fetch');

    expect(onTokensRefreshed).not.toHaveBeenCalled();
    expect(onSessionExpired).not.toHaveBeenCalled();
  });
});

describe('Customer App cart & confirmed timeslot helpers', () => {
  const CAT_AC = '10000000-0000-4000-8000-000000000001';
  const CAT_PLUMBING = '10000000-0000-4000-8000-000000000002';
  const AREA_1 = '20000000-0000-4000-8000-000000000001';
  const AREA_2 = '20000000-0000-4000-8000-000000000002';
  const ADDR_1 = '30000000-0000-4000-8000-000000000001';
  const SVC_AC_CLEAN = '40000000-0000-4000-8000-000000000001';
  const SVC_AC_GAS = '40000000-0000-4000-8000-000000000002';
  const SVC_TAP_REPAIR = '40000000-0000-4000-8000-000000000003';
  const OPT_SPLIT = '50000000-0000-4000-8000-000000000001';
  const OPT_FOAM = '50000000-0000-4000-8000-000000000002';

  const acCleanService: ServiceDetail = {
    id: SVC_AC_CLEAN,
    categoryId: CAT_AC,
    slug: 'ac-service',
    nameEn: 'AC Jet Service',
    nameLocal: null,
    description: 'Complete AC cleaning',
    durationMinutes: 60,
    gstRateBps: 1800,
    visitingChargePaise: 5000,
    areaPricePaise: 50000,
    isActive: true,
    inclusions: ['Filter wash'],
    exclusions: [],
    faqs: [],
    options: [
      {
        id: OPT_SPLIT,
        serviceId: SVC_AC_CLEAN,
        name: 'Split AC',
        optionType: 'variant',
        priceDeltaPaise: 10000,
        durationDeltaMinutes: 15,
      },
      {
        id: OPT_FOAM,
        serviceId: SVC_AC_CLEAN,
        name: 'Foam Wash',
        optionType: 'addon',
        priceDeltaPaise: 5000,
        durationDeltaMinutes: 10,
      },
    ],
  };

  const acGasService: ServiceDetail = {
    id: SVC_AC_GAS,
    categoryId: CAT_AC,
    slug: 'ac-gas-refill',
    nameEn: 'AC Gas Refill',
    nameLocal: null,
    description: 'Full refrigerant top-up',
    durationMinutes: 45,
    gstRateBps: 1800,
    visitingChargePaise: 8000,
    areaPricePaise: 150000,
    isActive: true,
    inclusions: [],
    exclusions: [],
    faqs: [],
    options: [],
  };

  const tapRepairService: ServiceDetail = {
    id: SVC_TAP_REPAIR,
    categoryId: CAT_PLUMBING,
    slug: 'tap-repair',
    nameEn: 'Tap Repair',
    nameLocal: null,
    description: 'Fix leaking tap',
    durationMinutes: 30,
    gstRateBps: 1800,
    visitingChargePaise: 3000,
    areaPricePaise: 25000,
    isActive: true,
    inclusions: [],
    exclusions: [],
    faqs: [],
    options: [],
  };

  it('adds items within the same category idempotently at quantity 1 and rejects different categories', () => {
    let cart = clearCartState();
    expect(getCartItemCount(cart)).toBe(0);
    expect(calculateCartSubtotalPaise(cart)).toBe(0);

    const add1 = addItemToCart(cart, {
      service: acCleanService,
      quantity: 1,
      selectedOptionIds: [OPT_FOAM, OPT_SPLIT],
      areaId: AREA_1,
      addedAt: '2026-12-13T08:00:00Z',
    });
    expect(add1.ok).toBe(true);
    if (!add1.ok) {
      throw new Error('Expected add1 to succeed');
    }
    cart = add1.cart;
    expect(cart.categoryId).toBe(CAT_AC);
    expect(cart.areaId).toBe(AREA_1);
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]?.quantity).toBe(1);
    expect(cart.items[0]?.selectedOptionIds).toEqual([OPT_SPLIT, OPT_FOAM]);
    expect(calculateCartItemUnitPaise(cart.items[0]!)).toBe(65000);
    expect(isServiceInCart(cart, SVC_AC_CLEAN)).toBe(true);

    // Adding same service with same options (different input order) keeps quantity at 1 idempotently
    const addSame = addItemToCart(cart, {
      service: acCleanService,
      quantity: 2,
      selectedOptionIds: [OPT_SPLIT, OPT_FOAM],
      areaId: AREA_1,
    });
    expect(addSame.ok).toBe(true);
    if (!addSame.ok) {
      throw new Error('Expected addSame to succeed');
    }
    cart = addSame.cart;
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]?.quantity).toBe(1);

    // Adding another service in the same category appends cleanly
    const addSecond = addItemToCart(cart, {
      service: acGasService,
      quantity: 1,
      selectedOptionIds: [],
      areaId: AREA_1,
    });
    expect(addSecond.ok).toBe(true);
    if (!addSecond.ok) {
      throw new Error('Expected addSecond to succeed');
    }
    cart = addSecond.cart;
    expect(cart.items).toHaveLength(2);
    expect(getCartItemCount(cart)).toBe(2);
    expect(calculateCartSubtotalPaise(cart)).toBe(65000 + 150000);

    // Adding a service from a different category returns category_mismatch
    const mismatch = addItemToCart(cart, {
      service: tapRepairService,
      quantity: 1,
      selectedOptionIds: [],
      areaId: AREA_1,
    });
    expect(mismatch.ok).toBe(false);
    if (mismatch.ok) {
      throw new Error('Expected mismatch');
    }
    expect(mismatch.reason).toBe('category_mismatch');
    expect(mismatch.cart.items).toHaveLength(2);

    // Replacing cart switches category, normalizes quantity to 1, and clears confirmed slot
    const replaced = replaceCartWithItem({
      service: tapRepairService,
      quantity: 2,
      selectedOptionIds: [],
      areaId: AREA_1,
      addedAt: '2026-12-13T08:10:00Z',
    });
    expect(replaced.categoryId).toBe(CAT_PLUMBING);
    expect(replaced.confirmedSlot).toBeNull();
    expect(replaced.items[0]?.quantity).toBe(1);
    expect(getCartItemCount(replaced)).toBe(1);
    expect(calculateCartSubtotalPaise(replaced)).toBe(25000);
  });

  it('keeps single quantity on updates, removes items, and resets cart when empty', () => {
    const first = addItemToCart(clearCartState(), {
      service: acCleanService,
      quantity: 1,
      selectedOptionIds: [OPT_SPLIT],
      areaId: AREA_1,
    });
    if (!first.ok) {
      throw new Error('Expected first add to succeed');
    }
    const second = addItemToCart(first.cart, {
      service: acGasService,
      quantity: 1,
      selectedOptionIds: [],
      areaId: AREA_1,
    });
    if (!second.ok) {
      throw new Error('Expected second add to succeed');
    }
    let cart = second.cart;
    const cleanKey = getCartItemKey(SVC_AC_CLEAN, [OPT_SPLIT]);
    const gasKey = getCartItemKey(SVC_AC_GAS, []);

    cart = updateCartItemQuantity(cart, cleanKey, 25);
    expect(cart.items.find((i) => i.service.id === SVC_AC_CLEAN)?.quantity).toBe(1);

    cart = updateCartItemQuantity(cart, cleanKey, 0);
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]?.service.id).toBe(SVC_AC_GAS);

    cart = removeServiceFromCart(cart, SVC_AC_GAS);
    expect(cart).toEqual(clearCartState());

    cart = removeCartItem(cart, gasKey);
    expect(cart).toEqual(clearCartState());
  });

  it('locks, validates, and updates confirmed timeslots and area pricing', () => {
    const emptySlotAttempt = setCartConfirmedSlot(clearCartState(), {
      addressId: ADDR_1,
      areaId: AREA_1,
      categoryId: CAT_AC,
      slotDate: '2026-12-14',
      slotStart: '10:00',
      slotEnd: '11:00',
    });
    expect(emptySlotAttempt.confirmedSlot).toBeNull();

    const added = addItemToCart(clearCartState(), {
      service: acCleanService,
      quantity: 1,
      selectedOptionIds: [],
      areaId: AREA_1,
    });
    if (!added.ok) {
      throw new Error('Expected add to succeed');
    }
    let cart = added.cart;
    expect(isConfirmedSlotValid(cart)).toBe(false);

    // Mismatched category slot is ignored
    const mismatchedSlot: ConfirmedTimeslot = {
      addressId: ADDR_1,
      areaId: AREA_1,
      categoryId: CAT_PLUMBING,
      slotDate: '2026-12-14',
      slotStart: '10:00',
      slotEnd: '11:00',
    };
    cart = setCartConfirmedSlot(cart, mismatchedSlot);
    expect(cart.confirmedSlot).toBeNull();

    const validSlot: ConfirmedTimeslot = {
      addressId: ADDR_1,
      areaId: AREA_1,
      categoryId: CAT_AC,
      slotDate: '2026-12-14',
      slotStart: '10:00',
      slotEnd: '11:00',
    };
    cart = setCartConfirmedSlot(cart, validSlot);
    expect(isConfirmedSlotValid(cart)).toBe(true);
    expect(cart.confirmedSlot).toEqual(validSlot);

    // Refreshing area pricing for a different area clears stale confirmed slot
    const updatedService: ServiceDetail = { ...acCleanService, areaPricePaise: 55000 };
    const refreshed = updateCartItemsAreaPricing(
      cart,
      new Map([[SVC_AC_CLEAN, updatedService]]),
      AREA_2,
    );
    expect(refreshed.areaId).toBe(AREA_2);
    expect(refreshed.items[0]?.service.areaPricePaise).toBe(55000);
    expect(refreshed.confirmedSlot).toBeNull();

    // Clearing slot explicitly
    const clearedSlotCart = setCartConfirmedSlot(cart, null);
    expect(clearedSlotCart.confirmedSlot).toBeNull();
    expect(isConfirmedSlotValid(clearedSlotCart)).toBe(false);
  });

  it('computes multi-item checkout pricing with max visiting charge and GST', () => {
    const first = addItemToCart(clearCartState(), {
      service: acCleanService,
      quantity: 2,
      selectedOptionIds: [],
      areaId: AREA_1,
    });
    if (!first.ok) {
      throw new Error('Expected first add');
    }
    const second = addItemToCart(first.cart, {
      service: acGasService,
      quantity: 1,
      selectedOptionIds: [],
      areaId: AREA_1,
    });
    if (!second.ok) {
      throw new Error('Expected second add');
    }

    const pricing = calculateCartCheckoutPricing(second.cart);
    // Single-service quantity = 1:
    // Subtotal: 50000 + 150000 = 200000
    // Visiting charge: max(5000, 8000) = 8000
    // Taxable = 200000 + 8000 = 208000
    // Proportional GST at 18% (1800 bps):
    // item1 (50000/200000 = 0.25) -> 52000 -> 9360
    // item2 (150000/200000 = 0.75) -> 156000 -> 28080 -> total GST = 37440
    expect(pricing).toEqual({
      subtotalPaise: 200000,
      visitingChargePaise: 8000,
      gstPaise: 37440,
      totalPaise: 245440,
    });
  });

  it('computes partner-custom-price checkout summary and falls back cleanly', () => {
    const first = addItemToCart(clearCartState(), {
      service: acCleanService,
      selectedOptionIds: [OPT_SPLIT],
      areaId: AREA_1,
    });
    if (!first.ok) {
      throw new Error('Expected first add');
    }
    const cartWithOption = first.cart;

    // 1. Partner with serviceOfferings: base 42000 + Split AC option (+10000) = 52000 subtotal
    const withOfferings = calculateCartCheckoutPricing(cartWithOption, {
      estimatedSubtotalPaise: 42000,
      serviceOfferings: [
        {
          serviceId: SVC_AC_CLEAN,
          customPricePaise: 42000,
          customDurationMinutes: 50,
          customNotes: 'Includes anti-fungal coil spray',
        },
      ],
    });
    // Visiting 5000, taxable = 57000, GST 18% = 10260, total = 67260
    expect(withOfferings).toEqual({
      subtotalPaise: 52000,
      visitingChargePaise: 5000,
      gstPaise: 10260,
      totalPaise: 67260,
    });

    // 2. Partner with estimatedSubtotalPaise only (no serviceOfferings array): 40000 + 10000 option = 50000
    const withSubtotalOnly = calculateCartCheckoutPricing(cartWithOption, {
      estimatedSubtotalPaise: 40000,
    });
    // Visiting 5000, taxable = 55000, GST 18% = 9900, total = 64900
    expect(withSubtotalOnly).toEqual({
      subtotalPaise: 50000,
      visitingChargePaise: 5000,
      gstPaise: 9900,
      totalPaise: 64900,
    });

    // 3. Fallback when provider is null or has null estimatedSubtotalPaise (area price 50000 + 10000 = 60000)
    const autoAssign = calculateCartCheckoutPricing(cartWithOption, null);
    const unpricedProvider = calculateCartCheckoutPricing(cartWithOption, {
      estimatedSubtotalPaise: null,
    });
    expect(autoAssign).toEqual({
      subtotalPaise: 60000,
      visitingChargePaise: 5000,
      gstPaise: 11700,
      totalPaise: 76700,
    });
    expect(unpricedProvider).toEqual(autoAssign);
  });

  it('safely parses stored cart JSON, normalizes legacy quantity to 1, and discards corrupted payloads', () => {
    const added = addItemToCart(clearCartState(), {
      service: acCleanService,
      quantity: 2,
      selectedOptionIds: [OPT_FOAM],
      areaId: AREA_1,
      addedAt: '2026-12-13T08:00:00Z',
    });
    if (!added.ok) {
      throw new Error('Expected add');
    }
    const confirmed = setCartConfirmedSlot(added.cart, {
      addressId: ADDR_1,
      areaId: AREA_1,
      categoryId: CAT_AC,
      slotDate: '2026-12-14',
      slotStart: '09:00',
      slotEnd: '10:00',
    });

    // Simulate legacy stored payload with quantity: 3
    const legacyPayload = {
      ...confirmed,
      items: confirmed.items.map((item) => ({ ...item, quantity: 3 })),
    };
    const restored = parseStoredCartJson(JSON.stringify(legacyPayload));
    expect(restored.items).toHaveLength(1);
    expect(restored.items[0]?.quantity).toBe(1);
    expect(restored.confirmedSlot).toEqual(confirmed.confirmedSlot);

    expect(parseStoredCartJson(null)).toEqual(clearCartState());
    expect(parseStoredCartJson('not-json')).toEqual(clearCartState());
    expect(parseStoredCartJson(JSON.stringify({ items: [{ bad: true }] }))).toEqual(
      clearCartState(),
    );
  });
});

describe('Responsive Multi-Breakpoint Layout Helpers', () => {
  it('computes compact (<380px), mobile (380-767px), and tablet/desktop (>=768px) layouts', () => {
    const compact = computeResponsiveLayout(360, 780);
    expect(compact.breakpoint).toBe('compact');
    expect(compact.isCompact).toBe(true);
    expect(compact.isSplitPane).toBe(false);
    expect(compact.columns).toBe(2);
    expect(compact.horizontalPadding).toBe(12);

    const mobile = computeResponsiveLayout(390, 844);
    expect(mobile.breakpoint).toBe('mobile');
    expect(mobile.isMobile).toBe(true);
    expect(mobile.isSplitPane).toBe(false);
    expect(mobile.columns).toBe(2);
    expect(mobile.horizontalPadding).toBe(16);

    const wideMobile = computeResponsiveLayout(600, 900);
    expect(wideMobile.breakpoint).toBe('mobile');
    expect(wideMobile.columns).toBe(3);
    expect(wideMobile.isSplitPane).toBe(false);

    const tablet = computeResponsiveLayout(768, 1024);
    expect(tablet.breakpoint).toBe('tablet');
    expect(tablet.isTablet).toBe(true);
    expect(tablet.isDesktop).toBe(false);
    expect(tablet.isSplitPane).toBe(true);
    expect(tablet.columns).toBe(3);
    expect(tablet.contentMaxWidth).toBe(1080);
    expect(tablet.horizontalPadding).toBe(24);

    const desktop = computeResponsiveLayout(1280, 900);
    expect(desktop.breakpoint).toBe('tablet');
    expect(desktop.isDesktop).toBe(true);
    expect(desktop.isSplitPane).toBe(true);
    expect(desktop.columns).toBe(4);
    expect(desktop.contentMaxWidth).toBe(1080);

    // Verify grid item width fits cleanly inside 360px screen without overflow
    const innerWidth360 = 360 - compact.horizontalPadding * 2 - compact.cardPadding * 2;
    const itemWidth360 = getGridItemWidth(innerWidth360, compact.columns, compact.gridGap);
    expect(
      itemWidth360 * compact.columns + compact.gridGap * (compact.columns - 1),
    ).toBeLessThanOrEqual(innerWidth360);
  });
});

describe('Push Notification Token Registration', () => {
  it('registers Expo push token on Android and skips web', async () => {
    const registerDeviceToken = vi.fn().mockResolvedValue({ success: true });
    const mockNotifications = {
      AndroidImportance: { MAX: 5 },
      setNotificationHandler: vi.fn(),
      setNotificationChannelAsync: vi.fn().mockResolvedValue(null),
      getPermissionsAsync: vi.fn().mockResolvedValue({ status: 'undetermined' }),
      requestPermissionsAsync: vi.fn().mockResolvedValue({ status: 'granted' }),
      getExpoPushTokenAsync: vi.fn().mockResolvedValue({ data: 'ExponentPushToken[cust-123]' }),
    };

    const webToken = await syncPushDeviceToken(
      { registerDeviceToken },
      { platformOs: 'web', notificationsModule: mockNotifications as never },
    );
    expect(webToken).toBeNull();
    expect(registerDeviceToken).not.toHaveBeenCalled();

    const androidToken = await syncPushDeviceToken(
      { registerDeviceToken },
      {
        platformOs: 'android',
        projectId: 'proj-1',
        notificationsModule: mockNotifications as never,
      },
    );
    expect(androidToken).toBe('ExponentPushToken[cust-123]');
    expect(mockNotifications.setNotificationChannelAsync).toHaveBeenCalledTimes(1);
    expect(registerDeviceToken).toHaveBeenCalledWith({
      platform: 'android',
      fcmToken: 'ExponentPushToken[cust-123]',
    });
  });

  it('schedules a local notification popup for test OTP on Android', async () => {
    const scheduleNotificationAsync = vi.fn().mockResolvedValue('notif-1');
    const mockNotifications = {
      AndroidImportance: { MAX: 5 },
      setNotificationHandler: vi.fn(),
      setNotificationChannelAsync: vi.fn().mockResolvedValue(null),
      getPermissionsAsync: vi.fn().mockResolvedValue({ status: 'granted' }),
      requestPermissionsAsync: vi.fn().mockResolvedValue({ status: 'granted' }),
      getExpoPushTokenAsync: vi.fn(),
      scheduleNotificationAsync,
    };

    const webShown = await showLocalOtpNotification('+919876543210', '123456', {
      platformOs: 'web',
      notificationsModule: mockNotifications as never,
    });
    expect(webShown).toBe(false);
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();

    const androidShown = await showLocalOtpNotification('+919876543210', '123456', {
      platformOs: 'android',
      notificationsModule: mockNotifications as never,
    });
    expect(androidShown).toBe(true);
    expect(scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({
          body: 'Your OTP for +919876543210 is 123456',
        }),
        trigger: null,
      }),
    );
  });
});
