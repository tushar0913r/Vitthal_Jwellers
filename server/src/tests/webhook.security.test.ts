import crypto from 'node:crypto';
import Stripe from 'stripe';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import * as paymentAdapter from '../config/payment.js';
import { Cart } from '../modules/cart/cart.model.js';
import { Order } from '../modules/orders/order.model.js';
import { Product } from '../modules/products/product.model.js';
import { User } from '../modules/users/user.model.js';
import { getCapturedTestEmails } from '../utils/mailer.js';

const app = createApp();

interface ApiBody<T = unknown> {
  success: boolean;
  message: string;
  data: T;
  error?: {
    code: string;
    message: string;
  };
}

function asBody<T>(raw: unknown): ApiBody<T> {
  return raw as ApiBody<T>;
}

async function seedOrderPendingCheckout(gateway: 'RAZORPAY' | 'STRIPE'): Promise<{
  orderId: string;
  userId: string;
  productId: string;
  paymentIntentId: string;
}> {
  const suffix = gateway.toLowerCase();
  await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Webhook Admin',
      email: `wh-admin-${suffix}@example.com`,
      password: 'Password123',
    });
  await User.updateOne(
    { email: `wh-admin-${suffix}@example.com` },
    { $set: { role: 'admin' } }
  );
  const adminLogin = await request(app)
    .post('/api/auth/login')
    .send({
      email: `wh-admin-${suffix}@example.com`,
      password: 'Password123',
    });
  const adminToken = asBody<{ accessToken: string }>(adminLogin.body).data.accessToken;

  const catRes = await request(app)
    .post('/api/admin/categories')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: `WH Category ${suffix}` });
  const catId = asBody<{ category: { _id: string } }>(catRes.body).data.category._id;

  const prodRes = await request(app)
    .post('/api/admin/products')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: `WH Product ${suffix}`,
      description: 'Product used for webhook verification tests.',
      categoryId: catId,
      variants: [
        {
          sku: `WH-SKU-${suffix.toUpperCase()}`,
          attributes: { edition: 'Standard' },
          price: 150000,
          stock: 6,
        },
      ],
    });
  const product = asBody<{
    product: { _id: string; variants: Array<{ _id: string }> };
  }>(prodRes.body).data.product;
  const productId = product._id;
  const variantId = product.variants[0]?._id ?? '';

  await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Webhook Buyer',
      email: `wh-buyer-${suffix}@example.com`,
      password: 'Password123',
    });
  const buyerLogin = await request(app)
    .post('/api/auth/login')
    .send({
      email: `wh-buyer-${suffix}@example.com`,
      password: 'Password123',
    });
  const buyerBody = asBody<{ accessToken: string; user: { id: string } }>(
    buyerLogin.body
  );
  const buyerToken = buyerBody.data.accessToken;
  const userId = buyerBody.data.user.id;

  const addrRes = await request(app)
    .post('/api/users/me/addresses')
    .set('Authorization', `Bearer ${buyerToken}`)
    .send({
      fullName: 'Webhook Buyer',
      phone: '+919999999999',
      line1: '10 Webhook Way',
      city: 'Delhi',
      state: 'DL',
      postalCode: '110001',
      country: 'India',
      isDefault: true,
    });
  const addressId =
    asBody<{ addresses: Array<{ id: string }> }>(addrRes.body).data.addresses[0]?.id ??
    '';

  await request(app)
    .post('/api/cart/items')
    .set('Authorization', `Bearer ${buyerToken}`)
    .send({ productId, variantId, quantity: 2 });

  const mockIntentId = gateway === 'RAZORPAY' ? 'order_rp_wh_123' : 'pi_stripe_wh_456';
  vi.spyOn(paymentAdapter, 'createPaymentIntent').mockResolvedValueOnce({
    paymentIntentId: mockIntentId,
    amount: 1000,
    currency: gateway === 'RAZORPAY' ? 'INR' : 'USD',
  });

  const checkoutRes = await request(app)
    .post('/api/orders/checkout')
    .set('Authorization', `Bearer ${buyerToken}`)
    .send({
      shippingAddressId: addressId,
      paymentGateway: gateway,
    });
  expect(checkoutRes.status).toBe(201);
  const orderId = asBody<{ order: { _id: string } }>(checkoutRes.body).data.order._id;

  return { orderId, userId, productId, paymentIntentId: mockIntentId };
}

