import { formatHealthStatus } from '@pariseva/shared';
import { describe, expect, it } from 'vitest';
import { isTokenExpiringSoon, parseJwtExpiryMs } from './auth';
import { canAccessNavItem, formatRoleLabel, getVisibleNavItems } from './navigation';

function createJwtWithExp(expSeconds: number): string {
  const header = globalThis.btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = globalThis.btoa(JSON.stringify({ sub: 'user-1', exp: expSeconds }));
  return `${header}.${payload}.signature`;
}

describe('Admin Portal health status helper', () => {
  it('returns OK when backend status is ok', () => {
    expect(
      formatHealthStatus(
        {
          status: 'ok',
          service: 'pariseva-api',
          version: '0.1.0',
          timestamp: '2026-12-10T15:30:00.000Z',
          database: 'connected',
        },
        null,
      ),
    ).toBe('OK');
  });

  it('returns DEGRADED when backend status is degraded', () => {
    expect(
      formatHealthStatus(
        {
          status: 'degraded',
          service: 'pariseva-api',
          version: '0.1.0',
          timestamp: '2026-12-10T15:30:00.000Z',
          database: 'disconnected',
        },
        null,
      ),
    ).toBe('DEGRADED');
  });

  it('returns ERROR when error message is present and CHECKING... when null', () => {
    expect(formatHealthStatus(null, 'Connection refused')).toBe('ERROR');
    expect(formatHealthStatus(null, null)).toBe('CHECKING...');
  });
});

describe('Admin Portal role-based navigation helper', () => {
  it('shows Overview, Admin Users, Audit Logs, and all upcoming modules for super_admin', () => {
    const items = getVisibleNavItems(['super_admin']);
    expect(items.map((item) => item.id)).toEqual([
      'overview',
      'admin-users',
      'audit-logs',
      'catalog',
      'verifier',
      'operations',
      'finance',
      'support',
    ]);
  });

  it('shows Overview, Audit Logs, and Operations placeholder for operations role', () => {
    const items = getVisibleNavItems(['operations']);
    expect(items.map((item) => item.id)).toEqual(['overview', 'audit-logs', 'operations']);
    expect(canAccessNavItem(['operations'], 'admin-users')).toBe(false);
    expect(canAccessNavItem(['operations'], 'audit-logs')).toBe(true);
  });

  it('shows Overview and role-specific placeholder with step label for specialized roles', () => {
    const cases = [
      { role: 'catalog', expectedId: 'catalog', expectedStep: 'Opens in Step 2' },
      { role: 'verifier', expectedId: 'verifier', expectedStep: 'Opens in Step 3' },
      { role: 'finance', expectedId: 'finance', expectedStep: 'Opens in Step 7' },
      { role: 'support', expectedId: 'support', expectedStep: 'Opens in Step 8' },
    ] as const;

    for (const testCase of cases) {
      const items = getVisibleNavItems([testCase.role]);
      expect(items.map((item) => item.id)).toEqual(['overview', testCase.expectedId]);
      expect(items[1]?.placeholderStep).toBe(testCase.expectedStep);
      expect(canAccessNavItem([testCase.role], 'admin-users')).toBe(false);
      expect(canAccessNavItem([testCase.role], 'audit-logs')).toBe(false);
    }
  });

  it('merges multiple assigned roles without duplicating navigation items', () => {
    const items = getVisibleNavItems(['catalog', 'finance']);
    expect(items.map((item) => item.id)).toEqual(['overview', 'catalog', 'finance']);
  });

  it('formats role labels cleanly', () => {
    expect(formatRoleLabel('super_admin')).toBe('Super Admin');
    expect(formatRoleLabel('verifier')).toBe('Verifier');
  });
});

describe('Admin Portal JWT expiry helper', () => {
  it('detects tokens expiring within buffer window', () => {
    const nowMs = 1_700_000_000_000;
    const soonToken = createJwtWithExp(Math.floor(nowMs / 1000) + 15);
    const freshToken = createJwtWithExp(Math.floor(nowMs / 1000) + 600);

    expect(parseJwtExpiryMs(soonToken)).toBe((Math.floor(nowMs / 1000) + 15) * 1000);
    expect(isTokenExpiringSoon(soonToken, 30, nowMs)).toBe(true);
    expect(isTokenExpiringSoon(freshToken, 30, nowMs)).toBe(false);
    expect(isTokenExpiringSoon('not-a-jwt', 30, nowMs)).toBe(false);
  });
});
