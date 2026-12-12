import crypto from 'node:crypto';
import mongoose, { Types, type ClientSession, type FilterQuery } from 'mongoose';
import * as paymentAdapter from '../../config/payment.js';
import type { AuthenticatedUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  sendDeliveryEmail,
  sendRefundEmail,
  sendShippingNotificationEmail,
} from '../../utils/mailer.js';
import { Cart } from '../cart/cart.model.js';
import * as couponService from '../coupons/coupon.service.js';
import { Product } from '../products/product.model.js';
import { User } from '../users/user.model.js';
import {
  Order,
  type IOrder,
  type IOrderItem,
  type OrderDocument,
  type OrderStatus,
} from './order.model.js';
import type {
  AdminUpdateOrderStatusInput,
  CheckoutInput,
  ListAdminOrdersQuery,
  ListMyOrdersQuery,
} from './order.schema.js';

const PENDING_ORDER_TTL_MS = 20 * 60 * 1000;

function generateOrderNumber(): string {
  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `ORD-${String(year)}-${suffix}`;
}

export async function restoreOrderVariantStock(
  items: Pick<IOrderItem, 'productId' | 'variantId' | 'quantity'>[],
  session: ClientSession
): Promise<void> {
  for (const item of items) {
    await Product.updateOne(
      {
        _id: item.productId,
        'variants._id': item.variantId,
      },
      {
        $inc: { 'variants.$.stock': item.quantity },
      },
      { session }
    );
  }
}

export async function restoreOrderInventoryAndCoupon(
  order: Pick<IOrder, 'items' | 'pricing' | 'userId'>,
  session: ClientSession
): Promise<void> {
  await restoreOrderVariantStock(order.items, session);

  if (order.pricing.couponCode) {
    await couponService.releaseCouponUsageAtomic(
      order.pricing.couponCode,
      order.userId,
      session
    );
  }
}

export interface CheckoutResult {
  order: IOrder & { _id: Types.ObjectId };
  payment: paymentAdapter.CreatePaymentIntentResult;
}

