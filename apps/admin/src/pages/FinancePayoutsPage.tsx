import {
  AdminProviderSummary,
  CashSettlement,
  CreateCashSettlementBodySchema,
  CreateRefundBodySchema,
  MarkPayoutPaidBodySchema,
  ParisevaApiClient,
  PayoutItem,
  PayoutSummary,
  Refund,
  RunPayoutBodySchema,
} from '@pariseva/shared';
import { FormEvent, Fragment, useCallback, useEffect, useState } from 'react';
import { buildCsv, CsvColumn, downloadCsv } from '../utils/csv';
import {
  formatDateTime,
  formatPaise,
  getErrorMessage,
  toIsoFromDatetimeLocal,
} from '../utils/format';

interface FinancePayoutsPageProps {
  runAuthenticated: <T>(fn: (client: ParisevaApiClient) => Promise<T>) => Promise<T>;
}

const PAYOUT_ITEM_CSV_COLUMNS: readonly CsvColumn<PayoutItem>[] = [
  { header: 'Payout ID', accessor: (item) => item.payoutId },
  { header: 'Provider ID', accessor: (item) => item.providerId },
  { header: 'Gross (Paise)', accessor: (item) => item.grossPaise },
  { header: 'Commission (Paise)', accessor: (item) => item.commissionPaise },
  { header: 'Cash Deducted (Paise)', accessor: (item) => item.cashDeductedPaise },
  { header: 'Penalties (Paise)', accessor: (item) => item.penaltiesPaise },
  { header: 'Net Payable (Paise)', accessor: (item) => item.netPaise },
  { header: 'Net Payable (INR)', accessor: (item) => (item.netPaise / 100).toFixed(2) },
];

const PAYOUT_SUMMARY_CSV_COLUMNS: readonly CsvColumn<PayoutSummary>[] = [
  { header: 'Payout ID', accessor: (p) => p.id },
  { header: 'Period Start', accessor: (p) => p.periodStart },
  { header: 'Period End', accessor: (p) => p.periodEnd },
  { header: 'Status', accessor: (p) => p.status },
  { header: 'Total (Paise)', accessor: (p) => p.totalPaise },
  { header: 'Total (INR)', accessor: (p) => (p.totalPaise / 100).toFixed(2) },
  { header: 'Bank Reference', accessor: (p) => p.bankReference },
  { header: 'Paid At', accessor: (p) => p.paidAt },
];

