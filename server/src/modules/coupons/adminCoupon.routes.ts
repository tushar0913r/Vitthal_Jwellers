import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import * as couponController from './coupon.controller.js';
import { createCouponSchema, updateCouponSchema } from './coupon.schema.js';

export const adminCouponRouter = Router();

adminCouponRouter.use(authenticate, authorize('admin'));

adminCouponRouter.get('/', couponController.listAdminCoupons);
adminCouponRouter.post(
  '/',
  validate(createCouponSchema),
  couponController.createAdminCoupon
);
adminCouponRouter.patch(
  '/:id',
  validate(updateCouponSchema),
  couponController.updateAdminCoupon
);
