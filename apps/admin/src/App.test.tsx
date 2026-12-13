import { formatHealthStatus } from '@pariseva/shared';
import { describe, expect, it } from 'vitest';
import { isTokenExpiringSoon, parseJwtExpiryMs } from './auth';
import { canAccessNavItem, formatRoleLabel, getVisibleNavItems } from './navigation';
import { ADMIN_NAV_ITEMS, ADMIN_NAV_SECTIONS } from './navigation';
import {
  classifyServiceabilityQuery,
  formatPincodeValidationError,
  formatVerifiedCityLabel,
  parsePincodeList,
} from './pages/AreasCatalogPage';
import { getActivationReadiness, resolveSignedDocUrl } from './pages/ProvidersKycPage';
import { buildCsv, CsvColumn, escapeCsvCell } from './utils/csv';
import { formatPaise } from './utils/format';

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
  it('exposes all modules for super_admin', () => {
    const items = getVisibleNavItems(['super_admin']);
    expect(items.map((item) => item.id)).toEqual([
      'overview',
      'dashboard',
      'areas',
      'catalog',
      'providers',
      'bookings',
      'dispatch',
      'sos',
      'finance',
      'tickets',
      'ratings',
      'admin-users',
      'audit-logs',
      'settings',
    ]);
  });

  it('exposes operations modules for operations role', () => {
    const items = getVisibleNavItems(['operations']);
    expect(items.map((item) => item.id)).toEqual([
      'overview',
      'dashboard',
      'bookings',
      'dispatch',
      'sos',
      'audit-logs',
    ]);
    expect(canAccessNavItem(['operations'], 'admin-users')).toBe(false);
    expect(canAccessNavItem(['operations'], 'settings')).toBe(false);
    expect(canAccessNavItem(['operations'], 'bookings')).toBe(true);
    expect(canAccessNavItem(['operations'], 'dispatch')).toBe(true);
    expect(canAccessNavItem(['operations'], 'sos')).toBe(true);
    expect(canAccessNavItem(['operations'], 'audit-logs')).toBe(true);
  });

  it('exposes role-specific modules for catalog, verifier, finance, and support', () => {
    const cases = [
      {
        role: 'catalog',
        expectedIds: ['overview', 'areas', 'catalog'],
        forbiddenId: 'providers',
      },
      {
        role: 'verifier',
        expectedIds: ['overview', 'providers'],
        forbiddenId: 'catalog',
      },
      {
        role: 'finance',
        expectedIds: ['overview', 'dashboard', 'finance'],
        forbiddenId: 'catalog',
      },
      {
        role: 'support',
        expectedIds: ['overview', 'tickets', 'ratings'],
        forbiddenId: 'finance',
      },
    ] as const;

    for (const testCase of cases) {
      const items = getVisibleNavItems([testCase.role]);
      expect(items.map((item) => item.id)).toEqual([...testCase.expectedIds]);
      expect(canAccessNavItem([testCase.role], 'admin-users')).toBe(false);
      expect(canAccessNavItem([testCase.role], 'settings')).toBe(false);
      expect(canAccessNavItem([testCase.role], testCase.forbiddenId)).toBe(false);
    }
  });

  it('shows only overview when admin has no sub-roles', () => {
    expect(getVisibleNavItems([]).map((item) => item.id)).toEqual(['overview']);
  });

  it('merges multiple assigned roles without duplicating navigation items', () => {
    const items = getVisibleNavItems(['catalog', 'finance']);
    expect(items.map((item) => item.id)).toEqual([
      'overview',
      'dashboard',
      'areas',
      'catalog',
      'finance',
    ]);
  });

  it('formats role labels cleanly', () => {
    expect(formatRoleLabel('super_admin')).toBe('Super Admin');
    expect(formatRoleLabel('verifier')).toBe('Verifier');
    expect(formatRoleLabel('catalog')).toBe('Catalog');
    expect(formatRoleLabel('support')).toBe('Support');
  });
});