export async function checkoutOrder(
  userId: string,
  input: CheckoutInput
): Promise<CheckoutResult> {
  const [user, cart] = await Promise.all([
    User.findById(userId).select('addresses isSuspended').lean(),
    Cart.findOne({ userId }).lean(),
  ]);

  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  const selectedAddress = user.addresses.find(
    (addr) => addr._id.toString() === input.shippingAddressId
  );
  if (!selectedAddress) {
    throw new AppError(404, 'NOT_FOUND', 'Shipping address not found');
  }

  if (!cart || cart.items.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Your cart is empty');
  }

  // Deterministic ordering prevents cross-document lock inversions under concurrency
  const sortedCartItems = [...cart.items].sort((a, b) => {
    const pCmp = a.productId.toString().localeCompare(b.productId.toString());
    return pCmp !== 0
      ? pCmp
      : a.variantId.toString().localeCompare(b.variantId.toString());
  });

  const productIds = Array.from(
    new Set(sortedCartItems.map((i) => i.productId.toString()))
  ).map((id) => new Types.ObjectId(id));

  const products = await Product.find({
    _id: { $in: productIds },
    isActive: true,
  })
    .select('name images variants isActive')
    .lean();

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));
  const orderItems: IOrderItem[] = [];
  let subtotal = 0;

  for (const item of sortedCartItems) {
    const product = productMap.get(item.productId.toString());
    if (!product) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'One or more products in your cart are no longer available'
      );
    }

    const variant = product.variants.find(
      (v) => v._id.toString() === item.variantId.toString()
    );
    if (!variant) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Selected product variant is no longer available'
      );
    }

    const lineTotal = variant.price * item.quantity;
    subtotal += lineTotal;

    orderItems.push({
      productId: product._id,
      variantId: variant._id,
      sku: variant.sku,
      name: product.name,
      image: product.images[0]?.url ?? '',
      attributes: variant.attributes,
      unitPrice: variant.price,
      quantity: item.quantity,
    });
  }

  const validatedCoupon = input.couponCode
    ? await couponService.findAndValidateCoupon(userId, input.couponCode, subtotal)
    : undefined;

  const pricing = couponService.computeAuthoritativePricing(
    subtotal,
    validatedCoupon ?? undefined
  );

  const session = await mongoose.startSession();
  let createdOrder: OrderDocument | undefined;

  try {
    await session.withTransaction(async () => {
      createdOrder = undefined;

      for (const item of orderItems) {
        const decremented = await Product.findOneAndUpdate(
          {
            _id: item.productId,
            isActive: true,
            variants: {
              $elemMatch: {
                _id: item.variantId,
                stock: { $gte: item.quantity },
              },
            },
          },
          {
            $inc: { 'variants.$.stock': -item.quantity },
          },
          { session, new: true }
        );

        if (!decremented) {
          throw new AppError(
            409,
            'OUT_OF_STOCK',
            `Insufficient stock for ${item.name} (${item.sku})`
          );
        }
      }

      if (validatedCoupon) {
        await couponService.consumeCouponUsageAtomic(
          validatedCoupon._id,
          validatedCoupon.maxGlobalUses,
          validatedCoupon.maxUsesPerUser,
          userId,
          session
        );
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + PENDING_ORDER_TTL_MS);

      const [orderDoc] = await Order.create(
        [
          {
            orderNumber: generateOrderNumber(),
            userId: new Types.ObjectId(userId),
            items: orderItems,
            shippingAddress: {
              fullName: selectedAddress.fullName,
              phone: selectedAddress.phone,
              line1: selectedAddress.line1,
              ...(selectedAddress.line2 !== undefined
                ? { line2: selectedAddress.line2 }
                : {}),
              city: selectedAddress.city,
              state: selectedAddress.state,
              postalCode: selectedAddress.postalCode,
              country: selectedAddress.country,
            },
            pricing,
            paymentGateway: input.paymentGateway,
            paymentStatus: 'PENDING',
            orderStatus: 'PENDING',
            expiresAt,
            statusHistory: [
              {
                status: 'PENDING',
                changedAt: now,
                actorId: new Types.ObjectId(userId),
                note: 'Order created and stock reserved pending payment',
              },
            ],
          },
        ],
        { session }
      );

      createdOrder = orderDoc;
    });
  } finally {
    await session.endSession();
  }

  if (!createdOrder) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Failed to create checkout order');
  }

  const committedOrder = createdOrder;

  let paymentResult: paymentAdapter.CreatePaymentIntentResult;
  try {
    paymentResult = await paymentAdapter.createPaymentIntent({
      gateway: input.paymentGateway,
      amount: pricing.grandTotal,
      orderId: committedOrder._id.toString(),
      orderNumber: committedOrder.orderNumber,
    });
  } catch (err) {
    // Compensating transaction: release reserved stock and coupon usage immediately
    const compSession = await mongoose.startSession();
    try {
      await compSession.withTransaction(async () => {
        const claimed = await Order.findOneAndUpdate(
          { _id: committedOrder._id, paymentStatus: 'PENDING' },
          {
            $set: { paymentStatus: 'FAILED', orderStatus: 'CANCELLED' },
            $push: {
              statusHistory: {
                status: 'CANCELLED',
                changedAt: new Date(),
                note: 'Payment gateway initialization failed; stock released',
              },
            },
          },
          { session: compSession, new: true }
        );
        if (claimed) {
          await restoreOrderInventoryAndCoupon(claimed, compSession);
        }
      });
    } finally {
      await compSession.endSession();
    }
    throw err;
  }

  const updatedOrder = await Order.findByIdAndUpdate(
    committedOrder._id,
    { $set: { paymentIntentId: paymentResult.paymentIntentId } },
    { new: true }
  ).lean();

  return {
    order: updatedOrder ?? committedOrder.toObject(),
    payment: paymentResult,
  };
}

interface TransitionSpec {
  allowedActors: Array<'ADMIN' | 'CUSTOMER'>;
  requiresTracking?: boolean;
  triggersRefund?: boolean;
  restoresStock?: boolean;
}

const ORDER_TRANSITION_MATRIX: Record<
  OrderStatus,
  Partial<Record<OrderStatus, TransitionSpec>>
