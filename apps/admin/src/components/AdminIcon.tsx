import { getIconElements, PARISEVA_ICONS, type ParisevaIconName } from '@pariseva/shared';
import type { AdminNavId } from '../navigation';

export interface AdminIconProps {
  name: ParisevaIconName;
  size?: number;
  color?: string;
  className?: string;
}

const ADMIN_NAV_ICON_MAP: Record<AdminNavId, ParisevaIconName> = {
  overview: 'nav-home-white',
  dashboard: 'adm-reports',
  areas: 'prof-marker',
  catalog: 'adm-catalog',
  providers: 'svc-worker',
  bookings: 'nav-history-white',
  dispatch: 'adm-dispatch',
  sos: 'ui-sos',
  finance: 'pay-wallet',
  tickets: 'cust-support-white',
  ratings: 'ui-star',
  'admin-users': 'adm-users',
  'audit-logs': 'adm-audit',
  settings: 'adm-settings',
};

export function getAdminNavIconName(navId: AdminNavId): ParisevaIconName {
  return ADMIN_NAV_ICON_MAP[navId];
}

/** Renders a modern web SVG icon from the shared Pariseva icon registry. */
export function AdminIcon({ name, size = 18, color, className }: AdminIconProps) {
  const def = PARISEVA_ICONS[name];
  const elements = getIconElements(name, color);

  return (
    <svg
      width={size}
      height={size}
      viewBox={def.viewBox}
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {elements.map((el, index) => {
        if (el.tag === 'path') {
          return (
            <path
              key={index}
              d={el.d}
              fill={el.fill}
              fillOpacity={el.fillOpacity}
              stroke={el.stroke}
              strokeOpacity={el.strokeOpacity}
              strokeWidth={el.strokeWidth}
              strokeLinecap={el.strokeLinecap}
              strokeLinejoin={el.strokeLinejoin}
            />
          );
        }
        if (el.tag === 'circle') {
          return (
            <circle
              key={index}
              cx={el.cx}
              cy={el.cy}
              r={el.r}
              fill={el.fill}
              fillOpacity={el.fillOpacity}
              stroke={el.stroke}
              strokeOpacity={el.strokeOpacity}
              strokeWidth={el.strokeWidth}
            />
          );
        }
        return (
          <rect
            key={index}
            x={el.x ?? 0}
            y={el.y ?? 0}
            width={el.width}
            height={el.height}
            rx={el.rx}
            fill={el.fill}
            fillOpacity={el.fillOpacity}
            stroke={el.stroke}
            strokeWidth={el.strokeWidth}
          />
        );
      })}
    </svg>
  );
}

export type { ParisevaIconName };
