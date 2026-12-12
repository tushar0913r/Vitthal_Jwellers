import { z } from 'zod';

const objectIdString = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource ID format');

export const listProductReviewsSchema = {
  params: z.object({
    productId: objectIdString,
  }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  }),
};

export const createReviewSchema = {
  params: z.object({
    productId: objectIdString,
  }),
  body: z.object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().min(5, 'Comment must be at least 5 characters').max(2000),
  }),
};

export type ListProductReviewsQuery = z.infer<typeof listProductReviewsSchema.query>;
export type CreateReviewInput = z.infer<typeof createReviewSchema.body>;
