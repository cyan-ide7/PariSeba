import {
  Address,
  AvailableProviderSummary,
  BookingDetail,
  CreateBookingBodySchema,
  LanguageCode,
  ServiceDetail,
} from '@pariseva/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  calculateCartCheckoutPricing,
  CustomerCartState,
  getCartItemKey,
  isConfirmedSlotValid,
  resolveCartLinePaiseList,
} from '../cart';
import {
  ActionButton,
  SectionHeader,
  SkeletonBlock,
  SkeletonCardList,
  StatusPill,
  StatusPillTone,
} from '../components/UiKit';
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
import { useResponsiveLayout } from '../responsive';
import { CARD_SHADOW, COLORS, sharedStyles } from '../theme';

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

function getTierPillTone(tier: string): StatusPillTone {
  const normalized = tier.trim().toLowerCase();
  if (normalized === 'gold') {
    return 'gold';
  }
  if (normalized === 'silver') {
    return 'accent';
  }
  return 'neutral';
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
  const layout = useResponsiveLayout();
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

  const serviceIdsList = useMemo(() => cart.items.map((item) => item.service.id), [cart.items]);
  const serviceIdsKey = useMemo(
    () => Array.from(new Set(serviceIdsList)).sort().join(','),
    [serviceIdsList],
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

  // Fetch available providers with cart serviceIds once address & slot are present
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
        serviceIds: serviceIdsList,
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
    serviceIdsList,
    t.genericError,
  ]);

  // Ensure cart items have area-specific pricing matching the confirmedSlot's areaId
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

  const selectedProvider = useMemo(
    () =>
      preferredProviderId
        ? (providers.find((p) => p.providerId === preferredProviderId) ?? null)
        : null,
    [preferredProviderId, providers],
  );

  const linePaiseList = useMemo(
    () => resolveCartLinePaiseList(cart, selectedProvider),
    [cart, selectedProvider],
  );

  const checkoutPricing = useMemo(
    () => calculateCartCheckoutPricing(cart, selectedProvider),
    [cart, selectedProvider],
  );

  const hasPartnerCustomPrice = Boolean(
    selectedProvider &&
    (selectedProvider.estimatedSubtotalPaise != null ||
      (selectedProvider.serviceOfferings?.length ?? 0) > 0),
  );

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
        quantity: 1,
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

  const headerCard = (
    <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
      <SectionHeader
        title={t.checkoutTitle}
        rightSlot={
          <ActionButton
            label={t.backToCart}
            variant="secondary"
            compact
            onPress={onBack}
            testID="checkout-back"
          />
        }
      />
    </View>
  );

  const servicesCard = (
    <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
      <SectionHeader
        title={t.selectedServicesLabel}
        rightSlot={
          hasPartnerCustomPrice && selectedProvider ? (
            <StatusPill label={t.partnerCustomQuoteLabel} tone="accent" />
          ) : undefined
        }
      />
      {cart.items.map((item, idx) => {
        const itemKey = getCartItemKey(item.service.id, item.selectedOptionIds);
        const linePaise = linePaiseList[idx] ?? 0;
        const selectedOptionObjects = item.service.options.filter((opt) =>
          item.selectedOptionIds.includes(opt.id),
        );
        return (
          <View key={itemKey} style={sharedStyles.subCard}>
            <View style={sharedStyles.rowBetween}>
              <Text style={styles.itemTitle}>
                {getLocalizedName(item.service.nameEn, item.service.nameLocal, language)}
              </Text>
              <Text style={styles.priceText}>{formatPaise(linePaise)}</Text>
            </View>
            {selectedOptionObjects.length > 0 ? (
              <View style={[sharedStyles.rowWrap, styles.optionPillsRow]}>
                {selectedOptionObjects.map((opt) => (
                  <StatusPill key={opt.id} label={opt.name} tone="accent" />
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );

  const slotCard = (
    <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
      <SectionHeader
        title={t.timeslotConfirmedLabel}
        rightSlot={
          <ActionButton
            label={t.changeLabel}
            variant="secondary"
            compact
            onPress={onBack}
            testID="checkout-change-slot"
          />
        }
      />

      {loadingInitial ? (
        <SkeletonBlock width="100%" height={48} borderRadius={10} />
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
  );

  const providerCard = (
    <View
      style={[sharedStyles.card, { padding: layout.cardPadding }]}
      testID="provider-selection-card"
    >
      <SectionHeader title={t.chooseProviderTitle} />

      <Pressable
        style={({ pressed }) => [
          styles.providerCard,
          preferredProviderId === undefined && styles.providerCardSelected,
          pressed && styles.pressedScale,
        ]}
        onPress={() => setPreferredProviderId(undefined)}
        testID="provider-option-auto"
      >
        <View style={sharedStyles.rowBetween}>
          <Text style={styles.providerOptionTitle}>{t.fastestAvailableProvider}</Text>
          {preferredProviderId === undefined ? <StatusPill label="✓" tone="accent" /> : null}
        </View>
        <Text style={[sharedStyles.mutedText, styles.providerAutoDesc]}>
          {t.fastestAvailableProviderDesc}
        </Text>
      </Pressable>

      {loadingProviders ? (
        <SkeletonCardList count={2} compact={layout.isCompact} />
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
          const travelEtaMins =
            typeof provider.distanceKm === 'number' && Number.isFinite(provider.distanceKm)
              ? Math.max(5, Math.round((provider.distanceKm / 25) * 60))
              : null;
          const highlights = provider.customHighlights?.filter((note) => note.trim().length > 0);

          return (
            <Pressable
              key={provider.providerId}
              style={({ pressed }) => [
                styles.providerCard,
                selected && styles.providerCardSelected,
                pressed && styles.pressedScale,
              ]}
              onPress={() => setPreferredProviderId(provider.providerId)}
              testID={`provider-option-${provider.providerId}`}
            >
              {/* Top: Name + Tier + Verified + Partner Quote Price */}
              <View style={styles.providerTopRow}>
                <View style={styles.providerIdentityCol}>
                  <View style={[sharedStyles.rowWrap, styles.providerBadgeRow]}>
                    <Text style={styles.providerOptionTitle}>{provider.fullName}</Text>
                    <StatusPill label={`✓ ${t.verifiedBadge}`} tone="success" />
                    <StatusPill label={formatted.tierLabel} tone={getTierPillTone(provider.tier)} />
                  </View>
                </View>

                <View style={styles.providerQuoteCol}>
                  {provider.estimatedSubtotalPaise != null ? (
                    <Text
                      style={styles.providerQuotePrice}
                      testID={`provider-price-${provider.providerId}`}
                    >
                      {formatPaise(provider.estimatedSubtotalPaise)}
                    </Text>
                  ) : null}
                  {provider.customDurationMinutes != null ? (
                    <Text style={sharedStyles.mutedText}>
                      {provider.customDurationMinutes} {t.durationMins}
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* Metrics row: Rating, Completed Jobs, Reliability */}
              <Text style={styles.providerMetricsText}>
                {formatted.experienceText ? `${formatted.experienceText} · ` : ''}
                {formatted.reliabilityText}
              </Text>

              {/* Origin Area & Distance / ETA */}
              {formatted.originDistanceText ? (
                <Text style={sharedStyles.metaText}>
                  {formatted.originDistanceText}
                  {travelEtaMins !== null ? ` · ~${travelEtaMins} ${t.etaMinutesSuffix}` : ''}
                </Text>
              ) : null}

              {/* Custom Partner Highlights */}
              {highlights && highlights.length > 0 ? (
                <View style={styles.highlightsBox}>
                  <Text style={styles.highlightsLabel}>{t.partnerHighlightsTitle}</Text>
                  {highlights.map((note, idx) => (
                    <Text key={idx} style={styles.highlightItem}>
                      • {note}
                    </Text>
                  ))}
                </View>
              ) : null}
            </Pressable>
          );
        })
      )}
    </View>
  );

  const notesCard = (
    <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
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
  );

  const summaryCard = (
    <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
      <SectionHeader
        title={t.priceSummaryTitle}
        rightSlot={
          hasPartnerCustomPrice && selectedProvider ? (
            <StatusPill
              label={`${t.partnerCustomQuoteLabel}: ${selectedProvider.fullName}`}
              tone="accent"
              testID="checkout-partner-quote-badge"
            />
          ) : undefined
        }
      />
      <View style={sharedStyles.rowBetween}>
        <Text style={sharedStyles.metaText}>{t.subtotalLabel}</Text>
        <Text style={styles.priceText} testID="checkout-subtotal">
          {formatPaise(checkoutPricing.subtotalPaise)}
        </Text>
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

      <ActionButton
        label={t.placeBookingButton}
        busyLabel={t.placingBooking}
        busy={placingBooking}
        variant="primary"
        onPress={() => void handlePlaceBooking()}
        testID="place-booking-button"
      />
    </View>
  );

  return (
    <View style={[styles.container, { maxWidth: layout.contentMaxWidth }]}>
      {headerCard}
      {layout.isSplitPane ? (
        <View style={styles.splitContainer}>
          <View style={styles.splitLeft}>
            {servicesCard}
            {slotCard}
            {providerCard}
            {notesCard}
          </View>
          <View style={styles.splitRight}>{summaryCard}</View>
        </View>
      ) : (
        <>
          {servicesCard}
          {slotCard}
          {providerCard}
          {notesCard}
          {summaryCard}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
  },
  splitContainer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  splitLeft: {
    flex: 1.35,
  },
  splitRight: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
    minWidth: 140,
  },
  optionPillsRow: {
    marginTop: 8,
  },
  confirmedBox: {
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  confirmedBadgeText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.successText,
  },
  providerCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
    backgroundColor: COLORS.surface,
    marginBottom: 10,
    gap: 6,
    ...CARD_SHADOW,
  },
  providerCardSelected: {
    borderColor: COLORS.accent,
    borderWidth: 1.5,
    backgroundColor: COLORS.accentSoft,
  },
  pressedScale: {
    opacity: 0.94,
    transform: [{ scale: 0.99 }],
  },
  providerTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  providerIdentityCol: {
    flex: 1,
    minWidth: 160,
  },
  providerBadgeRow: {
    gap: 6,
  },
  providerOptionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
    flexShrink: 1,
  },
  providerQuoteCol: {
    alignItems: 'flex-end',
  },
  providerQuotePrice: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.accentDark,
  },
  providerAutoDesc: {
    marginTop: 2,
  },
  providerMetricsText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  highlightsBox: {
    marginTop: 4,
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    gap: 3,
  },
  highlightsLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  highlightItem: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.text,
  },
  notesInput: {
    marginBottom: 0,
  },
  priceText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  totalRow: {
    marginBottom: 12,
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  totalValue: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.accentDark,
  },
});
