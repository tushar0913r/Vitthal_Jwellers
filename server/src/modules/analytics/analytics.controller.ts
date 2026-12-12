import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import type { AnalyticsQuery } from './analytics.schema.js';
import * as analyticsService from './analytics.service.js';

export const getAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const { range } = req.query as unknown as AnalyticsQuery;
  const analytics = await analyticsService.getAdminAnalytics(range);
  sendSuccess(res, 200, 'Analytics fetched', analytics);
});