> = {
  PENDING: {},
  PAID: {
    PROCESSING: { allowedActors: ['ADMIN'] },
    CANCELLED: {
      allowedActors: ['ADMIN', 'CUSTOMER'],
      triggersRefund: true,
      restoresStock: true,
    },
  },
  PROCESSING: {
    SHIPPED: { allowedActors: ['ADMIN'], requiresTracking: true },
    CANCELLED: {
      allowedActors: ['ADMIN', 'CUSTOMER'],
      triggersRefund: true,
      restoresStock: true,
    },
  },
  SHIPPED: {
    DELIVERED: { allowedActors: ['ADMIN'] },
  },
  DELIVERED: {
    REFUNDED: { allowedActors: ['ADMIN'], triggersRefund: true },
  },
  CANCELLED: {},
  REFUNDED: {},
};

export async function listMyOrders(
  userId: string,
  query: ListMyOrdersQuery
): Promise<{
  orders: Array<Partial<IOrder> & { _id: Types.ObjectId }>;
  totalItems: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const filter: FilterQuery<IOrder> = { userId: new Types.ObjectId(userId) };
  const skip = (query.page - 1) * query.limit;

  const [orders, totalItems] = await Promise.all([
    Order.find(filter)
      .select(
        'orderNumber items pricing paymentGateway paymentStatus orderStatus trackingNumber courierName createdAt updatedAt'
      )
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Order.countDocuments(filter),
  ]);

  return {
    orders,
    totalItems,
    page: query.page,
    limit: query.limit,
    totalPages: Math.max(1, Math.ceil(totalItems / query.limit)),
  };
}

export async function getOrderById(
  orderId: string,
  actor: AuthenticatedUser
): Promise<IOrder & { _id: Types.ObjectId }> {
  const order = await Order.findById(orderId).lean();
  if (!order) {
    throw new AppError(404, 'NOT_FOUND', 'Order not found');
  }

  if (actor.role !== 'admin' && order.userId.toString() !== actor.id) {
    throw new AppError(403, 'FORBIDDEN', 'You are not allowed to access this order');
  }

  return order;
}

export async function getPaidOrderForInvoice(
  orderId: string,
  actor: AuthenticatedUser
): Promise<IOrder & { _id: Types.ObjectId }> {
  const order = await getOrderById(orderId, actor);
  if (order.paymentStatus !== 'PAID') {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'PDF invoice is only available for paid orders'
    );
  }
  return order;
}

