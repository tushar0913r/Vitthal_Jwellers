import { Types, type ClientSession } from 'mongoose';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import * as cartService from '../cart/cart.service.js';
import { Coupon, type CouponDocument, type ICoupon } from './coupon.model.js';
import type { CreateCouponInput, UpdateCouponInput } from './coupon.schema.js';

export interface ComputedPricing {
  subtotal: number;
  couponCode?: string;
  discount: number;
  tax: number;
  shippingFee: number;
  grandTotal: number;
}

export function computeAuthoritativePricing(
  subtotal: number,
  coupon?: Pick<ICoupon, 'code' | 'discountType' | 'discountValue' | 'maxDiscountCap'>
): ComputedPricing {
  if (!Number.isInteger(subtotal) || subtotal < 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Subtotal must be a non-negative integer'
    );
  }

  let discount = 0;
  if (coupon) {
    if (coupon.discountType === 'FLAT') {
      discount = Math.min(coupon.discountValue, subtotal);
    } else {
      const rawPercentDiscount = Math.floor((subtotal * coupon.discountValue) / 100);
      const capped =
        coupon.maxDiscountCap !== undefined
          ? Math.min(rawPercentDiscount, coupon.maxDiscountCap)
          : rawPercentDiscount;
      discount = Math.min(capped, subtotal);
    }
  }

  const taxable = Math.max(0, subtotal - discount);
  const tax = Math.round((taxable * env.TAX_RATE_BPS) / 10000);
  const shippingFee =
    taxable === 0 || taxable >= env.FREE_SHIPPING_THRESHOLD ? 0 : env.FLAT_SHIPPING_FEE;
  const grandTotal = taxable + tax + shippingFee;

  return {
    subtotal,
    ...(coupon ? { couponCode: coupon.code } : {}),
    discount,
    tax,
    shippingFee,
    grandTotal,
  };
}

export async function findAndValidateCoupon(
  userId: string,
  couponCode: string,
  subtotal: number,
  session?: ClientSession
): Promise<CouponDocument> {
  const normalizedCode = couponCode.trim().toUpperCase();
  const query = Coupon.findOne({ code: normalizedCode });
  if (session) {
    query.session(session);
  }
  const coupon = await query;

  if (!coupon || !coupon.isActive) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Coupon code is invalid or inactive');
  }

  if (coupon.expiresAt.getTime() <= Date.now()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Coupon code has expired');
  }

  if (subtotal < coupon.minCartSubtotal) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `Minimum cart subtotal of ${String(coupon.minCartSubtotal)} is required for this coupon`
    );
  }

  if (coupon.currentGlobalUses >= coupon.maxGlobalUses) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Coupon usage limit has been reached');
  }

  const userUsage = coupon.usedBy.find((entry) => entry.userId.toString() === userId);
  if (userUsage && userUsage.count >= coupon.maxUsesPerUser) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'You have already reached the maximum uses for this coupon'
    );
  }

  return coupon;
}

export async function consumeCouponUsageAtomic(
  couponId: Types.ObjectId,
  maxGlobalUses: number,
  maxUsesPerUser: number,
  userId: string,
  session: ClientSession
): Promise<void> {
  const userObjectId = new Types.ObjectId(userId);
  const now = new Date();

  const updatedExisting = await Coupon.findOneAndUpdate(
    {
      _id: couponId,
      isActive: true,
      expiresAt: { $gt: now },
      currentGlobalUses: { $lt: maxGlobalUses },
      usedBy: {
        $elemMatch: {
          userId: userObjectId,
          count: { $lt: maxUsesPerUser },
        },
      },
    },
    {
      $inc: {
        currentGlobalUses: 1,
        'usedBy.$.count': 1,
      },
    },
    { session, new: true }
  );

  if (updatedExisting) {
    return;
  }

  const insertedNewUsage = await Coupon.findOneAndUpdate(
    {
      _id: couponId,
      isActive: true,
      expiresAt: { $gt: now },
      currentGlobalUses: { $lt: maxGlobalUses },
      'usedBy.userId': { $ne: userObjectId },
    },
    {
      $inc: { currentGlobalUses: 1 },
      $push: { usedBy: { userId: userObjectId, count: 1 } },
    },
    { session, new: true }
  );

  if (!insertedNewUsage) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Coupon usage limit has been reached');
  }
}

export async function releaseCouponUsageAtomic(
  couponCode: string,
  userId: Types.ObjectId,
  session: ClientSession
): Promise<void> {
  const normalizedCode = couponCode.trim().toUpperCase();
  const updated = await Coupon.findOneAndUpdate(
    {
      code: normalizedCode,
      currentGlobalUses: { $gt: 0 },
      usedBy: {
        $elemMatch: {
          userId,
          count: { $gt: 0 },
        },
      },
    },
    {
      $inc: {
        currentGlobalUses: -1,
        'usedBy.$.count': -1,
      },
    },
    { session, new: true }
  );

  if (updated) {
    await Coupon.updateOne(
      { _id: updated._id },
      { $pull: { usedBy: { count: { $lte: 0 } } } },
      { session }
    );
  }
}

export async function validateCouponDryRun(
  userId: string,
  couponCode: string
): Promise<{
  valid: true;
  couponCode: string;
  pricing: ComputedPricing;
}> {
  const cart = await cartService.getCart(userId);
  if (cart.items.length === 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Cannot validate coupon on an empty cart'
    );
  }

  const coupon = await findAndValidateCoupon(userId, couponCode, cart.subtotal);
  const pricing = computeAuthoritativePricing(cart.subtotal, coupon);

  return {
    valid: true,
    couponCode: coupon.code,
    pricing,
  };
}

export async function listCouponsAdmin(): Promise<
  Array<ICoupon & { _id: Types.ObjectId }>
> {
  return Coupon.find().sort({ createdAt: -1 }).lean();
}

export async function createCouponAdmin(
  input: CreateCouponInput
): Promise<ICoupon & { _id: Types.ObjectId }> {
  const created = await Coupon.create({
    code: input.code,
    discountType: input.discountType,
    discountValue: input.discountValue,
    ...(input.maxDiscountCap !== undefined
      ? { maxDiscountCap: input.maxDiscountCap }
      : {}),
    minCartSubtotal: input.minCartSubtotal,
    maxGlobalUses: input.maxGlobalUses,
    maxUsesPerUser: input.maxUsesPerUser,
    expiresAt: input.expiresAt,
    isActive: input.isActive,
  });
  return created.toObject();
}

export async function updateCouponAdmin(
  couponId: string,
  input: UpdateCouponInput
): Promise<ICoupon & { _id: Types.ObjectId }> {
  const updated = await Coupon.findByIdAndUpdate(
    couponId,
    { $set: input },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Coupon not found');
  }
  return updated;
}
