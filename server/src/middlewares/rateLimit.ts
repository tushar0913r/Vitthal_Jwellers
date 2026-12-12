import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import { env } from '../config/env.js';
import type { ApiError } from '../utils/ApiResponse.js';

function createRateLimitHandler(message: string) {
  return (
    _req: unknown,
    res: { status: (code: number) => { json: (body: ApiError) => void } }
  ): void => {
    res.status(429).json({
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message,
      },
    });
  };
}

export function createRateLimiter(
  limit: number,
  message: string,
  windowMs = 15 * 60 * 1000
): RateLimitRequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createRateLimitHandler(message),
  });
}

export const authRateLimiter = createRateLimiter(
  env.NODE_ENV === 'test' ? 1000 : env.AUTH_RATE_LIMIT_MAX,
  'Too many authentication requests, please try again later'
);

export const checkoutRateLimiter = createRateLimiter(
  env.NODE_ENV === 'test' ? 1000 : 20,
  'Too many checkout attempts, please try again later'
);
