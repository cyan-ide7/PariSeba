import {
  BookingDetail,
  BookingExtra,
  BookingStatus,
  BookingSummary,
  Invoice,
  PaymentRecord,
  Rating,
  SosAlert,
} from '@pariseva/shared';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ActionButton,
  EmptyStateCard,
  SectionHeader,
  SkeletonCardList,
  StatusPill,
  StatusPillTone,
} from '../components/UiKit';
import {
  AuthedRunner,
  extractAddressCoords,
  extractErrorMessage,
  formatPaise,
  SessionExpiredError,
  ShowToastFn,
} from '../helpers';
import { CustomerTranslations } from '../i18n';
import { useResponsiveLayout } from '../responsive';
import { CARD_SHADOW, COLORS, sharedStyles } from '../theme';
import {
  BookingActionsCard,
  ExtrasPaymentInvoiceCard,
  LiveTrackingCard,
  ProviderAndOtpCard,
} from './BookingDetailSections';

interface BookingsScreenProps {
  t: CustomerTranslations;
  apiUrl: string;
  accessToken: string;
  initialBookingId: string | null;
  onClearInitialBookingId: () => void;
  runAuthed: AuthedRunner;
  onShowToast: ShowToastFn;
}

function getBookingStatusTone(status: BookingStatus): StatusPillTone {
  if (status === 'completed') {
    return 'success';
  }
  if (status === 'cancelled') {
    return 'error';
  }
  if (status === 'in_progress' || status === 'arrived' || status === 'on_the_way') {
    return 'accent';
  }
  if (status === 'assigned' || status === 'confirmed') {
    return 'gold';
  }
  return 'neutral';
}

