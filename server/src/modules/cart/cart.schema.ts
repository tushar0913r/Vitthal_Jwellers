import { z } from 'zod';

const objectIdString = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource ID format');

export const addCartItemSchema = {
  body: z.object({
    productId: objectIdString,
    variantId: objectIdString,
    quantity: z.number().int().min(1).max(99),
  }),
};

export const updateCartItemSchema = {
  params: z.object({
    variantId: objectIdString,
  }),
  body: z.object({
    quantity: z.number().int().min(1).max(99),
  }),
};

export const removeCartItemSchema = {
  params: z.object({
    variantId: objectIdString,
  }),
};

export const mergeCartSchema = {
  body: z.object({
    items: z
      .array(
        z.object({
          productId: objectIdString,
          variantId: objectIdString,
          quantity: z.number().int().min(1).max(99),
        })
      )
      .max(100),
  }),
};

export type AddCartItemInput = z.infer<typeof addCartItemSchema.body>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema.body>;
export type MergeCartInput = z.infer<typeof mergeCartSchema.body>;
