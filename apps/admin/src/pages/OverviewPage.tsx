import { HealthResponse } from '@pariseva/shared';
import { AdminSession } from '../auth';
import { AdminIcon, getAdminNavIconName } from '../components/AdminIcon';
import { HealthIndicator } from '../components/HealthIndicator';
import { AdminNavId, formatRoleLabel, getVisibleNavItems } from '../navigation';

interface OverviewPageProps {
  session: AdminSession;
  health: HealthResponse | null;
  healthError: string | null;
  healthLoading: boolean;
  onRefreshHealth: () => void;
  onNavigate: (navId: AdminNavId) => void;
}

export function OverviewPage({
  session,
  health,
  healthError,
  healthLoading,
  onRefreshHealth,
  onNavigate,
}: OverviewPageProps) {
  const visibleItems = getVisibleNavItems(session.adminRoles).filter(
    (item) => item.id !== 'overview',
  );

  return (
    <div className="page-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Welcome, {session.user.email ?? 'Administrator'}</h2>
            <p className="muted">
              Signed in with {session.adminRoles.length || 'no'} assigned admin{' '}
              {session.adminRoles.length === 1 ? 'role' : 'roles'}.
            </p>
          </div>
          <span className={`status-pill ${session.user.status}`}>{session.user.status}</span>
        </div>

        <div className="overview-grid">
          <div className="info-tile">
            <span className="info-label">Account Email</span>
            <span className="info-value">{session.user.email ?? '—'}</span>
          </div>
          <div className="info-tile">
            <span className="info-label">User ID</span>
            <span className="info-value mono">{session.user.id}</span>
          </div>
          <div className="info-tile">
            <span className="info-label">Assigned Roles</span>
            <div className="badge-row">
              {session.adminRoles.length > 0 ? (
                session.adminRoles.map((role) => (
                  <span key={role} className={`role-badge role-${role}`}>
                    {formatRoleLabel(role)}
                  </span>
                ))
              ) : (
                <span className="muted">No sub-roles assigned</span>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="panel">
        <h3>System Status</h3>
        <HealthIndicator
          health={health}
          error={healthError}
          loading={healthLoading}
          onRefresh={onRefreshHealth}
          variant="card"
          testId="overview-health-status"
        />
      </section>

      <section className="panel">
        <h3>Permitted Modules</h3>
        {visibleItems.length === 0 ? (
          <p className="muted">No additional modules are enabled for your current roles.</p>
        ) : (
          <div className="module-grid">
            {visibleItems.map((item) => (
              <div key={item.id} className="module-card">
                <div className="module-card-top">
                  <div className="module-title-row">
                    <span className="module-icon-badge">
                      <AdminIcon name={getAdminNavIconName(item.id)} size={18} color="#FD6B22" />
                    </span>
                    <h4>{item.label}</h4>
                  </div>
                  <span className="step-pill active">Available</span>
                </div>
                <p className="muted">{item.description}</p>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => onNavigate(item.id)}
                >
                  Open {item.label}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
