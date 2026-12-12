import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { UserRole } from '../types/express.js';
import { AppError } from '../utils/AppError.js';

export function authorize(...allowedRoles: UserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          'You do not have permission to access this resource'
        )
      );
      return;
    }

    next();
  };
}
