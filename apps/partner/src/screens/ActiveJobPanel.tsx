import {
  BookingDetail,
  JobExecutionStatus,
  JobStatusUpdateBody,
  PaymentMethod,
  RateCardItem,
} from '@pariseva/shared';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';
import { ActionButton, StatusPill } from '../components/UiKit';
import { buildSampleUploadPayload, pickUploadFilePayload } from '../filePicker';
import {
  buildJobStatusUpdateBody,
  buildMapsUrl,
  buildTelUrl,
  doesStatusRequireOtp,
  extractCoordinatesFromSnapshot,
  extractCustomerPhoneFromSnapshot,
  extractErrorMessage,
  formatAddressSnapshot,
  formatPaise,
  getJobStatusLabelKey,
  getNextJobExecutionStatus,
  JOB_STATUS_SEQUENCE,
} from '../helpers';
import { formatTemplate, TranslationKey } from '../i18n';
import { getDeviceCoordinates } from '../location';
import {
  enqueueJobStatusAction,
  generateClientEventId,
  isLikelyOfflineError,
  OfflineQueueStorage,
} from '../offlineQueue';
import { useResponsiveLayout } from '../responsive';
import { partnerStyles as styles } from '../styles';
import { PartnerScreenBaseProps } from '../types';

export interface ActiveJobPanelProps extends PartnerScreenBaseProps {
  job: BookingDetail;
  queueStorage: OfflineQueueStorage;
  onJobUpdated: (updated: BookingDetail) => void;
  onQueueChanged: () => Promise<void> | void;
  onClose: () => void;
}

const STEP_LABEL_KEYS: Record<JobExecutionStatus, TranslationKey> = {
  on_the_way: 'jobStatusOnTheWay',
  arrived: 'jobStatusArrived',
  in_progress: 'jobStatusInProgress',
  completed: 'jobStatusCompleted',
};

const NEXT_ACTION_LABEL_KEYS: Record<JobExecutionStatus, TranslationKey> = {
  on_the_way: 'actionMarkOnTheWay',
  arrived: 'actionMarkArrived',
  in_progress: 'actionStartJob',
  completed: 'actionCompleteJob',
};

const CHECKLIST_KEYS: readonly TranslationKey[] = [
  'checklistItemTools',
  'checklistItemSafety',
  'checklistItemWorkArea',
  'checklistItemTested',
];

