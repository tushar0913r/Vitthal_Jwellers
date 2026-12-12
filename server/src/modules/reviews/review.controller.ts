import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import type { CreateReviewInput, ListProductReviewsQuery } from './review.schema.js';
import * as reviewService from './review.service.js';

export const listProductReviews = asyncHandler(async (req: Request, res: Response) => {
  const productId = req.params.productId ?? '';
  const query = req.query as unknown as ListProductReviewsQuery;
  const result = await reviewService.listProductReviews(productId, query);
  sendSuccess(
    res,
    200,
    'Reviews fetched',
    { reviews: result.reviews },
    {
      page: result.page,
      limit: result.limit,
      totalItems: result.totalItems,
      totalPages: result.totalPages,
    }
  );
});

export const createReview = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
  }
  const productId = req.params.productId ?? '';
  const input = req.body as CreateReviewInput;
  const result = await reviewService.createVerifiedReview(req.user.id, productId, input);
  sendSuccess(res, 201, 'Review submitted', result);
});
