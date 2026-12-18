import { formatHealthStatus, HealthResponse } from '@pariseva/shared';

interface HealthIndicatorProps {
  health: HealthResponse | null;
  error: string | null;
  loading: boolean;
  onRefresh: () => void;
  variant?: 'pill' | 'card';
  testId?: string;
}

export function HealthIndicator({
  health,
  error,
  loading,
  onRefresh,
  variant = 'pill',
  testId = 'health-status',
}: HealthIndicatorProps) {
  const statusLabel = formatHealthStatus(health, error);
  const statusTone = error
    ? 'error'
    : health?.status === 'ok'
      ? 'ok'
      : health?.status === 'degraded'
        ? 'degraded'
        : 'checking';

  if (variant === 'card') {
    return (
      <section className={`status-box ${statusTone}`} aria-live="polite">
        <div className="status-box-header">
          <div>
            <div className="status-label">Backend Health</div>
            <div className="status-value" data-testid={testId}>
              {statusLabel}
            </div>
          </div>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={onRefresh}
            disabled={loading}
          >
            {loading ? 'Checking...' : 'Refresh'}
          </button>
        </div>
        {health && (
          <div className="meta">
            <span>Database: {health.database}</span>
            <span> · </span>
            <span>
              {health.service} v{health.version}
            </span>
          </div>
        )}
        {error && <div className="meta">{error}</div>}
      </section>
    );
  }

  return (
    <div className="health-pill-group" aria-live="polite">
      <span className={`health-pill ${statusTone}`}>
        <span className="health-dot" aria-hidden="true" />
        <span>API:</span>
        <strong data-testid={testId}>{statusLabel}</strong>
      </span>
      <button
        type="button"
        className="btn-ghost btn-sm"
        onClick={onRefresh}
        disabled={loading}
        title={error ?? (health ? `Database: ${health.database}` : 'Check backend health')}
      >
        {loading ? '...' : 'Refresh'}
      </button>
    </div>
  );
}
