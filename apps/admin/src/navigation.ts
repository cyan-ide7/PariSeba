import { AdminSubRole } from '@pariseva/shared';

export type AdminNavId =
  | 'overview'
  | 'admin-users'
  | 'audit-logs'
  | 'catalog'
  | 'verifier'
  | 'operations'
  | 'finance'
  | 'support';

export interface AdminNavItem {
  id: AdminNavId;
  label: string;
  section: 'core' | 'upcoming';
  allowedRoles?: readonly AdminSubRole[];
  placeholderStep?: string;
  description: string;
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
    id: 'admin-users',
    label: 'Admin Users',
    section: 'core',
    allowedRoles: ['super_admin'],
    description: 'Create admin accounts, assign sub-roles, and manage account status.',
  },
  {
    id: 'audit-logs',
    label: 'Audit Logs',
    section: 'core',
    allowedRoles: ['super_admin', 'operations'],
    description: 'Immutable trail of admin authentication and management events.',
  },
  {
    id: 'catalog',
    label: 'Catalog & Areas',
    section: 'upcoming',
    allowedRoles: ['super_admin', 'catalog'],
    placeholderStep: 'Opens in Step 2',
    description: 'Manage service categories, base pricing, and serviceable zones.',
  },
  {
    id: 'verifier',
    label: 'Provider KYC',
    section: 'upcoming',
    allowedRoles: ['super_admin', 'verifier'],
    placeholderStep: 'Opens in Step 3',
    description: 'Review partner onboarding applications and KYC documents.',
  },
  {
    id: 'operations',
    label: 'Operations',
    section: 'upcoming',
    allowedRoles: ['super_admin', 'operations'],
    placeholderStep: 'Opens in Step 4',
    description: 'Monitor bookings, job dispatch, and live service interventions.',
  },
  {
    id: 'finance',
    label: 'Finance & Payouts',
    section: 'upcoming',
    allowedRoles: ['super_admin', 'finance'],
    placeholderStep: 'Opens in Step 7',
    description: 'Track booking settlements, platform fees, and partner payouts.',
  },
  {
    id: 'support',
    label: 'Support Desk',
    section: 'upcoming',
    allowedRoles: ['super_admin', 'support'],
    placeholderStep: 'Opens in Step 8',
    description: 'Handle customer and partner support tickets and escalations.',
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
