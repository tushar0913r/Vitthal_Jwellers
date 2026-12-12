import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as webhookService from './webhook.service.js';

export const handleWebhook = asyncHandler(async (req: Request, res: Response) => {
  const gateway = req.params.gateway ?? '';
  if (!Buffer.isBuffer(req.body)) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Webhook payload must be a raw JSON Buffer'
    );
  }

  const result = await webhookService.processGatewayWebhook(
    gateway,
    req.body,
    req.headers
  );

  sendSuccess(
    res,
    200,
    result.duplicate ? 'Webhook event already processed' : 'Webhook processed',
    result
  );
});
