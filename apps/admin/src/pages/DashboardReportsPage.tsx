import { DashboardSummary, ParisevaApiClient, ReportSummaryRow } from '@pariseva/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildCsv, CsvColumn, downloadCsv } from '../utils/csv';
import { formatPaise, getErrorMessage } from '../utils/format';

interface DashboardReportsPageProps {
  runAuthenticated: <T>(fn: (client: ParisevaApiClient) => Promise<T>) => Promise<T>;
}

const REPORT_CSV_COLUMNS: readonly CsvColumn<ReportSummaryRow>[] = [
  { header: 'Date', accessor: (row) => row.summaryDate },
  { header: 'Area', accessor: (row) => row.areaName },
  { header: 'Category', accessor: (row) => row.categoryName },
  { header: 'Total Bookings', accessor: (row) => row.totalBookings },
  { header: 'Completed Bookings', accessor: (row) => row.completedBookings },
  { header: 'Cancelled Bookings', accessor: (row) => row.cancelledBookings },
  { header: 'Total Value (Paise)', accessor: (row) => row.totalValuePaise },
  { header: 'Total Value (INR)', accessor: (row) => (row.totalValuePaise / 100).toFixed(2) },
  { header: 'Commission (Paise)', accessor: (row) => row.commissionPaise },
  { header: 'Commission (INR)', accessor: (row) => (row.commissionPaise / 100).toFixed(2) },
  { header: 'Cash Collected (Paise)', accessor: (row) => row.cashCollectedPaise },
  { header: 'Cash Collected (INR)', accessor: (row) => (row.cashCollectedPaise / 100).toFixed(2) },
];

