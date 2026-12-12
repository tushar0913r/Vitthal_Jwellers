import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import Stripe from 'stripe';
import { env } from './env.js';
import { AppError } from '../utils/AppError.js';

export type PaymentGateway = 'RAZORPAY' | 'STRIPE';

export interface CreatePaymentIntentInput {
  gateway: PaymentGateway;
  amount: number;
  orderId: string;
  orderNumber: string;
}

export interface CreatePaymentIntentResult {
  paymentIntentId: string;
  clientSecret?: string;
  gatewayOrderId?: string;
  keyId?: string;
  amount: number;
  currency: string;
}

export interface VerifiedWebhookEvent {
  eventId: string;
  gateway: PaymentGateway;
  rawEventType: string;
  outcome: 'SUCCEEDED' | 'FAILED' | 'IGNORED';
  paymentIntentId?: string;
  orderId?: string;
}

export interface RefundPaymentInput {
  gateway: PaymentGateway;
  paymentIntentId: string;
  amount: number;
}

function getStripeClient(): Stripe {
  if (!env.STRIPE_SECRET_KEY) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Stripe secret key is not configured');
  }
  return new Stripe(env.STRIPE_SECRET_KEY);
}

function getRazorpayClient(): Razorpay {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Razorpay credentials are not configured');
  }
  return new Razorpay({
    key_id: env.RAZORPAY_KEY_ID,
    key_secret: env.RAZORPAY_KEY_SECRET,
  });
}

export async function createPaymentIntent(
  input: CreatePaymentIntentInput
): Promise<CreatePaymentIntentResult> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Payment amount must be a positive integer in smallest currency unit'
    );
  }

  if (input.gateway === 'STRIPE') {
    const stripe = getStripeClient();
    const intent = await stripe.paymentIntents.create({
      amount: input.amount,
      currency: 'usd',
      metadata: {
        orderId: input.orderId,
        orderNumber: input.orderNumber,
      },
      automatic_payment_methods: { enabled: true },
    });

    return {
      paymentIntentId: intent.id,
      ...(intent.client_secret ? { clientSecret: intent.client_secret } : {}),
      amount: input.amount,
      currency: 'USD',
    };
  }

  const razorpay = getRazorpayClient();
  const rpOrder = await razorpay.orders.create({
    amount: input.amount,
    currency: 'INR',
    receipt: input.orderNumber,
    notes: {
      orderId: input.orderId,
      orderNumber: input.orderNumber,
    },
  });

  return {
    paymentIntentId: rpOrder.id,
    gatewayOrderId: rpOrder.id,
    keyId: env.RAZORPAY_KEY_ID,
    amount: input.amount,
    currency: 'INR',
  };
}

function timingSafeHexCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

interface RazorpayWebhookBody {
  event?: string;
  created_at?: number;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        notes?: Record<string, string>;
      };
    };
    order?: {
      entity?: {
        id?: string;
        notes?: Record<string, string>;
      };
    };
  };
}

export function verifyAndParseWebhook(
  gateway: PaymentGateway,
  rawBody: Buffer,
  headers: Record<string, string | string[] | undefined>
): VerifiedWebhookEvent {
  if (gateway === 'STRIPE') {
    if (!env.STRIPE_WEBHOOK_SECRET) {
      throw new AppError(
        500,
        'INTERNAL_ERROR',
        'Stripe webhook secret is not configured'
      );
    }

    const sigHeader = headers['stripe-signature'];
    const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
    if (!signature) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Missing stripe-signature header');
    }

    const stripe = new Stripe(env.STRIPE_SECRET_KEY || 'sk_test_webhook_verifier');
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(
        rawBody,
        signature,
        env.STRIPE_WEBHOOK_SECRET
      );
    } catch {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid Stripe webhook signature');
    }

    const eventObj = event.data.object as {
      id?: string;
      metadata?: Record<string, string>;
    };

    let outcome: VerifiedWebhookEvent['outcome'] = 'IGNORED';
    if (event.type === 'payment_intent.succeeded') {
      outcome = 'SUCCEEDED';
    } else if (
      event.type === 'payment_intent.payment_failed' ||
      event.type === 'payment_intent.canceled'
    ) {
      outcome = 'FAILED';
    }

    return {
      eventId: event.id,
      gateway: 'STRIPE',
      rawEventType: event.type,
      outcome,
      ...(typeof eventObj.id === 'string' ? { paymentIntentId: eventObj.id } : {}),
      ...(typeof eventObj.metadata?.orderId === 'string'
        ? { orderId: eventObj.metadata.orderId }
        : {}),
    };
  }

  // Razorpay HMAC-SHA256 verification on raw Buffer
  if (!env.RAZORPAY_WEBHOOK_SECRET) {
    throw new AppError(
      500,
      'INTERNAL_ERROR',
      'Razorpay webhook secret is not configured'
    );
  }

  const sigHeader = headers['x-razorpay-signature'];
  const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
  if (!signature) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Missing x-razorpay-signature header');
  }

  const expectedHex = crypto
    .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');

  if (!timingSafeHexCompare(expectedHex, signature)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid Razorpay webhook signature');
  }

  let parsed: RazorpayWebhookBody;
  try {
    parsed = JSON.parse(rawBody.toString('utf8')) as RazorpayWebhookBody;
  } catch {
    throw new AppError(400, 'VALIDATION_ERROR', 'Malformed webhook JSON payload');
  }

  const rawEventType = parsed.event ?? 'unknown';
  const paymentEntity = parsed.payload?.payment?.entity;
  const orderEntity = parsed.payload?.order?.entity;
  const paymentIntentId = paymentEntity?.order_id ?? orderEntity?.id;
  const orderId = paymentEntity?.notes?.orderId ?? orderEntity?.notes?.orderId;

  const eventIdHeader = headers['x-razorpay-event-id'];
  const headerEventId = Array.isArray(eventIdHeader) ? eventIdHeader[0] : eventIdHeader;
  const fallbackEventId = `${rawEventType}:${paymentEntity?.id ?? orderEntity?.id ?? 'unknown'}:${String(parsed.created_at ?? 0)}`;
  const eventId =
    headerEventId && headerEventId.length > 0 ? headerEventId : fallbackEventId;

  let outcome: VerifiedWebhookEvent['outcome'] = 'IGNORED';
  if (rawEventType === 'payment.captured' || rawEventType === 'order.paid') {
    outcome = 'SUCCEEDED';
  } else if (rawEventType === 'payment.failed') {
    outcome = 'FAILED';
  }

  return {
    eventId,
    gateway: 'RAZORPAY',
    rawEventType,
    outcome,
    ...(paymentIntentId ? { paymentIntentId } : {}),
    ...(orderId ? { orderId } : {}),
  };
}

export async function refundGatewayPayment(
  input: RefundPaymentInput
): Promise<{ refundId: string }> {
  if (input.gateway === 'STRIPE') {
    const stripe = getStripeClient();
    const refund = await stripe.refunds.create({
      payment_intent: input.paymentIntentId,
      amount: input.amount,
    });
    return { refundId: refund.id };
  }

  const razorpay = getRazorpayClient();
  const payments = await razorpay.orders.fetchPayments(input.paymentIntentId);
  const capturedPayment = payments.items.find((p) => p.status === 'captured');
  if (!capturedPayment) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'No captured Razorpay payment found for refund'
    );
  }
  const refund = await razorpay.payments.refund(capturedPayment.id, {
    amount: input.amount,
  });
  return { refundId: refund.id };
}
