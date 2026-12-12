import type { NextFunction, Request, Response } from 'express';
import { User } from '../modules/users/user.model.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyAccessToken } from '../utils/crypto.js';

export const authenticate = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }

    let decoded: ReturnType<typeof verifyAccessToken>;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired access token');
    }

    const user = await User.findById(decoded.sub).select('role isSuspended').lean();
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Account no longer exists');
    }

    if (user.isSuspended) {
      throw new AppError(403, 'FORBIDDEN', 'Your account has been suspended');
    }

    req.user = {
      id: user._id.toString(),
      role: user.role,
    };

    next();
  }
);
