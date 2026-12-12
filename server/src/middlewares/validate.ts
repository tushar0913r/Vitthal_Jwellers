import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { type ZodType } from 'zod';
import type { ErrorDetail } from '../utils/ApiResponse.js';
import { AppError } from '../utils/AppError.js';

export interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const details: ErrorDetail[] = [];

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            field: issue.path.length > 0 ? `params.${issue.path.join('.')}` : 'params',
            issue: issue.message,
          });
        }
      } else {
        req.params = result.data as Request['params'];
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            field: issue.path.length > 0 ? `query.${issue.path.join('.')}` : 'query',
            issue: issue.message,
          });
        }
      } else {
        req.query = result.data as Request['query'];
      }
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            field: issue.path.length > 0 ? issue.path.join('.') : 'body',
            issue: issue.message,
          });
        }
      } else {
        req.body = result.data as unknown;
      }
    }

    if (details.length > 0) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Validation failed', details));
      return;
    }

    next();
  };
}
