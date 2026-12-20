import { Address, AvailableSlot, LanguageCode, ServiceDetail } from '@pariseva/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  calculateCartCheckoutPricing,
  calculateCartItemUnitPaise,
  ConfirmedTimeslot,
  CustomerCartState,
  getCartItemCount,
  getCartItemKey,
  isConfirmedSlotValid,
} from '../cart';
import { AddressPickerSection } from '../components/AddressPickerSection';
import {
  ActionButton,
  EmptyStateCard,
  SectionHeader,
  SkeletonBlock,
  StatusPill,
} from '../components/UiKit';
import {
  AuthedRunner,
  extractErrorMessage,
  formatPaise,
  formatSlotRange,
  getLocalizedName,
  getUpcomingDates,
  isSlotSelectable,
  SessionExpiredError,
  ShowToastFn,
} from '../helpers';
import { CustomerTranslations } from '../i18n';
import { useResponsiveLayout } from '../responsive';
import { COLORS, sharedStyles } from '../theme';

interface CartScreenProps {
  t: CustomerTranslations;
  language: LanguageCode;
  cart: CustomerCartState;
  runAuthed: AuthedRunner;
  onRemoveItem: (itemKey: string) => void;
  onAddMoreServices: () => void;
  onRefreshAreaPricing: (
    detailsByServiceId: ReadonlyMap<string, ServiceDetail>,
    areaId: string,
  ) => void;
  onConfirmTimeslot: (slot: ConfirmedTimeslot | null) => void;
  onProceedToCheckout: () => void;
  onShowToast: ShowToastFn;
}

