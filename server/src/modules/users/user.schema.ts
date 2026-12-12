import { z } from 'zod';

const objectIdString = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource ID format');

const passwordRule = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number');

export const updateProfileSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  }),
};

export const changePasswordSchema = {
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: passwordRule,
  }),
};

export const createAddressSchema = {
  body: z.object({
    fullName: z.string().trim().min(2).max(100),
    phone: z.string().trim().min(6).max(30),
    line1: z.string().trim().min(3).max(200),
    line2: z.string().trim().max(200).optional(),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().min(3).max(20),
    country: z.string().trim().min(2).max(100),
    isDefault: z.boolean().optional().default(false),
  }),
};

export const updateAddressSchema = {
  params: z.object({
    id: objectIdString,
  }),
  body: z
    .object({
      fullName: z.string().trim().min(2).max(100).optional(),
      phone: z.string().trim().min(6).max(30).optional(),
      line1: z.string().trim().min(3).max(200).optional(),
      line2: z.string().trim().max(200).optional(),
      city: z.string().trim().min(2).max(100).optional(),
      state: z.string().trim().min(2).max(100).optional(),
      postalCode: z.string().trim().min(3).max(20).optional(),
      country: z.string().trim().min(2).max(100).optional(),
      isDefault: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one address field must be provided',
    }),
};

export const addressIdParamSchema = {
  params: z.object({
    id: objectIdString,
  }),
};

export const listAdminUsersSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    q: z.string().trim().max(100).optional(),
  }),
};

export const suspendUserSchema = {
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    isSuspended: z.boolean(),
  }),
};

export const wishlistProductParamSchema = {
  params: z.object({
    productId: objectIdString,
  }),
};

export type UpdateProfileInput = z.infer<typeof updateProfileSchema.body>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema.body>;
export type CreateAddressInput = z.infer<typeof createAddressSchema.body>;
export type UpdateAddressInput = z.infer<typeof updateAddressSchema.body>;
export type ListAdminUsersQuery = z.infer<typeof listAdminUsersSchema.query>;
export type SuspendUserInput = z.infer<typeof suspendUserSchema.body>;