async function applyOrderTransition(
  orderId: string,
  actor: AuthenticatedUser,
  targetStatus: OrderStatus,
  options: {
    trackingNumber?: string;
    courierName?: string;
    note?: string;
  } = {}
): Promise<IOrder & { _id: Types.ObjectId }> {
  const existing = await Order.findById(orderId);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Order not found');
  }

  const actorType: 'ADMIN' | 'CUSTOMER' = actor.role === 'admin' ? 'ADMIN' : 'CUSTOMER';

  if (actorType === 'CUSTOMER' && existing.userId.toString() !== actor.id) {
    throw new AppError(403, 'FORBIDDEN', 'You are not allowed to modify this order');
  }

  const transition = ORDER_TRANSITION_MATRIX[existing.orderStatus][targetStatus];
  if (!transition || !transition.allowedActors.includes(actorType)) {
    throw new AppError(
      400,
      'INVALID_STATE_TRANSITION',
      `Cannot transition order from ${existing.orderStatus} to ${targetStatus}`
    );
  }

  if (transition.requiresTracking) {
    if (!options.trackingNumber || !options.courierName) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'trackingNumber and courierName are required when marking an order SHIPPED',
        [
          ...(!options.trackingNumber
            ? [{ field: 'trackingNumber', issue: 'Tracking number is required' }]
            : []),
          ...(!options.courierName
            ? [{ field: 'courierName', issue: 'Courier name is required' }]
            : []),
        ]
      );
    }
  }

  let refundNoteSuffix = '';
  if (transition.triggersRefund) {
    if (existing.paymentStatus !== 'PAID' || !existing.paymentIntentId) {
      throw new AppError(
        400,
        'INVALID_STATE_TRANSITION',
        'Cannot refund an order without a confirmed payment intent'
      );
    }

    const refundRes = await paymentAdapter.refundGatewayPayment({
      gateway: existing.paymentGateway,
      paymentIntentId: existing.paymentIntentId,
      amount: existing.pricing.grandTotal,
    });
    refundNoteSuffix = ` (refundId: ${refundRes.refundId})`;
  }

  const expectedFromStatus = existing.orderStatus;
  let updatedOrder: (IOrder & { _id: Types.ObjectId }) | undefined;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      updatedOrder = undefined;

      const setFields: Record<string, unknown> = {
        orderStatus: targetStatus,
      };
      if (transition.triggersRefund) {
        setFields.paymentStatus = 'REFUNDED';
      }
      if (transition.requiresTracking && options.trackingNumber && options.courierName) {
        setFields.trackingNumber = options.trackingNumber;
        setFields.courierName = options.courierName;
      }

      const historyNote =
        (options.note ??
          `Order transitioned from ${expectedFromStatus} to ${targetStatus}`) +
        refundNoteSuffix;

      const claimed = await Order.findOneAndUpdate(
        {
          _id: existing._id,
          orderStatus: expectedFromStatus,
        },
        {
          $set: setFields,
          $push: {
            statusHistory: {
              status: targetStatus,
              changedAt: new Date(),
              actorId: new Types.ObjectId(actor.id),
              note: historyNote,
            },
          },
        },
        { session, new: true }
      ).lean();

      if (!claimed) {
        throw new AppError(
          400,
          'INVALID_STATE_TRANSITION',
          'Order status changed concurrently; transition aborted'
        );
      }

      if (transition.restoresStock) {
        await restoreOrderVariantStock(claimed.items, session);
      }

      updatedOrder = claimed;
    });
  } finally {
    await session.endSession();
  }

  if (!updatedOrder) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Failed to update order status');
  }

  const orderUser = await User.findById(updatedOrder.userId).select('email name').lean();

  if (orderUser) {
    if (
      targetStatus === 'SHIPPED' &&
      updatedOrder.courierName &&
      updatedOrder.trackingNumber
    ) {
      await sendShippingNotificationEmail(
        orderUser.email,
        orderUser.name,
        updatedOrder.orderNumber,
        updatedOrder.courierName,
        updatedOrder.trackingNumber
      );
    } else if (targetStatus === 'DELIVERED') {
      await sendDeliveryEmail(orderUser.email, orderUser.name, updatedOrder.orderNumber);
    } else if (transition.triggersRefund) {
      await sendRefundEmail(
        orderUser.email,
        orderUser.name,
        updatedOrder.orderNumber,
        updatedOrder.pricing.grandTotal
      );
    }
  }

  return updatedOrder;
}

export async function cancelOrderByCustomer(
  orderId: string,
  actor: AuthenticatedUser
): Promise<IOrder & { _id: Types.ObjectId }> {
  return applyOrderTransition(orderId, actor, 'CANCELLED', {
    note: 'Cancelled by customer',
  });
}

export async function listAdminOrders(query: ListAdminOrdersQuery): Promise<{
  orders: Array<IOrder & { _id: Types.ObjectId }>;
  totalItems: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const filter: FilterQuery<IOrder> = {};
  if (query.status) {
    filter.orderStatus = query.status;
  }
  if (query.paymentStatus) {
    filter.paymentStatus = query.paymentStatus;
  }
  if (query.q) {
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.orderNumber = { $regex: escaped, $options: 'i' };
  }

  const skip = (query.page - 1) * query.limit;
  const [orders, totalItems] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit).lean(),
    Order.countDocuments(filter),
  ]);

  return {
    orders,
    totalItems,
    page: query.page,
    limit: query.limit,
    totalPages: Math.max(1, Math.ceil(totalItems / query.limit)),
  };
}

export async function updateOrderStatusByAdmin(
  orderId: string,
  actor: AuthenticatedUser,
  input: AdminUpdateOrderStatusInput
): Promise<IOrder & { _id: Types.ObjectId }> {
  return applyOrderTransition(orderId, actor, input.orderStatus, {
    ...(input.trackingNumber !== undefined
      ? { trackingNumber: input.trackingNumber }
      : {}),
    ...(input.courierName !== undefined ? { courierName: input.courierName } : {}),
    ...(input.note !== undefined ? { note: input.note } : {}),
  });
}
