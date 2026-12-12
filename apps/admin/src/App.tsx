import { createApiClient, formatHealthStatus, HealthResponse } from '@pariseva/shared';
import { useCallback, useEffect, useState } from 'react';

const DEFAULT_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export function App({ apiUrl = DEFAULT_API_URL }: { apiUrl?: string }) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const client = createApiClient(apiUrl);
      const data = await client.getHealth();
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(err instanceof Error ? err.message : 'Unable to reach backend');
    } finally {
      setLoading(false);
    }
  }, [apiUrl]);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  const statusLabel = formatHealthStatus(health, error);
  const boxClass = error
    ? 'status-box error'
    : health?.status === 'ok'
      ? 'status-box ok'
      : 'status-box';

  return (
    <main className="card">
      <span className="badge">Admin Portal · Step 0</span>
      <h1>Pariseva Admin</h1>
      <p className="subtitle">Operations, catalog, provider verification, and finance console.</p>

      <section className={boxClass} aria-live="polite">
        <div className="status-label">Backend Health</div>
        <div className="status-value" data-testid="health-status">
          {statusLabel}
        </div>
        {health && (
          <div className="meta">
            <div>Database: {health.database}</div>
            <div>
              Service: {health.service} v{health.version}
            </div>
          </div>
        )}
        {error && <div className="meta">{error}</div>}
      </section>

      <button type="button" onClick={() => void checkHealth()} disabled={loading}>
        {loading ? 'Checking...' : 'Refresh Health'}
      </button>
    </main>
  );
}
