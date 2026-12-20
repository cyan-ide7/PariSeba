import {
  BookingSummary,
  CreateTicketBodySchema,
  CreateTicketMessageBodySchema,
  NotificationItem,
  Ticket,
  TicketPriority,
  TicketPrioritySchema,
  TicketStatus,
} from '@pariseva/shared';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  ActionButton,
  EmptyStateCard,
  SectionHeader,
  SkeletonCardList,
  StatusPill,
  StatusPillTone,
} from '../components/UiKit';
import { AuthedRunner, extractErrorMessage, SessionExpiredError } from '../helpers';
import { CustomerTranslations } from '../i18n';
import { useResponsiveLayout } from '../responsive';
import { COLORS, sharedStyles } from '../theme';

interface SupportScreenProps {
  t: CustomerTranslations;
  runAuthed: AuthedRunner;
}

function getTicketStatusTone(status: TicketStatus): StatusPillTone {
  if (status === 'resolved') {
    return 'success';
  }
  if (status === 'in_progress') {
    return 'accent';
  }
  if (status === 'closed') {
    return 'neutral';
  }
  return 'gold';
}

export function SupportScreen({ t, runAuthed }: SupportScreenProps) {
  const layout = useResponsiveLayout();
  const [subTab, setSubTab] = useState<'tickets' | 'notifications'>('tickets');

  // Notifications
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingNotifs, setLoadingNotifs] = useState(true);
  const [notifBusyId, setNotifBusyId] = useState<string | null>(null);
  const [notifError, setNotifError] = useState<string | null>(null);

  // Tickets
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [ticketError, setTicketError] = useState<string | null>(null);

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<TicketPriority>('normal');
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [creatingTicket, setCreatingTicket] = useState(false);

  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const loadData = useCallback(async () => {
    setLoadingNotifs(true);
    setLoadingTickets(true);
    setNotifError(null);
    setTicketError(null);

    try {
      const [notifList, ticketList, bookingList] = await Promise.all([
        runAuthed((client) => client.listNotifications()),
        runAuthed((client) => client.listTickets()),
        runAuthed((client) => client.listBookings()),
      ]);
      setNotifications(notifList);
      setTickets(ticketList);
      setBookings(bookingList);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        const msg = extractErrorMessage(err, t.genericError);
        setNotifError(msg);
        setTicketError(msg);
      }
    } finally {
      setLoadingNotifs(false);
      setLoadingTickets(false);
    }
  }, [runAuthed, t.genericError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleMarkRead = useCallback(
    async (notificationId: string) => {
      setNotifBusyId(notificationId);
      setNotifError(null);
      try {
        const updated = await runAuthed((client) => client.markNotificationRead(notificationId));
        setNotifications((prev) => prev.map((n) => (n.id === notificationId ? updated : n)));
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          setNotifError(extractErrorMessage(err, t.genericError));
        }
      } finally {
        setNotifBusyId(null);
      }
    },
    [runAuthed, t.genericError],
  );

  const handleCreateTicket = useCallback(async () => {
    setTicketError(null);
    const parsed = CreateTicketBodySchema.safeParse({
      bookingId: selectedBookingId,
      subject,
      message,
      priority,
    });
    if (!parsed.success) {
      setTicketError(t.ticketValidationError);
      return;
    }

    setCreatingTicket(true);
    try {
      const created = await runAuthed((client) => client.createTicket(parsed.data));
      setTickets((prev) => [created, ...prev]);
      setExpandedTicketId(created.id);
      setSubject('');
      setMessage('');
      setPriority('normal');
      setSelectedBookingId(null);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        setTicketError(extractErrorMessage(err, t.genericError));
      }
    } finally {
      setCreatingTicket(false);
    }
  }, [
    message,
    priority,
    runAuthed,
    selectedBookingId,
    subject,
    t.genericError,
    t.ticketValidationError,
  ]);

  const handleSendReply = useCallback(
    async (ticketId: string) => {
      setTicketError(null);
      const parsed = CreateTicketMessageBodySchema.safeParse({
        body: replyText,
        isInternalNote: false,
      });
      if (!parsed.success) {
        return;
      }

      setSendingReply(true);
      try {
        const msg = await runAuthed((client) => client.addTicketMessage(ticketId, parsed.data));
        setTickets((prev) =>
          prev.map((tk) =>
            tk.id === ticketId ? { ...tk, messages: [...(tk.messages ?? []), msg] } : tk,
          ),
        );
        setReplyText('');
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          setTicketError(extractErrorMessage(err, t.genericError));
        }
      } finally {
        setSendingReply(false);
      }
    },
    [replyText, runAuthed, t.genericError],
  );

  const unreadCount = notifications.filter((n) => n.readAt === null).length;

  const newTicketCard = (
    <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
      <Text style={sharedStyles.sectionTitle}>{t.newTicketTitle}</Text>

      <Text style={sharedStyles.fieldLabel}>{t.ticketSubjectLabel}</Text>
      <TextInput
        style={sharedStyles.input}
        value={subject}
        onChangeText={setSubject}
        placeholder={t.ticketSubjectPlaceholder}
        placeholderTextColor={COLORS.placeholder}
        maxLength={160}
        testID="ticket-subject-input"
      />

      <Text style={sharedStyles.fieldLabel}>{t.ticketMessageLabel}</Text>
      <TextInput
        style={[sharedStyles.input, sharedStyles.textArea]}
        value={message}
        onChangeText={setMessage}
        placeholder={t.ticketMessagePlaceholder}
        placeholderTextColor={COLORS.placeholder}
        multiline
        maxLength={2000}
        testID="ticket-message-input"
      />

      <Text style={sharedStyles.fieldLabel}>{t.ticketPriorityLabel}</Text>
      <View style={sharedStyles.chipRow}>
        {TicketPrioritySchema.options.map((p) => {
          const active = priority === p;
          return (
            <Pressable
              key={p}
              style={[sharedStyles.chip, active && sharedStyles.chipActive]}
              onPress={() => setPriority(p)}
            >
              <Text style={[sharedStyles.chipText, active && sharedStyles.chipTextActive]}>
                {t.ticketPriorityLabels[p]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {bookings.length > 0 ? (
        <>
          <Text style={sharedStyles.fieldLabel}>{t.ticketBookingLabel}</Text>
          <View style={sharedStyles.chipRow}>
            <Pressable
              style={[sharedStyles.chip, selectedBookingId === null && sharedStyles.chipActive]}
              onPress={() => setSelectedBookingId(null)}
            >
              <Text
                style={[
                  sharedStyles.chipText,
                  selectedBookingId === null && sharedStyles.chipTextActive,
                ]}
              >
                {t.generalTicketOption}
              </Text>
            </Pressable>
            {bookings.slice(0, 5).map((b) => {
              const active = selectedBookingId === b.id;
              return (
                <Pressable
                  key={b.id}
                  style={[sharedStyles.chip, active && sharedStyles.chipActive]}
                  onPress={() => setSelectedBookingId(b.id)}
                >
                  <Text style={[sharedStyles.chipText, active && sharedStyles.chipTextActive]}>
                    {b.bookingCode}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      {ticketError ? <Text style={sharedStyles.errorBanner}>{ticketError}</Text> : null}

      <ActionButton
        label={t.createTicketButton}
        busyLabel={t.creatingTicket}
        busy={creatingTicket}
        variant="primary"
        onPress={() => void handleCreateTicket()}
        testID="create-ticket-button"
      />
    </View>
  );

  const ticketsListCard = (
    <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
      <Text style={sharedStyles.sectionTitle}>{t.ticketsListTitle}</Text>
      {loadingTickets ? (
        <SkeletonCardList count={2} compact={layout.isCompact} />
      ) : tickets.length === 0 ? (
        <EmptyStateCard iconName="cust-support-active" title={t.noTicketsYet} />
      ) : (
        tickets.map((ticket) => {
          const expanded = expandedTicketId === ticket.id;
          const messages = (ticket.messages ?? []).filter((m) => !m.isInternalNote);
          return (
            <View key={ticket.id} style={sharedStyles.subCard} testID={`ticket-${ticket.id}`}>
              <Pressable
                onPress={() => {
                  setExpandedTicketId(expanded ? null : ticket.id);
                  setReplyText('');
                }}
              >
                <View style={sharedStyles.rowBetween}>
                  <Text style={styles.ticketSubject}>{ticket.subject}</Text>
                  <StatusPill
                    label={t.ticketStatusLabels[ticket.status]}
                    tone={getTicketStatusTone(ticket.status)}
                  />
                </View>
                <Text style={sharedStyles.mutedText}>
                  {t.ticketPriorityLabels[ticket.priority]} · {ticket.createdAt}
                </Text>
              </Pressable>

              {expanded ? (
                <View style={styles.threadBox}>
                  <Text style={sharedStyles.fieldLabel}>{t.ticketMessagesTitle}</Text>
                  {messages.map((msg) => (
                    <View key={msg.id} style={styles.messageBubble}>
                      <Text style={styles.messageBody}>{msg.body}</Text>
                      <Text style={sharedStyles.mutedText}>{msg.createdAt}</Text>
                    </View>
                  ))}
                  <TextInput
                    style={sharedStyles.input}
                    value={replyText}
                    onChangeText={setReplyText}
                    placeholder={t.replyPlaceholder}
                    placeholderTextColor={COLORS.placeholder}
                    testID={`ticket-reply-input-${ticket.id}`}
                  />
                  <ActionButton
                    label={t.sendReplyButton}
                    busyLabel={t.sendingReply}
                    busy={sendingReply}
                    variant="accent"
                    compact
                    onPress={() => void handleSendReply(ticket.id)}
                    testID={`ticket-reply-button-${ticket.id}`}
                  />
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </View>
  );

  return (
    <View style={[styles.container, { maxWidth: layout.contentMaxWidth }]}>
      {/* Sub-navigation */}
      <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
        <SectionHeader
          title={t.supportTitle}
          actionLabel={t.refreshLabel}
          onActionPress={() => void loadData()}
          actionTestID="refresh-support-button"
        />

        <View style={styles.segmentRow}>
          <Pressable
            style={[styles.segmentBtn, subTab === 'tickets' && styles.segmentBtnActive]}
            onPress={() => setSubTab('tickets')}
            testID="support-subtab-tickets"
          >
            <Text style={[styles.segmentText, subTab === 'tickets' && styles.segmentTextActive]}>
              {t.ticketsTab} ({tickets.length})
            </Text>
          </Pressable>
          <Pressable
            style={[styles.segmentBtn, subTab === 'notifications' && styles.segmentBtnActive]}
            onPress={() => setSubTab('notifications')}
            testID="support-subtab-notifications"
          >
            <Text
              style={[styles.segmentText, subTab === 'notifications' && styles.segmentTextActive]}
            >
              {t.notificationsTab} ({unreadCount})
            </Text>
          </Pressable>
        </View>
      </View>

      {subTab === 'notifications' ? (
        <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
          <Text style={sharedStyles.sectionTitle}>{t.notificationsTab}</Text>
          {notifError ? <Text style={sharedStyles.errorBanner}>{notifError}</Text> : null}
          {loadingNotifs ? (
            <SkeletonCardList count={3} compact={layout.isCompact} />
          ) : notifications.length === 0 ? (
            <EmptyStateCard iconName="prof-bell" title={t.noNotificationsYet} />
          ) : (
            notifications.map((notif) => {
              const unread = notif.readAt === null;
              return (
                <View
                  key={notif.id}
                  style={[sharedStyles.subCard, unread && sharedStyles.subCardSelected]}
                  testID={`notification-${notif.id}`}
                >
                  <View style={sharedStyles.rowBetween}>
                    <Text style={styles.notifTitle}>{notif.title}</Text>
                    <StatusPill
                      label={unread ? t.unreadBadge : t.readBadge}
                      tone={unread ? 'accent' : 'neutral'}
                    />
                  </View>
                  <Text style={[sharedStyles.metaText, styles.notifBody]}>{notif.body}</Text>
                  <View style={sharedStyles.rowBetween}>
                    <Text style={sharedStyles.mutedText}>{notif.createdAt}</Text>
                    {unread ? (
                      <ActionButton
                        label={t.markReadButton}
                        variant="accent"
                        compact
                        busy={notifBusyId === notif.id}
                        onPress={() => void handleMarkRead(notif.id)}
                        testID={`mark-read-${notif.id}`}
                      />
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </View>
      ) : layout.isSplitPane ? (
        <View style={styles.splitContainer}>
          <View style={styles.splitCol}>{newTicketCard}</View>
          <View style={styles.splitCol}>{ticketsListCard}</View>
        </View>
      ) : (
        <>
          {newTicketCard}
          {ticketsListCard}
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
  splitCol: {
    flex: 1,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },
  segmentTextActive: {
    color: COLORS.white,
  },
  notifTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
    minWidth: 140,
  },
  notifBody: {
    marginVertical: 6,
  },
  ticketSubject: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
    minWidth: 140,
  },
  threadBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  messageBubble: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 8,
    marginBottom: 8,
  },
  messageBody: {
    fontSize: 13,
    color: COLORS.text,
    marginBottom: 4,
  },
});
