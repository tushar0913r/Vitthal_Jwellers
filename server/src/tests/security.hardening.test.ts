import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import * as dbConfig from '../config/db.js';
import { parseEnv } from '../config/env.js';
import { createRateLimiter } from '../middlewares/rateLimit.js';

const app = createApp();

describe('Phase 6: Security Hardening, Env Validation, Rate Limiting & Health', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sets Helmet security headers and enforces CORS origin allowlist', async () => {
    const allowedRes = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');

    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers['x-content-type-options']).toBe('nosniff');
    expect(allowedRes.headers['x-frame-options']).toBeDefined();
    expect(allowedRes.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173'
    );
    expect(allowedRes.headers['access-control-allow-credentials']).toBe('true');

    const disallowedRes = await request(app)
      .get('/api/health')
      .set('Origin', 'https://untrusted.example.com');

    expect(disallowedRes.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns 503 on GET /api/health when MongoDB is disconnected', async () => {
    vi.spyOn(dbConfig, 'getDbConnectionState').mockReturnValueOnce({
      readyState: 0,
      status: 'disconnected',
    });

    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect((res.body as { success: boolean }).success).toBe(false);
  });

  it('validates boot environment variables strictly via Zod', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        MONGODB_URI: '',
        JWT_ACCESS_SECRET: 'short',
        JWT_REFRESH_SECRET: 'short',
      })
    ).toThrow(/Invalid environment configuration/);

    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb+srv://cluster.example.com/db',
        JWT_ACCESS_SECRET: 'same-secret-at-least-32-characters-long',
        JWT_REFRESH_SECRET: 'same-secret-at-least-32-characters-long',
      })
    ).toThrow(/must be distinct/);
  });

  it('enforces 429 RATE_LIMITED envelope when rate limit threshold is exceeded', async () => {
    const limitedApp = express();
    limitedApp.use(
      '/ping',
      createRateLimiter(2, 'Rate limit exceeded in test'),
      (_req, res) => {
        res.status(200).json({ ok: true });
      }
    );

    expect((await request(limitedApp).get('/ping')).status).toBe(200);
    expect((await request(limitedApp).get('/ping')).status).toBe(200);

    const blocked = await request(limitedApp).get('/ping');
    expect(blocked.status).toBe(429);
    expect(
      (blocked.body as { success: boolean; error: { code: string } }).error.code
    ).toBe('RATE_LIMITED');
  });
});
