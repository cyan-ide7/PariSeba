import {
  BookingSummary,
  CreateTicketBodySchema,
  CreateTicketMessageBodySchema,
  NotificationItem,
  Ticket,
  TicketPriority,
  TicketPrioritySchema,
} from '@pariseva/shared';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AuthedRunner, extractErrorMessage, SessionExpiredError } from '../helpers';
import { CustomerTranslations } from '../i18n';
import { COLORS, sharedStyles } from '../theme';

interface SupportScreenProps {
  t: CustomerTranslations;
  runAuthed: AuthedRunner;
}

export function SupportScreen({ t, runAuthed }: SupportScreenProps) {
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

  return (
    <View style={styles.container}>
      {/* Sub-navigation */}
      <View style={sharedStyles.card}>
        <View style={[sharedStyles.rowBetween, styles.headerRow]}>
          <Text style={sharedStyles.title}>{t.supportTitle}</Text>
          <Pressable onPress={() => void loadData()} testID="refresh-support-button">
            <Text style={styles.linkText}>{t.refreshLabel}</Text>
          </Pressable>
        </View>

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
        <View style={sharedStyles.card}>
          <Text style={sharedStyles.sectionTitle}>{t.notificationsTab}</Text>
          {notifError ? <Text style={sharedStyles.errorBanner}>{notifError}</Text> : null}
          {loadingNotifs ? (
            <ActivityIndicator size="small" color={COLORS.primary} />
          ) : notifications.length === 0 ? (
            <Text style={sharedStyles.metaText}>{t.noNotificationsYet}</Text>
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
                    <Text style={sharedStyles.mutedText}>
                      {unread ? t.unreadBadge : t.readBadge}
                    </Text>
                  </View>
                  <Text style={[sharedStyles.metaText, styles.notifBody]}>{notif.body}</Text>
                  <View style={sharedStyles.rowBetween}>
                    <Text style={sharedStyles.mutedText}>{notif.createdAt}</Text>
                    {unread ? (
                      <Pressable
                        style={[
                          sharedStyles.accentButton,
                          notifBusyId === notif.id && sharedStyles.buttonDisabled,
                        ]}
                        onPress={() => void handleMarkRead(notif.id)}
                        disabled={notifBusyId === notif.id}
                        testID={`mark-read-${notif.id}`}
                      >
                        <Text style={styles.smallBtnText}>{t.markReadButton}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </View>
      ) : (
        <>
          {/* Create Support Ticket */}
          <View style={sharedStyles.card}>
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
                    style={[
                      sharedStyles.chip,
                      selectedBookingId === null && sharedStyles.chipActive,
                    ]}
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
                        <Text
                          style={[sharedStyles.chipText, active && sharedStyles.chipTextActive]}
                        >
                          {b.bookingCode}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}

            {ticketError ? <Text style={sharedStyles.errorBanner}>{ticketError}</Text> : null}

            <Pressable
              style={[sharedStyles.primaryButton, creatingTicket && sharedStyles.buttonDisabled]}
              onPress={() => void handleCreateTicket()}
              disabled={creatingTicket}
              testID="create-ticket-button"
            >
              <Text style={sharedStyles.primaryButtonText}>
                {creatingTicket ? t.creatingTicket : t.createTicketButton}
              </Text>
            </Pressable>
          </View>

          {/* Tickets List */}
          <View style={sharedStyles.card}>
            <Text style={sharedStyles.sectionTitle}>{t.ticketsListTitle}</Text>
            {loadingTickets ? (
              <ActivityIndicator size="small" color={COLORS.primary} />
            ) : tickets.length === 0 ? (
              <Text style={sharedStyles.metaText}>{t.noTicketsYet}</Text>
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
                        <Text style={sharedStyles.badge}>
                          {t.ticketStatusLabels[ticket.status]}
                        </Text>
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
                        <Pressable
                          style={[
                            sharedStyles.accentButton,
                            sendingReply && sharedStyles.buttonDisabled,
                          ]}
                          onPress={() => void handleSendReply(ticket.id)}
                          disabled={sendingReply}
                          testID={`ticket-reply-button-${ticket.id}`}
                        >
                          <Text style={styles.smallBtnText}>
                            {sendingReply ? t.sendingReply : t.sendReplyButton}
                          </Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}
          </View>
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
  headerRow: {
    marginBottom: 10,
  },
  linkText: {
    color: COLORS.accent,
    fontSize: 13,
    fontWeight: '600',
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  segmentTextActive: {
    color: COLORS.white,
  },
  notifTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
  },
  notifBody: {
    marginVertical: 6,
  },
  smallBtnText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '600',
  },
  ticketSubject: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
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
