import {
  BookingDetail,
  BookingExtra,
  BookingSummary,
  Invoice,
  PaymentRecord,
  Rating,
  SosAlert,
} from '@pariseva/shared';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  AuthedRunner,
  extractAddressCoords,
  extractErrorMessage,
  formatPaise,
  SessionExpiredError,
  ShowToastFn,
} from '../helpers';
import { CustomerTranslations } from '../i18n';
import { COLORS, sharedStyles } from '../theme';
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

export function BookingsScreen({
  t,
  apiUrl,
  accessToken,
  initialBookingId,
  onClearInitialBookingId,
  runAuthed,
  onShowToast,
}: BookingsScreenProps) {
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

  if (loadingDetail) {
    return (
      <View style={sharedStyles.card}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={[sharedStyles.metaText, styles.centerText]}>{t.loadingLabel}</Text>
      </View>
    );
  }

  if (selectedBooking) {
    return (
      <View style={styles.container}>
        {/* Booking Header & Summary */}
        <View style={sharedStyles.card}>
          <View style={sharedStyles.rowBetween}>
            <Pressable
              style={sharedStyles.secondaryButton}
              onPress={() => {
                setSelectedBooking(null);
                void loadBookings();
              }}
              testID="back-to-bookings-button"
            >
              <Text style={sharedStyles.secondaryButtonText}>{t.backToBookings}</Text>
            </Pressable>
            <Pressable onPress={() => void refreshSelectedDetail()} testID="refresh-booking-detail">
              <Text style={styles.linkText}>{t.refreshLabel}</Text>
            </Pressable>
          </View>

          <View style={[sharedStyles.rowBetween, styles.detailHeaderRow]}>
            <Text style={sharedStyles.title}>
              {t.bookingCodeLabel}: {selectedBooking.bookingCode}
            </Text>
            <Text style={sharedStyles.badge}>{t.bookingStatusLabels[selectedBooking.status]}</Text>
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
            <View key={item.id} style={sharedStyles.rowBetween}>
              <Text style={sharedStyles.metaText}>
                {item.titleSnapshot} × {item.quantity}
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
            <Text style={styles.amountText}>
              {formatPaise(selectedBooking.visitingChargePaise)}
            </Text>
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
          <View style={sharedStyles.card}>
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
  }

  return (
    <View style={styles.container}>
      <View style={sharedStyles.card}>
        <View style={[sharedStyles.rowBetween, styles.listHeader]}>
          <Text style={sharedStyles.title}>{t.bookingsTitle}</Text>
          <Pressable onPress={() => void loadBookings()} testID="refresh-bookings-button">
            <Text style={styles.linkText}>{t.refreshLabel}</Text>
          </Pressable>
        </View>

        {listError ? <Text style={sharedStyles.errorBanner}>{listError}</Text> : null}
        {detailError ? <Text style={sharedStyles.errorBanner}>{detailError}</Text> : null}

        {loadingList ? (
          <ActivityIndicator size="small" color={COLORS.primary} />
        ) : bookings.length === 0 ? (
          <Text style={sharedStyles.metaText}>{t.noBookingsYet}</Text>
        ) : (
          bookings.map((b) => (
            <Pressable
              key={b.id}
              style={sharedStyles.subCard}
              onPress={() => void openBookingDetail(b.id)}
              testID={`booking-row-${b.bookingCode}`}
            >
              <View style={sharedStyles.rowBetween}>
                <Text style={styles.bookingCode}>{b.bookingCode}</Text>
                <Text style={sharedStyles.badge}>{t.bookingStatusLabels[b.status]}</Text>
              </View>
              <View style={sharedStyles.rowBetween}>
                <Text style={sharedStyles.metaText}>
                  {b.slotDate} · {b.slotStart}–{b.slotEnd}
                </Text>
                <Text style={styles.bookingTotal}>{formatPaise(b.totalPaise)}</Text>
              </View>
            </Pressable>
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
  },
  centerText: {
    textAlign: 'center',
    marginTop: 8,
  },
  listHeader: {
    marginBottom: 8,
  },
  linkText: {
    color: COLORS.accent,
    fontSize: 13,
    fontWeight: '600',
  },
  bookingCode: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  bookingTotal: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.accent,
  },
  detailHeaderRow: {
    marginTop: 12,
  },
  notesText: {
    marginTop: 4,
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
    fontWeight: '700',
    color: COLORS.text,
  },
  totalValue: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.accent,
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