export function FinancePayoutsPage({ runAuthenticated }: FinancePayoutsPageProps) {
  const [payouts, setPayouts] = useState<PayoutSummary[]>([]);
  const [providers, setProviders] = useState<AdminProviderSummary[]>([]);
  const [settlementsLog, setSettlementsLog] = useState<CashSettlement[]>([]);
  const [refundsLog, setRefundsLog] = useState<Refund[]>([]);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [periodStart, setPeriodStart] = useState(() =>
    new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
  );
  const [periodEnd, setPeriodEnd] = useState(() => new Date().toISOString().slice(0, 16));
  const [runningPayout, setRunningPayout] = useState(false);

  const [expandedPayoutId, setExpandedPayoutId] = useState<string | null>(null);
  const [bankRefs, setBankRefs] = useState<Record<string, string>>({});
  const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);

  const [settlementProviderId, setSettlementProviderId] = useState('');
  const [settlementAmountPaise, setSettlementAmountPaise] = useState('');
  const [settlementRef, setSettlementRef] = useState('');
  const [submittingSettlement, setSubmittingSettlement] = useState(false);

  const [refundBookingId, setRefundBookingId] = useState('');
  const [refundAmountPaise, setRefundAmountPaise] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);

  const loadFinanceData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [payoutRows, providerRows] = await Promise.all([
        runAuthenticated((client) => client.adminListPayouts()),
        runAuthenticated((client) => client.adminListProviders()).catch(
          () => [] as AdminProviderSummary[],
        ),
      ]);
      setPayouts(payoutRows);
      setProviders(providerRows);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load payouts.'));
    } finally {
      setLoading(false);
    }
  }, [runAuthenticated]);

  useEffect(() => {
    void loadFinanceData();
  }, [loadFinanceData]);

  const handleRunPayout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = RunPayoutBodySchema.safeParse({
      periodStart: toIsoFromDatetimeLocal(periodStart) ?? '',
      periodEnd: toIsoFromDatetimeLocal(periodEnd) ?? '',
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Enter valid payout period timestamps.');
      return;
    }

    if (new Date(parsed.data.periodEnd) <= new Date(parsed.data.periodStart)) {
      setErrorMessage('Period end must be after period start.');
      return;
    }

    setRunningPayout(true);
    try {
      const created = await runAuthenticated((client) => client.adminRunPayout(parsed.data));
      setPayouts((prev) => [created, ...prev]);
      setExpandedPayoutId(created.id);
      setSuccessMessage(`Generated payout run ${created.id} (${formatPaise(created.totalPaise)}).`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to run payout generation.'));
    } finally {
      setRunningPayout(false);
    }
  };

  const handleMarkPaid = async (payoutId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = MarkPayoutPaidBodySchema.safeParse({
      bankReference: bankRefs[payoutId] ?? '',
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Enter a valid bank reference.');
      return;
    }

    setMarkingPaidId(payoutId);
    try {
      const updated = await runAuthenticated((client) =>
        client.adminMarkPayoutPaid(payoutId, parsed.data),
      );
      setPayouts((prev) => prev.map((p) => (p.id === payoutId ? updated : p)));
      setSuccessMessage(`Payout ${payoutId} marked as paid (${parsed.data.bankReference}).`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to mark payout as paid.'));
    } finally {
      setMarkingPaidId(null);
    }
  };

  const handleExportPayoutCsv = (payout: PayoutSummary) => {
    if (payout.items && payout.items.length > 0) {
      const csv = buildCsv(PAYOUT_ITEM_CSV_COLUMNS, payout.items);
      downloadCsv(`pariseva-payout-${payout.id.slice(0, 8)}.csv`, csv);
      return;
    }
    const csv = buildCsv(PAYOUT_SUMMARY_CSV_COLUMNS, [payout]);
    downloadCsv(`pariseva-payout-${payout.id.slice(0, 8)}.csv`, csv);
  };

  const handleExportAllPayoutsCsv = () => {
    const csv = buildCsv(PAYOUT_SUMMARY_CSV_COLUMNS, payouts);
    downloadCsv(`pariseva-payouts-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  const handleRecordSettlement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = CreateCashSettlementBodySchema.safeParse({
      providerId: settlementProviderId.trim(),
      amountPaise: Number(settlementAmountPaise),
      reference: settlementRef.trim(),
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid cash settlement input.');
      return;
    }

    setSubmittingSettlement(true);
    try {
      const created = await runAuthenticated((client) =>
        client.adminRecordCashSettlement(parsed.data),
      );
      setSettlementsLog((prev) => [created, ...prev]);
      setSettlementAmountPaise('');
      setSettlementRef('');
      setSuccessMessage(
        `Recorded cash settlement of ${formatPaise(created.amountPaise)} (ref: ${created.reference}).`,
      );
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to record cash settlement.'));
    } finally {
      setSubmittingSettlement(false);
    }
  };

  const handleCreateRefund = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = CreateRefundBodySchema.safeParse({
      bookingId: refundBookingId.trim(),
      amountPaise: Number(refundAmountPaise),
      reason: refundReason.trim(),
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid refund input.');
      return;
    }

    setSubmittingRefund(true);
    try {
      const created = await runAuthenticated((client) => client.adminCreateRefund(parsed.data));
      setRefundsLog((prev) => [created, ...prev]);
      setRefundBookingId('');
      setRefundAmountPaise('');
      setRefundReason('');
      setSuccessMessage(`Issued ${created.method} refund of ${formatPaise(created.amountPaise)}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to issue refund.'));
    } finally {
      setSubmittingRefund(false);
    }
  };

  return (
    <div className="page-stack">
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

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Generate Payout Run</h2>
            <p className="muted">
              Compute provider earnings, platform commission, cash-held deductions, and penalties.
            </p>
          </div>
          <div className="inline-actions">
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={handleExportAllPayoutsCsv}
              disabled={payouts.length === 0}
            >
              Export All CSV
            </button>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => void loadFinanceData()}
              disabled={loading}
            >
              {loading ? 'Loading...' : 'Refresh'}
            </button>
          </div>
        </div>

        <form className="stack-form" onSubmit={(e) => void handleRunPayout(e)} noValidate>
          <div className="form-row">
            <div className="field">
              <label htmlFor="payout-start">Period Start</label>
              <input
                id="payout-start"
                type="datetime-local"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                disabled={runningPayout}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="payout-end">Period End</label>
              <input
                id="payout-end"
                type="datetime-local"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                disabled={runningPayout}
                required
              />
            </div>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn-primary" disabled={runningPayout}>
              {runningPayout ? 'Generating...' : 'Run Payout'}
            </button>
          </div>
        </form>

        <div className="divider" />

        {loading && payouts.length === 0 ? (
          <p className="muted">Loading payout runs...</p>
        ) : payouts.length === 0 ? (
          <p className="muted">No payout runs generated yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Payout ID</th>
                  <th>Period</th>
                  <th>Status</th>
                  <th>Total Payable</th>
                  <th>Bank Ref / Paid At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((payout) => {
                  const isExpanded = expandedPayoutId === payout.id;
                  return (
                    <Fragment key={payout.id}>
                      <tr>
                        <td className="mono">{payout.id}</td>
                        <td className="muted">
                          {formatDateTime(payout.periodStart)} → {formatDateTime(payout.periodEnd)}
                        </td>
                        <td>
                          <span className={`status-pill status-${payout.status}`}>
                            {payout.status}
                          </span>
                        </td>
                        <td className="nowrap">
                          <strong>{formatPaise(payout.totalPaise)}</strong>
                        </td>
                        <td>
                          {payout.bankReference ? (
                            <div className="target-cell">
                              <span className="mono">{payout.bankReference}</span>
                              <span className="muted">{formatDateTime(payout.paidAt)}</span>
                            </div>
                          ) : (
                            <span className="muted">Pending settlement</span>
                          )}
                        </td>
                        <td>
                          <div className="inline-actions">
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              onClick={() => setExpandedPayoutId(isExpanded ? null : payout.id)}
                            >
                              {isExpanded ? 'Hide Items' : `Items (${payout.items?.length ?? 0})`}
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() => handleExportPayoutCsv(payout)}
                            >
                              CSV
                            </button>
                            {payout.status !== 'paid' && (
                              <>
                                <input
                                  type="text"
                                  className="input-compact"
                                  placeholder="UTR / Bank ref"
                                  value={bankRefs[payout.id] ?? ''}
                                  onChange={(e) =>
                                    setBankRefs((prev) => ({
                                      ...prev,
                                      [payout.id]: e.target.value,
                                    }))
                                  }
                                />
                                <button
                                  type="button"
                                  className="btn-primary btn-sm"
                                  disabled={markingPaidId === payout.id}
                                  onClick={() => void handleMarkPaid(payout.id)}
                                >
                                  {markingPaidId === payout.id ? 'Saving...' : 'Mark Paid'}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr key={`${payout.id}-items`}>
                          <td colSpan={6}>
                            {!payout.items || payout.items.length === 0 ? (
                              <p className="muted">No provider line items attached to this run.</p>
                            ) : (
                              <table className="data-table">
                                <thead>
                                  <tr>
                                    <th>Provider ID</th>
                                    <th>Gross</th>
                                    <th>Commission</th>
                                    <th>Cash Deducted</th>
                                    <th>Penalties</th>
                                    <th>Net Payout</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {payout.items.map((item) => (
                                    <tr key={item.id}>
                                      <td className="mono">{item.providerId}</td>
                                      <td>{formatPaise(item.grossPaise)}</td>
                                      <td>{formatPaise(item.commissionPaise)}</td>
                                      <td>{formatPaise(item.cashDeductedPaise)}</td>
                                      <td>{formatPaise(item.penaltiesPaise)}</td>
                                      <td>
                                        <strong>{formatPaise(item.netPaise)}</strong>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="split-two">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h3>Record Cash Settlement</h3>
              <p className="muted">Log cash deposited by a provider to clear cash-held ledger.</p>
            </div>
          </div>

          <form className="stack-form" onSubmit={(e) => void handleRecordSettlement(e)} noValidate>
            {providers.length > 0 && (
              <div className="field">
                <label htmlFor="settlement-provider-pick">Select Provider (optional)</label>
                <select
                  id="settlement-provider-pick"
                  value={settlementProviderId}
                  onChange={(e) => setSettlementProviderId(e.target.value)}
                >
                  <option value="">Choose provider or enter UUID below</option>
                  {providers.map((p) => (
                    <option key={p.userId} value={p.userId}>
                      {p.fullName} ({p.phone ?? p.userId.slice(0, 8)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="field">
              <label htmlFor="settlement-provider-id">Provider UUID</label>
              <input
                id="settlement-provider-id"
                type="text"
                placeholder="xxxxxxxx-xxxx-4xxx-xxxx-xxxxxxxxxxxx"
                value={settlementProviderId}
                onChange={(e) => setSettlementProviderId(e.target.value)}
                disabled={submittingSettlement}
                required
              />
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="settlement-amount">Amount (paise)</label>
                <input
                  id="settlement-amount"
                  type="number"
                  min={1}
                  placeholder="50000"
                  value={settlementAmountPaise}
                  onChange={(e) => setSettlementAmountPaise(e.target.value)}
                  disabled={submittingSettlement}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="settlement-ref">Receipt / Reference</label>
                <input
                  id="settlement-ref"
                  type="text"
                  placeholder="UTR-12345"
                  value={settlementRef}
                  onChange={(e) => setSettlementRef(e.target.value)}
                  disabled={submittingSettlement}
                  required
                />
              </div>
            </div>

            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={submittingSettlement}>
                {submittingSettlement ? 'Recording...' : 'Record Settlement'}
              </button>
            </div>
          </form>

          {settlementsLog.length > 0 && (
            <div className="divider">
              <h4>Recorded This Session</h4>
              <ul className="compact-list">
                {settlementsLog.map((s) => (
                  <li key={s.id}>
                    <span className="mono">{s.providerId.slice(0, 8)}</span> ·{' '}
                    <strong>{formatPaise(s.amountPaise)}</strong> · {s.reference} (
                    {formatDateTime(s.settledAt)})
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h3>Issue Manual Refund</h3>
              <p className="muted">Record a manual booking refund into the double-entry ledger.</p>
            </div>
          </div>

          <form className="stack-form" onSubmit={(e) => void handleCreateRefund(e)} noValidate>
            <div className="field">
              <label htmlFor="refund-booking-id">Booking UUID</label>
              <input
                id="refund-booking-id"
                type="text"
                placeholder="xxxxxxxx-xxxx-4xxx-xxxx-xxxxxxxxxxxx"
                value={refundBookingId}
                onChange={(e) => setRefundBookingId(e.target.value)}
                disabled={submittingRefund}
                required
              />
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="refund-amount">Amount (paise)</label>
                <input
                  id="refund-amount"
                  type="number"
                  min={1}
                  placeholder="25000"
                  value={refundAmountPaise}
                  onChange={(e) => setRefundAmountPaise(e.target.value)}
                  disabled={submittingRefund}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="refund-reason">Reason</label>
                <input
                  id="refund-reason"
                  type="text"
                  placeholder="Service cancellation refund"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  disabled={submittingRefund}
                  required
                />
              </div>
            </div>

            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={submittingRefund}>
                {submittingRefund ? 'Processing...' : 'Issue Refund'}
              </button>
            </div>
          </form>

          {refundsLog.length > 0 && (
            <div className="divider">
              <h4>Refunds Issued This Session</h4>
              <ul className="compact-list">
                {refundsLog.map((r) => (
                  <li key={r.id}>
                    <span className="mono">{r.bookingId.slice(0, 8)}</span> ·{' '}
                    <strong>{formatPaise(r.amountPaise)}</strong> · {r.status} ({r.reason})
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
