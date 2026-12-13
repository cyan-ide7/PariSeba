import { ProviderJobSummary } from '@pariseva/shared';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { extractErrorMessage, formatPaise, getJobStatusLabelKey } from '../helpers';
import { partnerStyles as styles } from '../styles';
import { PartnerScreenBaseProps } from '../types';

export interface ScheduleScreenProps extends PartnerScreenBaseProps {
  onOpenJob: (bookingId: string) => void;
}

export function ScheduleScreen({ t, runAuthenticated, onError, onOpenJob }: ScheduleScreenProps) {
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

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeaderRow}>
        <View style={styles.flex1}>
          <Text style={styles.sectionTitle}>{t.scheduleTitle}</Text>
          <Text style={styles.sectionSubtitle}>{t.scheduleSubtitle}</Text>
        </View>
        <Pressable
          style={styles.smallButton}
          onPress={() => void loadSchedule()}
          testID="refresh-schedule-button"
        >
          <Text style={styles.smallButtonText}>{t.refreshButton}</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#5b21b6" />
          <Text style={styles.loadingText}>{t.loadingLabel}</Text>
        </View>
      ) : schedule.length === 0 ? (
        <View style={styles.metaCard}>
          <Text style={styles.mutedText}>{t.noScheduledJobs}</Text>
        </View>
      ) : (
        schedule.map((job) => (
          <View
            key={job.bookingId}
            style={styles.itemCard}
            testID={`schedule-item-${job.bookingCode}`}
          >
            <View style={styles.metaRow}>
              <Text style={styles.metaValue}>
                #{job.bookingCode} · {job.categoryName}
              </Text>
              <View
                style={[
                  styles.onboardingBadge,
                  job.status === 'completed' ? styles.statusBadgeApproved : null,
                ]}
              >
                <Text
                  style={[
                    styles.onboardingBadgeText,
                    job.status === 'completed' ? styles.statusBadgeApprovedText : null,
                  ]}
                >
                  {t[getJobStatusLabelKey(job.status)]}
                </Text>
              </View>
            </View>

            <Text style={[styles.mutedText, { marginTop: 4 }]}>
              {job.slotDate} · {job.slotStart}–{job.slotEnd} · {job.areaName}
            </Text>
            <Text style={[styles.mutedText, { marginTop: 2 }]}>{job.addressText}</Text>

            <View style={[styles.metaRow, { marginTop: 8 }]}>
              <Text style={styles.metaLabel}>
                {t.earningLabel}: {formatPaise(job.providerEarningPaise)}
              </Text>
              <Pressable
                style={styles.smallButton}
                onPress={() => onOpenJob(job.bookingId)}
                testID={`schedule-open-${job.bookingCode}`}
              >
                <Text style={styles.smallButtonText}>{t.manageJobButton}</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
    </View>
  );
}
