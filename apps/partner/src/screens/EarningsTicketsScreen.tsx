import {
  CreateTicketBodySchema,
  ProviderEarningsResponse,
  Ticket,
  TicketPriority,
} from '@pariseva/shared';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { extractErrorMessage, formatPaise } from '../helpers';
import { TranslationKey } from '../i18n';
import { partnerStyles as styles } from '../styles';
import { PartnerScreenBaseProps } from '../types';

const PRIORITY_LABEL_KEYS: Record<TicketPriority, TranslationKey> = {
  low: 'ticketPriorityLow',
  normal: 'ticketPriorityNormal',
  high: 'ticketPriorityHigh',
  urgent: 'ticketPriorityUrgent',
};

const PRIORITIES: readonly TicketPriority[] = ['low', 'normal', 'high', 'urgent'] as const;

export function EarningsTicketsScreen({
  t,
  runAuthenticated,
  onError,
  onSuccess,
  clearBanners,
}: PartnerScreenBaseProps) {
  const [loading, setLoading] = useState(true);
  const [earnings, setEarnings] = useState<ProviderEarningsResponse | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<TicketPriority>('normal');
  const [bookingIdInput, setBookingIdInput] = useState('');
  const [creatingTicket, setCreatingTicket] = useState(false);

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyFor, setSendingReplyFor] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [earningsRes, ticketsRes] = await runAuthenticated(async (client) =>
        Promise.all([client.getProviderEarnings(), client.listTickets()]),
      );
      setEarnings(earningsRes);
      setTickets(ticketsRes);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setLoading(false);
    }
  }, [onError, runAuthenticated, t.genericError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateTicket = async () => {
    clearBanners();
    const trimmedBookingId = bookingIdInput.trim();
    const parsed = CreateTicketBodySchema.safeParse({
      subject: subject.trim(),
      message: message.trim(),
      priority,
      ...(trimmedBookingId.length > 0 ? { bookingId: trimmedBookingId } : {}),
    });

    if (!parsed.success) {
      onError(t.invalidTicketError);
      return;
    }

    setCreatingTicket(true);
    try {
      const created = await runAuthenticated((client) => client.createTicket(parsed.data));
      setTickets((prev) => [created, ...prev]);
      setSubject('');
      setMessage('');
      setBookingIdInput('');
      setPriority('normal');
      onSuccess(t.ticketCreatedMessage);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setCreatingTicket(false);
    }
  };

  const handleSendReply = async (ticketId: string) => {
    clearBanners();
    const draft = (replyDrafts[ticketId] ?? '').trim();
    if (!draft) {
      return;
    }

    setSendingReplyFor(ticketId);
    try {
      const msg = await runAuthenticated((client) =>
        client.addTicketMessage(ticketId, { body: draft, isInternalNote: false }),
      );
      setTickets((prev) =>
        prev.map((ticket) =>
          ticket.id === ticketId
            ? { ...ticket, messages: [...(ticket.messages ?? []), msg] }
            : ticket,
        ),
      );
      setReplyDrafts((prev) => ({ ...prev, [ticketId]: '' }));
      onSuccess(t.replySentMessage);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setSendingReplyFor(null);
    }
  };

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeaderRow}>
        <View style={styles.flex1}>
          <Text style={styles.sectionTitle}>{t.earningsTitle}</Text>
          <Text style={styles.sectionSubtitle}>{t.earningsSubtitle}</Text>
        </View>
        <Pressable
          style={styles.smallButton}
          onPress={() => void loadData()}
          testID="refresh-earnings-button"
        >
          <Text style={styles.smallButtonText}>{t.refreshButton}</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#5b21b6" />
          <Text style={styles.loadingText}>{t.loadingLabel}</Text>
        </View>
      ) : (
        <View>
          {earnings ? (
            <View style={styles.statGrid} testID="earnings-summary-card">
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>{t.completedJobsLabel}</Text>
                <Text style={styles.statValue}>{earnings.completedJobs}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>{t.totalEarnedLabel}</Text>
                <Text style={styles.statValue}>{formatPaise(earnings.totalEarnedPaise)}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>{t.commissionDeductedLabel}</Text>
                <Text style={styles.statValue}>
                  {formatPaise(earnings.commissionDeductedPaise)}
                </Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>{t.cashHeldLabel}</Text>
                <Text style={styles.statValue}>
                  {formatPaise(earnings.cashHeldByProviderPaise)}
                </Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>{t.netPayableLabel}</Text>
                <Text style={[styles.statValue, styles.statValueHighlight]}>
                  {formatPaise(earnings.netPayableToProviderPaise)}
                </Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>{t.owesPlatformLabel}</Text>
                <Text
                  style={[
                    styles.statValue,
                    earnings.providerOwesPlatformPaise > 0 ? styles.statValueDanger : null,
                  ]}
                >
                  {formatPaise(earnings.providerOwesPlatformPaise)}
                </Text>
              </View>
            </View>
          ) : null}

          {/* Support Tickets */}
          <View style={styles.metaDivider} />
          <Text style={styles.sectionTitle}>{t.ticketsTitle}</Text>
          <Text style={styles.sectionSubtitle}>{t.ticketsSubtitle}</Text>

          <View style={styles.itemCard}>
            <Text style={styles.subSectionTitle}>{t.createTicketTitle}</Text>
            <Text style={styles.fieldLabel}>{t.ticketSubjectLabel}</Text>
            <TextInput
              style={styles.input}
              value={subject}
              onChangeText={setSubject}
              placeholder={t.ticketSubjectPlaceholder}
              placeholderTextColor="#94a3b8"
              testID="ticket-subject-input"
            />

            <Text style={styles.fieldLabel}>{t.ticketMessageLabel}</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={message}
              onChangeText={setMessage}
              placeholder={t.ticketMessagePlaceholder}
              placeholderTextColor="#94a3b8"
              multiline
              testID="ticket-message-input"
            />

            <Text style={styles.fieldLabel}>{t.ticketPriorityLabel}</Text>
            <View style={styles.rowWrap}>
              {PRIORITIES.map((item) => {
                const selected = priority === item;
                return (
                  <Pressable
                    key={item}
                    style={[styles.chip, selected && styles.chipSelected]}
                    onPress={() => setPriority(item)}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {t[PRIORITY_LABEL_KEYS[item]]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>{t.ticketBookingIdLabel}</Text>
            <TextInput
              style={styles.input}
              value={bookingIdInput}
              onChangeText={setBookingIdInput}
              placeholder={t.ticketBookingIdPlaceholder}
              placeholderTextColor="#94a3b8"
              autoCapitalize="none"
            />

            <Pressable
              style={[styles.primaryButton, creatingTicket && styles.buttonDisabled]}
              onPress={() => void handleCreateTicket()}
              disabled={creatingTicket}
              testID="create-ticket-button"
            >
              <Text style={styles.primaryButtonText}>{t.createTicketButton}</Text>
            </Pressable>
          </View>

          {tickets.length === 0 ? (
            <View style={styles.metaCard}>
              <Text style={styles.mutedText}>{t.noTickets}</Text>
            </View>
          ) : (
            tickets.map((ticket) => {
              const sending = sendingReplyFor === ticket.id;
              return (
                <View key={ticket.id} style={styles.itemCard} testID={`ticket-card-${ticket.id}`}>
                  <View style={styles.metaRow}>
                    <Text style={[styles.metaValue, styles.flex1]}>{ticket.subject}</Text>
                    <View style={styles.onboardingBadge}>
                      <Text style={styles.onboardingBadgeText}>
                        {ticket.status} · {ticket.priority}
                      </Text>
                    </View>
                  </View>

                  {ticket.messages && ticket.messages.length > 0 ? (
                    <View style={{ marginTop: 8, gap: 6 }}>
                      {ticket.messages.map((msg) => (
                        <View key={msg.id} style={styles.infoBox}>
                          <Text style={styles.infoText}>{msg.body}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <View style={[styles.row, { marginTop: 10 }]}>
                    <TextInput
                      style={[styles.input, styles.flex1, styles.inputCompact]}
                      value={replyDrafts[ticket.id] ?? ''}
                      onChangeText={(val) =>
                        setReplyDrafts((prev) => ({ ...prev, [ticket.id]: val }))
                      }
                      placeholder={t.ticketReplyPlaceholder}
                      placeholderTextColor="#94a3b8"
                      editable={!sending}
                    />
                    <Pressable
                      style={[styles.secondaryButton, sending && styles.buttonDisabled]}
                      onPress={() => void handleSendReply(ticket.id)}
                      disabled={sending}
                    >
                      <Text style={styles.secondaryButtonText}>{t.sendReplyButton}</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </View>
      )}
    </View>
  );
}