describe('Admin Portal CSV export helper', () => {
  it('escapes commas, quotes, newlines, and nullish values', () => {
    expect(escapeCsvCell('simple')).toBe('simple');
    expect(escapeCsvCell(42)).toBe('42');
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
    expect(escapeCsvCell('Kolkata, West Bengal')).toBe('"Kolkata, West Bengal"');
    expect(escapeCsvCell('He said "OK"')).toBe('"He said ""OK"""');
    expect(escapeCsvCell('Line1\nLine2')).toBe('"Line1\nLine2"');
  });

  it('builds RFC-4180 CSV content from typed columns and rows', () => {
    interface SampleRow {
      area: string;
      bookings: number;
      notes: string | null;
    }

    const columns: readonly CsvColumn<SampleRow>[] = [
      { header: 'Area', accessor: (row) => row.area },
      { header: 'Bookings', accessor: (row) => row.bookings },
      { header: 'Notes', accessor: (row) => row.notes },
    ];

    const csv = buildCsv(columns, [
      { area: 'Kolkata, South', bookings: 12, notes: 'Peak "weekend"' },
      { area: 'Howrah', bookings: 5, notes: null },
    ]);

    expect(csv).toBe(
      ['Area,Bookings,Notes', '"Kolkata, South",12,"Peak ""weekend"""', 'Howrah,5,'].join('\r\n'),
    );
  });

  it('formats paise amounts as INR currency', () => {
    expect(formatPaise(15050)).toBe('₹150.50');
    expect(formatPaise(0)).toBe('₹0.00');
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

describe('Admin Portal navigation sections and KYC helpers', () => {
  it('groups navigation items under Core, Marketplace, and Administration', () => {
    expect(ADMIN_NAV_SECTIONS.map((s) => s.label)).toEqual([
      'Core',
      'Marketplace',
      'Administration',
    ]);
    const sectionIds = new Set(ADMIN_NAV_SECTIONS.map((s) => s.id));
    for (const item of ADMIN_NAV_ITEMS) {
      expect(sectionIds.has(item.section)).toBe(true);
    }
  });

  it('resolves relative signed document URLs against the API server base URL', () => {
    expect(resolveSignedDocUrl('/v1/files/abc/download?token=123', 'http://localhost:4000')).toBe(
      'http://localhost:4000/v1/files/abc/download?token=123',
    );
    expect(resolveSignedDocUrl('/v1/files/abc/download', 'http://localhost:4000///')).toBe(
      'http://localhost:4000/v1/files/abc/download',
    );
    expect(
      resolveSignedDocUrl('https://cdn.pariseva.in/docs/file.pdf', 'http://localhost:4000'),
    ).toBe('https://cdn.pariseva.in/docs/file.pdf');
  });

  it('computes provider activation readiness from uploaded KYC documents', () => {
    const baseDetail = {
      providerId: '11111111-1111-4111-8111-111111111111',
      fullName: 'Ramesh Das',
      onboardingStatus: 'under_review' as const,
      isOnline: false,
      bankAccount: null,
      areaIds: [],
      categoryIds: [],
    };

    expect(getActivationReadiness({ ...baseDetail, documents: [] })).toEqual({
      ready: false,
      label: 'Approve all uploaded documents before activating',
    });

    const approvedDoc = {
      id: '22222222-2222-4222-8222-222222222222',
      providerId: baseDetail.providerId,
      docType: 'aadhaar' as const,
      fileId: '33333333-3333-4333-8333-333333333333',
      maskedNumber: 'XXXX-1234',
      status: 'approved' as const,
      rejectionReason: null,
      reviewedAt: '2026-12-13T08:00:00.000Z',
      createdAt: '2026-12-13T07:00:00.000Z',
    };

    expect(
      getActivationReadiness({
        ...baseDetail,
        documents: [
          approvedDoc,
          { ...approvedDoc, id: '44444444-4444-4444-8444-444444444444', status: 'pending' },
        ],
      }),
    ).toEqual({
      ready: false,
      label: 'Approve all uploaded documents before activating',
    });

    expect(
      getActivationReadiness({
        ...baseDetail,
        documents: [approvedDoc],
      }),
    ).toEqual({
      ready: true,
      label: 'All documents approved — ready to activate',
    });
  });
});

describe('Admin Portal Service Area & Pincode helpers', () => {
  it('formats verified city badge labels with and without state', () => {
    expect(
      formatVerifiedCityLabel({
        valid: true,
        normalizedName: 'Bengaluru',
        displayName: 'Bengaluru, Karnataka, India',
        state: 'Karnataka',
        lat: 12.9716,
        lng: 77.5946,
      }),
    ).toBe('✓ Verified: Bengaluru, Karnataka');

    expect(
      formatVerifiedCityLabel({
        valid: true,
        normalizedName: 'Delhi',
        displayName: 'Delhi, India',
        state: null,
        lat: 28.6139,
        lng: 77.209,
      }),
    ).toBe('✓ Verified: Delhi');
  });

  it('parses and deduplicates optional pincode lists', () => {
    expect(parsePincodeList('')).toEqual([]);
    expect(parsePincodeList(' 700001, 700019 , 700001\n700020 ')).toEqual([
      '700001',
      '700019',
      '700020',
    ]);
  });

  it('classifies serviceability lookup queries as pincode, city, empty, or invalid', () => {
    expect(classifyServiceabilityQuery('  ')).toEqual({
      kind: 'empty',
      value: '',
      error: 'Enter a 6-digit pincode or city name to check serviceability.',
    });
    expect(classifyServiceabilityQuery(' 700001 ')).toEqual({
      kind: 'pincode',
      value: '700001',
    });
    expect(classifyServiceabilityQuery('7000')).toEqual({
      kind: 'invalid',
      value: '7000',
      error: 'Pincode must be a 6-digit number.',
    });
    expect(classifyServiceabilityQuery('A')).toEqual({
      kind: 'invalid',
      value: 'A',
      error: 'Enter at least 2 characters for a city name or a 6-digit pincode.',
    });
    expect(classifyServiceabilityQuery(' Bengaluru ')).toEqual({
      kind: 'city',
      value: 'Bengaluru',
    });
  });

  it('formats pincode geo validation errors for invalid or mismatched-city pincodes', () => {
    expect(
      formatPincodeValidationError(
        {
          valid: false,
          pincode: '999999',
          cities: [],
          displayName: null,
          matchesCity: null,
        },
        'Kolkata',
      ),
    ).toBe('Pincode 999999 was not found or is invalid.');

    expect(
      formatPincodeValidationError(
        {
          valid: true,
          pincode: '560001',
          cities: ['Bengaluru'],
          displayName: 'Bengaluru, Karnataka, India',
          matchesCity: false,
        },
        'Kolkata',
      ),
    ).toBe('Pincode 560001 belongs to Bengaluru, not Kolkata.');

    expect(
      formatPincodeValidationError(
        {
          valid: true,
          pincode: '700001',
          cities: ['Kolkata'],
          displayName: 'Kolkata, West Bengal, India',
          matchesCity: true,
        },
        'Kolkata',
      ),
    ).toBeNull();
  });
});
