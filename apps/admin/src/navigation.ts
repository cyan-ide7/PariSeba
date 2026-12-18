import { AdminSubRole } from '@pariseva/shared';

export type AdminNavId =
  | 'overview'
  | 'dashboard'
  | 'areas'
  | 'catalog'
  | 'providers'
  | 'bookings'
  | 'dispatch'
  | 'sos'
  | 'finance'
  | 'tickets'
  | 'ratings'
  | 'admin-users'
  | 'audit-logs'
  | 'settings';

export type AdminNavSection = 'core' | 'marketplace' | 'administration';

export const ADMIN_NAV_SECTIONS: readonly { id: AdminNavSection; label: string }[] = [
  { id: 'core', label: 'Core' },
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'administration', label: 'Administration' },
] as const;

export interface AdminNavItem {
  id: AdminNavId;
  label: string;
  section: AdminNavSection;
  allowedRoles?: readonly AdminSubRole[];
  description: string;
}

export const MOBILE_NAV_BREAKPOINT_PX = 900;

export function shouldUseDrawerNav(viewportWidth: number): boolean {
  return viewportWidth <= MOBILE_NAV_BREAKPOINT_PX;
}

export const ALL_ADMIN_ROLES: readonly AdminSubRole[] = [
  'super_admin',
  'operations',
  'support',
  'finance',
  'catalog',
  'verifier',
] as const;

const ROLE_LABELS: Record<AdminSubRole, string> = {
  super_admin: 'Super Admin',
  operations: 'Operations',
  support: 'Support',
  finance: 'Finance',
  catalog: 'Catalog',
  verifier: 'Verifier',
};

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    section: 'core',
    description: 'Session summary, backend status, and permitted admin modules.',
  },
  {
    id: 'dashboard',
    label: 'Dashboard & Reports',
    section: 'core',
    allowedRoles: ['super_admin', 'operations', 'finance'],
    description: "Today's operational summary, daily business report table, and CSV export.",
  },
  {
    id: 'areas',
    label: 'Service Areas',
    section: 'marketplace',
    allowedRoles: ['super_admin', 'catalog'],
    description: 'Manage serviceable cities, towns, villages, and pincode coverage.',
  },
  {
    id: 'catalog',
    label: 'Catalog & Templates',
    section: 'marketplace',
    allowedRoles: ['super_admin', 'catalog'],
    description:
      'Define categories, service templates with optional price guardrails, rate cards, and banners.',
  },
  {
    id: 'providers',
    label: 'Providers & KYC',
    section: 'marketplace',
    allowedRoles: ['super_admin', 'verifier'],
    description: 'Review provider onboarding applications, KYC documents, and account activation.',
  },
  {
    id: 'bookings',
    label: 'Bookings & Slots',
    section: 'marketplace',
    allowedRoles: ['super_admin', 'operations'],
    description: 'Manage customer bookings, call-in creation, reschedules, and slot rules.',
  },
  {
    id: 'dispatch',
    label: 'Dispatch & Live Map',
    section: 'marketplace',
    allowedRoles: ['super_admin', 'operations'],
    description: 'Assign unassigned jobs to active providers and monitor live job activity.',
  },
  {
    id: 'sos',
    label: 'SOS Alerts',
    section: 'marketplace',
    allowedRoles: ['super_admin', 'operations'],
    description: 'Monitor emergency SOS alerts with location coordinates and resolve incidents.',
  },
  {
    id: 'finance',
    label: 'Finance & Payouts',
    section: 'marketplace',
    allowedRoles: ['super_admin', 'finance'],
    description:
      'Run provider payouts, export payout CSVs, record cash settlements, and issue refunds.',
  },
  {
    id: 'tickets',
    label: 'Support Tickets',
    section: 'marketplace',
    allowedRoles: ['super_admin', 'support'],
    description: 'Triage support tickets, reply with internal/public notes, and run resolutions.',
  },
  {
    id: 'ratings',
    label: 'Ratings & Reviews',
    section: 'marketplace',
    allowedRoles: ['super_admin', 'support'],
    description: 'Moderate customer reviews and control public visibility of ratings.',
  },
  {
    id: 'admin-users',
    label: 'Admin Users',
    section: 'administration',
    allowedRoles: ['super_admin'],
    description: 'Create admin accounts, assign sub-roles, and manage account status.',
  },
  {
    id: 'audit-logs',
    label: 'Audit Logs',
    section: 'administration',
    allowedRoles: ['super_admin', 'operations'],
    description: 'Immutable trail of admin authentication and management events.',
  },
  {
    id: 'settings',
    label: 'Platform Settings',
    section: 'administration',
    allowedRoles: ['super_admin'],
    description:
      'Configure cancellation windows, default commissions, and provider tier thresholds.',
  },
];

export function formatRoleLabel(role: AdminSubRole): string {
  return ROLE_LABELS[role];
}

export function getVisibleNavItems(adminRoles: readonly AdminSubRole[]): AdminNavItem[] {
  return ADMIN_NAV_ITEMS.filter((item) => {
    if (!item.allowedRoles) {
      return true;
    }
    return item.allowedRoles.some((role) => adminRoles.includes(role));
  });
}

export function canAccessNavItem(adminRoles: readonly AdminSubRole[], navId: AdminNavId): boolean {
  return getVisibleNavItems(adminRoles).some((item) => item.id === navId);
}

export function getNavItemById(navId: AdminNavId): AdminNavItem {
  return ADMIN_NAV_ITEMS.find((item) => item.id === navId) ?? ADMIN_NAV_ITEMS[0];
}
