import {
  CreateTicketActionBodySchema,
  CreateTicketMessageBodySchema,
  ModerateRatingBodySchema,
  ParisevaApiClient,
  Rating,
  RatingSchema,
  Ticket,
  TicketActionType,
  TicketPriority,
  TicketStatus,
} from '@pariseva/shared';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { formatDateTime, getErrorMessage } from '../utils/format';

export type TicketsRatingsTab = 'tickets' | 'ratings';

interface TicketsRatingsPageProps {
  initialTab?: TicketsRatingsTab;
  runAuthenticated: <T>(fn: (client: ParisevaApiClient) => Promise<T>) => Promise<T>;
}

const TICKET_STATUSES: readonly TicketStatus[] = ['open', 'in_progress', 'resolved', 'closed'];
const TICKET_PRIORITIES: readonly TicketPriority[] = ['urgent', 'high', 'normal', 'low'];
const ACTION_TYPES: readonly TicketActionType[] = [
  'manual_refund',
  'reservice_booking',
  'provider_warning',
  'provider_suspend',
];

export function TicketsRatingsPage({
  initialTab = 'tickets',
  runAuthenticated,
}: TicketsRatingsPageProps) {
  const [activeTab, setActiveTab] = useState<TicketsRatingsTab>(initialTab);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [ratingsListSupported, setRatingsListSupported] = useState(true);

  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TicketPriority>('all');
  const [search, setSearch] = useState('');

  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);

  const [actionType, setActionType] = useState<TicketActionType>('provider_warning');
  const [actionAmountPaise, setActionAmountPaise] = useState('');
  const [actionReason, setActionReason] = useState('');

  const [ratingIdInput, setRatingIdInput] = useState('');
  const [ratingHideInput, setRatingHideInput] = useState(true);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const ticketRows = await runAuthenticated((client) => client.adminListTickets());
      setTickets(ticketRows);

      try {
        const rawRatings = await runAuthenticated((client) =>
          client.request<unknown>('/v1/admin/ratings'),
        );
        const parsedRatings = z.array(RatingSchema).safeParse(rawRatings);
        if (parsedRatings.success) {
          setRatings(parsedRatings.data);
          setRatingsListSupported(true);
        }
      } catch {
        setRatingsListSupported(false);
      }
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load support tickets.'));
    } finally {
      setLoading(false);
    }
  }, [runAuthenticated]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredTickets = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (!query) return true;
      return (
        t.subject.toLowerCase().includes(query) ||
        t.id.toLowerCase().includes(query) ||
        (t.bookingId ?? '').toLowerCase().includes(query)
      );
    });
  }, [priorityFilter, search, statusFilter, tickets]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) ?? null,
    [selectedTicketId, tickets],
  );

  const handleStatusUpdate = async (ticketId: string, nextStatus: TicketStatus) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusy(true);
    try {
      const updated = await runAuthenticated((client) =>
        client.adminUpdateTicketStatus(ticketId, nextStatus),
      );
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? { ...t, ...updated } : t)));
      setSuccessMessage(`Ticket status updated to ${nextStatus.replace(/_/g, ' ')}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to update ticket status.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSendReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTicket) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = CreateTicketMessageBodySchema.safeParse({
      body: replyBody,
      isInternalNote,
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Enter a valid reply message.');
      return;
    }

    setBusy(true);
    try {
      const message = await runAuthenticated((client) =>
        client.addTicketMessage(selectedTicket.id, parsed.data),
      );
      setTickets((prev) =>
        prev.map((t) =>
          t.id === selectedTicket.id ? { ...t, messages: [...(t.messages ?? []), message] } : t,
        ),
      );
      setReplyBody('');
      setIsInternalNote(false);
      setSuccessMessage(
        parsed.data.isInternalNote ? 'Internal note added.' : 'Reply sent to ticket.',
      );
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to send reply.'));
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteAction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTicket) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = CreateTicketActionBodySchema.safeParse({
      actionType,
      amountPaise:
        actionType === 'manual_refund' && actionAmountPaise.trim() !== ''
          ? Number(actionAmountPaise)
          : undefined,
      reason: actionReason.trim() || undefined,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid resolution action input.');
      return;
    }
    if (parsed.data.actionType === 'manual_refund' && !parsed.data.amountPaise) {
      setErrorMessage('Enter refund amount in paise for manual_refund.');
      return;
    }

    setBusy(true);
    try {
      await runAuthenticated((client) =>
        client.adminExecuteTicketAction(selectedTicket.id, parsed.data),
      );
      setActionAmountPaise('');
      setActionReason('');
      setSuccessMessage(`Executed ticket action: ${parsed.data.actionType.replace(/_/g, ' ')}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to execute ticket action.'));
    } finally {
      setBusy(false);
    }
  };

  const handleModerateRating = async (ratingId: string, isHidden: boolean) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const idCheck = z.string().uuid().safeParse(ratingId.trim());
    if (!idCheck.success) {
      setErrorMessage('Enter a valid rating UUID.');
      return;
    }

    const parsed = ModerateRatingBodySchema.safeParse({ isHidden });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid moderation input.');
      return;
    }

    setBusy(true);
    try {
      const updated = await runAuthenticated((client) =>
        client.adminModerateRating(idCheck.data, parsed.data),
      );
      setRatings((prev) => {
        const exists = prev.some((r) => r.id === updated.id);
        return exists ? prev.map((r) => (r.id === updated.id ? updated : r)) : [updated, ...prev];
      });
      setRatingIdInput('');
      setSuccessMessage(
        `Rating ${updated.id.slice(0, 8)} is now ${updated.isHidden ? 'hidden' : 'visible'}.`,
      );
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to moderate rating.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="tabs-row" role="tablist" aria-label="Support and Ratings views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'tickets'}
          className={`tab-btn ${activeTab === 'tickets' ? 'active' : ''}`}
          onClick={() => setActiveTab('tickets')}
        >
          Support Tickets ({tickets.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ratings'}
          className={`tab-btn ${activeTab === 'ratings' ? 'active' : ''}`}
          onClick={() => setActiveTab('ratings')}
        >
          Review Moderation
        </button>
      </div>

      {errorMessage && (
        <div className="alert error" role="alert">
          {errorMessage}
        </div>
      )}
      {successMessage && (
        <div className="alert success" role="status">
          {successMessage}
        </div>
      )}

      {activeTab === 'tickets' && (
        <>
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Support Tickets Queue</h2>
                <p className="muted">
                  {filteredTickets.length} {filteredTickets.length === 1 ? 'ticket' : 'tickets'}{' '}
                  matching filters
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => void loadData()}
                disabled={loading}
              >
                {loading ? 'Loading...' : 'Refresh'}
              </button>
            </div>

            <div className="toolbar">
              <div className="field">
                <label htmlFor="ticket-status-filter">Status</label>
                <select
                  id="ticket-status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | TicketStatus)}
                >
                  <option value="all">All statuses</option>
                  {TICKET_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="ticket-priority-filter">Priority</label>
                <select
                  id="ticket-priority-filter"
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value as 'all' | TicketPriority)}
                >
                  <option value="all">All priorities</option>
                  {TICKET_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="ticket-search">Search Subject or ID</label>
                <input
                  id="ticket-search"
                  type="text"
                  placeholder="Search tickets..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            {loading && tickets.length === 0 ? (
              <p className="muted">Loading tickets...</p>
            ) : filteredTickets.length === 0 ? (
              <p className="muted">No tickets found.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Booking</th>
                      <th>Created</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTickets.map((ticket) => (
                      <tr
                        key={ticket.id}
                        className={selectedTicketId === ticket.id ? 'row-selected' : undefined}
                      >
                        <td>
                          <div className="target-cell">
                            <strong>{ticket.subject}</strong>
                            <span className="mono muted">{ticket.id}</span>
                          </div>
                        </td>
                        <td>
                          <span className={`status-pill priority-${ticket.priority}`}>
                            {ticket.priority}
                          </span>
                        </td>
                        <td>
                          <span className={`status-pill status-${ticket.status}`}>
                            {ticket.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="mono muted">{ticket.bookingId ?? '—'}</td>
                        <td className="nowrap muted">{formatDateTime(ticket.createdAt)}</td>
                        <td>
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            onClick={() => setSelectedTicketId(ticket.id)}
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {selectedTicket && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3>{selectedTicket.subject}</h3>
                  <p className="muted mono">
                    Ticket {selectedTicket.id} · Created by {selectedTicket.createdByUserId}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => setSelectedTicketId(null)}
                >
                  Close
                </button>
              </div>

              <div className="toolbar">
                <span className="info-label">Set Status:</span>
                {TICKET_STATUSES.map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={
                      selectedTicket.status === status
                        ? 'btn-primary btn-sm'
                        : 'btn-secondary btn-sm'
                    }
                    disabled={busy || selectedTicket.status === status}
                    onClick={() => void handleStatusUpdate(selectedTicket.id, status)}
                  >
                    {status.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>

              <div className="divider">
                <h4>Conversation &amp; Internal Notes</h4>
                {!selectedTicket.messages || selectedTicket.messages.length === 0 ? (
                  <p className="muted">No messages recorded on this ticket yet.</p>
                ) : (
                  <div className="message-list">
                    {selectedTicket.messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`message-item ${msg.isInternalNote ? 'internal' : ''}`}
                      >
                        <div className="message-meta">
                          <span className="mono">{msg.senderUserId.slice(0, 8)}</span>
                          {msg.isInternalNote && <span className="self-tag">Internal Note</span>}
                          <span className="muted">{formatDateTime(msg.createdAt)}</span>
                        </div>
                        <p>{msg.body}</p>
                      </div>
                    ))}
                  </div>
                )}

                <form className="stack-form" onSubmit={(e) => void handleSendReply(e)} noValidate>
                  <div className="field">
                    <label htmlFor="ticket-reply-body">Reply or Internal Note</label>
                    <textarea
                      id="ticket-reply-body"
                      rows={3}
                      placeholder="Write a response to the customer/provider or log an internal note..."
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      disabled={busy}
                      required
                    />
                  </div>
                  <label className="checkbox-item">
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                      disabled={busy}
                    />
                    <span>Internal admin note (hidden from customer/provider)</span>
                  </label>
                  <div className="form-actions">
                    <button type="submit" className="btn-primary btn-sm" disabled={busy}>
                      {busy ? 'Sending...' : isInternalNote ? 'Add Internal Note' : 'Send Reply'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="divider">
                <h4>Resolution Action</h4>
                <form
                  className="stack-form"
                  onSubmit={(e) => void handleExecuteAction(e)}
                  noValidate
                >
                  <div className="form-row">
                    <div className="field">
                      <label htmlFor="ticket-action-type">Action Type</label>
                      <select
                        id="ticket-action-type"
                        value={actionType}
                        onChange={(e) => setActionType(e.target.value as TicketActionType)}
                        disabled={busy}
                      >
                        {ACTION_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </select>
                    </div>
                    {actionType === 'manual_refund' && (
                      <div className="field">
                        <label htmlFor="ticket-action-amount">Refund Amount (paise)</label>
                        <input
                          id="ticket-action-amount"
                          type="number"
                          min={1}
                          placeholder="15000"
                          value={actionAmountPaise}
                          onChange={(e) => setActionAmountPaise(e.target.value)}
                          disabled={busy}
                        />
                      </div>
                    )}
                    <div className="field">
                      <label htmlFor="ticket-action-reason">Reason / Notes</label>
                      <input
                        id="ticket-action-reason"
                        type="text"
                        placeholder="Resolution notes..."
                        value={actionReason}
                        onChange={(e) => setActionReason(e.target.value)}
                        disabled={busy}
                      />
                    </div>
                  </div>
                  <div className="form-actions">
                    <button type="submit" className="btn-danger-outline btn-sm" disabled={busy}>
                      Execute Action
                    </button>
                  </div>
                </form>
              </div>
            </section>
          )}
        </>
      )}

      {activeTab === 'ratings' && (
        <div className="page-stack">
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Moderate Rating by ID</h2>
                <p className="muted">
                  Hide or restore abusive or policy-violating customer reviews.
                </p>
              </div>
            </div>

            <form
              className="stack-form"
              onSubmit={(e) => {
                e.preventDefault();
                void handleModerateRating(ratingIdInput, ratingHideInput);
              }}
              noValidate
            >
              <div className="form-row">
                <div className="field">
                  <label htmlFor="rating-id-input">Rating UUID</label>
                  <input
                    id="rating-id-input"
                    type="text"
                    placeholder="xxxxxxxx-xxxx-4xxx-xxxx-xxxxxxxxxxxx"
                    value={ratingIdInput}
                    onChange={(e) => setRatingIdInput(e.target.value)}
                    disabled={busy}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="rating-visibility-select">Target Visibility</label>
                  <select
                    id="rating-visibility-select"
                    value={ratingHideInput ? 'hide' : 'show'}
                    onChange={(e) => setRatingHideInput(e.target.value === 'hide')}
                    disabled={busy}
                  >
                    <option value="hide">Hide review</option>
                    <option value="show">Show (restore) review</option>
                  </select>
                </div>
              </div>
              <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy ? 'Updating...' : 'Apply Moderation'}
                </button>
              </div>
            </form>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h3>Ratings Queue</h3>
                <p className="muted">
                  {ratingsListSupported
                    ? `${ratings.length} reviews loaded`
                    : 'Ratings list endpoint not active; moderated ratings appear below.'}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => void loadData()}
                disabled={loading}
              >
                Refresh
              </button>
            </div>

            {ratings.length === 0 ? (
              <p className="muted">No ratings loaded yet. Use Moderate Rating by ID above.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Rating ID</th>
                      <th>Booking</th>
                      <th>Service ★</th>
                      <th>Provider ★</th>
                      <th>Comment</th>
                      <th>Visibility</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ratings.map((rating) => (
                      <tr key={rating.id}>
                        <td className="mono">{rating.id}</td>
                        <td className="mono">{rating.bookingId}</td>
                        <td>{rating.serviceStars}/5</td>
                        <td>{rating.providerStars}/5</td>
                        <td>{rating.comment ?? '—'}</td>
                        <td>
                          <span
                            className={`status-pill ${rating.isHidden ? 'suspended' : 'active'}`}
                          >
                            {rating.isHidden ? 'hidden' : 'visible'}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            disabled={busy}
                            onClick={() => void handleModerateRating(rating.id, !rating.isHidden)}
                          >
                            {rating.isHidden ? 'Unhide' : 'Hide'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
