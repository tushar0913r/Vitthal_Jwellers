import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import type {
  CreateCouponInput,
  UpdateCouponInput,
  ValidateCouponInput,
} from './coupon.schema.js';
import * as couponService from './coupon.service.js';

function requireUserId(req: Request): string {
  if (!req.user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
  }
  return req.user.id;
}

export const validateCoupon = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { couponCode } = req.body as ValidateCouponInput;
  const result = await couponService.validateCouponDryRun(userId, couponCode);
  sendSuccess(res, 200, 'Coupon is valid', result);
});

export const listAdminCoupons = asyncHandler(async (_req: Request, res: Response) => {
  const coupons = await couponService.listCouponsAdmin();
  sendSuccess(res, 200, 'Coupons fetched', { coupons });
});

export const createAdminCoupon = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as CreateCouponInput;
  const coupon = await couponService.createCouponAdmin(input);
  sendSuccess(res, 201, 'Coupon created', { coupon });
});

export const updateAdminCoupon = asyncHandler(async (req: Request, res: Response) => {
  const couponId = req.params.id ?? '';
  const input = req.body as UpdateCouponInput;
  const coupon = await couponService.updateCouponAdmin(couponId, input);
  sendSuccess(res, 200, 'Coupon updated', { coupon });
});
