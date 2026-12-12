import { describe, expect, it } from 'vitest';
import {
  ApiClientError,
  createApiClient,
  formatHealthStatus,
  HealthResponseSchema,
} from './index.js';

describe('@pariseva/shared', () => {
  it('parses a valid health response', async () => {
    const payload = {
      status: 'ok',
      service: 'pariseva-api',
      version: '0.1.0',
      timestamp: '2026-12-10T15:30:00.000Z',
      database: 'connected',
    };

    const client = createApiClient('http://localhost:4000/', {
      fetchImpl: async () =>
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    });

    const result = await client.getHealth();
    expect(HealthResponseSchema.parse(result)).toEqual(payload);
  });

  it('throws ApiClientError on structured error responses', async () => {
    const client = createApiClient('http://localhost:4000', {
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            code: 'INTERNAL_ERROR',
            message: 'Something went wrong',
            details: { traceId: 'abc' },
          }),
          {
            status: 500,
            headers: { 'content-type': 'application/json' },
          },
        ),
    });

    await expect(client.getHealth()).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong',
      details: { traceId: 'abc' },
    });
    await expect(client.getHealth()).rejects.toBeInstanceOf(ApiClientError);
  });

  it('formats health status consistently', () => {
    expect(formatHealthStatus(null, null)).toBe('CHECKING...');
    expect(formatHealthStatus(null, 'Network error')).toBe('ERROR');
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
});