export function CartScreen({
  t,
  language,
  cart,
  runAuthed,
  onRemoveItem,
  onAddMoreServices,
  onRefreshAreaPricing,
  onConfirmTimeslot,
  onProceedToCheckout,
  onShowToast,
}: CartScreenProps) {
  const layout = useResponsiveLayout();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    cart.confirmedSlot?.addressId ?? null,
  );
  const [loadingAddresses, setLoadingAddresses] = useState(true);

  const upcomingDates = useMemo(() => getUpcomingDates(5), []);
  const [slotDate, setSlotDate] = useState<string>(
    cart.confirmedSlot?.slotDate ?? upcomingDates[0] ?? '',
  );
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [editingSlot, setEditingSlot] = useState<boolean>(!isConfirmedSlotValid(cart));
  const [slotError, setSlotError] = useState<string | null>(null);

  const selectedAddress = useMemo(
    () => addresses.find((a) => a.id === selectedAddressId) ?? null,
    [addresses, selectedAddressId],
  );

  const confirmedAddress = useMemo(
    () =>
      cart.confirmedSlot
        ? (addresses.find((a) => a.id === cart.confirmedSlot?.addressId) ?? null)
        : null,
    [addresses, cart.confirmedSlot],
  );

  useEffect(() => {
    if (!isConfirmedSlotValid(cart)) {
      setEditingSlot(true);
    }
  }, [cart]);

  useEffect(() => {
    if (cart.items.length === 0) {
      setLoadingAddresses(false);
      return;
    }

    let mounted = true;
    async function loadAddresses() {
      setLoadingAddresses(true);
      try {
        const addrList = await runAuthed((client) => client.listAddresses());
        if (!mounted) {
          return;
        }
        setAddresses(addrList);
        setSelectedAddressId((prev) => {
          if (cart.confirmedSlot && addrList.some((a) => a.id === cart.confirmedSlot?.addressId)) {
            return cart.confirmedSlot.addressId;
          }
          if (prev && addrList.some((a) => a.id === prev)) {
            return prev;
          }
          const defaultAddr = addrList.find((a) => a.isDefault) ?? addrList[0] ?? null;
          return defaultAddr?.id ?? null;
        });
      } catch (err) {
        if (mounted && !(err instanceof SessionExpiredError)) {
          const message = extractErrorMessage(err, t.genericError);
          setSlotError(message);
          onShowToast('error', message);
        }
      } finally {
        if (mounted) {
          setLoadingAddresses(false);
        }
      }
    }
    void loadAddresses();
    return () => {
      mounted = false;
    };
  }, [cart.confirmedSlot, cart.items.length, onShowToast, runAuthed, t.genericError]);

  // Refresh area-specific service pricing when selectedAddress changes areaId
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
        selectedAddress &&
        cart.items.length > 0 &&
        (selectedAddress.areaId !== cart.areaId ||
          cart.items.some((item) => item.service.areaPricePaise == null)),
      ),
    [cart.areaId, cart.items, selectedAddress],
  );

  useEffect(() => {
    if (!selectedAddress || !needsAreaPriceRefresh || !serviceIdsKey) {
      return;
    }
    const targetAreaId = selectedAddress.areaId;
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
        // Keep existing cached service details if area-specific pricing refresh fails.
      });

    return () => {
      mounted = false;
    };
  }, [needsAreaPriceRefresh, onRefreshAreaPricing, runAuthed, selectedAddress, serviceIdsKey]);

  // Fetch available timeslots whenever address, category, or date changes
  useEffect(() => {
    if (
      cart.items.length === 0 ||
      !cart.categoryId ||
      !selectedAddress ||
      !/^\d{4}-\d{2}-\d{2}$/.test(slotDate)
    ) {
      setSlots([]);
      setSelectedSlot(null);
      return;
    }

    let mounted = true;
    const categoryId = cart.categoryId;
    const areaId = selectedAddress.areaId;
    setLoadingSlots(true);
    setSlotError(null);

    void runAuthed((client) => client.listAvailableSlots(areaId, categoryId, slotDate))
      .then((slotList) => {
        if (!mounted) {
          return;
        }
        setSlots(slotList);
        const matchingConfirmed =
          cart.confirmedSlot &&
          cart.confirmedSlot.areaId === areaId &&
          cart.confirmedSlot.slotDate === slotDate
            ? (slotList.find(
                (s) =>
                  s.slotStart === cart.confirmedSlot?.slotStart &&
                  s.slotEnd === cart.confirmedSlot?.slotEnd &&
                  isSlotSelectable(s),
              ) ?? null)
            : null;
        setSelectedSlot(matchingConfirmed ?? slotList.find(isSlotSelectable) ?? null);
      })
      .catch((err) => {
        if (mounted && !(err instanceof SessionExpiredError)) {
          setSlots([]);
          setSelectedSlot(null);
          const message = extractErrorMessage(err, t.genericError);
          setSlotError(message);
          onShowToast('error', message);
        }
      })
      .finally(() => {
        if (mounted) {
          setLoadingSlots(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [
    cart.categoryId,
    cart.confirmedSlot,
    cart.items.length,
    onShowToast,
    runAuthed,
    selectedAddress,
    slotDate,
    t.genericError,
  ]);

  const handleSelectAddress = useCallback(
    (addressId: string) => {
      setSelectedAddressId(addressId);
      setSlotError(null);
      if (cart.confirmedSlot && cart.confirmedSlot.addressId !== addressId) {
        onConfirmTimeslot(null);
      }
    },
    [cart.confirmedSlot, onConfirmTimeslot],
  );

  const handleAddressCreated = useCallback(
    (created: Address) => {
      setAddresses((prev) => [...prev, created]);
      setSelectedAddressId(created.id);
      setSlotError(null);
      if (cart.confirmedSlot && cart.confirmedSlot.addressId !== created.id) {
        onConfirmTimeslot(null);
      }
    },
    [cart.confirmedSlot, onConfirmTimeslot],
  );

  const handleAddressDeleted = useCallback(
    (addressId: string) => {
      setAddresses((prev) => {
        const next = prev.filter((a) => a.id !== addressId);
        if (selectedAddressId === addressId) {
          setSelectedAddressId(next[0]?.id ?? null);
        }
        return next;
      });
      if (cart.confirmedSlot?.addressId === addressId) {
        onConfirmTimeslot(null);
        setEditingSlot(true);
      }
    },
    [cart.confirmedSlot?.addressId, onConfirmTimeslot, selectedAddressId],
  );

  const handleConfirmTimeslotPress = useCallback(() => {
    setSlotError(null);
    if (!selectedAddress) {
      setSlotError(t.addressRequiredError);
      onShowToast('error', t.addressRequiredError);
      return;
    }
    if (!selectedSlot) {
      setSlotError(t.slotRequiredError);
      onShowToast('error', t.slotRequiredError);
      return;
    }
    if (!cart.categoryId || !/^\d{4}-\d{2}-\d{2}$/.test(slotDate)) {
      setSlotError(t.slotRequiredError);
      onShowToast('error', t.slotRequiredError);
      return;
    }

    const nextSlot: ConfirmedTimeslot = {
      addressId: selectedAddress.id,
      areaId: selectedAddress.areaId,
      categoryId: cart.categoryId,
      slotDate,
      slotStart: selectedSlot.slotStart,
      slotEnd: selectedSlot.slotEnd,
    };
    onConfirmTimeslot(nextSlot);
    setEditingSlot(false);
    onShowToast(
      'success',
      `${t.timeslotConfirmedLabel}: ${nextSlot.slotDate} · ${nextSlot.slotStart}–${nextSlot.slotEnd}`,
    );
  }, [
    cart.categoryId,
    onConfirmTimeslot,
    onShowToast,
    selectedAddress,
    selectedSlot,
    slotDate,
    t.addressRequiredError,
    t.slotRequiredError,
    t.timeslotConfirmedLabel,
  ]);

  const handleProceed = useCallback(() => {
    setSlotError(null);
    if (!isConfirmedSlotValid(cart)) {
      setSlotError(t.confirmTimeslotFirstError);
      onShowToast('error', t.confirmTimeslotFirstError);
      return;
    }
    onProceedToCheckout();
  }, [cart, onProceedToCheckout, onShowToast, t.confirmTimeslotFirstError]);

  const itemCount = useMemo(() => getCartItemCount(cart), [cart]);
  const cartPricing = useMemo(() => calculateCartCheckoutPricing(cart), [cart]);
  const hasMissingAreaPrice = cart.items.some((item) => item.service.areaPricePaise == null);
  const slotConfirmed = isConfirmedSlotValid(cart) && !editingSlot;

  if (cart.items.length === 0) {
    return (
      <View style={[styles.container, { maxWidth: layout.contentMaxWidth }]}>
        <EmptyStateCard
          iconName="cust-cart-active"
          title={t.emptyCartTitle}
          subtitle={t.emptyCartSubtitle}
          actionLabel={t.browseServicesButton}
          onActionPress={onAddMoreServices}
          actionTestID="cart-browse-services"
        />
      </View>
    );
  }

  const cartItemsCard = (
    <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
      <SectionHeader
        title={t.cartTitle}
        subtitle={`${itemCount} ${itemCount === 1 ? t.cartItemSingular : t.cartItemPlural}`}
        rightSlot={
          <ActionButton
            label={t.addAnotherService}
            variant="secondary"
            compact
            onPress={onAddMoreServices}
            testID="add-another-service-button"
          />
        }
      />

      {cart.items.map((item) => {
        const itemKey = getCartItemKey(item.service.id, item.selectedOptionIds);
        const unitPaise = calculateCartItemUnitPaise(item);
        const selectedOptionObjects = item.service.options.filter((opt) =>
          item.selectedOptionIds.includes(opt.id),
        );
        const hasPrice =
          item.service.areaPricePaise != null ||
          item.service.minPartnerPricePaise != null ||
          item.service.minPricePaise != null;

        return (
          <View
            key={itemKey}
            style={sharedStyles.subCard}
            testID={`cart-item-${item.service.slug}`}
          >
            <View style={sharedStyles.rowBetween}>
              <Text style={styles.itemTitle}>
                {getLocalizedName(item.service.nameEn, item.service.nameLocal, language)}
              </Text>
              <Text style={styles.itemPrice}>
                {hasPrice ? formatPaise(unitPaise) : t.priceOnAreaCheck}
              </Text>
            </View>

            {selectedOptionObjects.length > 0 ? (
              <View style={[sharedStyles.rowWrap, styles.optionPillsRow]}>
                {selectedOptionObjects.map((opt) => (
                  <StatusPill key={opt.id} label={opt.name} tone="accent" />
                ))}
              </View>
            ) : null}

            <View style={[sharedStyles.rowBetween, styles.itemActionsRow]}>
              <StatusPill label={`${item.service.durationMinutes} ${t.durationMins}`} />
              <ActionButton
                label={t.removeLabel}
                variant="dangerOutline"
                compact
                onPress={() => onRemoveItem(itemKey)}
                testID={`cart-remove-${item.service.slug}`}
              />
            </View>
          </View>
        );
      })}

      {hasMissingAreaPrice ? (
        <Text style={sharedStyles.warnBanner}>{t.areaPricePendingHint}</Text>
      ) : null}
    </View>
  );

  const scheduleSection =
    slotConfirmed && cart.confirmedSlot ? (
      <View
        style={[sharedStyles.card, { padding: layout.cardPadding }]}
        testID="confirmed-timeslot-badge"
      >
        <View style={styles.confirmedBox}>
          <View style={styles.confirmedHeaderRow}>
            <Text style={styles.confirmedBadgeText}>
              ✓ {t.timeslotConfirmedLabel}: {cart.confirmedSlot.slotDate} ·{' '}
              {cart.confirmedSlot.slotStart}–{cart.confirmedSlot.slotEnd}
            </Text>
            <ActionButton
              label={t.changeLabel}
              variant="secondary"
              compact
              onPress={() => setEditingSlot(true)}
              testID="change-timeslot-button"
            />
          </View>

          {confirmedAddress ? (
            <Text style={sharedStyles.metaText}>
              {t.addressLabels[confirmedAddress.label]} · {confirmedAddress.houseNo},{' '}
              {confirmedAddress.street} ({confirmedAddress.pincode})
            </Text>
          ) : null}
        </View>
      </View>
    ) : (
      <>
        <AddressPickerSection
          t={t}
          addresses={addresses}
          selectedAddressId={selectedAddressId}
          loadingAddresses={loadingAddresses}
          runAuthed={runAuthed}
          onSelectAddress={handleSelectAddress}
          onAddressCreated={handleAddressCreated}
          onAddressDeleted={handleAddressDeleted}
          onShowToast={onShowToast}
        />

        <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
          <Text style={sharedStyles.sectionTitle}>{t.slotDateTitle}</Text>
          <View style={sharedStyles.chipRow}>
            {upcomingDates.map((d) => {
              const active = slotDate === d;
              return (
                <Pressable
                  key={d}
                  style={[sharedStyles.chip, active && sharedStyles.chipActive]}
                  onPress={() => setSlotDate(d)}
                  testID={`cart-date-chip-${d}`}
                >
                  <Text style={[sharedStyles.chipText, active && sharedStyles.chipTextActive]}>
                    {d}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            style={sharedStyles.input}
            value={slotDate}
            onChangeText={setSlotDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={COLORS.placeholder}
            testID="cart-slot-date-input"
          />

          <Text style={sharedStyles.fieldLabel}>{t.availableSlotsTitle}</Text>
          {!selectedAddress ? (
            <Text style={sharedStyles.metaText}>{t.addressRequiredError}</Text>
          ) : loadingSlots ? (
            <View style={styles.slotSkeletonRow}>
              <SkeletonBlock width={110} height={34} borderRadius={999} />
              <SkeletonBlock width={110} height={34} borderRadius={999} />
              <SkeletonBlock width={110} height={34} borderRadius={999} />
            </View>
          ) : slots.length === 0 ? (
            <Text style={sharedStyles.metaText}>{t.noSlotsAvailable}</Text>
          ) : (
            <View style={sharedStyles.chipRow}>
              {slots.map((slot) => {
                const selectable = isSlotSelectable(slot);
                const active =
                  selectedSlot?.slotStart === slot.slotStart &&
                  selectedSlot?.slotEnd === slot.slotEnd;
                return (
                  <Pressable
                    key={`${slot.slotStart}-${slot.slotEnd}`}
                    style={[
                      sharedStyles.chip,
                      active && sharedStyles.chipActive,
                      !selectable && sharedStyles.buttonDisabled,
                    ]}
                    onPress={() => (selectable ? setSelectedSlot(slot) : undefined)}
                    disabled={!selectable}
                    testID={`cart-slot-${slot.slotStart}-${slot.slotEnd}`}
                  >
                    <Text style={[sharedStyles.chipText, active && sharedStyles.chipTextActive]}>
                      {formatSlotRange(slot)} ({slot.remainingCapacity} {t.slotsLeft})
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {slotError ? <Text style={sharedStyles.errorBanner}>{slotError}</Text> : null}

          <ActionButton
            label={t.confirmTimeslotButton}
            variant="accent"
            disabled={!selectedAddress || !selectedSlot}
            onPress={handleConfirmTimeslotPress}
            testID="confirm-timeslot-button"
          />
        </View>
      </>
    );

  const summaryCard = (
    <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
      <Text style={sharedStyles.sectionTitle}>{t.priceSummaryTitle}</Text>
      <View style={sharedStyles.rowBetween}>
        <Text style={sharedStyles.metaText}>{t.subtotalLabel}</Text>
        <Text style={styles.priceText} testID="cart-subtotal">
          {formatPaise(cartPricing.subtotalPaise)}
        </Text>
      </View>
      <View style={sharedStyles.rowBetween}>
        <Text style={sharedStyles.metaText}>{t.visitingCharge}</Text>
        <Text style={styles.priceText}>{formatPaise(cartPricing.visitingChargePaise)}</Text>
      </View>
      <View style={sharedStyles.rowBetween}>
        <Text style={sharedStyles.metaText}>{t.gstLabel}</Text>
        <Text style={styles.priceText}>{formatPaise(cartPricing.gstPaise)}</Text>
      </View>
      <View style={sharedStyles.divider} />
      <View style={[sharedStyles.rowBetween, styles.totalRow]}>
        <Text style={styles.totalLabel}>{t.totalLabel}</Text>
        <Text style={styles.totalValue} testID="cart-total">
          {formatPaise(cartPricing.totalPaise)}
        </Text>
      </View>

      <Text style={[sharedStyles.mutedText, styles.payNote]} testID="cart-pay-after-service-note">
        {t.payAfterServiceNote}
      </Text>

      {slotError && slotConfirmed === false ? (
        <Text style={sharedStyles.errorBanner}>{slotError}</Text>
      ) : null}

      <ActionButton
        label={t.proceedToCheckoutButton}
        variant="primary"
        disabled={!isConfirmedSlotValid(cart)}
        onPress={handleProceed}
        testID="proceed-to-checkout-button"
      />
    </View>
  );

  return (
    <View style={[styles.container, { maxWidth: layout.contentMaxWidth }]}>
      {layout.isSplitPane ? (
        <View style={styles.splitContainer}>
          <View style={styles.splitLeft}>
            {cartItemsCard}
            {scheduleSection}
          </View>
          <View style={styles.splitRight}>{summaryCard}</View>
        </View>
      ) : (
        <>
          {cartItemsCard}
          {scheduleSection}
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
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
    flex: 1,
    minWidth: 140,
  },
  itemPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.accentDark,
    flexShrink: 0,
  },
  optionPillsRow: {
    marginTop: 8,
  },
  itemActionsRow: {
    marginTop: 10,
    alignItems: 'center',
  },
  slotSkeletonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  confirmedBox: {
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  confirmedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  confirmedBadgeText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.successText,
  },
  priceText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  totalRow: {
    marginBottom: 8,
  },
  payNote: {
    marginBottom: 14,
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
