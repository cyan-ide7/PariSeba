import {
  AdminAssignBookingBodySchema,
  AdminProviderSummary,
  BookingDetail,
  BookingStatus,
  BookingSummary,
  CancelBookingBodySchema,
  Category,
  CreateBookingBodySchema,
  CreateSlotRuleBodySchema,
  ParisevaApiClient,
  RescheduleBookingBodySchema,
  ServiceArea,
  ServiceSummary,
  SlotRule,
  SosAlert,
  SosStatus,
} from '@pariseva/shared';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { AdminLiveMap } from '../components/AdminLiveMap';
import { formatDateTime, formatPaise, getErrorMessage } from '../utils/format';
import { extractLiveMapPins, LiveMapPin } from '../utils/liveMap';

export type BookingsDispatchTab = 'bookings' | 'slots' | 'dispatch' | 'sos';

interface BookingsDispatchPageProps {
  initialTab?: BookingsDispatchTab;
  runAuthenticated: <T>(fn: (client: ParisevaApiClient) => Promise<T>) => Promise<T>;
}

const BOOKING_STATUSES: readonly BookingStatus[] = [
  'requested',
  'confirmed',
  'assigned',
  'on_the_way',
  'arrived',
  'in_progress',
  'completed',
  'cancelled',
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function LiveProviderStatusList({ pins }: { pins: readonly LiveMapPin[] }) {
  if (pins.length === 0) {
    return <p className="muted">No active provider locations reported yet.</p>;
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Provider</th>
            <th>Status</th>
            <th>Booking</th>
            <th>Last Seen</th>
          </tr>
        </thead>
        <tbody>
          {pins.map((pin) => {
            const online = Boolean(pin.isOnline);
            return (
              <tr key={pin.providerId}>
                <td>{pin.fullName ?? pin.providerId}</td>
                <td>
                  <span className={`status-pill ${online ? 'active' : 'status-closed'}`}>
                    {online ? 'Online' : 'Offline'}
                  </span>
                </td>
                <td className="mono">
                  {pin.bookingCode ?? (pin.activeBookingId ? pin.activeBookingId.slice(0, 8) : '—')}
                </td>
                <td className="muted nowrap">{formatDateTime(pin.recordedAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function BookingsDispatchPage({
  initialTab = 'bookings',
  runAuthenticated,
}: BookingsDispatchPageProps) {
  const [activeTab, setActiveTab] = useState<BookingsDispatchTab>(initialTab);

  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [slotRules, setSlotRules] = useState<SlotRule[]>([]);
  const [sosAlerts, setSosAlerts] = useState<SosAlert[]>([]);
  const [areas, setAreas] = useState<ServiceArea[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<ServiceSummary[]>([]);
  const [activeProviders, setActiveProviders] = useState<AdminProviderSummary[]>([]);
  const [liveMapPins, setLiveMapPins] = useState<LiveMapPin[]>([]);

  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [search, setSearch] = useState('');
  const [sosFilter, setSosFilter] = useState<'all' | SosStatus>('all');

  const [selectedBooking, setSelectedBooking] = useState<BookingDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Call-in booking creation form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [callCustomerId, setCallCustomerId] = useState('');
  const [callAddressId, setCallAddressId] = useState('');
  const [callCategoryId, setCallCategoryId] = useState('');
  const [callServiceId, setCallServiceId] = useState('');
  const [callQuantity, setCallQuantity] = useState('1');
  const [callSlotDate, setCallSlotDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [callSlotStart, setCallSlotStart] = useState('10:00');
  const [callSlotEnd, setCallSlotEnd] = useState('11:00');
  const [callCouponCode, setCallCouponCode] = useState('');
  const [callNotes, setCallNotes] = useState('');

  // Booking detail actions
  const [assignProviderInputs, setAssignProviderInputs] = useState<Record<string, string>>({});
  const [assignReasonInputs, setAssignReasonInputs] = useState<Record<string, string>>({});
  const [cancelReason, setCancelReason] = useState('');
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleStart, setRescheduleStart] = useState('10:00');
  const [rescheduleEnd, setRescheduleEnd] = useState('11:00');

  // Slot rule form
  const [ruleAreaId, setRuleAreaId] = useState('');
  const [ruleCategoryId, setRuleCategoryId] = useState('');
  const [ruleDayOfWeek, setRuleDayOfWeek] = useState('1');
  const [ruleStartTime, setRuleStartTime] = useState('09:00');
  const [ruleEndTime, setRuleEndTime] = useState('18:00');
  const [ruleSlotMinutes, setRuleSlotMinutes] = useState('60');
  const [ruleCapacity, setRuleCapacity] = useState('5');
  const [ruleActive, setRuleActive] = useState(true);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [
        bookingRows,
        slotRuleRows,
        sosRows,
        areaRows,
        categoryRows,
        serviceRows,
        providerRows,
      ] = await Promise.all([
        runAuthenticated((client) =>
          client.adminListBookings(statusFilter === 'all' ? undefined : statusFilter),
        ),
        runAuthenticated((client) => client.adminListSlotRules()).catch(() => [] as SlotRule[]),
        runAuthenticated((client) => client.adminListSos()).catch(() => [] as SosAlert[]),
        runAuthenticated((client) => client.adminListAreas()).catch(() => [] as ServiceArea[]),
        runAuthenticated((client) => client.listCategories()).catch(() => [] as Category[]),
        runAuthenticated((client) => client.listServices()).catch(() => [] as ServiceSummary[]),
        runAuthenticated((client) => client.adminListProviders('active')).catch(
          () => [] as AdminProviderSummary[],
        ),
      ]);

      setBookings(bookingRows);
      setSlotRules(slotRuleRows);
      setSosAlerts(sosRows);
      setAreas(areaRows);
      setCategories(categoryRows);
      setServices(serviceRows);
      setActiveProviders(providerRows);

      if (!ruleAreaId && areaRows[0]) setRuleAreaId(areaRows[0].id);
      if (!ruleCategoryId && categoryRows[0]) setRuleCategoryId(categoryRows[0].id);
      if (!callCategoryId && categoryRows[0]) setCallCategoryId(categoryRows[0].id);
      if (!callServiceId && serviceRows[0]) setCallServiceId(serviceRows[0].id);

      try {
        const rawMap = await runAuthenticated((client) =>
          client.request<unknown>('/v1/admin/live-map'),
        );
        setLiveMapPins(extractLiveMapPins(rawMap));
      } catch {
        setLiveMapPins([]);
      }
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load bookings and dispatch data.'));
    } finally {
      setLoading(false);
    }
  }, [callCategoryId, callServiceId, ruleAreaId, ruleCategoryId, runAuthenticated, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const areaNameById = useMemo(() => new Map(areas.map((a) => [a.id, a.name])), [areas]);
  const categoryNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.nameEn])),
    [categories],
  );

  const filteredBookings = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return bookings;
    return bookings.filter(
      (b) =>
        b.bookingCode.toLowerCase().includes(query) ||
        b.id.toLowerCase().includes(query) ||
        b.customerId.toLowerCase().includes(query) ||
        (b.providerId ?? '').toLowerCase().includes(query),
    );
  }, [bookings, search]);

  const unassignedBookings = useMemo(
    () =>
      bookings.filter((b) => !b.providerId && b.status !== 'cancelled' && b.status !== 'completed'),
    [bookings],
  );

  const liveActiveBookings = useMemo(
    () =>
      bookings.filter((b) =>
        ['assigned', 'on_the_way', 'arrived', 'in_progress'].includes(b.status),
      ),
    [bookings],
  );

  const bookingCodeById = useMemo(
    () => new Map(bookings.map((b) => [b.id, b.bookingCode])),
    [bookings],
  );

  const resolvedLiveMapPins = useMemo(
    () =>
      liveMapPins.map((pin) => ({
        ...pin,
        bookingCode:
          pin.bookingCode ??
          (pin.activeBookingId ? bookingCodeById.get(pin.activeBookingId) : undefined),
      })),
    [bookingCodeById, liveMapPins],
  );

  const filteredSos = useMemo(
    () => sosAlerts.filter((a) => sosFilter === 'all' || a.status === sosFilter),
    [sosAlerts, sosFilter],
  );

  const categoryServices = useMemo(
    () => (callCategoryId ? services.filter((s) => s.categoryId === callCategoryId) : services),
    [callCategoryId, services],
  );

  const inspectBooking = async (bookingId: string) => {
    setDetailLoading(true);
    setErrorMessage(null);
    try {
      const detail = await runAuthenticated((client) => client.getBookingDetail(bookingId));
      setSelectedBooking(detail);
      setRescheduleDate(detail.slotDate);
      setRescheduleStart(detail.slotStart);
      setRescheduleEnd(detail.slotEnd);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load booking details.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCreateCallInBooking = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = CreateBookingBodySchema.safeParse({
      customerId: callCustomerId.trim() || undefined,
      addressId: callAddressId.trim(),
      categoryId: callCategoryId,
      slotDate: callSlotDate,
      slotStart: callSlotStart,
      slotEnd: callSlotEnd,
      items: [
        {
          serviceId: callServiceId,
          quantity: Number(callQuantity || 1),
          optionIds: [],
        },
      ],
      couponCode: callCouponCode.trim() || undefined,
      notes: callNotes.trim() || undefined,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid call-in booking input.');
      return;
    }

    setBusy(true);
    try {
      const created = await runAuthenticated((client) => client.adminCreateBooking(parsed.data));
      setBookings((prev) => [created, ...prev]);
      setSelectedBooking(created);
      setShowCreateForm(false);
      setCallCouponCode('');
      setCallNotes('');
      setSuccessMessage(`Created call-in booking ${created.bookingCode}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to create call-in booking.'));
    } finally {
      setBusy(false);
    }
  };

  const handleAssignBooking = async (bookingId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = AdminAssignBookingBodySchema.safeParse({
      providerId: (assignProviderInputs[bookingId] ?? '').trim(),
      reason: (assignReasonInputs[bookingId] ?? '').trim() || undefined,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Enter a valid provider UUID.');
      return;
    }

    setBusy(true);
    try {
      const updated = await runAuthenticated((client) =>
        client.adminAssignBooking(bookingId, parsed.data),
      );
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? updated : b)));
      if (selectedBooking?.id === bookingId) {
        setSelectedBooking(updated);
      }
      setSuccessMessage(`Assigned booking ${updated.bookingCode} to provider.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to assign provider to booking.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = CancelBookingBodySchema.safeParse({ reason: cancelReason });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Provide a cancellation reason.');
      return;
    }

    setBusy(true);
    try {
      const updated = await runAuthenticated((client) =>
        client.cancelBooking(bookingId, parsed.data),
      );
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? updated : b)));
      setSelectedBooking(updated);
      setCancelReason('');
      setSuccessMessage(`Booking ${updated.bookingCode} cancelled.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to cancel booking.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRescheduleBooking = async (bookingId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = RescheduleBookingBodySchema.safeParse({
      slotDate: rescheduleDate,
      slotStart: rescheduleStart,
      slotEnd: rescheduleEnd,
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid reschedule slot values.');
      return;
    }

    setBusy(true);
    try {
      const updated = await runAuthenticated((client) =>
        client.rescheduleBooking(bookingId, parsed.data),
      );
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? updated : b)));
      setSelectedBooking(updated);
      setSuccessMessage(`Booking ${updated.bookingCode} rescheduled.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to reschedule booking.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSlotRule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = CreateSlotRuleBodySchema.safeParse({
      areaId: ruleAreaId,
      categoryId: ruleCategoryId,
      dayOfWeek: Number(ruleDayOfWeek),
      startTime: ruleStartTime,
      endTime: ruleEndTime,
      slotMinutes: Number(ruleSlotMinutes || 60),
      capacity: Number(ruleCapacity || 5),
      isActive: ruleActive,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid slot rule input.');
      return;
    }

    setBusy(true);
    try {
      const created = await runAuthenticated((client) => client.adminCreateSlotRule(parsed.data));
      setSlotRules((prev) => [created, ...prev]);
      setSuccessMessage('Slot rule created.');
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to create slot rule.'));
    } finally {
      setBusy(false);
    }
  };

  const handleResolveSos = async (sosId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusy(true);
    try {
      await runAuthenticated((client) =>
        client.request(`/v1/admin/sos/${sosId}/resolve`, {
          method: 'POST',
          body: JSON.stringify({}),
        }),
      );
      setSosAlerts((prev) => prev.map((a) => (a.id === sosId ? { ...a, status: 'resolved' } : a)));
      setSuccessMessage(`SOS alert ${sosId.slice(0, 8)} resolved.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to resolve SOS alert.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="tabs-row" role="tablist" aria-label="Operations views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'bookings'}
          className={`tab-btn ${activeTab === 'bookings' ? 'active' : ''}`}
          onClick={() => setActiveTab('bookings')}
        >
          Bookings ({bookings.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'slots'}
          className={`tab-btn ${activeTab === 'slots' ? 'active' : ''}`}
          onClick={() => setActiveTab('slots')}
        >
          Slot Rules ({slotRules.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'dispatch'}
          className={`tab-btn ${activeTab === 'dispatch' ? 'active' : ''}`}
          onClick={() => setActiveTab('dispatch')}
        >
          Unassigned Dispatch ({unassignedBookings.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sos'}
          className={`tab-btn ${activeTab === 'sos' ? 'active' : ''}`}
          onClick={() => setActiveTab('sos')}
        >
          Live Map &amp; SOS ({sosAlerts.filter((a) => a.status !== 'resolved').length})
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

      {activeTab === 'bookings' && (
        <>
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Bookings &amp; Call-In Creation</h2>
                <p className="muted">
                  {filteredBookings.length} {filteredBookings.length === 1 ? 'booking' : 'bookings'}
                </p>
              </div>
              <div className="inline-actions">
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={() => setShowCreateForm((prev) => !prev)}
                >
                  {showCreateForm ? 'Hide Call-In Form' : '+ Call-In Booking'}
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => void loadData()}
                  disabled={loading}
                >
                  {loading ? 'Loading...' : 'Refresh'}
                </button>
              </div>
            </div>

            {showCreateForm && (
              <form
                className="subpanel stack-form"
                onSubmit={(e) => void handleCreateCallInBooking(e)}
                noValidate
              >
                <h3>New Call-In Booking</h3>
                <div className="form-row">
                  <div className="field">
                    <label htmlFor="call-customer-id">Customer UUID (optional)</label>
                    <input
                      id="call-customer-id"
                      type="text"
                      placeholder="Customer UUID"
                      value={callCustomerId}
                      onChange={(e) => setCallCustomerId(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="call-address-id">Address UUID</label>
                    <input
                      id="call-address-id"
                      type="text"
                      placeholder="Address UUID"
                      value={callAddressId}
                      onChange={(e) => setCallAddressId(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="field">
                    <label htmlFor="call-category">Category</label>
                    <select
                      id="call-category"
                      value={callCategoryId}
                      onChange={(e) => {
                        setCallCategoryId(e.target.value);
                        const first = services.find((s) => s.categoryId === e.target.value);
                        if (first) setCallServiceId(first.id);
                      }}
                    >
                      <option value="">Select category</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="call-service">Service</label>
                    <select
                      id="call-service"
                      value={callServiceId}
                      onChange={(e) => setCallServiceId(e.target.value)}
                    >
                      <option value="">Select service</option>
                      {categoryServices.map((srv) => (
                        <option key={srv.id} value={srv.id}>
                          {srv.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="call-quantity">Quantity</label>
                    <input
                      id="call-quantity"
                      type="number"
                      min={1}
                      max={20}
                      value={callQuantity}
                      onChange={(e) => setCallQuantity(e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="field">
                    <label htmlFor="call-date">Slot Date</label>
                    <input
                      id="call-date"
                      type="date"
                      value={callSlotDate}
                      onChange={(e) => setCallSlotDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="call-start">Slot Start (HH:MM)</label>
                    <input
                      id="call-start"
                      type="time"
                      value={callSlotStart}
                      onChange={(e) => setCallSlotStart(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="call-end">Slot End (HH:MM)</label>
                    <input
                      id="call-end"
                      type="time"
                      value={callSlotEnd}
                      onChange={(e) => setCallSlotEnd(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="call-coupon">Coupon Code (optional)</label>
                    <input
                      id="call-coupon"
                      type="text"
                      placeholder="WELCOME100"
                      value={callCouponCode}
                      onChange={(e) => setCallCouponCode(e.target.value.toUpperCase())}
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="call-notes">Operator Notes</label>
                  <input
                    id="call-notes"
                    type="text"
                    placeholder="Caller instructions..."
                    value={callNotes}
                    onChange={(e) => setCallNotes(e.target.value)}
                  />
                </div>

                <div className="form-actions">
                  <button type="submit" className="btn-primary" disabled={busy}>
                    {busy ? 'Creating...' : 'Create Booking'}
                  </button>
                </div>
              </form>
            )}

            <div className="toolbar">
              <div className="field">
                <label htmlFor="booking-status-filter">Status</label>
                <select
                  id="booking-status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | BookingStatus)}
                >
                  <option value="all">All statuses</option>
                  {BOOKING_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="booking-search">Search Code or UUID</label>
                <input
                  id="booking-search"
                  type="text"
                  placeholder="Booking code, customer, provider..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            {loading && bookings.length === 0 ? (
              <p className="muted">Loading bookings...</p>
            ) : filteredBookings.length === 0 ? (
              <p className="muted">No bookings found.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Booking</th>
                      <th>Area / Category</th>
                      <th>Slot</th>
                      <th>Status</th>
                      <th>Provider</th>
                      <th>Total</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBookings.map((booking) => (
                      <tr
                        key={booking.id}
                        className={selectedBooking?.id === booking.id ? 'row-selected' : undefined}
                      >
                        <td>
                          <div className="target-cell">
                            <code className="action-code">{booking.bookingCode}</code>
                            <span className="mono muted">{booking.id.slice(0, 8)}</span>
                          </div>
                        </td>
                        <td>
                          {areaNameById.get(booking.areaId) ?? booking.areaId.slice(0, 8)} ·{' '}
                          {categoryNameById.get(booking.categoryId) ??
                            booking.categoryId.slice(0, 8)}
                        </td>
                        <td className="nowrap">
                          {booking.slotDate} ({booking.slotStart}-{booking.slotEnd})
                        </td>
                        <td>
                          <span className={`status-pill status-${booking.status}`}>
                            {booking.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="mono muted">
                          {booking.providerId ? booking.providerId.slice(0, 8) : 'Unassigned'}
                        </td>
                        <td className="nowrap">{formatPaise(booking.totalPaise)}</td>
                        <td>
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            onClick={() => void inspectBooking(booking.id)}
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {(detailLoading || selectedBooking) && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3>
                    {selectedBooking
                      ? `Booking ${selectedBooking.bookingCode}`
                      : 'Loading booking...'}
                  </h3>
                  {selectedBooking && (
                    <p className="muted mono">
                      {selectedBooking.id} · Created {formatDateTime(selectedBooking.createdAt)}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => setSelectedBooking(null)}
                >
                  Close
                </button>
              </div>

              {detailLoading || !selectedBooking ? (
                <p className="muted">Loading booking detail...</p>
              ) : (
                <div className="page-stack">
                  <div className="overview-grid">
                    <div className="info-tile">
                      <span className="info-label">Status</span>
                      <span className={`status-pill status-${selectedBooking.status}`}>
                        {selectedBooking.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="info-tile">
                      <span className="info-label">Provider</span>
                      <span className="info-value">
                        {selectedBooking.providerInfo
                          ? `${selectedBooking.providerInfo.fullName} (${selectedBooking.providerInfo.tier})`
                          : (selectedBooking.providerId ?? 'Unassigned')}
                      </span>
                    </div>
                    <div className="info-tile">
                      <span className="info-label">Total / Commission</span>
                      <span className="info-value">
                        {formatPaise(selectedBooking.totalPaise)} · Comm{' '}
                        {formatPaise(selectedBooking.commissionPaise)}
                      </span>
                    </div>
                    <div className="info-tile">
                      <span className="info-label">Notes</span>
                      <span className="info-value">{selectedBooking.notes ?? '—'}</span>
                    </div>
                  </div>

                  {selectedBooking.items.length > 0 && (
                    <div>
                      <h4>Line Items</h4>
                      <ul className="compact-list">
                        {selectedBooking.items.map((item) => (
                          <li key={item.id}>
                            {item.titleSnapshot} × {item.quantity} —{' '}
                            {formatPaise(item.lineTotalPaise)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="split-two">
                    <div className="subpanel stack-form">
                      <h4>Assign / Reassign Provider</h4>
                      {activeProviders.length > 0 && (
                        <div className="field">
                          <label htmlFor="detail-provider-select">Active Provider</label>
                          <select
                            id="detail-provider-select"
                            value={assignProviderInputs[selectedBooking.id] ?? ''}
                            onChange={(e) =>
                              setAssignProviderInputs((prev) => ({
                                ...prev,
                                [selectedBooking.id]: e.target.value,
                              }))
                            }
                          >
                            <option value="">Pick active provider</option>
                            {activeProviders.map((p) => (
                              <option key={p.userId} value={p.userId}>
                                {p.fullName} ({p.tier}, {p.avgRating.toFixed(1)}★)
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div className="field">
                        <label htmlFor="detail-provider-id">Provider UUID</label>
                        <input
                          id="detail-provider-id"
                          type="text"
                          value={assignProviderInputs[selectedBooking.id] ?? ''}
                          onChange={(e) =>
                            setAssignProviderInputs((prev) => ({
                              ...prev,
                              [selectedBooking.id]: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="detail-assign-reason">Reason (optional)</label>
                        <input
                          id="detail-assign-reason"
                          type="text"
                          value={assignReasonInputs[selectedBooking.id] ?? ''}
                          onChange={(e) =>
                            setAssignReasonInputs((prev) => ({
                              ...prev,
                              [selectedBooking.id]: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <button
                        type="button"
                        className="btn-primary btn-sm"
                        disabled={busy}
                        onClick={() => void handleAssignBooking(selectedBooking.id)}
                      >
                        Assign Provider
                      </button>
                    </div>

                    <div className="subpanel stack-form">
                      <h4>Reschedule or Cancel</h4>
                      <div className="form-row">
                        <div className="field">
                          <label htmlFor="reschedule-date">Date</label>
                          <input
                            id="reschedule-date"
                            type="date"
                            value={rescheduleDate}
                            onChange={(e) => setRescheduleDate(e.target.value)}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="reschedule-start">Start</label>
                          <input
                            id="reschedule-start"
                            type="time"
                            value={rescheduleStart}
                            onChange={(e) => setRescheduleStart(e.target.value)}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="reschedule-end">End</label>
                          <input
                            id="reschedule-end"
                            type="time"
                            value={rescheduleEnd}
                            onChange={(e) => setRescheduleEnd(e.target.value)}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => void handleRescheduleBooking(selectedBooking.id)}
                      >
                        Reschedule Slot
                      </button>

                      <div className="divider" />
                      <div className="field">
                        <label htmlFor="cancel-booking-reason">Cancellation Reason</label>
                        <input
                          id="cancel-booking-reason"
                          type="text"
                          placeholder="Customer requested cancel..."
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                        />
                      </div>
                      <button
                        type="button"
                        className="btn-danger-outline btn-sm"
                        disabled={busy}
                        onClick={() => void handleCancelBooking(selectedBooking.id)}
                      >
                        Cancel Booking
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {activeTab === 'slots' && (
        <div className="page-stack">
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Create Slot Rule</h2>
                <p className="muted">
                  Define serviceable weekday hours, slot duration, and booking capacity per area
                  &amp; category.
                </p>
              </div>
            </div>

            <form className="stack-form" onSubmit={(e) => void handleCreateSlotRule(e)} noValidate>
              <div className="form-row">
                <div className="field">
                  <label htmlFor="rule-area">Service Area</label>
                  <select
                    id="rule-area"
                    value={ruleAreaId}
                    onChange={(e) => setRuleAreaId(e.target.value)}
                  >
                    <option value="">Select area</option>
                    {areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="rule-category">Category</label>
                  <select
                    id="rule-category"
                    value={ruleCategoryId}
                    onChange={(e) => setRuleCategoryId(e.target.value)}
                  >
                    <option value="">Select category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="rule-day">Day of Week</label>
                  <select
                    id="rule-day"
                    value={ruleDayOfWeek}
                    onChange={(e) => setRuleDayOfWeek(e.target.value)}
                  >
                    {WEEKDAYS.map((day, idx) => (
                      <option key={day} value={idx}>
                        {day}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-row">
                <div className="field">
                  <label htmlFor="rule-start">Start Time</label>
                  <input
                    id="rule-start"
                    type="time"
                    value={ruleStartTime}
                    onChange={(e) => setRuleStartTime(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="rule-end">End Time</label>
                  <input
                    id="rule-end"
                    type="time"
                    value={ruleEndTime}
                    onChange={(e) => setRuleEndTime(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="rule-minutes">Slot Minutes (30-240)</label>
                  <input
                    id="rule-minutes"
                    type="number"
                    min={30}
                    max={240}
                    value={ruleSlotMinutes}
                    onChange={(e) => setRuleSlotMinutes(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="rule-capacity">Capacity</label>
                  <input
                    id="rule-capacity"
                    type="number"
                    min={1}
                    max={500}
                    value={ruleCapacity}
                    onChange={(e) => setRuleCapacity(e.target.value)}
                  />
                </div>
              </div>

              <label className="checkbox-item">
                <input
                  type="checkbox"
                  checked={ruleActive}
                  onChange={(e) => setRuleActive(e.target.checked)}
                />
                <span>Rule active</span>
              </label>

              <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy ? 'Creating...' : 'Create Slot Rule'}
                </button>
              </div>
            </form>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h3>Configured Slot Rules</h3>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => void loadData()}
                disabled={loading}
              >
                Refresh
              </button>
            </div>
            {slotRules.length === 0 ? (
              <p className="muted">No slot rules configured yet.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Area</th>
                      <th>Category</th>
                      <th>Day</th>
                      <th>Window</th>
                      <th>Slot Size</th>
                      <th>Capacity</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slotRules.map((rule) => (
                      <tr key={rule.id}>
                        <td>{areaNameById.get(rule.areaId) ?? rule.areaId}</td>
                        <td>{categoryNameById.get(rule.categoryId) ?? rule.categoryId}</td>
                        <td>{WEEKDAYS[rule.dayOfWeek] ?? rule.dayOfWeek}</td>
                        <td className="nowrap">
                          {rule.startTime} - {rule.endTime}
                        </td>
                        <td>{rule.slotMinutes}m</td>
                        <td>{rule.capacity}</td>
                        <td>
                          <span className={`status-pill ${rule.isActive ? 'active' : 'suspended'}`}>
                            {rule.isActive ? 'active' : 'inactive'}
                          </span>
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

      {activeTab === 'dispatch' && (
        <div className="page-stack">
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Unassigned Dispatch Queue</h2>
                <p className="muted">
                  Bookings awaiting provider assignment. Select an active partner or enter a
                  provider UUID to assign manually.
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

            {unassignedBookings.length === 0 ? (
              <p className="muted">All active bookings currently have assigned providers.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Booking</th>
                      <th>Area / Category</th>
                      <th>Slot</th>
                      <th>Total</th>
                      <th>Manual Assign</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unassignedBookings.map((booking) => (
                      <tr key={booking.id}>
                        <td>
                          <div className="target-cell">
                            <code className="action-code">{booking.bookingCode}</code>
                            <span className="muted">{booking.status}</span>
                          </div>
                        </td>
                        <td>
                          {areaNameById.get(booking.areaId) ?? booking.areaId.slice(0, 8)} ·{' '}
                          {categoryNameById.get(booking.categoryId) ??
                            booking.categoryId.slice(0, 8)}
                        </td>
                        <td className="nowrap">
                          {booking.slotDate} ({booking.slotStart}-{booking.slotEnd})
                        </td>
                        <td className="nowrap">{formatPaise(booking.totalPaise)}</td>
                        <td>
                          <div className="inline-actions">
                            {activeProviders.length > 0 ? (
                              <select
                                className="input-compact"
                                value={assignProviderInputs[booking.id] ?? ''}
                                onChange={(e) =>
                                  setAssignProviderInputs((prev) => ({
                                    ...prev,
                                    [booking.id]: e.target.value,
                                  }))
                                }
                              >
                                <option value="">Select provider</option>
                                {activeProviders.map((p) => (
                                  <option key={p.userId} value={p.userId}>
                                    {p.fullName} ({p.tier})
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                className="input-compact"
                                placeholder="Provider UUID"
                                value={assignProviderInputs[booking.id] ?? ''}
                                onChange={(e) =>
                                  setAssignProviderInputs((prev) => ({
                                    ...prev,
                                    [booking.id]: e.target.value,
                                  }))
                                }
                              />
                            )}
                            <button
                              type="button"
                              className="btn-primary btn-sm"
                              disabled={busy}
                              onClick={() => void handleAssignBooking(booking.id)}
                            >
                              Assign
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h3>Live Map &amp; In-Field Jobs</h3>
                <p className="muted">
                  Live provider positions, online status, and active jobs currently in execution.
                </p>
              </div>
            </div>

            <div className="live-map-layout">
              <AdminLiveMap pins={resolvedLiveMapPins} />
              <div className="live-map-sidebar">
                <h4>Provider Status</h4>
                <LiveProviderStatusList pins={resolvedLiveMapPins} />
              </div>
            </div>

            {liveActiveBookings.length === 0 ? (
              <p className="muted">No active jobs currently in field execution.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Booking</th>
                      <th>Status</th>
                      <th>Provider</th>
                      <th>Slot</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liveActiveBookings.map((b) => (
                      <tr key={b.id}>
                        <td>
                          <code className="action-code">{b.bookingCode}</code>
                        </td>
                        <td>
                          <span className={`status-pill status-${b.status}`}>
                            {b.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="mono">{b.providerId ?? '—'}</td>
                        <td>
                          {b.slotDate} ({b.slotStart}-{b.slotEnd})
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

      {activeTab === 'sos' && (
        <div className="page-stack">
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Live Provider Map</h2>
                <p className="muted">
                  Real-time provider locations and availability across active service zones.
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

            <div className="live-map-layout">
              <AdminLiveMap pins={resolvedLiveMapPins} />
              <div className="live-map-sidebar">
                <h3>Provider Status</h3>
                <LiveProviderStatusList pins={resolvedLiveMapPins} />
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Emergency SOS Alerts</h2>
                <p className="muted">
                  Monitor safety incidents triggered by customers or partners and mark resolved once
                  verified.
                </p>
              </div>
            </div>

            <div className="toolbar">
              <div className="field">
                <label htmlFor="sos-status-filter">Alert Status</label>
                <select
                  id="sos-status-filter"
                  value={sosFilter}
                  onChange={(e) => setSosFilter(e.target.value as 'all' | SosStatus)}
                >
                  <option value="all">All alerts</option>
                  <option value="open">Open</option>
                  <option value="acknowledged">Acknowledged</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>
            </div>

            {filteredSos.length === 0 ? (
              <p className="muted">No SOS alerts match the selected filter.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Alert ID</th>
                      <th>Booking ID</th>
                      <th>User ID</th>
                      <th>Location</th>
                      <th>Status</th>
                      <th>Triggered At</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSos.map((alert) => (
                      <tr key={alert.id}>
                        <td className="mono">{alert.id.slice(0, 8)}</td>
                        <td className="mono">{alert.bookingId}</td>
                        <td className="mono">{alert.userId}</td>
                        <td>
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${alert.lat}&mlon=${alert.lng}#map=16/${alert.lat}/${alert.lng}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            View on Map
                          </a>
                        </td>
                        <td>
                          <span className={`status-pill status-${alert.status}`}>
                            {alert.status}
                          </span>
                        </td>
                        <td className="nowrap muted">{formatDateTime(alert.createdAt)}</td>
                        <td>
                          {alert.status !== 'resolved' ? (
                            <button
                              type="button"
                              className="btn-danger-outline btn-sm"
                              disabled={busy}
                              onClick={() => void handleResolveSos(alert.id)}
                            >
                              Resolve SOS
                            </button>
                          ) : (
                            <span className="muted">Resolved</span>
                          )}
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
