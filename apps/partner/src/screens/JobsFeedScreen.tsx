import { BookingDetail, ProviderJobSummary } from '@pariseva/shared';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import {
  extractErrorMessage,
  formatJobDistanceLabel,
  formatJobLocality,
  formatJobPayoutBreakdown,
  getJobStatusLabelKey,
  hasActiveAcceptedJob,
  isActiveAcceptedJobStatus,
  isActiveJobInProgressError,
} from '../helpers';
import { formatTemplate } from '../i18n';
import {
  flushOfflineQueue,
  loadOfflineQueue,
  OfflineQueueStorage,
  QueuedJobStatusAction,
} from '../offlineQueue';
import { partnerStyles as styles } from '../styles';
import { PartnerScreenBaseProps } from '../types';
import { ActiveJobPanel } from './ActiveJobPanel';

export interface JobsFeedScreenProps extends PartnerScreenBaseProps {
  isOnline: boolean;
  onOnlineChanged: (isOnline: boolean) => void;
  hasActiveJob?: boolean;
  onActiveJobLockChanged?: (hasActiveJob: boolean) => void;
  queueStorage: OfflineQueueStorage;
  selectedBookingId: string | null;
  onClearSelectedBooking: () => void;
}

export function JobsFeedScreen({
  t,
  runAuthenticated,
  onError,
  onSuccess,
  clearBanners,
  isOnline,
  onOnlineChanged,
  hasActiveJob: hasActiveJobProp,
  onActiveJobLockChanged,
  queueStorage,
  selectedBookingId,
  onClearSelectedBooking,
}: JobsFeedScreenProps) {
  const [loading, setLoading] = useState(true);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [jobs, setJobs] = useState<ProviderJobSummary[]>([]);
  const [assignedJobs, setAssignedJobs] = useState<ProviderJobSummary[]>([]);
  const [activeJob, setActiveJob] = useState<BookingDetail | null>(null);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<QueuedJobStatusAction[]>([]);
  const [syncingQueue, setSyncingQueue] = useState(false);

  const refreshQueueState = useCallback(async () => {
    const items = await loadOfflineQueue(queueStorage);
    setOfflineQueue(items);
  }, [queueStorage]);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      const [offers, schedule] = await runAuthenticated(async (client) =>
        Promise.all([client.listProviderJobs(), client.listProviderSchedule()]),
      );
      setJobs(offers);
      setAssignedJobs(
        schedule.filter((item) => item.status !== 'completed' && item.status !== 'cancelled'),
      );
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setLoading(false);
    }
  }, [onError, runAuthenticated, t.genericError]);

  const openJobDetail = useCallback(
    async (bookingId: string) => {
      clearBanners();
      setBusyBookingId(bookingId);
      try {
        const detail = await runAuthenticated((client) => client.getBookingDetail(bookingId));
        setActiveJob(detail);
      } catch (err) {
        onError(extractErrorMessage(err, t.genericError));
      } finally {
        setBusyBookingId(null);
      }
    },
    [clearBanners, onError, runAuthenticated, t.genericError],
  );

  useEffect(() => {
    void loadJobs();
    void refreshQueueState();
  }, [loadJobs, refreshQueueState]);

  useEffect(() => {
    if (selectedBookingId) {
      void openJobDetail(selectedBookingId);
      onClearSelectedBooking();
    }
  }, [onClearSelectedBooking, openJobDetail, selectedBookingId]);

  const hasActiveJob =
    hasActiveAcceptedJob(assignedJobs) ||
    (activeJob !== null && isActiveAcceptedJobStatus(activeJob.status)) ||
    (loading && Boolean(hasActiveJobProp));

  useEffect(() => {
    if (!loading) {
      onActiveJobLockChanged?.(hasActiveJob);
    }
  }, [hasActiveJob, loading, onActiveJobLockChanged]);

  const handleSyncQueue = async (preserveBanner = false) => {
    if (!preserveBanner) {
      clearBanners();
    }
    setSyncingQueue(true);
    try {
      const result = await flushOfflineQueue(queueStorage, (bookingId, body) =>
        runAuthenticated((client) => client.updateJobStatus(bookingId, body)),
      );
      await refreshQueueState();

      if (result.flushedCount > 0 && result.remainingCount === 0) {
        onSuccess(formatTemplate(t.queueSyncedMessageTemplate, { count: result.flushedCount }));
        await loadJobs();
        if (activeJob) {
          const updated = await runAuthenticated((client) => client.getBookingDetail(activeJob.id));
          setActiveJob(updated);
        }
      } else if (result.remainingCount > 0) {
        onError(t.queueSyncPartialError);
      }
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setSyncingQueue(false);
    }
  };

  const handleToggleOnline = async () => {
    if (hasActiveJob) {
      onError(t.onlineLockedNotice);
      return;
    }
    clearBanners();
    setTogglingOnline(true);
    try {
      const result = await runAuthenticated((client) =>
        client.setProviderOnline({ isOnline: !isOnline }),
      );
      onOnlineChanged(result.isOnline);
      onSuccess(result.isOnline ? t.nowOnlineMessage : t.nowOfflineMessage);
      if (result.isOnline) {
        await loadJobs();
        if (offlineQueue.length > 0) {
          await handleSyncQueue(true);
        }
      }
    } catch (err) {
      if (isActiveJobInProgressError(err)) {
        onError(t.onlineLockedError);
        void loadJobs();
        return;
      }
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setTogglingOnline(false);
    }
  };

  const handleAcceptJob = async (bookingId: string) => {
    clearBanners();
    setBusyBookingId(bookingId);
    try {
      const detail = await runAuthenticated((client) => client.acceptProviderJob(bookingId));
      setActiveJob(detail);
      onSuccess(t.jobAcceptedMessage);
      await loadJobs();
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleDeclineJob = async (bookingId: string) => {
    clearBanners();
    setBusyBookingId(bookingId);
    try {
      await runAuthenticated((client) => client.declineProviderJob(bookingId));
      setJobs((prev) => prev.filter((item) => item.bookingId !== bookingId));
      onSuccess(t.jobDeclinedMessage);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setBusyBookingId(null);
    }
  };

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeaderRow}>
        <View style={styles.flex1}>
          <Text style={styles.sectionTitle}>{t.jobsTitle}</Text>
          <Text style={styles.sectionSubtitle}>{t.jobsSubtitle}</Text>
        </View>
        <Pressable
          style={styles.smallButton}
          onPress={() => void loadJobs()}
          testID="refresh-jobs-button"
        >
          <Text style={styles.smallButtonText}>{t.refreshButton}</Text>
        </Pressable>
      </View>

      {/* Online / Offline Toggle Card */}
      <View style={styles.metaCard}>
        <View style={styles.metaRow}>
          <View style={styles.flex1}>
            <Text style={styles.metaValue}>{isOnline ? t.onlineLabel : t.offlineLabel}</Text>
          </View>
          <Pressable
            style={[
              isOnline ? styles.secondaryButton : styles.successButton,
              (togglingOnline || hasActiveJob) && styles.buttonDisabled,
            ]}
            onPress={() => void handleToggleOnline()}
            disabled={togglingOnline || hasActiveJob}
            testID="toggle-online-button"
          >
            <Text style={isOnline ? styles.secondaryButtonText : styles.successButtonText}>
              {togglingOnline ? t.updatingLabel : isOnline ? t.goOfflineButton : t.goOnlineButton}
            </Text>
          </Pressable>
        </View>
        {hasActiveJob ? (
          <View style={styles.onlineLockNoticeBox} testID="online-lock-notice">
            <Text style={styles.onlineLockNoticeText}>🔒 {t.onlineLockedNotice}</Text>
          </View>
        ) : null}
      </View>

      {/* Offline Queue Banner */}
      {offlineQueue.length > 0 ? (
        <View style={styles.warningBox} testID="offline-queue-banner">
          <Text style={styles.warningText}>
            {formatTemplate(t.offlineQueueBannerTemplate, { count: offlineQueue.length })}
          </Text>
          <Pressable
            style={[styles.primaryButton, syncingQueue && styles.buttonDisabled]}
            onPress={() => void handleSyncQueue()}
            disabled={syncingQueue}
            testID="sync-offline-queue-button"
          >
            <Text style={styles.primaryButtonText}>
              {syncingQueue ? t.syncingQueueButton : t.syncQueueButton}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* Active Job Execution Panel */}
      {activeJob ? (
        <ActiveJobPanel
          t={t}
          runAuthenticated={runAuthenticated}
          onError={onError}
          onSuccess={onSuccess}
          clearBanners={clearBanners}
          job={activeJob}
          queueStorage={queueStorage}
          onJobUpdated={(updated) => {
            setActiveJob(updated);
            setAssignedJobs((prev) =>
              updated.status === 'completed' || updated.status === 'cancelled'
                ? prev.filter((item) => item.bookingId !== updated.id)
                : prev.map((item) =>
                    item.bookingId === updated.id ? { ...item, status: updated.status } : item,
                  ),
            );
            void loadJobs();
          }}
          onQueueChanged={refreshQueueState}
          onClose={() => setActiveJob(null)}
        />
      ) : null}

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#5b21b6" />
          <Text style={styles.loadingText}>{t.loadingLabel}</Text>
        </View>
      ) : (
        <View>
          {/* Nearby Offers */}
          <Text style={styles.subSectionTitle}>{t.nearbyJobsTitle}</Text>
          {jobs.length === 0 ? (
            <View style={styles.metaCard}>
              <Text style={styles.mutedText}>{t.noNearbyJobs}</Text>
            </View>
          ) : (
            jobs.map((job) => {
              const busy = busyBookingId === job.bookingId;
              const hasDistance =
                typeof job.distanceKm === 'number' &&
                Number.isFinite(job.distanceKm) &&
                job.distanceKm >= 0;
              const distanceLabel = formatJobDistanceLabel(job.distanceKm, t);
              const localityLabel = formatJobLocality(job);
              const payout = formatJobPayoutBreakdown(job);

              return (
                <View
                  key={job.bookingId}
                  style={styles.itemCard}
                  testID={`job-offer-${job.bookingCode}`}
                >
                  <View style={styles.metaRow}>
                    <Text style={[styles.metaValue, styles.flex1]}>
                      #{job.bookingCode} · {job.categoryName}
                    </Text>
                    <View style={styles.jobBadgeGroup}>
                      <View
                        style={[styles.distanceBadge, !hasDistance && styles.distanceBadgePending]}
                        testID={`job-distance-${job.bookingCode}`}
                      >
                        <Text
                          style={[
                            styles.distanceBadgeText,
                            !hasDistance && styles.distanceBadgeTextPending,
                          ]}
                        >
                          {distanceLabel}
                        </Text>
                      </View>
                      <View style={styles.onboardingBadge}>
                        <Text style={styles.onboardingBadgeText}>
                          {t[getJobStatusLabelKey(job.status)]}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <Text style={styles.jobLocalityText} testID={`job-locality-${job.bookingCode}`}>
                    {localityLabel}
                  </Text>
                  <Text style={[styles.mutedText, { marginTop: 2 }]}>
                    {job.slotDate} · {job.slotStart}–{job.slotEnd}
                  </Text>

                  <View style={styles.payoutBox} testID={`job-payout-box-${job.bookingCode}`}>
                    <View style={styles.payoutRow}>
                      <Text style={styles.payoutLabel}>{t.bookingTotalLabel}</Text>
                      <Text style={styles.payoutValue}>{payout.customerTotalFormatted}</Text>
                    </View>
                    <View style={styles.payoutRow}>
                      <Text style={styles.payoutLabel}>{t.platformFeeLabel}</Text>
                      <Text style={styles.payoutFeeValue}>{payout.platformFeeFormatted}</Text>
                    </View>
                    <View style={styles.payoutNetRow}>
                      <Text style={styles.payoutNetLabel}>{t.netPayoutLabel}</Text>
                      <Text
                        style={styles.payoutNetValue}
                        testID={`job-net-payout-${job.bookingCode}`}
                      >
                        {payout.netPayoutFormatted}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.row}>
                    <Pressable
                      style={[styles.successButton, styles.flex1, busy && styles.buttonDisabled]}
                      onPress={() => void handleAcceptJob(job.bookingId)}
                      disabled={busy}
                      testID={`accept-job-${job.bookingCode}`}
                    >
                      <Text style={styles.successButtonText}>
                        {busy ? t.updatingLabel : t.acceptJobButton}
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[styles.secondaryButton, busy && styles.buttonDisabled]}
                      onPress={() => void handleDeclineJob(job.bookingId)}
                      disabled={busy}
                      testID={`decline-job-${job.bookingCode}`}
                    >
                      <Text style={styles.secondaryButtonText}>{t.declineJobButton}</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}

          {/* Assigned / Active Jobs */}
          {assignedJobs.length > 0 ? (
            <View>
              <Text style={styles.subSectionTitle}>{t.activeAssignedJobsTitle}</Text>
              {assignedJobs.map((job) => {
                const busy = busyBookingId === job.bookingId;
                return (
                  <View key={job.bookingId} style={styles.itemCard}>
                    <View style={styles.metaRow}>
                      <Text style={styles.metaValue}>
                        #{job.bookingCode} · {job.categoryName}
                      </Text>
                      <View style={styles.onboardingBadge}>
                        <Text style={styles.onboardingBadgeText}>
                          {t[getJobStatusLabelKey(job.status)]}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.mutedText, { marginTop: 4 }]}>
                      {job.slotDate} · {job.slotStart}–{job.slotEnd} · {job.addressText}
                    </Text>
                    <Pressable
                      style={[
                        styles.primaryButton,
                        { marginTop: 10 },
                        busy && styles.buttonDisabled,
                      ]}
                      onPress={() => void openJobDetail(job.bookingId)}
                      disabled={busy}
                      testID={`open-job-${job.bookingCode}`}
                    >
                      <Text style={styles.primaryButtonText}>{t.openJobButton}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}
