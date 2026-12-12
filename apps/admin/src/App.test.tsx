import { formatHealthStatus } from '@pariseva/shared';
import { describe, expect, it } from 'vitest';

describe('Admin Portal health status', () => {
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

  it('returns ERROR when error message is present', () => {
    expect(formatHealthStatus(null, 'Connection refused')).toBe('ERROR');
  });
});
