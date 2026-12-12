import { z } from 'zod';

const objectIdString = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource ID format');

export const validateCouponSchema = {
  body: z.object({
    couponCode: z.string().trim().min(2).max(32).toUpperCase(),
  }),
};

export const createCouponSchema = {
  body: z
    .object({
      code: z
        .string()
        .trim()
        .min(2)
        .max(32)
        .toUpperCase()
        .regex(/^[A-Z0-9_-]+$/, 'Coupon code must be alphanumeric'),
      discountType: z.enum(['PERCENT', 'FLAT']),
      discountValue: z.number().int().min(1),
      maxDiscountCap: z.number().int().min(1).optional(),
      minCartSubtotal: z.number().int().min(0).default(0),
      maxGlobalUses: z.number().int().min(1),
      maxUsesPerUser: z.number().int().min(1).default(1),
      expiresAt: z.coerce.date(),
      isActive: z.boolean().optional().default(true),
    })
    .refine(
      (data) =>
        data.discountType !== 'PERCENT' ||
        (data.discountValue >= 1 && data.discountValue <= 90),
      {
        message: 'Percentage discount must be between 1 and 90',
        path: ['discountValue'],
      }
    ),
};

export const updateCouponSchema = {
  params: z.object({ id: objectIdString }),
  body: z
    .object({
      isActive: z.boolean().optional(),
      expiresAt: z.coerce.date().optional(),
      maxGlobalUses: z.number().int().min(1).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
};

export type ValidateCouponInput = z.infer<typeof validateCouponSchema.body>;
export type CreateCouponInput = z.infer<typeof createCouponSchema.body>;
export type UpdateCouponInput = z.infer<typeof updateCouponSchema.body>;