export function BookingsScreen({
  t,
  apiUrl,
  accessToken,
  initialBookingId,
  onClearInitialBookingId,
  runAuthed,
  onShowToast,
}: BookingsScreenProps) {
  const layout = useResponsiveLayout();
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedBooking, setSelectedBooking] = useState<BookingDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [busyExtraId, setBusyExtraId] = useState<string | null>(null);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [confirmedPayment, setConfirmedPayment] = useState<PaymentRecord | null>(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [submittedRating, setSubmittedRating] = useState<Rating | null>(null);
  const [sosAlert, setSosAlert] = useState<SosAlert | null>(null);

  const openBookingDetail = useCallback(
    async (bookingId: string) => {
      setLoadingDetail(true);
      setDetailError(null);
      setConfirmedPayment(null);
      setInvoice(null);
      setSubmittedRating(null);
      setSosAlert(null);
      try {
        const detail = await runAuthed((client) => client.getBookingDetail(bookingId));
        setSelectedBooking(detail);
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          setDetailError(extractErrorMessage(err, t.genericError));
        }
      } finally {
        setLoadingDetail(false);
      }
    },
    [runAuthed, t.genericError],
  );

  const loadBookings = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const list = await runAuthed((client) => client.listBookings());
      setBookings(list);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        setListError(extractErrorMessage(err, t.genericError));
      }
    } finally {
      setLoadingList(false);
    }
  }, [runAuthed, t.genericError]);

  const refreshSelectedDetail = useCallback(async () => {
    if (!selectedBooking) {
      return;
    }
    try {
      const detail = await runAuthed((client) => client.getBookingDetail(selectedBooking.id));
      setSelectedBooking(detail);
    } catch {
      // Keep current detail if background refresh fails.
    }
  }, [runAuthed, selectedBooking]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  useEffect(() => {
    if (initialBookingId) {
      void openBookingDetail(initialBookingId);
      onClearInitialBookingId();
    }
  }, [initialBookingId, onClearInitialBookingId, openBookingDetail]);

  const handleRespondExtra = useCallback(
    async (extra: BookingExtra, decision: 'approved' | 'rejected') => {
      if (!selectedBooking) {
        return;
      }
      setDetailError(null);
      setBusyExtraId(extra.id);
      try {
        await runAuthed((client) =>
          client.respondBookingExtra(selectedBooking.id, extra.id, { decision }),
        );
        await refreshSelectedDetail();
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          setDetailError(extractErrorMessage(err, t.genericError));
        }
      } finally {
        setBusyExtraId(null);
      }
    },
    [refreshSelectedDetail, runAuthed, selectedBooking, t.genericError],
  );

  const handleConfirmPayment = useCallback(async () => {
    if (!selectedBooking) {
      return;
    }
    setDetailError(null);
    setConfirmingPayment(true);
    try {
      const payment = await runAuthed((client) =>
        client.confirmCustomerPayment(selectedBooking.id),
      );
      setConfirmedPayment(payment);
      await refreshSelectedDetail();
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        setDetailError(extractErrorMessage(err, t.genericError));
      }
    } finally {
      setConfirmingPayment(false);
    }
  }, [refreshSelectedDetail, runAuthed, selectedBooking, t.genericError]);

  const handleLoadInvoice = useCallback(async () => {
    if (!selectedBooking) {
      return;
    }
    setDetailError(null);
    setLoadingInvoice(true);
    try {
      const inv = await runAuthed((client) => client.getBookingInvoice(selectedBooking.id));
      setInvoice(inv);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        setDetailError(extractErrorMessage(err, t.genericError));
      }
    } finally {
      setLoadingInvoice(false);
    }
  }, [runAuthed, selectedBooking, t.genericError]);

  const handleLoadSlotsForDate = useCallback(
    async (date: string) => {
      if (!selectedBooking) {
        return [];
      }
      try {
        return await runAuthed((client) =>
          client.listAvailableSlots(selectedBooking.areaId, selectedBooking.categoryId, date),
        );
      } catch {
        return [];
      }
    },
    [runAuthed, selectedBooking],
  );

  const handleCancelBooking = useCallback(
    async (reason: string) => {
      if (!selectedBooking) {
        return;
      }
      setDetailError(null);
      setActionBusy(true);
      try {
        const updated = await runAuthed((client) =>
          client.cancelBooking(selectedBooking.id, { reason }),
        );
        setSelectedBooking(updated);
        void loadBookings();
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          setDetailError(extractErrorMessage(err, t.genericError));
        }
      } finally {
        setActionBusy(false);
      }
    },
    [loadBookings, runAuthed, selectedBooking, t.genericError],
  );

  const handleRescheduleBooking = useCallback(
    async (slotDate: string, slotStart: string, slotEnd: string) => {
      if (!selectedBooking) {
        return;
      }
      setDetailError(null);
      setActionBusy(true);
      try {
        const updated = await runAuthed((client) =>
          client.rescheduleBooking(selectedBooking.id, { slotDate, slotStart, slotEnd }),
        );
        setSelectedBooking(updated);
        void loadBookings();
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          setDetailError(extractErrorMessage(err, t.genericError));
        }
      } finally {
        setActionBusy(false);
      }
    },
    [loadBookings, runAuthed, selectedBooking, t.genericError],
  );

  const handleRequestReassign = useCallback(
    async (reason?: string) => {
      if (!selectedBooking) {
        return;
      }
      setDetailError(null);
      setActionBusy(true);
      try {
        const updated = await runAuthed((client) =>
          client.requestBookingReassign(selectedBooking.id, {
            reason: reason && reason.trim().length >= 2 ? reason.trim() : undefined,
            excludeCurrentProvider: true,
          }),
        );
        setSelectedBooking(updated);
        onShowToast('success', t.reassignSuccessToast);
        await refreshSelectedDetail();
        void loadBookings();
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          const msg = extractErrorMessage(err, t.genericError);
          setDetailError(msg);
          onShowToast('error', msg);
        }
      } finally {
        setActionBusy(false);
      }
    },
    [
      loadBookings,
      onShowToast,
      refreshSelectedDetail,
      runAuthed,
      selectedBooking,
      t.genericError,
      t.reassignSuccessToast,
    ],
  );

  const handleRateBooking = useCallback(
    async (serviceStars: number, providerStars: number, comment: string) => {
      if (!selectedBooking) {
        return;
      }
      setDetailError(null);
      setActionBusy(true);
      try {
        const rating = await runAuthed((client) =>
          client.rateBooking(selectedBooking.id, {
            serviceStars,
            providerStars,
            comment: comment.trim().length > 0 ? comment.trim() : undefined,
          }),
        );
        setSubmittedRating(rating);
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          setDetailError(extractErrorMessage(err, t.genericError));
        }
      } finally {
        setActionBusy(false);
      }
    },
    [runAuthed, selectedBooking, t.genericError],
  );

  const handleTriggerSos = useCallback(
    async (note: string) => {
      if (!selectedBooking) {
        return;
      }
      setDetailError(null);
      setActionBusy(true);
      try {
        const coords = extractAddressCoords(selectedBooking.addressSnapshot);
        const alert = await runAuthed((client) =>
          client.triggerSos({
            bookingId: selectedBooking.id,
            lat: coords.lat,
            lng: coords.lng,
            note: note.length > 0 ? note : undefined,
          }),
        );
        setSosAlert(alert);
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          setDetailError(extractErrorMessage(err, t.genericError));
        }
      } finally {
        setActionBusy(false);
      }
    },
    [runAuthed, selectedBooking, t.genericError],
  );

  const listCard = (
    <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
      <SectionHeader
        title={t.bookingsTitle}
        actionLabel={t.refreshLabel}
        onActionPress={() => void loadBookings()}
        actionTestID="refresh-bookings-button"
      />

      {listError ? <Text style={sharedStyles.errorBanner}>{listError}</Text> : null}
      {!layout.isSplitPane && detailError ? (
        <Text style={sharedStyles.errorBanner}>{detailError}</Text>
      ) : null}

      {loadingList ? (
        <SkeletonCardList count={3} compact={layout.isCompact} />
      ) : bookings.length === 0 ? (
        <EmptyStateCard iconName="nav-history-active" title={t.noBookingsYet} />
      ) : (
        bookings.map((b) => {
          const active = selectedBooking?.id === b.id;
          return (
            <Pressable
              key={b.id}
              style={({ pressed }) => [
                styles.bookingRowCard,
                active && styles.bookingRowCardActive,
                pressed && styles.pressedScale,
              ]}
              onPress={() => void openBookingDetail(b.id)}
              testID={`booking-row-${b.bookingCode}`}
            >
              <View style={sharedStyles.rowBetween}>
                <Text style={styles.bookingCode}>{b.bookingCode}</Text>
                <StatusPill
                  label={t.bookingStatusLabels[b.status]}
                  tone={getBookingStatusTone(b.status)}
                />
              </View>
              <View style={[sharedStyles.rowBetween, styles.bookingRowMeta]}>
                <Text style={sharedStyles.metaText}>
                  {b.slotDate} · {b.slotStart}–{b.slotEnd}
                </Text>
                <Text style={styles.bookingTotal}>{formatPaise(b.totalPaise)}</Text>
              </View>
            </Pressable>
          );
        })
      )}
    </View>
  );

  const detailPane = loadingDetail ? (
    <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
      <SkeletonCardList count={3} compact={layout.isCompact} />
    </View>
  ) : !selectedBooking ? (
    layout.isSplitPane ? (
      <EmptyStateCard
        iconName="nav-history-active"
        title={t.bookingsTitle}
        subtitle={t.selectBookingPrompt}
      />
    ) : null
  ) : (
    <View style={styles.detailStack}>
      {/* Booking Header & Summary */}
      <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
        <View style={sharedStyles.rowBetween}>
          {!layout.isSplitPane ? (
            <ActionButton
              label={t.backToBookings}
              variant="secondary"
              compact
              onPress={() => {
                setSelectedBooking(null);
                void loadBookings();
              }}
              testID="back-to-bookings-button"
            />
          ) : (
            <StatusPill
              label={t.bookingStatusLabels[selectedBooking.status]}
              tone={getBookingStatusTone(selectedBooking.status)}
            />
          )}
          <Pressable onPress={() => void refreshSelectedDetail()} testID="refresh-booking-detail">
            <Text style={styles.linkText}>{t.refreshLabel}</Text>
          </Pressable>
        </View>

        <View style={[sharedStyles.rowBetween, styles.detailHeaderRow]}>
          <Text style={[sharedStyles.title, styles.detailCodeTitle]}>
            {t.bookingCodeLabel}: {selectedBooking.bookingCode}
          </Text>
          {!layout.isSplitPane ? (
            <StatusPill
              label={t.bookingStatusLabels[selectedBooking.status]}
              tone={getBookingStatusTone(selectedBooking.status)}
            />
          ) : null}
        </View>

        <Text style={sharedStyles.metaText}>
          {selectedBooking.slotDate} · {selectedBooking.slotStart} – {selectedBooking.slotEnd}
        </Text>
        {selectedBooking.notes ? (
          <Text style={[sharedStyles.mutedText, styles.notesText]}>
            {t.notesLabel}: {selectedBooking.notes}
          </Text>
        ) : null}

        {detailError ? <Text style={sharedStyles.errorBanner}>{detailError}</Text> : null}

        <View style={sharedStyles.divider} />
        <Text style={sharedStyles.sectionTitle}>{t.bookingItemsTitle}</Text>
        {selectedBooking.items.map((item) => (
          <View key={item.id} style={[sharedStyles.rowBetween, styles.lineItemRow]}>
            <Text style={[sharedStyles.metaText, styles.lineItemTitle]}>
              {item.titleSnapshot}
              {item.quantity > 1 ? ` × ${item.quantity}` : ''}
            </Text>
            <Text style={styles.amountText}>{formatPaise(item.lineTotalPaise)}</Text>
          </View>
        ))}

        <View style={sharedStyles.divider} />
        <View style={sharedStyles.rowBetween}>
          <Text style={sharedStyles.metaText}>{t.subtotalLabel}</Text>
          <Text style={styles.amountText}>{formatPaise(selectedBooking.subtotalPaise)}</Text>
        </View>
        <View style={sharedStyles.rowBetween}>
          <Text style={sharedStyles.metaText}>{t.visitingCharge}</Text>
          <Text style={styles.amountText}>{formatPaise(selectedBooking.visitingChargePaise)}</Text>
        </View>
        {selectedBooking.extrasPaise > 0 ? (
          <View style={sharedStyles.rowBetween}>
            <Text style={sharedStyles.metaText}>{t.extrasTitle}</Text>
            <Text style={styles.amountText}>{formatPaise(selectedBooking.extrasPaise)}</Text>
          </View>
        ) : null}
        {selectedBooking.discountPaise > 0 ? (
          <View style={sharedStyles.rowBetween}>
            <Text style={sharedStyles.metaText}>{t.discountLabel}</Text>
            <Text style={styles.discountText}>-{formatPaise(selectedBooking.discountPaise)}</Text>
          </View>
        ) : null}
        <View style={sharedStyles.rowBetween}>
          <Text style={sharedStyles.metaText}>{t.gstLabel}</Text>
          <Text style={styles.amountText}>{formatPaise(selectedBooking.gstPaise)}</Text>
        </View>
        <View style={[sharedStyles.rowBetween, styles.totalLine]}>
          <Text style={styles.totalLabel}>{t.totalLabel}</Text>
          <Text style={styles.totalValue}>{formatPaise(selectedBooking.totalPaise)}</Text>
        </View>
      </View>

      <ProviderAndOtpCard t={t} booking={selectedBooking} />

      <LiveTrackingCard
        t={t}
        apiUrl={apiUrl}
        accessToken={accessToken}
        booking={selectedBooking}
        onBookingEvent={() => void refreshSelectedDetail()}
      />

      <ExtrasPaymentInvoiceCard
        t={t}
        booking={selectedBooking}
        busyExtraId={busyExtraId}
        confirmingPayment={confirmingPayment}
        confirmedPayment={confirmedPayment}
        loadingInvoice={loadingInvoice}
        invoice={invoice}
        onRespondExtra={(extra, decision) => void handleRespondExtra(extra, decision)}
        onConfirmPayment={() => void handleConfirmPayment()}
        onLoadInvoice={() => void handleLoadInvoice()}
      />

      <BookingActionsCard
        t={t}
        booking={selectedBooking}
        actionBusy={actionBusy}
        submittedRating={submittedRating}
        sosAlert={sosAlert}
        onLoadSlotsForDate={handleLoadSlotsForDate}
        onCancelBooking={(reason) => void handleCancelBooking(reason)}
        onRescheduleBooking={(d, s, e) => void handleRescheduleBooking(d, s, e)}
        onRequestReassign={(reason) => void handleRequestReassign(reason)}
        onRateBooking={(s, p, c) => void handleRateBooking(s, p, c)}
        onTriggerSos={(note) => void handleTriggerSos(note)}
      />

      {/* Status History */}
      {selectedBooking.statusHistory.length > 0 ? (
        <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
          <Text style={sharedStyles.sectionTitle}>{t.statusHistoryTitle}</Text>
          {selectedBooking.statusHistory.map((entry, idx) => (
            <View key={`${entry.toStatus}-${idx}`} style={styles.historyRow}>
              <Text style={styles.historyStatus}>
                {entry.fromStatus ? `${entry.fromStatus} → ` : ''}
                {entry.toStatus}
              </Text>
              {entry.reason ? <Text style={sharedStyles.mutedText}>{entry.reason}</Text> : null}
              <Text style={sharedStyles.mutedText}>{entry.createdAt}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.container, { maxWidth: layout.contentMaxWidth }]}>
      {layout.isSplitPane ? (
        <View style={styles.splitContainer}>
          <View style={styles.splitLeft}>{listCard}</View>
          <View style={styles.splitRight}>{detailPane}</View>
        </View>
      ) : loadingDetail || selectedBooking ? (
        detailPane
      ) : (
        listCard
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
    flex: 0.9,
  },
  splitRight: {
    flex: 1.35,
  },
  detailStack: {
    width: '100%',
    alignItems: 'center',
  },
  bookingRowCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 13,
    backgroundColor: COLORS.surface,
    marginBottom: 10,
    gap: 6,
    ...CARD_SHADOW,
  },
  bookingRowCardActive: {
    borderColor: COLORS.accent,
    borderWidth: 1.5,
    backgroundColor: COLORS.accentSoft,
  },
  pressedScale: {
    opacity: 0.94,
    transform: [{ scale: 0.99 }],
  },
  bookingRowMeta: {
    marginTop: 2,
  },
  linkText: {
    color: COLORS.accent,
    fontSize: 13,
    fontWeight: '700',
  },
  bookingCode: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
    flexShrink: 1,
  },
  bookingTotal: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.accentDark,
    flexShrink: 0,
  },
  detailHeaderRow: {
    marginTop: 12,
    marginBottom: 4,
  },
  detailCodeTitle: {
    marginBottom: 0,
    flex: 1,
    minWidth: 160,
  },
  notesText: {
    marginTop: 4,
  },
  lineItemRow: {
    marginBottom: 4,
  },
  lineItemTitle: {
    flex: 1,
    minWidth: 140,
  },
  amountText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  discountText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.successText,
  },
  totalLine: {
    marginTop: 6,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  totalValue: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.accentDark,
  },
  historyRow: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  historyStatus: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
});
