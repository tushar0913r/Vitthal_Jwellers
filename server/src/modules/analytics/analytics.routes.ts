import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import * as analyticsController from './analytics.controller.js';
import { analyticsQuerySchema } from './analytics.schema.js';

export const adminAnalyticsRouter = Router();

adminAnalyticsRouter.use(authenticate, authorize('admin'));

adminAnalyticsRouter.get(
  '/',
  validate(analyticsQuerySchema),
  analyticsController.getAnalytics
);
