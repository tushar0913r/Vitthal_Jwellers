import { z } from 'zod';

const objectIdString = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource ID format');

// Strictly accept ONLY shippingAddressId, optional couponCode, and paymentGateway.
// Extra tampered pricing/status fields are stripped by Zod while checkout computes authoritative totals.
export const checkoutSchema = {
  body: z.object({
    shippingAddressId: objectIdString,
    couponCode: z.string().trim().min(2).max(32).toUpperCase().optional(),
    paymentGateway: z.enum(['RAZORPAY', 'STRIPE']),
  }),
};

export const orderIdParamSchema = {
  params: z.object({
    id: objectIdString,
  }),
};

export const listMyOrdersSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  }),
};

export const listAdminOrdersSchema = {
  query: z.object({
    status: z
      .enum([
        'PENDING',
        'PAID',
        'PROCESSING',
        'SHIPPED',
        'DELIVERED',
        'CANCELLED',
        'REFUNDED',
      ])
      .optional(),
    paymentStatus: z.enum(['PENDING', 'PAID', 'FAILED', 'REFUNDED']).optional(),
    q: z.string().trim().max(64).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
};

export const adminUpdateOrderStatusSchema = {
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    orderStatus: z.enum([
      'PAID',
      'PROCESSING',
      'SHIPPED',
      'DELIVERED',
      'CANCELLED',
      'REFUNDED',
    ]),
    trackingNumber: z.string().trim().min(2).max(100).optional(),
    courierName: z.string().trim().min(2).max(100).optional(),
    note: z.string().trim().max(300).optional(),
  }),
};

export type CheckoutInput = z.infer<typeof checkoutSchema.body>;
export type ListMyOrdersQuery = z.infer<typeof listMyOrdersSchema.query>;
export type ListAdminOrdersQuery = z.infer<typeof listAdminOrdersSchema.query>;
export type AdminUpdateOrderStatusInput = z.infer<
  typeof adminUpdateOrderStatusSchema.body
>;