export function ActiveJobPanel({
  t,
  runAuthenticated,
  onError,
  onSuccess,
  clearBanners,
  job,
  queueStorage,
  onJobUpdated,
  onQueueChanged,
  onClose,
}: ActiveJobPanelProps) {
  const layout = useResponsiveLayout();
  const [otpInput, setOtpInput] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [checklist, setChecklist] = useState<Record<string, boolean>>({
    tools: false,
    safety: false,
    workArea: false,
    tested: false,
  });
  const [beforePhotoIds, setBeforePhotoIds] = useState<string[]>([]);
  const [afterPhotoIds, setAfterPhotoIds] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState<'before' | 'after' | null>(null);

  const [sendingLocation, setSendingLocation] = useState(false);
  const [autoPingEnabled, setAutoPingEnabled] = useState(job.status === 'on_the_way');

  const [rateCardItems, setRateCardItems] = useState<RateCardItem[]>([]);
  const [selectedRateCardId, setSelectedRateCardId] = useState<string | null>(null);
  const [extraTitle, setExtraTitle] = useState('');
  const [extraQty, setExtraQty] = useState('1');
  const [extraRupees, setExtraRupees] = useState('');
  const [addingExtra, setAddingExtra] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi'>('cash');
  const [paymentRupees, setPaymentRupees] = useState(() => (job.totalPaise / 100).toFixed(2));
  const [recordingPayment, setRecordingPayment] = useState(false);

  const [sosNote, setSosNote] = useState('');
  const [sendingSos, setSendingSos] = useState(false);

  useEffect(() => {
    setPaymentRupees((job.totalPaise / 100).toFixed(2));
  }, [job.id, job.totalPaise]);

  useEffect(() => {
    if (job.status === 'on_the_way') {
      setAutoPingEnabled(true);
    } else if (job.status === 'completed' || job.status === 'cancelled') {
      setAutoPingEnabled(false);
    }
  }, [job.status]);

  useEffect(() => {
    let cancelled = false;
    async function loadRateCard() {
      try {
        const items = await runAuthenticated((client) => client.listRateCardItems(job.categoryId));
        if (!cancelled) {
          setRateCardItems(items.filter((item) => item.isActive));
        }
      } catch {
        // Rate card is optional helper data
      }
    }
    void loadRateCard();
    return () => {
      cancelled = true;
    };
  }, [job.categoryId, runAuthenticated]);

  const resolveFallbackCoords = useCallback((): { lat?: number; lng?: number } => {
    const snapshotCoords = extractCoordinatesFromSnapshot(job.addressSnapshot);
    return snapshotCoords ?? {};
  }, [job.addressSnapshot]);

  const sendLocationPing = useCallback(
    async (silent: boolean) => {
      if (!silent) {
        clearBanners();
        setSendingLocation(true);
      }

      try {
        const fallback = resolveFallbackCoords();
        const coords = await getDeviceCoordinates(fallback.lat, fallback.lng);
        await runAuthenticated((client) =>
          client.sendProviderLocation({
            bookingId: job.id,
            lat: coords.lat,
            lng: coords.lng,
            recordedAt: new Date().toISOString(),
          }),
        );
        if (!silent) {
          onSuccess(t.locationSentMessage);
        }
      } catch (err) {
        if (!silent) {
          onError(extractErrorMessage(err, t.genericError));
        }
      } finally {
        if (!silent) {
          setSendingLocation(false);
        }
      }
    },
    [clearBanners, job.id, onError, onSuccess, resolveFallbackCoords, runAuthenticated, t],
  );

  useEffect(() => {
    if (!autoPingEnabled) {
      return;
    }
    void sendLocationPing(true);
    const timer = setInterval(() => {
      void sendLocationPing(true);
    }, 10000);
    return () => clearInterval(timer);
  }, [autoPingEnabled, sendLocationPing]);

  const nextStatus = getNextJobExecutionStatus(job.status);

  const handleAdvanceStatus = async () => {
    if (!nextStatus) {
      return;
    }
    clearBanners();

    const checklistPayload: Record<string, boolean> = {
      tools: Boolean(checklist.tools),
      safety: Boolean(checklist.safety),
      workArea: Boolean(checklist.workArea),
      tested: Boolean(checklist.tested),
    };

    const bodyResult = buildJobStatusUpdateBody({
      nextStatus,
      otp: otpInput,
      clientEventId: generateClientEventId(),
      occurredAt: new Date().toISOString(),
      ...(nextStatus === 'completed'
        ? {
            checklistResponses: checklistPayload,
            beforePhotoFileIds: beforePhotoIds,
            afterPhotoFileIds: afterPhotoIds,
          }
        : {}),
    });

    if (!bodyResult.ok) {
      onError(t[bodyResult.errorKey]);
      return;
    }

    const body: JobStatusUpdateBody = bodyResult.value;
    setUpdatingStatus(true);
    try {
      const updated = await runAuthenticated((client) => client.updateJobStatus(job.id, body));
      onJobUpdated(updated);
      setOtpInput('');
      onSuccess(t.jobStatusUpdatedMessage);
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        await enqueueJobStatusAction(queueStorage, job.id, body);
        await onQueueChanged();
        onJobUpdated({ ...job, status: nextStatus });
        setOtpInput('');
        onSuccess(t.queuedOfflineMessage);
      } else {
        onError(extractErrorMessage(err, t.genericError));
      }
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleUploadPhoto = async (stage: 'before' | 'after', useSample: boolean) => {
    clearBanners();
    setUploadingPhoto(stage);
    try {
      const payload = useSample
        ? buildSampleUploadPayload(`job-${stage}`, 'private')
        : await pickUploadFilePayload(`job-${stage}`, 'private', 'image/jpeg,image/png,image/webp');
      if (!payload) {
        setUploadingPhoto(null);
        return;
      }

      const fileRecord = await runAuthenticated((client) => client.uploadFile(payload));
      if (stage === 'before') {
        setBeforePhotoIds((prev) => [...prev, fileRecord.id]);
      } else {
        setAfterPhotoIds((prev) => [...prev, fileRecord.id]);
      }
      onSuccess(t.photoAttachedMessage);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setUploadingPhoto(null);
    }
  };

  const handleAddExtra = async () => {
    clearBanners();
    const trimmedTitle = extraTitle.trim();
    const quantity = Number.parseInt(extraQty, 10);
    const priceRupeesNum = Number(extraRupees);

    if (
      trimmedTitle.length < 2 ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      !Number.isFinite(priceRupeesNum) ||
      priceRupeesNum < 0
    ) {
      onError(t.invalidExtraError);
      return;
    }

    const unitPricePaise = Math.round(priceRupeesNum * 100);
    setAddingExtra(true);
    try {
      await runAuthenticated((client) =>
        client.addBookingExtra(job.id, {
          rateCardItemId: selectedRateCardId,
          title: trimmedTitle,
          quantity,
          unitPricePaise,
        }),
      );
      const refreshed = await runAuthenticated((client) => client.getBookingDetail(job.id));
      onJobUpdated(refreshed);
      setSelectedRateCardId(null);
      setExtraTitle('');
      setExtraQty('1');
      setExtraRupees('');
      onSuccess(t.extraAddedMessage);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setAddingExtra(false);
    }
  };

  const handleRecordPayment = async () => {
    clearBanners();
    const rupeesNum = Number(paymentRupees);
    if (!Number.isFinite(rupeesNum) || rupeesNum < 0) {
      onError(t.invalidPaymentError);
      return;
    }

    const method: PaymentMethod = paymentMethod;
    const amountPaise = Math.round(rupeesNum * 100);
    setRecordingPayment(true);
    try {
      await runAuthenticated((client) =>
        client.recordProviderPayment(job.id, {
          method: method === 'upi' ? 'upi' : 'cash',
          amountPaise,
        }),
      );
      onSuccess(t.paymentRecordedMessage);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setRecordingPayment(false);
    }
  };

  const handleTriggerSos = async () => {
    clearBanners();
    setSendingSos(true);
    try {
      const fallback = resolveFallbackCoords();
      const coords = await getDeviceCoordinates(fallback.lat, fallback.lng);
      const alert = await runAuthenticated((client) =>
        client.triggerSos({
          bookingId: job.id,
          lat: coords.lat,
          lng: coords.lng,
          ...(sosNote.trim() ? { note: sosNote.trim() } : {}),
        }),
      );
      setSosNote('');
      onSuccess(
        formatTemplate(t.sosTriggeredTemplate, {
          id: alert.id.slice(0, 8),
          status: alert.status,
        }),
      );
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setSendingSos(false);
    }
  };

  const handleCallCustomer = async () => {
    clearBanners();
    const phone = extractCustomerPhoneFromSnapshot(job.addressSnapshot);
    if (!phone) {
      onError(t.noCustomerPhoneError);
      return;
    }
    try {
      await Linking.openURL(buildTelUrl(phone));
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    }
  };

  const handleNavigate = async () => {
    clearBanners();
    const coords = extractCoordinatesFromSnapshot(job.addressSnapshot);
    const addressText = formatAddressSnapshot(job.addressSnapshot);
    try {
      await Linking.openURL(buildMapsUrl(coords?.lat, coords?.lng, addressText));
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    }
  };

  const currentStepIdx = JOB_STATUS_SEQUENCE.indexOf(job.status as JobExecutionStatus);

  return (
    <View style={styles.activeJobCard} testID="active-job-panel">
      <View style={styles.sectionHeaderRow}>
        <View style={styles.flex1}>
          <Text style={styles.sectionTitle}>
            {t.activeJobTitle}: #{job.bookingCode}
          </Text>
          <View style={[styles.jobMetaChipRow, { marginTop: 4 }]}>
            <StatusPill label={t[getJobStatusLabelKey(job.status)]} tone="primary" compact />
            <View style={styles.slotPill}>
              <Text style={styles.slotPillText}>
                {job.slotDate} · {job.slotStart}–{job.slotEnd}
              </Text>
            </View>
          </View>
        </View>
        <ActionButton
          label={t.activeJobCloseButton}
          onPress={onClose}
          variant="secondary"
          size="sm"
          testID="active-job-close-button"
        />
      </View>

      <Text style={[styles.mutedText, { marginBottom: 6 }]}>
        {formatAddressSnapshot(job.addressSnapshot)}
      </Text>

      {job.items.length > 0 ? (
        <View style={[styles.metaCard, { marginBottom: 10 }]}>
          {job.items.map((item) => (
            <View key={item.id} style={styles.metaRow}>
              <Text style={[styles.metaLabel, styles.flex1]}>
                {item.titleSnapshot} × {item.quantity}
              </Text>
              <Text style={styles.metaValue}>{formatPaise(item.lineTotalPaise)}</Text>
            </View>
          ))}
          <View style={styles.metaDivider} />
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t.bookingTotalLabel}</Text>
            <Text style={styles.metaValue}>{formatPaise(job.totalPaise)}</Text>
          </View>
        </View>
      ) : null}

      {/* Phone Dialer & Navigation Handoff */}
      <View style={[styles.row, { marginBottom: 12 }]}>
        <ActionButton
          label={t.callCustomerButton}
          icon="📞"
          onPress={() => void handleCallCustomer()}
          variant="secondary"
          size="sm"
          style={styles.flex1}
          testID="call-customer-button"
        />
        <ActionButton
          label={t.navigateButton}
          icon="🧭"
          onPress={() => void handleNavigate()}
          variant="secondary"
          size="sm"
          style={styles.flex1}
          testID="navigate-customer-button"
        />
      </View>

      {/* Status Stepper */}
      <Text style={styles.fieldLabel}>{t.statusStepperTitle}</Text>
      <View style={styles.stepperRow}>
        {JOB_STATUS_SEQUENCE.map((step, idx) => {
          const isDone = currentStepIdx > idx || job.status === 'completed';
          const isCurrent = currentStepIdx === idx && job.status !== 'completed';
          return (
            <View
              key={step}
              style={[
                styles.stepPill,
                isDone && styles.stepPillDone,
                isCurrent && styles.stepPillCurrent,
              ]}
            >
              <Text style={[styles.stepPillText, isCurrent && styles.stepPillTextCurrent]}>
                {t[STEP_LABEL_KEYS[step]]}
              </Text>
            </View>
          );
        })}
      </View>

      {nextStatus ? (
        <View style={{ marginBottom: 12 }}>
          {nextStatus === 'completed' ? (
            <View style={{ marginBottom: 10 }}>
              <Text style={styles.fieldLabel}>{t.checklistTitle}</Text>
              {(
                [
                  ['tools', CHECKLIST_KEYS[0]],
                  ['safety', CHECKLIST_KEYS[1]],
                  ['workArea', CHECKLIST_KEYS[2]],
                  ['tested', CHECKLIST_KEYS[3]],
                ] as const
              ).map(([key, labelKey]) => {
                const checked = Boolean(checklist[key]);
                return (
                  <Pressable
                    key={key}
                    style={[styles.checkboxRow, { marginBottom: 8 }]}
                    onPress={() => setChecklist((prev) => ({ ...prev, [key]: !prev[key] }))}
                  >
                    <View style={[styles.checkboxBox, checked && styles.checkboxBoxChecked]}>
                      {checked ? <Text style={styles.checkboxTick}>✓</Text> : null}
                    </View>
                    <Text style={styles.checkboxLabel}>{t[labelKey]}</Text>
                  </Pressable>
                );
              })}

              <Text style={styles.fieldLabel}>{t.photosTitle}</Text>
              <View style={[styles.row, { marginBottom: 8 }]}>
                <Pressable
                  style={[
                    styles.secondaryButton,
                    styles.flex1,
                    { minWidth: 130 },
                    uploadingPhoto === 'before' && styles.buttonDisabled,
                  ]}
                  onPress={() => void handleUploadPhoto('before', false)}
                  onLongPress={() => void handleUploadPhoto('before', true)}
                  disabled={uploadingPhoto !== null}
                  testID="upload-before-photo-button"
                >
                  <Text style={styles.secondaryButtonText}>
                    {t.uploadBeforePhotoButton} ({beforePhotoIds.length})
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.secondaryButton,
                    styles.flex1,
                    { minWidth: 130 },
                    uploadingPhoto === 'after' && styles.buttonDisabled,
                  ]}
                  onPress={() => void handleUploadPhoto('after', false)}
                  onLongPress={() => void handleUploadPhoto('after', true)}
                  disabled={uploadingPhoto !== null}
                  testID="upload-after-photo-button"
                >
                  <Text style={styles.secondaryButtonText}>
                    {t.uploadAfterPhotoButton} ({afterPhotoIds.length})
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {doesStatusRequireOtp(nextStatus) ? (
            <View>
              <Text style={styles.fieldLabel}>
                {nextStatus === 'in_progress' ? t.startOtpLabel : t.endOtpLabel}
              </Text>
              <TextInput
                style={styles.input}
                value={otpInput}
                onChangeText={setOtpInput}
                placeholder={t.jobOtpPlaceholder}
                placeholderTextColor="#94a3b8"
                keyboardType="number-pad"
                maxLength={6}
                testID="job-execution-otp-input"
              />
            </View>
          ) : null}

          <ActionButton
            label={updatingStatus ? t.updatingLabel : t[NEXT_ACTION_LABEL_KEYS[nextStatus]]}
            onPress={() => void handleAdvanceStatus()}
            variant="primary"
            loading={updatingStatus}
            disabled={updatingStatus}
            testID="advance-job-status-button"
          />
        </View>
      ) : null}

      {/* Live Location Sharing (GPS automatic, zero raw coordinates) */}
      <View style={styles.metaDivider} />
      <Text style={styles.subSectionTitle}>{t.locationPingTitle}</Text>
      <View
        style={[styles.locationStatusBanner, autoPingEnabled && styles.locationStatusBannerActive]}
        testID="location-sharing-status"
      >
        <View
          style={[styles.locationStatusDot, autoPingEnabled && styles.locationStatusDotActive]}
        />
        <Text style={styles.locationStatusText}>
          {autoPingEnabled ? t.locationSharingActive : t.locationSharingPaused}
        </Text>
      </View>
      <View
        style={layout.compact ? { marginBottom: 10, gap: 8 } : [styles.row, { marginBottom: 10 }]}
      >
        <ActionButton
          label={sendingLocation ? t.sendingLocationButton : t.sendLocationButton}
          onPress={() => void sendLocationPing(false)}
          variant="secondary"
          size="sm"
          loading={sendingLocation}
          disabled={sendingLocation}
          style={layout.compact ? undefined : styles.flex1}
          testID="send-location-button"
        />
        <Pressable
          style={[styles.chip, autoPingEnabled && styles.chipSelected]}
          onPress={() => setAutoPingEnabled((prev) => !prev)}
          testID="auto-ping-toggle"
        >
          <Text style={[styles.chipText, autoPingEnabled && styles.chipTextSelected]}>
            {t.autoPingToggleLabel}
          </Text>
        </Pressable>
      </View>

      {/* Rate-Card Extras */}
      <View style={styles.metaDivider} />
      <Text style={styles.subSectionTitle}>{t.extrasTitle}</Text>
      {rateCardItems.length > 0 ? (
        <View>
          <Text style={styles.mutedText}>{t.rateCardLabel}</Text>
          <View style={[styles.rowWrap, { marginTop: 6 }]}>
            {rateCardItems.map((rc) => {
              const selected = selectedRateCardId === rc.id;
              return (
                <Pressable
                  key={rc.id}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => {
                    setSelectedRateCardId(rc.id);
                    setExtraTitle(`${rc.title} (${rc.unit})`);
                    setExtraRupees((rc.pricePaise / 100).toFixed(2));
                  }}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {rc.title} · {formatPaise(rc.pricePaise)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <Text style={styles.fieldLabel}>{t.extraTitleLabel}</Text>
      <TextInput
        style={[styles.input, styles.inputCompact]}
        value={extraTitle}
        onChangeText={(val) => {
          setExtraTitle(val);
          if (!val) setSelectedRateCardId(null);
        }}
        placeholder={t.extraTitlePlaceholder}
        placeholderTextColor="#94a3b8"
        testID="extra-title-input"
      />
      <View style={styles.row}>
        <View style={styles.flex1}>
          <Text style={styles.fieldLabel}>{t.extraQtyLabel}</Text>
          <TextInput
            style={[styles.input, styles.inputCompact]}
            value={extraQty}
            onChangeText={setExtraQty}
            keyboardType="number-pad"
            testID="extra-qty-input"
          />
        </View>
        <View style={styles.flex1}>
          <Text style={styles.fieldLabel}>{t.extraPriceLabel}</Text>
          <TextInput
            style={[styles.input, styles.inputCompact]}
            value={extraRupees}
            onChangeText={setExtraRupees}
            keyboardType="numeric"
            placeholder="0.00"
            placeholderTextColor="#94a3b8"
            testID="extra-price-input"
          />
        </View>
      </View>
      <ActionButton
        label={addingExtra ? t.kycSavingButton : t.addExtraButton}
        onPress={() => void handleAddExtra()}
        variant="secondary"
        loading={addingExtra}
        disabled={addingExtra}
        testID="add-extra-button"
      />

      {job.extras.length > 0 ? (
        <View style={{ marginTop: 8 }}>
          {job.extras.map((ex) => (
            <View key={ex.id} style={styles.metaRow}>
              <Text style={[styles.mutedText, styles.flex1]}>
                {ex.title} × {ex.quantity} ({ex.status})
              </Text>
              <Text style={styles.metaValue}>{formatPaise(ex.unitPricePaise * ex.quantity)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {/* Payment Recording */}
      <View style={styles.metaDivider} />
      <Text style={styles.subSectionTitle}>{t.paymentTitle}</Text>
      <View style={[styles.rowWrap, { marginBottom: 8 }]}>
        {(['cash', 'upi'] as const).map((method) => {
          const active = paymentMethod === method;
          return (
            <Pressable
              key={method}
              style={[styles.chip, active && styles.chipSelected]}
              onPress={() => setPaymentMethod(method)}
              testID={`payment-method-${method}`}
            >
              <Text style={[styles.chipText, active && styles.chipTextSelected]}>
                {method === 'cash' ? t.paymentCash : t.paymentUpi}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.fieldLabel}>{t.paymentAmountLabel}</Text>
      <TextInput
        style={[styles.input, styles.inputCompact]}
        value={paymentRupees}
        onChangeText={setPaymentRupees}
        keyboardType="numeric"
        testID="payment-amount-input"
      />
      <ActionButton
        label={recordingPayment ? t.kycSavingButton : t.recordPaymentButton}
        onPress={() => void handleRecordPayment()}
        variant="success"
        loading={recordingPayment}
        disabled={recordingPayment}
        testID="record-payment-button"
      />

      {/* SOS */}
      <View style={styles.metaDivider} />
      <Text style={styles.subSectionTitle}>{t.sosTitle}</Text>
      <TextInput
        style={[styles.input, styles.inputCompact]}
        value={sosNote}
        onChangeText={setSosNote}
        placeholder={t.sosNotePlaceholder}
        placeholderTextColor="#94a3b8"
        testID="sos-note-input"
      />
      <ActionButton
        label={t.triggerSosButton}
        onPress={() => void handleTriggerSos()}
        variant="danger"
        loading={sendingSos}
        disabled={sendingSos}
        testID="trigger-sos-button"
      />
    </View>
  );
}
