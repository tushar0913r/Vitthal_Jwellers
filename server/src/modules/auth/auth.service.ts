import bcrypt from 'bcrypt';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import {
  generateRandomToken,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../utils/crypto.js';
import { sendPasswordResetEmail, sendVerificationEmail } from '../../utils/mailer.js';
import { User } from '../users/user.model.js';
import { toPublicUser, type PublicUser } from '../users/user.service.js';
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from './auth.schema.js';

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_PASSWORD_TTL_MS = 15 * 60 * 1000;
const MAX_ACTIVE_REFRESH_TOKENS = 10;

export interface AuthTokensResult {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}

export async function registerUser(input: RegisterInput): Promise<PublicUser> {
  const existing = await User.findOne({ email: input.email }).select('_id').lean();
  if (existing) {
    throw new AppError(409, 'CONFLICT', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);
  const rawVerificationToken = generateRandomToken(32);
  const verificationTokenHash = hashToken(rawVerificationToken);
  const verificationTokenExp = new Date(Date.now() + VERIFICATION_TTL_MS);

  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash,
    role: 'customer',
    isVerified: false,
    isSuspended: false,
    verificationTokenHash,
    verificationTokenExp,
  });

  await sendVerificationEmail(user.email, user.name, rawVerificationToken);

  return toPublicUser(user);
}

export async function verifyEmailToken(rawToken: string): Promise<PublicUser> {
  const tokenHash = hashToken(rawToken);
  const user = await User.findOne({
    verificationTokenHash: tokenHash,
    verificationTokenExp: { $gt: new Date() },
  });

  if (!user) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Invalid or expired email verification token'
    );
  }

  user.isVerified = true;
  user.verificationTokenHash = undefined;
  user.verificationTokenExp = undefined;
  await user.save();

  return toPublicUser(user);
}

export async function loginUser(input: LoginInput): Promise<AuthTokensResult> {
  const user = await User.findOne({ email: input.email }).select('+passwordHash');
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid email or password');
  }

  const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid email or password');
  }

  if (user.isSuspended) {
    throw new AppError(403, 'FORBIDDEN', 'Your account has been suspended');
  }

  const userId = user._id.toString();
  const accessToken = signAccessToken(userId, user.role);
  const refreshToken = signRefreshToken(userId, user.role);
  const refreshHash = hashToken(refreshToken);

  await User.updateOne(
    { _id: user._id },
    {
      $push: {
        refreshTokenHashes: {
          $each: [refreshHash],
          $slice: -MAX_ACTIVE_REFRESH_TOKENS,
        },
      },
    }
  );

  return {
    accessToken,
    refreshToken,
    user: toPublicUser(user),
  };
}

export async function rotateRefreshToken(
  rawRefreshToken: string | undefined
): Promise<AuthTokensResult> {
  if (!rawRefreshToken) {
    throw new AppError(401, 'UNAUTHORIZED', 'Refresh token is missing');
  }

  let decoded: ReturnType<typeof verifyRefreshToken>;
  try {
    decoded = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired refresh token');
  }

  const user = await User.findById(decoded.sub).select('+refreshTokenHashes');
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Account no longer exists');
  }

  if (user.isSuspended) {
    await User.updateOne({ _id: user._id }, { $set: { refreshTokenHashes: [] } });
    throw new AppError(403, 'FORBIDDEN', 'Your account has been suspended');
  }

  const presentedHash = hashToken(rawRefreshToken);
  if (!user.refreshTokenHashes.includes(presentedHash)) {
    // Reuse of a previously rotated or revoked token: revoke all sessions
    await User.updateOne({ _id: user._id }, { $set: { refreshTokenHashes: [] } });
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Refresh token reuse detected; all sessions have been revoked'
    );
  }

  // Atomically consume the old hash so concurrent calls with the same token cannot both rotate
  const pullResult = await User.updateOne(
    { _id: user._id, refreshTokenHashes: presentedHash },
    { $pull: { refreshTokenHashes: presentedHash } }
  );

  if (pullResult.modifiedCount === 0) {
    await User.updateOne({ _id: user._id }, { $set: { refreshTokenHashes: [] } });
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Refresh token reuse detected; all sessions have been revoked'
    );
  }

  const userId = user._id.toString();
  const newAccessToken = signAccessToken(userId, user.role);
  const newRefreshToken = signRefreshToken(userId, user.role);
  const newRefreshHash = hashToken(newRefreshToken);

  await User.updateOne(
    { _id: user._id },
    {
      $push: {
        refreshTokenHashes: {
          $each: [newRefreshHash],
          $slice: -MAX_ACTIVE_REFRESH_TOKENS,
        },
      },
    }
  );

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    user: toPublicUser(user),
  };
}

export async function logoutUser(
  userId: string,
  rawRefreshToken: string | undefined
): Promise<void> {
  if (!rawRefreshToken) {
    return;
  }

  const refreshHash = hashToken(rawRefreshToken);
  await User.updateOne({ _id: userId }, { $pull: { refreshTokenHashes: refreshHash } });
}

export async function requestPasswordReset(input: ForgotPasswordInput): Promise<void> {
  const user = await User.findOne({ email: input.email });
  if (!user || user.isSuspended) {
    return;
  }

  const rawResetToken = generateRandomToken(32);
  const resetPasswordTokenHash = hashToken(rawResetToken);
  const resetPasswordTokenExp = new Date(Date.now() + RESET_PASSWORD_TTL_MS);

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        resetPasswordTokenHash,
        resetPasswordTokenExp,
      },
    }
  );

  await sendPasswordResetEmail(user.email, user.name, rawResetToken);
}

export async function resetPasswordWithToken(input: ResetPasswordInput): Promise<void> {
  const tokenHash = hashToken(input.token);
  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordTokenExp: { $gt: new Date() },
  });

  if (!user) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Invalid or expired password reset token'
    );
  }

  const passwordHash = await bcrypt.hash(input.newPassword, env.BCRYPT_ROUNDS);
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        passwordHash,
        refreshTokenHashes: [],
      },
      $unset: {
        resetPasswordTokenHash: 1,
        resetPasswordTokenExp: 1,
      },
    }
  );
}
