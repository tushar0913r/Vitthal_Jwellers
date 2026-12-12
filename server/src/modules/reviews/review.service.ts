import { Types } from 'mongoose';
import { AppError } from '../../utils/AppError.js';
import { Order } from '../orders/order.model.js';
import { Product } from '../products/product.model.js';
import { Review, type IReview } from './review.model.js';
import type { CreateReviewInput, ListProductReviewsQuery } from './review.schema.js';

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
}

export async function listProductReviews(
  productId: string,
  query: ListProductReviewsQuery
): Promise<{
  reviews: Array<IReview & { _id: Types.ObjectId }>;
  totalItems: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const product = await Product.findOne({ _id: productId, isActive: true })
    .select('_id')
    .lean();
  if (!product) {
    throw new AppError(404, 'NOT_FOUND', 'Product not found');
  }

  const filter = { productId: new Types.ObjectId(productId) };
  const skip = (query.page - 1) * query.limit;

  const [reviews, totalItems] = await Promise.all([
    Review.find(filter)
      .populate('userId', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Review.countDocuments(filter),
  ]);

  return {
    reviews,
    totalItems,
    page: query.page,
    limit: query.limit,
    totalPages: Math.max(1, Math.ceil(totalItems / query.limit)),
  };
}

interface RatingAggregateRow {
  _id: Types.ObjectId;
  avgRating: number;
  count: number;
}

export async function recalculateProductRating(
  productId: Types.ObjectId
): Promise<{ averageRating: number; numReviews: number }> {
  const rows = await Review.aggregate<RatingAggregateRow>([
    { $match: { productId } },
    {
      $group: {
        _id: '$productId',
        avgRating: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  const summary = rows[0];
  const averageRating = summary ? Math.round(summary.avgRating * 100) / 100 : 0;
  const numReviews = summary ? summary.count : 0;

  await Product.updateOne({ _id: productId }, { $set: { averageRating, numReviews } });

  return { averageRating, numReviews };
}

export async function createVerifiedReview(
  userId: string,
  productId: string,
  input: CreateReviewInput
): Promise<{
  review: IReview & { _id: Types.ObjectId };
  productRating: { averageRating: number; numReviews: number };
}> {
  const productObjectId = new Types.ObjectId(productId);
  const userObjectId = new Types.ObjectId(userId);

  const product = await Product.findOne({ _id: productObjectId, isActive: true })
    .select('_id')
    .lean();
  if (!product) {
    throw new AppError(404, 'NOT_FOUND', 'Product not found');
  }

  const deliveredOrder = await Order.findOne({
    userId: userObjectId,
    orderStatus: 'DELIVERED',
    'items.productId': productObjectId,
  })
    .select('_id')
    .lean();

  if (!deliveredOrder) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Only verified buyers with a delivered order can review this product'
    );
  }

  let createdReview: (IReview & { _id: Types.ObjectId }) | undefined;
  try {
    const doc = await Review.create({
      userId: userObjectId,
      productId: productObjectId,
      orderId: deliveredOrder._id,
      rating: input.rating,
      comment: input.comment,
    });
    createdReview = doc.toObject();
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw new AppError(409, 'CONFLICT', 'You have already reviewed this product');
    }
    throw err;
  }

  const productRating = await recalculateProductRating(productObjectId);

  return {
    review: createdReview,
    productRating,
  };
}
