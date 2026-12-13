import {
  Address,
  AvailableProviderSummary,
  BookingDetail,
  CreateBookingBodySchema,
  LanguageCode,
  ServiceDetail,
} from '@pariseva/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  calculateCartCheckoutPricing,
  calculateCartItemUnitPaise,
  CustomerCartState,
  getCartItemKey,
  isConfirmedSlotValid,
} from '../cart';
import {
  AuthedRunner,
  extractErrorMessage,
  formatPaise,
  formatProviderDetails,
  getLocalizedName,
  SessionExpiredError,
  ShowToastFn,
} from '../helpers';
import { CustomerTranslations } from '../i18n';
import { COLORS, sharedStyles } from '../theme';

interface CheckoutScreenProps {
  t: CustomerTranslations;
  language: LanguageCode;
  cart: CustomerCartState;
  runAuthed: AuthedRunner;
  onBack: () => void;
  onRefreshAreaPricing: (
    detailsByServiceId: ReadonlyMap<string, ServiceDetail>,
    areaId: string,
  ) => void;
  onBookingCreated: (booking: BookingDetail) => void;
  onShowToast: ShowToastFn;
}

export function CheckoutScreen({
  t,
  language,
  cart,
  runAuthed,
  onBack,
  onRefreshAreaPricing,
  onBookingCreated,
  onShowToast,
}: CheckoutScreenProps) {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);

  const [providers, setProviders] = useState<AvailableProviderSummary[]>([]);
  const [loadingProviders, setLoadingProviders] = useState(false);
  const [providersError, setProvidersError] = useState<string | null>(null);
  const [preferredProviderId, setPreferredProviderId] = useState<string | undefined>(undefined);

  const [notes, setNotes] = useState('');
  const [placingBooking, setPlacingBooking] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const confirmedSlot = cart.confirmedSlot;
  const confirmedAddress = useMemo(
    () =>
      confirmedSlot ? (addresses.find((a) => a.id === confirmedSlot.addressId) ?? null) : null,
    [addresses, confirmedSlot],
  );

  // Load saved addresses on mount
  useEffect(() => {
    let mounted = true;
    async function loadInitial() {
      setLoadingInitial(true);
      try {
        const addrList = await runAuthed((client) => client.listAddresses());
        if (!mounted) {
          return;
        }
        setAddresses(addrList);
      } catch (err) {
        if (mounted && !(err instanceof SessionExpiredError)) {
          const msg = extractErrorMessage(err, t.genericError);
          setCheckoutError(msg);
          onShowToast('error', msg);
        }
      } finally {
        if (mounted) {
          setLoadingInitial(false);
        }
      }
    }
    void loadInitial();
    return () => {
      mounted = false;
    };
  }, [onShowToast, runAuthed, t.genericError]);

  // Fetch available providers once address & slot are present on Checkout
  useEffect(() => {
    if (loadingInitial || !confirmedSlot) {
      return;
    }

    const activeSlot = confirmedSlot;
    let mounted = true;
    setLoadingProviders(true);
    setProvidersError(null);

    void runAuthed((client) =>
      client.listAvailableProviders({
        areaId: activeSlot.areaId,
        categoryId: activeSlot.categoryId,
        slotDate: activeSlot.slotDate,
        slotStart: activeSlot.slotStart,
        lat: confirmedAddress?.lat,
        lng: confirmedAddress?.lng,
      }),
    )
      .then((list) => {
        if (!mounted) {
          return;
        }
        setProviders(list);
        setPreferredProviderId((prev) =>
          prev && list.some((p) => p.providerId === prev) ? prev : undefined,
        );
      })
      .catch((err) => {
        if (mounted && !(err instanceof SessionExpiredError)) {
          setProviders([]);
          setProvidersError(extractErrorMessage(err, t.genericError));
        }
      })
      .finally(() => {
        if (mounted) {
          setLoadingProviders(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [
    confirmedAddress?.lat,
    confirmedAddress?.lng,
    confirmedSlot,
    loadingInitial,
    runAuthed,
    t.genericError,
  ]);

  // Ensure cart items have area-specific pricing matching the confirmedSlot's areaId
  const serviceIdsKey = useMemo(
    () =>
      Array.from(new Set(cart.items.map((item) => item.service.id)))
        .sort()
        .join(','),
    [cart.items],
  );
  const needsAreaPriceRefresh = useMemo(
    () =>
      Boolean(
        confirmedSlot &&
        cart.items.length > 0 &&
        (confirmedSlot.areaId !== cart.areaId ||
          cart.items.some((item) => item.service.areaPricePaise == null)),
      ),
    [cart.areaId, cart.items, confirmedSlot],
  );

  useEffect(() => {
    if (!confirmedSlot || !needsAreaPriceRefresh || !serviceIdsKey) {
      return;
    }
    const targetAreaId = confirmedSlot.areaId;
    const uniqueIds = serviceIdsKey.split(',').filter(Boolean);
    let mounted = true;

    void Promise.all(
      uniqueIds.map((svcId) => runAuthed((client) => client.getServiceDetail(svcId, targetAreaId))),
    )
      .then((details) => {
        if (!mounted) {
          return;
        }
        const detailMap = new Map<string, ServiceDetail>();
        for (const detail of details) {
          detailMap.set(detail.id, detail);
        }
        onRefreshAreaPricing(detailMap, targetAreaId);
      })
      .catch(() => {
        // Keep existing cached details if area lookup fails.
      });

    return () => {
      mounted = false;
    };
  }, [confirmedSlot, needsAreaPriceRefresh, onRefreshAreaPricing, runAuthed, serviceIdsKey]);

  const checkoutPricing = useMemo(() => calculateCartCheckoutPricing(cart), [cart]);

  const handlePlaceBooking = useCallback(async () => {
    setCheckoutError(null);
    if (!isConfirmedSlotValid(cart) || !confirmedSlot) {
      setCheckoutError(t.confirmTimeslotFirstError);
      onShowToast('error', t.confirmTimeslotFirstError);
      return;
    }

    const parsed = CreateBookingBodySchema.safeParse({
      addressId: confirmedSlot.addressId,
      categoryId: confirmedSlot.categoryId,
      slotDate: confirmedSlot.slotDate,
      slotStart: confirmedSlot.slotStart,
      slotEnd: confirmedSlot.slotEnd,
      items: cart.items.map((item) => ({
        serviceId: item.service.id,
        quantity: item.quantity,
        optionIds: item.selectedOptionIds,
      })),
      preferredProviderId,
      notes: notes.trim().length > 0 ? notes.trim() : undefined,
    });

    if (!parsed.success) {
      setCheckoutError(t.genericError);
      onShowToast('error', t.genericError);
      return;
    }

    setPlacingBooking(true);
    try {
      const booking = await runAuthed((client) => client.createBooking(parsed.data));
      onBookingCreated(booking);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        const msg = extractErrorMessage(err, t.genericError);
        setCheckoutError(msg);
        onShowToast('error', msg);
      }
    } finally {
      setPlacingBooking(false);
    }
  }, [
    cart,
    confirmedSlot,
    notes,
    onBookingCreated,
    onShowToast,
    preferredProviderId,
    runAuthed,
    t.confirmTimeslotFirstError,
    t.genericError,
  ]);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={sharedStyles.card}>
        <View style={sharedStyles.rowBetween}>
          <Text style={sharedStyles.title}>{t.checkoutTitle}</Text>
          <Pressable style={sharedStyles.secondaryButton} onPress={onBack} testID="checkout-back">
            <Text style={sharedStyles.secondaryButtonText}>{t.backToCart}</Text>
          </Pressable>
        </View>
      </View>

      {/* 1. Selected Cart Services */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.sectionTitle}>{t.selectedServicesLabel}</Text>
        {cart.items.map((item) => {
          const itemKey = getCartItemKey(item.service.id, item.selectedOptionIds);
          const unitPaise = calculateCartItemUnitPaise(item);
          const optionNames = item.service.options
            .filter((opt) => item.selectedOptionIds.includes(opt.id))
            .map((opt) => opt.name);
          return (
            <View key={itemKey} style={sharedStyles.subCard}>
              <View style={sharedStyles.rowBetween}>
                <Text style={styles.itemTitle}>
                  {getLocalizedName(item.service.nameEn, item.service.nameLocal, language)} ×{' '}
                  {item.quantity}
                </Text>
                <Text style={styles.priceText}>{formatPaise(unitPaise * item.quantity)}</Text>
              </View>
              {optionNames.length > 0 ? (
                <Text style={sharedStyles.mutedText}>{optionNames.join(' · ')}</Text>
              ) : null}
            </View>
          );
        })}
      </View>

      {/* 2. Locked Address & Confirmed Timeslot */}
      <View style={sharedStyles.card}>
        <View style={[sharedStyles.rowBetween, styles.lockedHeader]}>
          <Text style={sharedStyles.sectionTitle}>{t.timeslotConfirmedLabel}</Text>
          <Pressable
            style={sharedStyles.secondaryButton}
            onPress={onBack}
            testID="checkout-change-slot"
          >
            <Text style={sharedStyles.secondaryButtonText}>{t.changeLabel}</Text>
          </Pressable>
        </View>

        {loadingInitial ? (
          <ActivityIndicator size="small" color={COLORS.primary} />
        ) : confirmedSlot ? (
          <View style={styles.confirmedBox} testID="checkout-confirmed-slot">
            <Text style={styles.confirmedBadgeText}>
              ✓ {confirmedSlot.slotDate} · {confirmedSlot.slotStart}–{confirmedSlot.slotEnd}
            </Text>
            {confirmedAddress ? (
              <Text style={sharedStyles.metaText}>
                {t.addressLabels[confirmedAddress.label]} · {confirmedAddress.houseNo},{' '}
                {confirmedAddress.street}
                {confirmedAddress.landmark ? ` (${confirmedAddress.landmark})` : ''} ·{' '}
                {confirmedAddress.pincode}
              </Text>
            ) : null}
          </View>
        ) : (
          <Text style={sharedStyles.errorBanner}>{t.confirmTimeslotFirstError}</Text>
        )}
      </View>

      {/* 3. Choose Your Service Provider */}
      <View style={sharedStyles.card} testID="provider-selection-card">
        <Text style={sharedStyles.sectionTitle}>{t.chooseProviderTitle}</Text>

        <Pressable
          style={[
            sharedStyles.subCard,
            preferredProviderId === undefined && sharedStyles.subCardSelected,
          ]}
          onPress={() => setPreferredProviderId(undefined)}
          testID="provider-option-auto"
        >
          <View style={sharedStyles.rowBetween}>
            <Text style={styles.providerOptionTitle}>{t.fastestAvailableProvider}</Text>
            {preferredProviderId === undefined ? <Text style={styles.selectedMark}>✓</Text> : null}
          </View>
          <Text style={sharedStyles.mutedText}>{t.fastestAvailableProviderDesc}</Text>
        </Pressable>

        {loadingProviders ? (
          <View style={styles.loadingProvidersRow}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={sharedStyles.metaText}>{t.loadingLabel}</Text>
          </View>
        ) : providersError ? (
          <Text style={sharedStyles.warnBanner}>{providersError}</Text>
        ) : providers.length === 0 ? (
          <Text style={sharedStyles.mutedText}>{t.noSpecificProvidersAvailable}</Text>
        ) : (
          providers.map((provider) => {
            const selected = preferredProviderId === provider.providerId;
            const formatted = formatProviderDetails(provider, {
              fromPrefix: t.providerFromPrefix,
              kmAwaySuffix: t.providerKmAwaySuffix,
              jobsDoneSuffix: t.providerJobsDoneSuffix,
              reliableSuffix: t.providerReliableSuffix,
            });
            return (
              <Pressable
                key={provider.providerId}
                style={[sharedStyles.subCard, selected && sharedStyles.subCardSelected]}
                onPress={() => setPreferredProviderId(provider.providerId)}
                testID={`provider-option-${provider.providerId}`}
              >
                <View style={sharedStyles.rowBetween}>
                  <Text style={styles.providerOptionTitle}>{provider.fullName}</Text>
                  <Text style={styles.tierBadge}>{formatted.tierLabel}</Text>
                </View>
                {formatted.originDistanceText ? (
                  <Text style={sharedStyles.metaText}>{formatted.originDistanceText}</Text>
                ) : null}
                <Text style={sharedStyles.mutedText}>
                  {formatted.experienceText ? `${formatted.experienceText} · ` : ''}
                  {formatted.reliabilityText}
                </Text>
              </Pressable>
            );
          })
        )}
      </View>

      {/* 4. Special Notes */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.fieldLabel}>{t.notesLabel}</Text>
        <TextInput
          style={[sharedStyles.input, sharedStyles.textArea, styles.notesInput]}
          value={notes}
          onChangeText={setNotes}
          placeholder={t.notesPlaceholder}
          placeholderTextColor={COLORS.placeholder}
          multiline
          maxLength={1000}
          testID="checkout-notes-input"
        />
      </View>

      {/* 5. Price Summary & Place Booking */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.sectionTitle}>{t.priceSummaryTitle}</Text>
        <View style={sharedStyles.rowBetween}>
          <Text style={sharedStyles.metaText}>{t.subtotalLabel}</Text>
          <Text style={styles.priceText}>{formatPaise(checkoutPricing.subtotalPaise)}</Text>
        </View>
        <View style={sharedStyles.rowBetween}>
          <Text style={sharedStyles.metaText}>{t.visitingCharge}</Text>
          <Text style={styles.priceText}>{formatPaise(checkoutPricing.visitingChargePaise)}</Text>
        </View>
        <View style={sharedStyles.rowBetween}>
          <Text style={sharedStyles.metaText}>{t.gstLabel}</Text>
          <Text style={styles.priceText}>{formatPaise(checkoutPricing.gstPaise)}</Text>
        </View>
        <View style={sharedStyles.divider} />
        <View style={[sharedStyles.rowBetween, styles.totalRow]}>
          <Text style={styles.totalLabel}>{t.totalLabel}</Text>
          <Text style={styles.totalValue} testID="checkout-total">
            {formatPaise(checkoutPricing.totalPaise)}
          </Text>
        </View>

        <Text style={sharedStyles.successBanner} testID="checkout-pay-after-service-note">
          {t.payAfterServiceNote}
        </Text>

        {checkoutError ? <Text style={sharedStyles.errorBanner}>{checkoutError}</Text> : null}

        <Pressable
          style={[sharedStyles.primaryButton, placingBooking && sharedStyles.buttonDisabled]}
          onPress={() => void handlePlaceBooking()}
          disabled={placingBooking}
          testID="place-booking-button"
        >
          {placingBooking ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <Text style={sharedStyles.primaryButtonText}>{t.placeBookingButton}</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
  },
  lockedHeader: {
    marginBottom: 8,
  },
  confirmedBox: {
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: 10,
    padding: 12,
    gap: 6,
  },
  confirmedBadgeText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.successText,
  },
  loadingProvidersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  providerOptionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
  },
  selectedMark: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.accent,
  },
  tierBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.accent,
    backgroundColor: COLORS.accentBadge,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  notesInput: {
    marginBottom: 0,
  },
  priceText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  totalRow: {
    marginBottom: 12,
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  totalValue: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.accent,
  },
});
