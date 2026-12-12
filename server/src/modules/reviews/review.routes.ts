import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { validate } from '../../middlewares/validate.js';
import * as reviewController from './review.controller.js';
import { createReviewSchema, listProductReviewsSchema } from './review.schema.js';

export const reviewRouter = Router({ mergeParams: true });

reviewRouter.get(
  '/',
  validate(listProductReviewsSchema),
  reviewController.listProductReviews
);

reviewRouter.post(
  '/',
  authenticate,
  validate(createReviewSchema),
  reviewController.createReview
);
