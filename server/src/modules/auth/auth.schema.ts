import { z } from 'zod';

const passwordRule = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number');

export const registerSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
    email: z.string().trim().email('Invalid email address').max(255).toLowerCase(),
    password: passwordRule,
  }),
};

export const verifyEmailSchema = {
  query: z.object({
    token: z.string().trim().min(1, 'Verification token is required'),
  }),
};

export const loginSchema = {
  body: z.object({
    email: z.string().trim().email('Invalid email address').max(255).toLowerCase(),
    password: z.string().min(1, 'Password is required').max(128),
  }),
};

export const forgotPasswordSchema = {
  body: z.object({
    email: z.string().trim().email('Invalid email address').max(255).toLowerCase(),
  }),
};

export const resetPasswordSchema = {
  body: z.object({
    token: z.string().trim().min(1, 'Reset token is required'),
    newPassword: passwordRule,
  }),
};

export type RegisterInput = z.infer<typeof registerSchema.body>;
export type VerifyEmailQuery = z.infer<typeof verifyEmailSchema.query>;
export type LoginInput = z.infer<typeof loginSchema.body>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema.body>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema.body>;
