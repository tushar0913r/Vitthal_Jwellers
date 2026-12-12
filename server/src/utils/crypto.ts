import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { UserRole } from '../types/express.js';

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  role: UserRole;
  jti: string;
  type: 'refresh';
}

export function generateRandomToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('hex');
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function signAccessToken(sub: string, role: UserRole): string {
  const payload: AccessTokenPayload = { sub, role, type: 'access' };
  const options: SignOptions = {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, options);
}

export function signRefreshToken(sub: string, role: UserRole): string {
  const payload: RefreshTokenPayload = {
    sub,
    role,
    jti: crypto.randomUUID(),
    type: 'refresh',
  };
  const options: SignOptions = {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, options);
}

function isUserRole(value: unknown): value is UserRole {
  return value === 'customer' || value === 'admin';
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
  if (
    typeof decoded !== 'object' ||
    typeof decoded.sub !== 'string' ||
    !isUserRole((decoded as Record<string, unknown>).role) ||
    (decoded as Record<string, unknown>).type !== 'access'
  ) {
    throw new Error('Invalid access token payload');
  }
  return {
    sub: decoded.sub,
    role: (decoded as Record<string, unknown>).role as UserRole,
    type: 'access',
  };
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET);
  if (
    typeof decoded !== 'object' ||
    typeof decoded.sub !== 'string' ||
    typeof (decoded as Record<string, unknown>).jti !== 'string' ||
    !isUserRole((decoded as Record<string, unknown>).role) ||
    (decoded as Record<string, unknown>).type !== 'refresh'
  ) {
    throw new Error('Invalid refresh token payload');
  }
  return {
    sub: decoded.sub,
    role: (decoded as Record<string, unknown>).role as UserRole,
    jti: (decoded as Record<string, unknown>).jti as string,
    type: 'refresh',
  };
}
