import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { validate } from '../../middlewares/validate.js';
import * as couponController from './coupon.controller.js';
import { validateCouponSchema } from './coupon.schema.js';

export const couponRouter = Router();

couponRouter.post(
  '/validate',
  authenticate,
  validate(validateCouponSchema),
  couponController.validateCoupon
);