describe('Phase 3: Webhook HMAC Security, Idempotency & Stock Rollback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects invalid HMAC signatures with 400 for both Razorpay and Stripe', async () => {
    const payload = JSON.stringify({ event: 'payment.captured' });

    const rpBadRes = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'invalid_hmac_hex_signature')
      .send(payload);
    expect(rpBadRes.status).toBe(400);
    expect(asBody<null>(rpBadRes.body).error?.code).toBe('VALIDATION_ERROR');

    const stripeBadRes = await request(app)
      .post('/api/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('stripe-signature', 't=123456789,v1=invalid_signature')
      .send(payload);
    expect(stripeBadRes.status).toBe(400);
    expect(asBody<null>(stripeBadRes.body).error?.code).toBe('VALIDATION_ERROR');
  });

  it('processes valid Razorpay payment.captured webhook once and treats duplicate eventId as 200 no-op', async () => {
    const { orderId, userId, paymentIntentId } =
      await seedOrderPendingCheckout('RAZORPAY');

    const rawBody = JSON.stringify({
      event: 'payment.captured',
      created_at: 1733900000,
      payload: {
        payment: {
          entity: {
            id: 'pay_rp_001',
            order_id: paymentIntentId,
            notes: { orderId },
          },
        },
      },
    });

    const validSignature = crypto
      .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
      .update(Buffer.from(rawBody, 'utf8'))
      .digest('hex');

    const firstRes = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', validSignature)
      .set('x-razorpay-event-id', 'evt_rp_unique_001')
      .send(rawBody);

    const firstBody = asBody<{ duplicate: boolean; outcome: string }>(firstRes.body);
    expect(firstRes.status).toBe(200);
    expect(firstBody.data.duplicate).toBe(false);
    expect(firstBody.data.outcome).toBe('SUCCEEDED');

    const paidOrder = await Order.findById(orderId).lean();
    expect(paidOrder?.paymentStatus).toBe('PAID');
    expect(paidOrder?.orderStatus).toBe('PAID');
    expect(paidOrder?.statusHistory).toHaveLength(2);

    // Cart cleared and confirmation email sent once
    const cartAfter = await Cart.findOne({ userId }).lean();
    expect(cartAfter?.items).toHaveLength(0);
    const confirmationEmailsAfterFirst = getCapturedTestEmails().filter((e) =>
      e.subject.startsWith('Order Confirmed:')
    );
    expect(confirmationEmailsAfterFirst).toHaveLength(1);

    // Duplicate delivery returns 200 no-op without sending a second email or mutating history
    const dupRes = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', validSignature)
      .set('x-razorpay-event-id', 'evt_rp_unique_001')
      .send(rawBody);

    const dupBody = asBody<{ duplicate: boolean }>(dupRes.body);
    expect(dupRes.status).toBe(200);
    expect(dupBody.data.duplicate).toBe(true);
    const confirmationEmailsAfterDup = getCapturedTestEmails().filter((e) =>
      e.subject.startsWith('Order Confirmed:')
    );
    expect(confirmationEmailsAfterDup).toHaveLength(1);
    expect((await Order.findById(orderId).lean())?.statusHistory).toHaveLength(2);
  });

  it('verifies Stripe raw-body webhook for failed payment and restores variant stock atomically', async () => {
    const { orderId, productId, paymentIntentId } =
      await seedOrderPendingCheckout('STRIPE');

    // Stock after checkout reservation: 6 - 2 = 4
    expect((await Product.findById(productId).lean())?.variants[0]?.stock).toBe(4);

    const stripePayload = JSON.stringify({
      id: 'evt_stripe_fail_001',
      object: 'event',
      type: 'payment_intent.payment_failed',
      data: {
        object: {
          id: paymentIntentId,
          object: 'payment_intent',
          metadata: { orderId },
        },
      },
    });

    const stripe = new Stripe(env.STRIPE_SECRET_KEY);
    const sigHeader = stripe.webhooks.generateTestHeaderString({
      payload: stripePayload,
      secret: env.STRIPE_WEBHOOK_SECRET,
    });

    const res = await request(app)
      .post('/api/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('stripe-signature', sigHeader)
      .send(stripePayload);

    expect(res.status).toBe(200);
    expect(asBody<{ outcome: string }>(res.body).data.outcome).toBe('FAILED');

    const cancelledOrder = await Order.findById(orderId).lean();
    expect(cancelledOrder?.paymentStatus).toBe('FAILED');
    expect(cancelledOrder?.orderStatus).toBe('CANCELLED');

    // Variant stock restored back to 6
    expect((await Product.findById(productId).lean())?.variants[0]?.stock).toBe(6);
  });
});
