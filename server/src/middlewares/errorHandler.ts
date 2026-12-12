import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import type { ApiError, ErrorDetail } from '../utils/ApiResponse.js';
import { AppError } from '../utils/AppError.js';

interface MongoDuplicateKeyError {
  code: number;
  keyValue?: Record<string, unknown>;
}

function isMongoDuplicateKeyError(err: unknown): err is MongoDuplicateKeyError {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(
    new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`)
  );
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    const payload: ApiError = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    };
    res.status(err.statusCode).json(payload);
    return;
  }

  if (err instanceof ZodError) {
    const details: ErrorDetail[] = err.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join('.') : 'body',
      issue: issue.message,
    }));
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details,
      },
    } satisfies ApiError);
    return;
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the 5MB size limit'
        : err.message;
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message,
        details: [{ field: err.field ?? 'images', issue: message }],
      },
    } satisfies ApiError);
    return;
  }

  if (isMongoDuplicateKeyError(err)) {
    const fields = Object.keys(err.keyValue ?? {});
    const details: ErrorDetail[] = fields.map((field) => ({
      field,
      issue: 'Value already exists',
    }));
    res.status(409).json({
      success: false,
      error: {
        code: 'CONFLICT',
        message: 'Resource already exists',
        ...(details.length > 0 ? { details } : {}),
      },
    } satisfies ApiError);
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details: ErrorDetail[] = Object.entries(err.errors).map(
      ([field, validationErr]) => ({
        field,
        issue: validationErr.message,
      })
    );
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Database validation failed',
        details,
      },
    } satisfies ApiError);
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: `Invalid identifier for field ${err.path}`,
        details: [{ field: err.path, issue: 'Malformed identifier' }],
      },
    } satisfies ApiError);
    return;
  }

  if (env.NODE_ENV !== 'test') {
    console.error('[unhandled_error]', err);
  }

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred',
    },
  } satisfies ApiError);
}
