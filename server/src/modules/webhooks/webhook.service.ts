import mongoose, { Types } from 'mongoose';
import * as paymentAdapter from '../../config/payment.js';
import { AppError } from '../../utils/AppError.js';
import { sendOrderConfirmationEmail } from '../../utils/mailer.js';
import { Cart } from '../cart/cart.model.js';
import { Order } from '../orders/order.model.js';
import { restoreOrderInventoryAndCoupon } from '../orders/order.service.js';
import { User } from '../users/user.model.js';
import { WebhookEvent } from './webhookEvent.model.js';

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
}

export interface WebhookProcessResult {
  duplicate: boolean;
  eventId: string;
  outcome: 'SUCCEEDED' | 'FAILED' | 'IGNORED';
  orderNumber?: string;
}

export async function processGatewayWebhook(
  gatewayParam: string,
  rawBody: Buffer,
  headers: Record<string, string | string[] | undefined>
): Promise<WebhookProcessResult> {
  const normalizedGateway = gatewayParam.toUpperCase();
  if (normalizedGateway !== 'RAZORPAY' && normalizedGateway !== 'STRIPE') {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `Unsupported payment gateway: ${gatewayParam}`
    );
  }

  // 1. Verify HMAC-SHA256 signature on raw Buffer body
  const event = paymentAdapter.verifyAndParseWebhook(normalizedGateway, rawBody, headers);

  // 2. Idempotency claim: insert eventId first; 11000 -> immediate 200 OK no-op
  try {
    await WebhookEvent.create({
      eventId: event.eventId,
      gateway: event.gateway,
      eventType: event.rawEventType,
      processedAt: new Date(),
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return {
        duplicate: true,
        eventId: event.eventId,
        outcome: event.outcome,
      };
    }
    throw err;
  }

  if (event.outcome === 'IGNORED') {
    return {
      duplicate: false,
      eventId: event.eventId,
      outcome: event.outcome,
    };
  }

  let confirmedOrderInfo:
    { userId: Types.ObjectId; orderNumber: string; grandTotal: number } | undefined;
  let processedOrderNumber: string | undefined;

  // 3. Apply state transition + cart clear / stock rollback atomically
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      confirmedOrderInfo = undefined;
      processedOrderNumber = undefined;

      const orderFilter: Record<string, unknown> = event.paymentIntentId
        ? { paymentIntentId: event.paymentIntentId }
        : event.orderId && Types.ObjectId.isValid(event.orderId)
          ? { _id: new Types.ObjectId(event.orderId) }
          : {};

      if (Object.keys(orderFilter).length === 0) {
        return;
      }

      const order = await Order.findOne(orderFilter).session(session);
      if (!order) {
        return;
      }

      processedOrderNumber = order.orderNumber;

      if (order.paymentStatus !== 'PENDING') {
        return;
      }

      const now = new Date();

      if (event.outcome === 'SUCCEEDED') {
        order.paymentStatus = 'PAID';
        order.orderStatus = 'PAID';
        order.statusHistory.push({
          status: 'PAID',
          changedAt: now,
          note: `Payment confirmed via ${event.gateway} webhook (${event.eventId})`,
        });
        await order.save({ session });

        await Cart.updateOne(
          { userId: order.userId },
          { $set: { items: [] } },
          { session }
        );

        confirmedOrderInfo = {
          userId: order.userId,
          orderNumber: order.orderNumber,
          grandTotal: order.pricing.grandTotal,
        };
      } else {
        order.paymentStatus = 'FAILED';
        order.orderStatus = 'CANCELLED';
        order.statusHistory.push({
          status: 'CANCELLED',
          changedAt: now,
          note: `Payment failed via ${event.gateway} webhook (${event.eventId})`,
        });
        await order.save({ session });

        await restoreOrderInventoryAndCoupon(order, session);
      }
    });
  } catch (err) {
    // Allow gateway retry if transactional update failed unexpectedly
    await WebhookEvent.deleteOne({ eventId: event.eventId }).catch(() => undefined);
    throw err;
  } finally {
    await session.endSession();
  }

  if (confirmedOrderInfo) {
    const info = confirmedOrderInfo;
    const user = await User.findById(info.userId).select('email name').lean();
    if (user) {
      await sendOrderConfirmationEmail(
        user.email,
        user.name,
        info.orderNumber,
        info.grandTotal
      );
    }
  }

  return {
    duplicate: false,
    eventId: event.eventId,
    outcome: event.outcome,
    ...(processedOrderNumber ? { orderNumber: processedOrderNumber } : {}),
  };
}
