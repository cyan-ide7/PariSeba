import { ProviderJobSummary } from '@pariseva/shared';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { ActionButton, EmptyStateCard, SkeletonCardList, StatusPill } from '../components/UiKit';
import { extractErrorMessage, formatPaise, getJobStatusLabelKey } from '../helpers';
import { useResponsiveLayout } from '../responsive';
import { partnerStyles as styles } from '../styles';
import { PartnerScreenBaseProps } from '../types';

export interface ScheduleScreenProps extends PartnerScreenBaseProps {
  onOpenJob: (bookingId: string) => void;
}

export function ScheduleScreen({ t, runAuthenticated, onError, onOpenJob }: ScheduleScreenProps) {
  const layout = useResponsiveLayout();
  const [loading, setLoading] = useState(true);
  const [schedule, setSchedule] = useState<ProviderJobSummary[]>([]);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    try {
      const items = await runAuthenticated((client) => client.listProviderSchedule());
      setSchedule(items);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setLoading(false);
    }
  }, [onError, runAuthenticated, t.genericError]);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  const renderCard = (job: ProviderJobSummary, useHalfWidth: boolean) => {
    const isCompleted = job.status === 'completed';
    const isCancelled = job.status === 'cancelled';

    return (
      <View
        key={job.bookingId}
        style={[styles.itemCard, useHalfWidth && styles.twoColItem]}
        testID={`schedule-item-${job.bookingCode}`}
      >
        <View style={styles.metaRow}>
          <Text style={[styles.metaValue, styles.flex1]} numberOfLines={1}>
            #{job.bookingCode} · {job.categoryName}
          </Text>
          <StatusPill
            label={t[getJobStatusLabelKey(job.status)]}
            tone={isCompleted ? 'success' : isCancelled ? 'danger' : 'warning'}
            compact
          />
        </View>

        <View style={styles.jobMetaChipRow}>
          <View style={styles.slotPill}>
            <Text style={styles.slotPillText}>
              {job.slotDate} · {job.slotStart}–{job.slotEnd}
            </Text>
          </View>
          <StatusPill label={job.areaName} tone="primary" compact />
        </View>

        <Text style={[styles.mutedText, { marginTop: 4 }]} numberOfLines={2}>
          📍 {job.addressText}
        </Text>

        <View style={[styles.metaRow, { marginTop: 10 }]}>
          <View>
            <Text style={styles.metaLabel}>{t.earningLabel}</Text>
            <Text style={[styles.metaValue, { color: '#047857' }]}>
              {formatPaise(job.providerEarningPaise)}
            </Text>
          </View>
          <ActionButton
            label={t.manageJobButton}
            onPress={() => onOpenJob(job.bookingId)}
            variant="secondary"
            size="sm"
            testID={`schedule-open-${job.bookingCode}`}
          />
        </View>
      </View>
    );
  };

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeaderRow}>
        <View style={styles.flex1}>
          <Text style={styles.sectionTitle}>{t.scheduleTitle}</Text>
          <Text style={styles.sectionSubtitle}>{t.scheduleSubtitle}</Text>
        </View>
        <ActionButton
          label={t.refreshButton}
          onPress={() => void loadSchedule()}
          variant="secondary"
          size="sm"
          loading={loading}
          testID="refresh-schedule-button"
        />
      </View>

      {loading ? (
        <SkeletonCardList count={3} compact={layout.compact} testID="schedule-skeleton" />
      ) : schedule.length === 0 ? (
        <EmptyStateCard
          iconName="part-schedule-active"
          title={t.scheduleEmptyTitle}
          description={t.noScheduledJobs}
          actionLabel={t.refreshButton}
          onAction={() => void loadSchedule()}
          testID="schedule-empty-state"
        />
      ) : layout.isSplitPane && schedule.length > 1 ? (
        <View style={styles.twoColGrid} testID="schedule-grid">
          {schedule.map((job) => renderCard(job, true))}
        </View>
      ) : (
        schedule.map((job) => renderCard(job, false))
      )}
    </View>
  );
}
