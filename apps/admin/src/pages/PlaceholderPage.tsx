import { AdminNavItem, formatRoleLabel } from '../navigation';

interface PlaceholderPageProps {
  item: AdminNavItem;
}

export function PlaceholderPage({ item }: PlaceholderPageProps) {
  return (
    <section className="panel placeholder-panel">
      <span className="step-pill">{item.placeholderStep ?? 'Upcoming'}</span>
      <h2>{item.label}</h2>
      <p className="subtitle">{item.description}</p>
      {item.allowedRoles && item.allowedRoles.length > 0 && (
        <div className="placeholder-meta">
          <span className="info-label">Permitted roles:</span>
          <div className="badge-row">
            {item.allowedRoles.map((role) => (
              <span key={role} className={`role-badge role-${role}`}>
                {formatRoleLabel(role)}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
