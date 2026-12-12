import { ApiClientError, AuditLogEntry, ParisevaApiClient } from '@pariseva/shared';
import { useCallback, useEffect, useState } from 'react';

interface AuditLogsPageProps {
  runAuthenticated: <T>(fn: (client: ParisevaApiClient) => Promise<T>) => Promise<T>;
}

const PAGE_LIMIT = 20;

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString();
}

export function AuditLogsPage({ runAuthenticated }: AuditLogsPageProps) {
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchLogs = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await runAuthenticated((client) =>
          client.listAuditLogs(targetPage, PAGE_LIMIT),
        );
        setEntries(res.items);
        setTotal(res.total);
      } catch (err) {
        setErrorMessage(
          err instanceof ApiClientError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Failed to load audit logs.',
        );
      } finally {
        setLoading(false);
      }
    },
    [runAuthenticated],
  );

  useEffect(() => {
    void fetchLogs(page);
  }, [fetchLogs, page]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>Audit Logs</h2>
          <p className="muted">
            {total} {total === 1 ? 'recorded event' : 'recorded events'}
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => void fetchLogs(page)}
          disabled={loading}
        >
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {errorMessage && (
        <div className="alert error" role="alert">
          {errorMessage}
        </div>
      )}

      {loading && entries.length === 0 ? (
        <p className="muted">Loading audit logs...</p>
      ) : entries.length === 0 ? (
        <p className="muted">No audit log entries found.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Actor Role</th>
                <th>Action</th>
                <th>Target</th>
                <th>Request ID</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="nowrap muted" title={entry.createdAt}>
                    {formatDateTime(entry.createdAt)}
                  </td>
                  <td>
                    <span className="role-badge">{entry.actorRole}</span>
                  </td>
                  <td>
                    <code className="action-code">{entry.action}</code>
                  </td>
                  <td>
                    <span className="target-cell">
                      <span>{entry.targetType}</span>
                      {entry.targetId && (
                        <span className="mono muted" title={entry.targetId}>
                          {entry.targetId}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="mono muted">{entry.requestId ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="pagination">
        <span className="muted">
          Page {page} of {totalPages}
        </span>
        <div className="pagination-controls">
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
