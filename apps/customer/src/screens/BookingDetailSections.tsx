import {
  AvailableSlot,
  BookingDetail,
  BookingExtra,
  Invoice,
  PaymentRecord,
  Rating,
  SosAlert,
} from '@pariseva/shared';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { io, Socket } from 'socket.io-client';
import { OsmMap } from '../components/OsmMap';
import { hasValidMapCoords } from '../components/osmMapTypes';
import {
  estimateEtaMinutes,
  extractAddressCoords,
  formatPaise,
  formatPartnerEta,
  formatProviderDetails,
  formatSlotRange,
  getBookingOtpDisplayState,
  getBookingOtpStageLabel,
  getUpcomingDates,
  isSlotSelectable,
} from '../helpers';
import { CustomerTranslations } from '../i18n';
import { COLORS, sharedStyles } from '../theme';

interface ProviderLocationPayload {
  bookingId?: string;
  lat: number;
  lng: number;
  recordedAt?: string;
  etaMinutes?: number;
}

interface ProviderAndOtpCardProps {
  t: CustomerTranslations;
  booking: BookingDetail;
}

export function ProviderAndOtpCard({ t, booking }: ProviderAndOtpCardProps) {
  const provider = booking.providerInfo;
  const hasProvider = Boolean(provider);
  const otpState = getBookingOtpDisplayState(booking);
  const otpHelperLabel = getBookingOtpStageLabel(otpState.stage, {
    startOtpHelper: t.startOtpHelper,
    endOtpHelper: t.endOtpHelper,
    otpPendingNote: t.otpPendingNote,
  });

  if (!hasProvider && otpState.stage === 'none') {
    return null;
  }

  const formattedProvider = provider
    ? formatProviderDetails(provider, {
        fromPrefix: t.providerComingFromPrefix,
        kmAwaySuffix: t.providerKmAwaySuffix,
        jobsDoneSuffix: t.providerJobsDoneSuffix,
        reliableSuffix: t.providerReliableSuffix,
      })
    : null;

  return (
    <View style={sharedStyles.card}>
      {provider && formattedProvider ? (
        <View style={styles.sectionBlock}>
          <Text style={sharedStyles.sectionTitle}>{t.assignedProviderTitle}</Text>
          <View style={sharedStyles.rowBetween}>
            <View style={styles.flexOne}>
              <View style={styles.providerHeaderRow}>
                <Text style={styles.providerName}>{provider.fullName}</Text>
                <Text style={styles.tierBadge} testID="provider-tier-badge">
                  {formattedProvider.tierLabel}
                </Text>
              </View>
              {formattedProvider.originDistanceText ? (
                <Text style={sharedStyles.metaText} testID="provider-origin-distance">
                  {formattedProvider.originDistanceText}
                </Text>
              ) : null}
              <Text style={sharedStyles.metaText} testID="provider-reliability">
                {formattedProvider.experienceText ? `${formattedProvider.experienceText} · ` : ''}
                {formattedProvider.reliabilityText}
              </Text>
            </View>
            {provider.phone ? (
              <Pressable
                style={sharedStyles.accentButton}
                onPress={() => void Linking.openURL(`tel:${provider.phone}`)}
                testID="call-provider-button"
              >
                <Text style={styles.btnText}>
                  {t.callProvider} ({provider.phone})
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {otpState.stage !== 'none' ? (
        <View style={hasProvider ? styles.otpBlockWithDivider : undefined}>
          <Text style={sharedStyles.sectionTitle}>{t.otpsTitle}</Text>
          {otpState.stage === 'start_otp' && otpState.startOtp ? (
            <View style={styles.otpBox}>
              <Text style={sharedStyles.mutedText}>{t.startOtpLabel}</Text>
              <Text style={styles.otpCode} testID="start-otp-value">
                {otpState.startOtp}
              </Text>
              {otpHelperLabel ? (
                <Text
                  style={[sharedStyles.metaText, styles.otpHelperText]}
                  testID="start-otp-helper"
                >
                  {otpHelperLabel}
                </Text>
              ) : null}
            </View>
          ) : null}

          {otpState.stage === 'end_otp' && otpState.endOtp ? (
            <View style={styles.otpBox}>
              <Text style={sharedStyles.mutedText}>{t.endOtpLabel}</Text>
              <Text style={styles.otpCode} testID="end-otp-value">
                {otpState.endOtp}
              </Text>
              {otpHelperLabel ? (
                <Text style={[sharedStyles.metaText, styles.otpHelperText]} testID="end-otp-helper">
                  {otpHelperLabel}
                </Text>
              ) : null}
            </View>
          ) : null}

          {otpState.stage === 'pending_reveal' && otpHelperLabel ? (
            <Text style={sharedStyles.mutedText} testID="otp-pending-note">
              {otpHelperLabel}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

interface LiveTrackingCardProps {
  t: CustomerTranslations;
  apiUrl: string;
  accessToken: string;
  booking: BookingDetail;
  onBookingEvent: () => void;
}

export function LiveTrackingCard({
  t,
  apiUrl,
  accessToken,
  booking,
  onBookingEvent,
}: LiveTrackingCardProps) {
  const isTrackable =
    booking.status === 'assigned' ||
    booking.status === 'on_the_way' ||
    booking.status === 'arrived' ||
    booking.status === 'in_progress';

  const [enabled, setEnabled] = useState(isTrackable);
  const [connState, setConnState] = useState<'disconnected' | 'connecting' | 'connected'>(
    'disconnected',
  );
  const [location, setLocation] = useState<ProviderLocationPayload | null>(null);

  useEffect(() => {
    if (!enabled || !accessToken) {
      setConnState('disconnected');
      return;
    }

    setConnState('connecting');
    const socket: Socket = io(`${apiUrl.replace(/\/+$/, '')}/tracking`, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 3,
    });

    socket.on('connect', () => {
      setConnState('connected');
      socket.emit('join', { bookingId: booking.id });
    });

    socket.on('disconnect', () => {
      setConnState('disconnected');
    });

    socket.on('connect_error', () => {
      setConnState('disconnected');
    });

    socket.on('provider:location', (payload: ProviderLocationPayload) => {
      if (
        typeof payload?.lat === 'number' &&
        typeof payload?.lng === 'number' &&
        (!payload.bookingId || payload.bookingId === booking.id)
      ) {
        setLocation(payload);
      }
    });

    socket.on('booking:status', () => {
      onBookingEvent();
    });

    socket.on('booking:extra_updated', () => {
      onBookingEvent();
    });

    return () => {
      socket.disconnect();
    };
  }, [accessToken, apiUrl, booking.id, enabled, onBookingEvent]);

  const destCoords = extractAddressCoords(booking.addressSnapshot);
  const etaMinutes =
    location !== null
      ? (location.etaMinutes ??
        estimateEtaMinutes(location.lat, location.lng, destCoords.lat, destCoords.lng))
      : null;

  const statusLabel =
    connState === 'connected'
      ? t.trackingConnected
      : connState === 'connecting'
        ? t.trackingConnecting
        : t.trackingDisconnected;

  const hasMapCoords =
    hasValidMapCoords(destCoords.lat, destCoords.lng) ||
    hasValidMapCoords(location?.lat ?? null, location?.lng ?? null);

  return (
    <View style={sharedStyles.card}>
      <View style={[sharedStyles.rowBetween, styles.trackingHeader]}>
        <Text style={sharedStyles.sectionTitle}>{t.liveTrackingTitle}</Text>
        <View
          style={[
            styles.statusPill,
            connState === 'connected' ? styles.statusPillLive : styles.statusPillIdle,
          ]}
        >
          <Text style={styles.statusPillText} testID="tracking-status">
            {statusLabel}
          </Text>
        </View>
      </View>

      {hasMapCoords ? (
        <View style={styles.mapWrapper}>
          <OsmMap
            mode="tracking"
            lat={destCoords.lat}
            lng={destCoords.lng}
            partnerLat={location?.lat ?? null}
            partnerLng={location?.lng ?? null}
            height={220}
            destinationLabel={t.mapDestinationLabel}
            partnerLabel={booking.providerInfo?.fullName ?? t.mapPartnerLabel}
            testID="live-tracking-map"
          />
        </View>
      ) : null}

      {location && etaMinutes !== null ? (
        <View style={styles.locationBox}>
          <Text style={styles.etaText} testID="tracking-eta-text">
            {formatPartnerEta(t.partnerEtaPrefix, etaMinutes, t.partnerEtaSuffix)}
          </Text>
          {location.recordedAt ? (
            <Text style={sharedStyles.mutedText}>{location.recordedAt}</Text>
          ) : null}
        </View>
      ) : (
        <Text style={[sharedStyles.metaText, styles.waitingText]} testID="tracking-waiting-text">
          {t.waitingForLocation}
        </Text>
      )}

      <Pressable
        style={sharedStyles.secondaryButton}
        onPress={() => setEnabled((prev) => !prev)}
        testID="toggle-tracking-button"
      >
        <Text style={sharedStyles.secondaryButtonText}>
          {enabled ? t.disconnectTracking : t.connectTracking}
        </Text>
      </Pressable>
    </View>
  );
}

interface ExtrasPaymentInvoiceCardProps {
  t: CustomerTranslations;
  booking: BookingDetail;
  busyExtraId: string | null;
  confirmingPayment: boolean;
  confirmedPayment: PaymentRecord | null;
  loadingInvoice: boolean;
  invoice: Invoice | null;
  onRespondExtra: (extra: BookingExtra, decision: 'approved' | 'rejected') => void;
  onConfirmPayment: () => void;
  onLoadInvoice: () => void;
}

export function ExtrasPaymentInvoiceCard({
  t,
  booking,
  busyExtraId,
  confirmingPayment,
  confirmedPayment,
  loadingInvoice,
  invoice,
  onRespondExtra,
  onConfirmPayment,
  onLoadInvoice,
}: ExtrasPaymentInvoiceCardProps) {
  const canConfirmPayment = booking.status === 'in_progress' || booking.status === 'completed';

  return (
    <>
      {/* Extras */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.sectionTitle}>{t.extrasTitle}</Text>
        {booking.extras.length === 0 ? (
          <Text style={sharedStyles.metaText}>{t.noExtrasYet}</Text>
        ) : (
          booking.extras.map((extra) => {
            const pending = extra.status === 'pending';
            const isBusy = busyExtraId === extra.id;
            return (
              <View key={extra.id} style={sharedStyles.subCard}>
                <View style={sharedStyles.rowBetween}>
                  <Text style={styles.extraTitle}>
                    {extra.title} × {extra.quantity}
                  </Text>
                  <Text style={styles.extraAmount}>
                    {formatPaise(extra.unitPricePaise * extra.quantity)}
                  </Text>
                </View>
                <Text style={sharedStyles.mutedText}>{t.extraStatusLabels[extra.status]}</Text>

                {pending ? (
                  <View style={[sharedStyles.rowWrap, styles.extraActions]}>
                    <Pressable
                      style={[sharedStyles.accentButton, isBusy && sharedStyles.buttonDisabled]}
                      onPress={() => onRespondExtra(extra, 'approved')}
                      disabled={isBusy}
                      testID={`approve-extra-${extra.id}`}
                    >
                      <Text style={styles.btnText}>{t.approveExtra}</Text>
                    </Pressable>
                    <Pressable
                      style={[
                        sharedStyles.dangerOutlineButton,
                        isBusy && sharedStyles.buttonDisabled,
                      ]}
                      onPress={() => onRespondExtra(extra, 'rejected')}
                      disabled={isBusy}
                      testID={`reject-extra-${extra.id}`}
                    >
                      <Text style={sharedStyles.dangerOutlineButtonText}>{t.rejectExtra}</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </View>

      {/* Payment & Invoice */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.sectionTitle}>{t.paymentTitle}</Text>

        {confirmedPayment ? (
          <View style={sharedStyles.successBanner}>
            <Text style={styles.confirmedText}>
              {t.paymentConfirmedBadge} ({confirmedPayment.method.toUpperCase()} ·{' '}
              {formatPaise(confirmedPayment.amountPaise)})
            </Text>
          </View>
        ) : canConfirmPayment ? (
          <Pressable
            style={[
              sharedStyles.primaryButton,
              styles.actionSpacer,
              confirmingPayment && sharedStyles.buttonDisabled,
            ]}
            onPress={onConfirmPayment}
            disabled={confirmingPayment}
            testID="confirm-payment-button"
          >
            <Text style={sharedStyles.primaryButtonText}>
              {confirmingPayment ? t.confirmingPayment : t.confirmPaymentButton}
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          style={[sharedStyles.secondaryButton, loadingInvoice && sharedStyles.buttonDisabled]}
          onPress={onLoadInvoice}
          disabled={loadingInvoice}
          testID="view-invoice-button"
        >
          <Text style={sharedStyles.secondaryButtonText}>
            {loadingInvoice ? t.loadingInvoice : t.viewInvoiceButton}
          </Text>
        </Pressable>

        {invoice ? (
          <View style={[sharedStyles.subCard, styles.invoiceCard]} testID="invoice-card">
            <Text style={sharedStyles.sectionTitle}>{t.invoiceTitle}</Text>
            <Text style={sharedStyles.metaText}>
              {t.invoiceNumberLabel}: {invoice.invoiceNumber}
            </Text>
            <Text style={sharedStyles.metaText}>
              {t.issuedAtLabel}: {invoice.issuedAt}
            </Text>
            <Text style={styles.invoiceTotal}>
              {t.totalLabel}: {formatPaise(invoice.totalPaise)}
            </Text>
            <Text style={sharedStyles.fieldLabel}>{t.gstBreakupLabel}</Text>
            {Object.entries(invoice.gstBreakup).map(([key, val]) => (
              <Text key={key} style={sharedStyles.mutedText}>
                {key}: {String(val)}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    </>
  );
}

interface BookingActionsCardProps {
  t: CustomerTranslations;
  booking: BookingDetail;
  actionBusy: boolean;
  submittedRating: Rating | null;
  sosAlert: SosAlert | null;
  onLoadSlotsForDate: (date: string) => Promise<AvailableSlot[]>;
  onCancelBooking: (reason: string) => void;
  onRescheduleBooking: (slotDate: string, slotStart: string, slotEnd: string) => void;
  onRequestReassign: (reason?: string) => void;
  onRateBooking: (serviceStars: number, providerStars: number, comment: string) => void;
  onTriggerSos: (note: string) => void;
}

export function BookingActionsCard({
  t,
  booking,
  actionBusy,
  submittedRating,
  sosAlert,
  onLoadSlotsForDate,
  onCancelBooking,
  onRescheduleBooking,
  onRequestReassign,
  onRateBooking,
  onTriggerSos,
}: BookingActionsCardProps) {
  const isFinished = booking.status === 'completed' || booking.status === 'cancelled';
  const canReschedule =
    booking.status === 'requested' ||
    booking.status === 'confirmed' ||
    booking.status === 'assigned';
  const canReassign =
    booking.status === 'requested' ||
    booking.status === 'confirmed' ||
    booking.status === 'assigned' ||
    booking.status === 'on_the_way';

  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);

  const [showReassign, setShowReassign] = useState(false);
  const [reassignReason, setReassignReason] = useState('');
  const [reassignError, setReassignError] = useState<string | null>(null);

  const [showReschedule, setShowReschedule] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState(getUpcomingDates(2)[1] ?? booking.slotDate);
  const [rescheduleSlots, setRescheduleSlots] = useState<AvailableSlot[]>([]);
  const [loadingRescheduleSlots, setLoadingRescheduleSlots] = useState(false);
  const [selectedRescheduleSlot, setSelectedRescheduleSlot] = useState<AvailableSlot | null>(null);

  const [serviceStars, setServiceStars] = useState(5);
  const [providerStars, setProviderStars] = useState(5);
  const [ratingComment, setRatingComment] = useState('');

  const [showSos, setShowSos] = useState(false);
  const [sosNote, setSosNote] = useState('');

  useEffect(() => {
    if (!showReschedule || !/^\d{4}-\d{2}-\d{2}$/.test(rescheduleDate)) {
      return;
    }
    let mounted = true;
    setLoadingRescheduleSlots(true);
    void onLoadSlotsForDate(rescheduleDate)
      .then((list) => {
        if (mounted) {
          setRescheduleSlots(list);
          setSelectedRescheduleSlot(list.find(isSlotSelectable) ?? null);
        }
      })
      .finally(() => {
        if (mounted) {
          setLoadingRescheduleSlots(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, [onLoadSlotsForDate, rescheduleDate, showReschedule]);

  return (
    <View style={sharedStyles.card}>
      {/* Rate completed booking */}
      {booking.status === 'completed' ? (
        <View style={styles.sectionBlock}>
          <Text style={sharedStyles.sectionTitle}>{t.rateBookingTitle}</Text>
          {submittedRating ? (
            <View style={sharedStyles.successBanner}>
              <Text style={styles.confirmedText}>{t.ratingSubmittedSuccess}</Text>
              <Text style={sharedStyles.mutedText}>
                {t.serviceStarsLabel}: {submittedRating.serviceStars}/5 · {t.providerStarsLabel}:{' '}
                {submittedRating.providerStars}/5
              </Text>
            </View>
          ) : (
            <>
              <Text style={sharedStyles.fieldLabel}>{t.serviceStarsLabel}</Text>
              <View style={sharedStyles.chipRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Pressable
                    key={`svc-${star}`}
                    style={[sharedStyles.chip, serviceStars === star && sharedStyles.chipActive]}
                    onPress={() => setServiceStars(star)}
                  >
                    <Text
                      style={[
                        sharedStyles.chipText,
                        serviceStars === star && sharedStyles.chipTextActive,
                      ]}
                    >
                      {'★'.repeat(star)}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={sharedStyles.fieldLabel}>{t.providerStarsLabel}</Text>
              <View style={sharedStyles.chipRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Pressable
                    key={`prv-${star}`}
                    style={[sharedStyles.chip, providerStars === star && sharedStyles.chipActive]}
                    onPress={() => setProviderStars(star)}
                  >
                    <Text
                      style={[
                        sharedStyles.chipText,
                        providerStars === star && sharedStyles.chipTextActive,
                      ]}
                    >
                      {'★'.repeat(star)}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <TextInput
                style={[sharedStyles.input, sharedStyles.textArea]}
                value={ratingComment}
                onChangeText={setRatingComment}
                placeholder={t.ratingCommentPlaceholder}
                placeholderTextColor={COLORS.placeholder}
                multiline
              />
              <Pressable
                style={[sharedStyles.primaryButton, actionBusy && sharedStyles.buttonDisabled]}
                onPress={() => onRateBooking(serviceStars, providerStars, ratingComment)}
                disabled={actionBusy}
                testID="submit-rating-button"
              >
                <Text style={sharedStyles.primaryButtonText}>
                  {actionBusy ? t.submittingRating : t.submitRatingButton}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      ) : null}

      {/* Reschedule, Reassign & Cancel */}
      {!isFinished ? (
        <View style={styles.sectionBlock}>
          <View style={sharedStyles.rowWrap}>
            {canReschedule ? (
              <Pressable
                style={sharedStyles.secondaryButton}
                onPress={() => setShowReschedule((prev) => !prev)}
                testID="toggle-reschedule-button"
              >
                <Text style={sharedStyles.secondaryButtonText}>{t.rescheduleBookingButton}</Text>
              </Pressable>
            ) : null}
            {canReassign ? (
              <Pressable
                style={sharedStyles.secondaryButton}
                onPress={() => setShowReassign((prev) => !prev)}
                testID="toggle-reassign-button"
              >
                <Text style={sharedStyles.secondaryButtonText}>
                  {t.requestDifferentProviderButton}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              style={sharedStyles.dangerOutlineButton}
              onPress={() => setShowCancel((prev) => !prev)}
              testID="toggle-cancel-button"
            >
              <Text style={sharedStyles.dangerOutlineButtonText}>{t.cancelBookingButton}</Text>
            </Pressable>
            <Pressable
              style={sharedStyles.dangerButton}
              onPress={() => setShowSos((prev) => !prev)}
              testID="toggle-sos-button"
            >
              <Text style={sharedStyles.primaryButtonText}>{t.sosButton}</Text>
            </Pressable>
          </View>

          {showReassign ? (
            <View style={styles.inlinePanel}>
              <TextInput
                style={sharedStyles.input}
                value={reassignReason}
                onChangeText={setReassignReason}
                placeholder={t.reassignReasonPlaceholder}
                placeholderTextColor={COLORS.placeholder}
                testID="reassign-reason-input"
              />
              {reassignError ? <Text style={sharedStyles.errorBanner}>{reassignError}</Text> : null}
              <Pressable
                style={[sharedStyles.accentButton, actionBusy && sharedStyles.buttonDisabled]}
                onPress={() => {
                  const trimmed = reassignReason.trim();
                  if (trimmed.length === 1) {
                    setReassignError(t.reassignReasonError);
                    return;
                  }
                  setReassignError(null);
                  onRequestReassign(trimmed.length >= 2 ? trimmed : undefined);
                  setReassignReason('');
                  setShowReassign(false);
                }}
                disabled={actionBusy}
                testID="confirm-reassign-button"
              >
                <Text style={sharedStyles.primaryButtonText}>{t.confirmReassignButton}</Text>
              </Pressable>
            </View>
          ) : null}

          {showReschedule ? (
            <View style={styles.inlinePanel}>
              <Text style={sharedStyles.fieldLabel}>{t.slotDateTitle}</Text>
              <TextInput
                style={sharedStyles.input}
                value={rescheduleDate}
                onChangeText={setRescheduleDate}
                placeholder="YYYY-MM-DD"
              />
              {loadingRescheduleSlots ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : rescheduleSlots.length === 0 ? (
                <Text style={sharedStyles.metaText}>{t.noSlotsAvailable}</Text>
              ) : (
                <View style={sharedStyles.chipRow}>
                  {rescheduleSlots.map((slot) => {
                    const selectable = isSlotSelectable(slot);
                    const active =
                      selectedRescheduleSlot?.slotStart === slot.slotStart &&
                      selectedRescheduleSlot?.slotEnd === slot.slotEnd;
                    return (
                      <Pressable
                        key={`${slot.slotStart}-${slot.slotEnd}`}
                        style={[
                          sharedStyles.chip,
                          active && sharedStyles.chipActive,
                          !selectable && sharedStyles.buttonDisabled,
                        ]}
                        onPress={() => (selectable ? setSelectedRescheduleSlot(slot) : undefined)}
                        disabled={!selectable}
                      >
                        <Text
                          style={[sharedStyles.chipText, active && sharedStyles.chipTextActive]}
                        >
                          {formatSlotRange(slot)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
              <Pressable
                style={[
                  sharedStyles.accentButton,
                  (!selectedRescheduleSlot || actionBusy) && sharedStyles.buttonDisabled,
                ]}
                onPress={() => {
                  if (selectedRescheduleSlot) {
                    onRescheduleBooking(
                      rescheduleDate,
                      selectedRescheduleSlot.slotStart,
                      selectedRescheduleSlot.slotEnd,
                    );
                    setShowReschedule(false);
                  }
                }}
                disabled={!selectedRescheduleSlot || actionBusy}
                testID="confirm-reschedule-button"
              >
                <Text style={sharedStyles.primaryButtonText}>{t.confirmRescheduleButton}</Text>
              </Pressable>
            </View>
          ) : null}

          {showCancel ? (
            <View style={styles.inlinePanel}>
              <TextInput
                style={sharedStyles.input}
                value={cancelReason}
                onChangeText={setCancelReason}
                placeholder={t.cancelReasonPlaceholder}
                placeholderTextColor={COLORS.placeholder}
              />
              {cancelError ? <Text style={sharedStyles.errorBanner}>{cancelError}</Text> : null}
              <Pressable
                style={[sharedStyles.dangerButton, actionBusy && sharedStyles.buttonDisabled]}
                onPress={() => {
                  if (cancelReason.trim().length < 2) {
                    setCancelError(t.cancelReasonError);
                    return;
                  }
                  setCancelError(null);
                  onCancelBooking(cancelReason.trim());
                  setShowCancel(false);
                }}
                disabled={actionBusy}
                testID="confirm-cancel-button"
              >
                <Text style={sharedStyles.primaryButtonText}>{t.confirmCancelButton}</Text>
              </Pressable>
            </View>
          ) : null}

          {showSos ? (
            <View style={styles.inlinePanel}>
              <TextInput
                style={sharedStyles.input}
                value={sosNote}
                onChangeText={setSosNote}
                placeholder={t.sosNotePlaceholder}
                placeholderTextColor={COLORS.placeholder}
              />
              <Pressable
                style={[sharedStyles.dangerButton, actionBusy && sharedStyles.buttonDisabled]}
                onPress={() => {
                  onTriggerSos(sosNote.trim());
                  setShowSos(false);
                }}
                disabled={actionBusy}
                testID="confirm-sos-button"
              >
                <Text style={sharedStyles.primaryButtonText}>{t.confirmSosButton}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {sosAlert ? (
        <View style={sharedStyles.warnBanner}>
          <Text style={styles.sosText}>
            {t.sosTriggeredSuccess} (ID: {sosAlert.id} · {sosAlert.status})
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionBlock: {
    marginBottom: 8,
  },
  flexOne: {
    flex: 1,
  },
  providerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
    flexWrap: 'wrap',
  },
  providerName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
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
  btnText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '600',
  },
  otpBlockWithDivider: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  otpBox: {
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  otpCode: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 3,
    marginTop: 4,
  },
  otpHelperText: {
    marginTop: 6,
    textAlign: 'center',
  },
  trackingHeader: {
    marginBottom: 8,
  },
  mapWrapper: {
    marginBottom: 10,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillLive: {
    backgroundColor: COLORS.successBg,
  },
  statusPillIdle: {
    backgroundColor: COLORS.surfaceAlt,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  locationBox: {
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
    gap: 4,
  },
  etaText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.accent,
  },
  waitingText: {
    marginBottom: 10,
  },
  extraTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
  },
  extraAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.accent,
  },
  extraActions: {
    marginTop: 10,
  },
  actionSpacer: {
    marginBottom: 10,
  },
  confirmedText: {
    color: COLORS.successText,
    fontSize: 13,
    fontWeight: '700',
  },
  invoiceCard: {
    marginTop: 12,
    gap: 4,
  },
  invoiceTotal: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.accent,
    marginVertical: 6,
  },
  inlinePanel: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  sosText: {
    color: COLORS.warnText,
    fontSize: 13,
    fontWeight: '600',
  },
});
