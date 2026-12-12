import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

function createTestConfig() {
  return loadConfig({
    NODE_ENV: 'test',
    API_PORT: '4000',
    LOG_LEVEL: 'silent',
    CORS_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: 'postgresql://pariseva:pariseva@localhost:5432/pariseva',
    SMTP_HOST: 'localhost',
    SMTP_PORT: '1025',
  });
}

describe('Pariseva API Step 0', () => {
  it('GET /v1/health returns 200 when database is connected', async () => {
    const app = createApp({
      config: createTestConfig(),
      checkDatabase: async () => true,
    });

    const response = await request(app).get('/v1/health');

    expect(response.status).toBe(200);
    expect(response.headers['x-request-id']).toBeTruthy();
    expect(response.body).toMatchObject({
      status: 'ok',
      service: 'pariseva-api',
      version: '0.1.0',
      database: 'connected',
    });
    expect(typeof response.body.timestamp).toBe('string');
  });

  it('GET /v1/health returns 503 when database is disconnected', async () => {
    const app = createApp({
      config: createTestConfig(),
      checkDatabase: async () => false,
    });

    const response = await request(app).get('/v1/health');

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      status: 'degraded',
      database: 'disconnected',
    });
  });

  it('returns standard JSON error format on unknown routes', async () => {
    const app = createApp({
      config: createTestConfig(),
      checkDatabase: async () => true,
    });

    const response = await request(app).get('/v1/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: 'NOT_FOUND',
      message: 'Route GET /v1/does-not-exist not found',
    });
  });
});
