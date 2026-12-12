import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { User } from '../modules/users/user.model.js';
import type { PublicAddress, PublicUser } from '../modules/users/user.service.js';
import { getCapturedTestEmails } from '../utils/mailer.js';

const app = createApp();

interface ApiBody<T = unknown> {
  success: boolean;
  message: string;
  data: T;
  error?: {
    code: string;
    message: string;
  };
}

function asBody<T>(raw: unknown): ApiBody<T> {
  return raw as ApiBody<T>;
}

function extractRefreshCookie(setCookieHeader: string[] | string | undefined): {
  rawHeader: string;
  cookiePair: string;
} {
  const headers = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const refreshHeader = headers.find((h) => h.startsWith('refreshToken='));
  if (!refreshHeader) {
    throw new Error('Expected refreshToken Set-Cookie header');
  }
  const cookiePair = refreshHeader.split(';')[0] ?? '';
  return { rawHeader: refreshHeader, cookiePair };
}

function extractTokenFromEmail(text: string): string {
  const match = /token=([^\s&]+)/.exec(text);
  if (!match?.[1]) {
    throw new Error(`Could not find token in email text: ${text}`);
  }
  return decodeURIComponent(match[1]);
}

describe('Phase 1: Foundation, Auth, Token Rotation & RBAC', () => {
  it('GET /api/health returns 200 when database is connected', async () => {
    const res = await request(app).get('/api/health');
    const body = asBody<{ database: string }>(res.body);
    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.database).toBe('connected');
  });

  it('registers a new user, rejects duplicates with 409, and verifies email token', async () => {
    const registerPayload = {
      name: 'Alice Shopper',
      email: 'alice@example.com',
      password: 'Password123',
    };

    const res = await request(app).post('/api/auth/register').send(registerPayload);
    const body = asBody<{ user: PublicUser & Record<string, unknown> }>(res.body);
    expect(res.status).toBe(201);
    expect(body.success).toBe(true);
    expect(body.data.user.email).toBe('alice@example.com');
    expect(body.data.user.role).toBe('customer');
    expect(body.data.user.isVerified).toBe(false);
    expect(body.data.user.passwordHash).toBeUndefined();
    expect(body.data.user.verificationTokenHash).toBeUndefined();

    // Duplicate email rejected with 409 Conflict
    const dupRes = await request(app).post('/api/auth/register').send(registerPayload);
    const dupBody = asBody<null>(dupRes.body);
    expect(dupRes.status).toBe(409);
    expect(dupBody.success).toBe(false);
    expect(dupBody.error?.code).toBe('CONFLICT');

    // Verification email captured and token works once
    const emails = getCapturedTestEmails();
    expect(emails).toHaveLength(1);
    const verifyToken = extractTokenFromEmail(emails[0]?.text ?? '');

    const verifyRes = await request(app)
      .get('/api/auth/verify-email')
      .query({ token: verifyToken });
    const verifyBody = asBody<{ user: PublicUser }>(verifyRes.body);
    expect(verifyRes.status).toBe(200);
    expect(verifyBody.data.user.isVerified).toBe(true);

    // Reusing single-use verification token fails with 400
    const reuseVerifyRes = await request(app)
      .get('/api/auth/verify-email')
      .query({ token: verifyToken });
    expect(reuseVerifyRes.status).toBe(400);
  });

  it('logs in with HttpOnly + SameSite=Strict refresh cookie and rotates tokens with reuse detection', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Bob Buyer',
      email: 'bob@example.com',
      password: 'Password123',
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'bob@example.com',
      password: 'Password123',
    });
    const loginBody = asBody<{ accessToken: string; user: PublicUser }>(loginRes.body);

    expect(loginRes.status).toBe(200);
    expect(typeof loginBody.data.accessToken).toBe('string');

    const firstCookie = extractRefreshCookie(loginRes.headers['set-cookie']);
    expect(firstCookie.rawHeader).toContain('HttpOnly');
    expect(firstCookie.rawHeader).toContain('SameSite=Strict');
    expect(firstCookie.rawHeader).toContain('Path=/api/auth');

    // Valid refresh rotates cookie and returns new accessToken
    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [firstCookie.cookiePair]);
    const refreshBody = asBody<{ accessToken: string }>(refreshRes.body);

    expect(refreshRes.status).toBe(200);
    expect(typeof refreshBody.data.accessToken).toBe('string');
    const secondCookie = extractRefreshCookie(refreshRes.headers['set-cookie']);
    expect(secondCookie.cookiePair).not.toBe(firstCookie.cookiePair);

    // Reusing the already-rotated first refresh token triggers reuse detection (401) and revokes ALL sessions
    const reuseRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [firstCookie.cookiePair]);
    const reuseBody = asBody<null>(reuseRes.body);

    expect(reuseRes.status).toBe(401);
    expect(reuseBody.error?.code).toBe('UNAUTHORIZED');

    // Even the previously valid second refresh token is now revoked
    const afterRevokeRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [secondCookie.cookiePair]);

    expect(afterRevokeRes.status).toBe(401);
  });

  it('logs out and invalidates the current refresh token', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Carol Customer',
      email: 'carol@example.com',
      password: 'Password123',
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'carol@example.com',
      password: 'Password123',
    });
    const loginBody = asBody<{ accessToken: string }>(loginRes.body);

    const accessToken = loginBody.data.accessToken;
    const cookie = extractRefreshCookie(loginRes.headers['set-cookie']);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Cookie', [cookie.cookiePair]);

    expect(logoutRes.status).toBe(200);

    const refreshAfterLogout = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [cookie.cookiePair]);

    expect(refreshAfterLogout.status).toBe(401);
  });

  it('handles forgot-password without user enumeration and revokes sessions on reset', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Dave User',
      email: 'dave@example.com',
      password: 'Password123',
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'dave@example.com',
      password: 'Password123',
    });
    const sessionCookie = extractRefreshCookie(loginRes.headers['set-cookie']);

    // Non-existent email returns generic 200
    const unknownRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@example.com' });
    const unknownBody = asBody<null>(unknownRes.body);
    expect(unknownRes.status).toBe(200);

    // Existing email returns same 200 and sends reset email
    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'dave@example.com' });
    const forgotBody = asBody<null>(forgotRes.body);
    expect(forgotRes.status).toBe(200);
    expect(forgotBody.message).toBe(unknownBody.message);

    const emails = getCapturedTestEmails();
    const resetEmail = emails[emails.length - 1];
    const resetToken = extractTokenFromEmail(resetEmail?.text ?? '');

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      newPassword: 'NewPassword456',
    });
    expect(resetRes.status).toBe(200);

    // Previous refresh session was cleared on password reset
    const oldSessionRefresh = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [sessionCookie.cookiePair]);
    expect(oldSessionRefresh.status).toBe(401);

    // Old password rejected, new password accepted
    const oldLogin = await request(app).post('/api/auth/login').send({
      email: 'dave@example.com',
      password: 'Password123',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({
      email: 'dave@example.com',
      password: 'NewPassword456',
    });
    expect(newLogin.status).toBe(200);
  });

  it('enforces RBAC (403 on admin routes for customers) and admin suspension', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Customer One',
      email: 'customer@example.com',
      password: 'Password123',
    });

    await request(app).post('/api/auth/register').send({
      name: 'Admin User',
      email: 'admin@example.com',
      password: 'Password123',
    });
    await User.updateOne({ email: 'admin@example.com' }, { $set: { role: 'admin' } });

    const customerLogin = await request(app).post('/api/auth/login').send({
      email: 'customer@example.com',
      password: 'Password123',
    });
    const customerLoginBody = asBody<{ accessToken: string; user: PublicUser }>(
      customerLogin.body
    );
    const customerToken = customerLoginBody.data.accessToken;
    const customerId = customerLoginBody.data.user.id;

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'Password123',
    });
    const adminLoginBody = asBody<{ accessToken: string }>(adminLogin.body);
    const adminToken = adminLoginBody.data.accessToken;

    // Unauthenticated -> 401
    const unauthRes = await request(app).get('/api/admin/users');
    expect(unauthRes.status).toBe(401);

    // Customer -> 403 Forbidden
    const forbiddenRes = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${customerToken}`);
    const forbiddenBody = asBody<null>(forbiddenRes.body);
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenBody.error?.code).toBe('FORBIDDEN');

    // Admin -> 200 OK
    const adminListRes = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    const adminListBody = asBody<{ users: PublicUser[] }>(adminListRes.body);
    expect(adminListRes.status).toBe(200);
    expect(adminListBody.data.users.length).toBeGreaterThanOrEqual(2);

    // Admin suspends customer -> customer is blocked on login and protected routes
    const suspendRes = await request(app)
      .patch(`/api/admin/users/${customerId}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isSuspended: true });
    const suspendBody = asBody<{ user: PublicUser }>(suspendRes.body);
    expect(suspendRes.status).toBe(200);
    expect(suspendBody.data.user.isSuspended).toBe(true);

    const blockedMeRes = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(blockedMeRes.status).toBe(403);

    const blockedLoginRes = await request(app).post('/api/auth/login').send({
      email: 'customer@example.com',
      password: 'Password123',
    });
    expect(blockedLoginRes.status).toBe(403);
  });

  it('manages user addresses with atomic default flag and blocks NoSQL operator injection', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Eve Address',
      email: 'eve@example.com',
      password: 'Password123',
    });
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'eve@example.com',
      password: 'Password123',
    });
    const loginBody = asBody<{ accessToken: string }>(loginRes.body);
    const token = loginBody.data.accessToken;

    const firstAddrRes = await request(app)
      .post('/api/users/me/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Eve Address',
        phone: '+919999999999',
        line1: '101 Market Street',
        city: 'Bengaluru',
        state: 'KA',
        postalCode: '560001',
        country: 'India',
      });
    const firstAddrBody = asBody<{ addresses: PublicAddress[] }>(firstAddrRes.body);
    expect(firstAddrRes.status).toBe(201);
    expect(firstAddrBody.data.addresses[0]?.isDefault).toBe(true);

    const secondAddrRes = await request(app)
      .post('/api/users/me/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Eve Work',
        phone: '+918888888888',
        line1: '202 Tech Park',
        city: 'Bengaluru',
        state: 'KA',
        postalCode: '560103',
        country: 'India',
        isDefault: true,
      });
    const secondAddrBody = asBody<{ addresses: PublicAddress[] }>(secondAddrRes.body);
    expect(secondAddrRes.status).toBe(201);
    expect(secondAddrBody.data.addresses).toHaveLength(2);
    expect(secondAddrBody.data.addresses[0]?.isDefault).toBe(false);
    expect(secondAddrBody.data.addresses[1]?.isDefault).toBe(true);

    // NoSQL operator injection payload is stripped and rejected by Zod
    const nosqlRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: { $ne: '' },
        password: 'Password123',
      });
    const nosqlBody = asBody<null>(nosqlRes.body);
    expect(nosqlRes.status).toBe(400);
    expect(nosqlBody.error?.code).toBe('VALIDATION_ERROR');
  });
});