export function DashboardReportsPage({ runAuthenticated }: DashboardReportsPageProps) {
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [reports, setReports] = useState<ReportSummaryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [summary, reportRows] = await Promise.all([
        runAuthenticated((client) => client.adminGetDashboard()),
        runAuthenticated((client) => client.adminGetReports()),
      ]);
      setDashboard(summary);
      setReports(reportRows);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load dashboard and business reports.'));
    } finally {
      setLoading(false);
    }
  }, [runAuthenticated]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredReports = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return reports.filter((row) => {
      if (dateFilter && !row.summaryDate.startsWith(dateFilter)) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        row.areaName.toLowerCase().includes(query) ||
        row.categoryName.toLowerCase().includes(query) ||
        row.summaryDate.toLowerCase().includes(query)
      );
    });
  }, [dateFilter, reports, searchQuery]);

  const totals = useMemo(
    () =>
      filteredReports.reduce(
        (acc, row) => ({
          totalBookings: acc.totalBookings + row.totalBookings,
          completedBookings: acc.completedBookings + row.completedBookings,
          cancelledBookings: acc.cancelledBookings + row.cancelledBookings,
          totalValuePaise: acc.totalValuePaise + row.totalValuePaise,
          commissionPaise: acc.commissionPaise + row.commissionPaise,
          cashCollectedPaise: acc.cashCollectedPaise + row.cashCollectedPaise,
        }),
        {
          totalBookings: 0,
          completedBookings: 0,
          cancelledBookings: 0,
          totalValuePaise: 0,
          commissionPaise: 0,
          cashCollectedPaise: 0,
        },
      ),
    [filteredReports],
  );

  const todayTotalBookings = useMemo(() => {
    if (!dashboard) return 0;
    return Object.values(dashboard.todayBookingsByStatus).reduce((sum, count) => sum + count, 0);
  }, [dashboard]);

  const handleExportCsv = () => {
    const csv = buildCsv(REPORT_CSV_COLUMNS, filteredReports);
    const suffix = dateFilter || new Date().toISOString().slice(0, 10);
    downloadCsv(`pariseva-business-report-${suffix}.csv`, csv);
  };

  return (
    <div className="page-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Today&apos;s Operations Summary</h2>
            <p className="muted">Live snapshot across bookings, dispatch, providers, and alerts.</p>
          </div>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => void loadData()}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {errorMessage && (
          <div className="alert error" role="alert">
            {errorMessage}
          </div>
        )}

        {dashboard && (
          <>
            <div className="kpi-grid">
              <div className="kpi-card">
                <span className="info-label">Today&apos;s Bookings</span>
                <span className="kpi-value">{todayTotalBookings}</span>
              </div>
              <div className="kpi-card">
                <span className="info-label">Unassigned Jobs</span>
                <span className="kpi-value">{dashboard.unassignedJobs}</span>
              </div>
              <div className="kpi-card">
                <span className="info-label">Active Providers</span>
                <span className="kpi-value">{dashboard.activeProviders}</span>
              </div>
              <div className="kpi-card">
                <span className="info-label">Open Tickets</span>
                <span className="kpi-value">{dashboard.openTickets}</span>
              </div>
              <div className={`kpi-card ${dashboard.openSosAlerts > 0 ? 'kpi-alert' : ''}`}>
                <span className="info-label">Open SOS Alerts</span>
                <span className="kpi-value">{dashboard.openSosAlerts}</span>
              </div>
            </div>

            <div className="status-breakdown">
              <span className="info-label">Today&apos;s Bookings by Status</span>
              <div className="badge-row">
                {Object.keys(dashboard.todayBookingsByStatus).length === 0 ? (
                  <span className="muted">No bookings recorded today.</span>
                ) : (
                  Object.entries(dashboard.todayBookingsByStatus).map(([status, count]) => (
                    <span key={status} className="step-pill">
                      {status.replace(/_/g, ' ')}: {count}
                    </span>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Daily Business Summary Report</h2>
            <p className="muted">
              {filteredReports.length} {filteredReports.length === 1 ? 'row' : 'rows'} matching
              filters · GMV {formatPaise(totals.totalValuePaise)} · Commission{' '}
              {formatPaise(totals.commissionPaise)}
            </p>
          </div>
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={handleExportCsv}
            disabled={filteredReports.length === 0}
          >
            Export CSV
          </button>
        </div>

        <div className="toolbar">
          <div className="field">
            <label htmlFor="report-search">Search Area or Category</label>
            <input
              id="report-search"
              type="text"
              placeholder="e.g. Kolkata, Plumbing..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="report-date">Filter by Date</label>
            <input
              id="report-date"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
          </div>
          {(searchQuery || dateFilter) && (
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => {
                setSearchQuery('');
                setDateFilter('');
              }}
            >
              Clear Filters
            </button>
          )}
        </div>

        {loading && reports.length === 0 ? (
          <p className="muted">Loading report rows...</p>
        ) : filteredReports.length === 0 ? (
          <p className="muted">No report rows match the current filter.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Area</th>
                  <th>Category</th>
                  <th>Total</th>
                  <th>Completed</th>
                  <th>Cancelled</th>
                  <th>Gross Value</th>
                  <th>Commission</th>
                  <th>Cash Collected</th>
                </tr>
              </thead>
              <tbody>
                {filteredReports.map((row, idx) => (
                  <tr key={`${row.summaryDate}-${row.areaName}-${row.categoryName}-${idx}`}>
                    <td className="nowrap">{row.summaryDate}</td>
                    <td>{row.areaName}</td>
                    <td>{row.categoryName}</td>
                    <td>{row.totalBookings}</td>
                    <td>{row.completedBookings}</td>
                    <td>{row.cancelledBookings}</td>
                    <td className="nowrap">{formatPaise(row.totalValuePaise)}</td>
                    <td className="nowrap">{formatPaise(row.commissionPaise)}</td>
                    <td className="nowrap">{formatPaise(row.cashCollectedPaise)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="table-totals">
                  <td colSpan={3}>Totals ({filteredReports.length} rows)</td>
                  <td>{totals.totalBookings}</td>
                  <td>{totals.completedBookings}</td>
                  <td>{totals.cancelledBookings}</td>
                  <td className="nowrap">{formatPaise(totals.totalValuePaise)}</td>
                  <td className="nowrap">{formatPaise(totals.commissionPaise)}</td>
                  <td className="nowrap">{formatPaise(totals.cashCollectedPaise)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
