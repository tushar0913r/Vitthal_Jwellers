import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  VerifyEmailQuery,
} from './auth.schema.js';
import * as authService from './auth.service.js';

export const REFRESH_COOKIE_NAME = 'refreshToken';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function getBaseCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' || env.COOKIE_SECURE,
    sameSite: 'strict',
    path: '/api/auth',
  };
}

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...getBaseCookieOptions(),
    maxAge: SEVEN_DAYS_MS,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, getBaseCookieOptions());
}

function extractRefreshCookie(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const value = cookies?.[REFRESH_COOKIE_NAME];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as RegisterInput;
  const user = await authService.registerUser(input);
  sendSuccess(res, 201, 'Registration successful. Please verify your email address.', {
    user,
  });
});

export const verifyEmail = asyncHandler(async (req: Request, res: Response) => {
  const { token } = req.query as VerifyEmailQuery;
  const user = await authService.verifyEmailToken(token);
  sendSuccess(res, 200, 'Email verified successfully', { user });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as LoginInput;
  const result = await authService.loginUser(input);
  setRefreshCookie(res, result.refreshToken);
  sendSuccess(res, 200, 'Login successful', {
    accessToken: result.accessToken,
    user: result.user,
  });
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const rawRefreshToken = extractRefreshCookie(req);
  try {
    const result = await authService.rotateRefreshToken(rawRefreshToken);
    setRefreshCookie(res, result.refreshToken);
    sendSuccess(res, 200, 'Token refreshed', {
      accessToken: result.accessToken,
      user: result.user,
    });
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
  }
  const rawRefreshToken = extractRefreshCookie(req);
  await authService.logoutUser(req.user.id, rawRefreshToken);
  clearRefreshCookie(res);
  sendSuccess(res, 200, 'Logged out successfully', null);
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as ForgotPasswordInput;
  await authService.requestPasswordReset(input);
  sendSuccess(
    res,
    200,
    'If an account with that email exists, a password reset link has been sent.',
    null
  );
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as ResetPasswordInput;
  await authService.resetPasswordWithToken(input);
  clearRefreshCookie(res);
  sendSuccess(res, 200, 'Password reset successful', null);
});
