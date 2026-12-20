import {
  CreateTicketBodySchema,
  ProviderEarningsResponse,
  Ticket,
  TicketPriority,
} from '@pariseva/shared';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import {
  ActionButton,
  EmptyStateCard,
  SkeletonCardList,
  StatMetricCard,
  StatusPill,
} from '../components/UiKit';
import { extractErrorMessage, formatPaise } from '../helpers';
import { TranslationKey } from '../i18n';
import { useResponsiveLayout } from '../responsive';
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
  const layout = useResponsiveLayout();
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

  const statWidth = layout.statColumns === 3 ? '31%' : '47%';

  const renderEarningsCard = () =>
    earnings ? (
      <View style={styles.statGrid} testID="earnings-summary-card">
        <StatMetricCard
          label={t.completedJobsLabel}
          value={earnings.completedJobs}
          tone="primary"
          style={{ width: statWidth, flexGrow: 1 }}
        />
        <StatMetricCard
          label={t.totalEarnedLabel}
          value={formatPaise(earnings.totalEarnedPaise)}
          style={{ width: statWidth, flexGrow: 1 }}
        />
        <StatMetricCard
          label={t.commissionDeductedLabel}
          value={formatPaise(earnings.commissionDeductedPaise)}
          style={{ width: statWidth, flexGrow: 1 }}
        />
        <StatMetricCard
          label={t.cashHeldLabel}
          value={formatPaise(earnings.cashHeldByProviderPaise)}
          style={{ width: statWidth, flexGrow: 1 }}
        />
        <StatMetricCard
          label={t.netPayableLabel}
          value={formatPaise(earnings.netPayableToProviderPaise)}
          tone="success"
          style={{ width: statWidth, flexGrow: 1 }}
        />
        <StatMetricCard
          label={t.owesPlatformLabel}
          value={formatPaise(earnings.providerOwesPlatformPaise)}
          tone={earnings.providerOwesPlatformPaise > 0 ? 'danger' : 'default'}
          style={{ width: statWidth, flexGrow: 1 }}
        />
      </View>
    ) : null;

  const renderCreateTicketCard = () => (
    <View style={styles.itemCard}>
      <Text style={[styles.subSectionTitle, { marginTop: 0 }]}>{t.createTicketTitle}</Text>
      <Text style={styles.fieldLabel}>{t.ticketSubjectLabel}</Text>
      <TextInput
        style={styles.input}
        value={subject}
        onChangeText={setSubject}
        placeholder={t.ticketSubjectPlaceholder}
        placeholderTextColor="#94a3b8"
        editable={!creatingTicket}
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
        editable={!creatingTicket}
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
        editable={!creatingTicket}
      />

      <ActionButton
        label={t.createTicketButton}
        onPress={() => void handleCreateTicket()}
        variant="primary"
        loading={creatingTicket}
        disabled={creatingTicket}
        testID="create-ticket-button"
      />
    </View>
  );

  const renderTicketCard = (ticket: Ticket) => {
    const sending = sendingReplyFor === ticket.id;
    return (
      <View key={ticket.id} style={styles.itemCard} testID={`ticket-card-${ticket.id}`}>
        <View style={styles.metaRow}>
          <Text style={[styles.metaValue, styles.flex1]}>{ticket.subject}</Text>
          <StatusPill
            label={`${ticket.status} · ${ticket.priority}`}
            tone={
              ticket.status === 'resolved' || ticket.status === 'closed' ? 'success' : 'warning'
            }
            compact
          />
        </View>

        {ticket.messages && ticket.messages.length > 0 ? (
          <View style={{ marginTop: 8, gap: 6 }}>
            {ticket.messages.map((msg) => (
              <View key={msg.id} style={[styles.infoBox, { marginBottom: 0 }]}>
                <Text style={styles.infoText}>{msg.body}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={[styles.row, { marginTop: 10 }]}>
          <TextInput
            style={[styles.input, styles.flex1, styles.inputCompact, { marginBottom: 0 }]}
            value={replyDrafts[ticket.id] ?? ''}
            onChangeText={(val) => setReplyDrafts((prev) => ({ ...prev, [ticket.id]: val }))}
            placeholder={t.ticketReplyPlaceholder}
            placeholderTextColor="#94a3b8"
            editable={!sending}
          />
          <ActionButton
            label={t.sendReplyButton}
            onPress={() => void handleSendReply(ticket.id)}
            variant="secondary"
            size="sm"
            loading={sending}
            disabled={sending}
          />
        </View>
      </View>
    );
  };

  const renderTicketsList = () => (
    <View>
      <Text style={styles.sectionTitle}>{t.ticketsTitle}</Text>
      <Text style={styles.sectionSubtitle}>{t.ticketsSubtitle}</Text>

      {tickets.length === 0 ? (
        <EmptyStateCard
          iconName="cust-support-active"
          title={t.ticketsEmptyTitle}
          description={t.noTickets}
          testID="tickets-empty-state"
        />
      ) : (
        tickets.map((ticket) => renderTicketCard(ticket))
      )}
    </View>
  );

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeaderRow}>
        <View style={styles.flex1}>
          <Text style={styles.sectionTitle}>{t.earningsTitle}</Text>
          <Text style={styles.sectionSubtitle}>{t.earningsSubtitle}</Text>
        </View>
        <ActionButton
          label={t.refreshButton}
          onPress={() => void loadData()}
          variant="secondary"
          size="sm"
          loading={loading}
          testID="refresh-earnings-button"
        />
      </View>

      {loading ? (
        <SkeletonCardList count={3} compact={layout.compact} testID="earnings-skeleton" />
      ) : layout.isSplitPane ? (
        <View style={styles.splitPaneContainer} testID="earnings-split-pane">
          <View style={styles.splitPaneLeft}>
            {renderEarningsCard()}
            {renderCreateTicketCard()}
          </View>
          <View style={styles.splitPaneRight}>{renderTicketsList()}</View>
        </View>
      ) : (
        <View>
          {renderEarningsCard()}
          <View style={styles.metaDivider} />
          <Text style={styles.sectionTitle}>{t.ticketsTitle}</Text>
          <Text style={styles.sectionSubtitle}>{t.ticketsSubtitle}</Text>
          {renderCreateTicketCard()}
          {tickets.length === 0 ? (
            <EmptyStateCard
              iconName="cust-support-active"
              title={t.ticketsEmptyTitle}
              description={t.noTickets}
              testID="tickets-empty-state"
            />
          ) : (
            tickets.map((ticket) => renderTicketCard(ticket))
          )}
        </View>
      )}
    </View>
  );
}
