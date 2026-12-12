import crypto from 'node:crypto';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import * as paymentAdapter from '../config/payment.js';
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

async function createUserAndToken(
  email: string,
  role: 'customer' | 'admin' = 'customer'
): Promise<{ accessToken: string; userId: string; addressId?: string }> {
  await request(app)
    .post('/api/auth/register')
    .send({
      name: role === 'admin' ? 'Admin Reviewer' : 'Verified Buyer',
      email,
      password: 'Password123',
    });
  if (role === 'admin') {
    await User.updateOne({ email }, { $set: { role: 'admin' } });
  }
  const loginRes = await request(app).post('/api/auth/login').send({
    email,
    password: 'Password123',
  });
  const loginBody = asBody<{ accessToken: string; user: { id: string } }>(loginRes.body);
  const accessToken = loginBody.data.accessToken;

  if (role === 'admin') {
    return { accessToken, userId: loginBody.data.user.id };
  }

  const addrRes = await request(app)
    .post('/api/users/me/addresses')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({
      fullName: 'Verified Buyer',
      phone: '+919999999999',
      line1: '221B Baker Street',
      city: 'Bengaluru',
      state: 'KA',
      postalCode: '560001',
      country: 'India',
      isDefault: true,
    });
  const addressId = asBody<{ addresses: Array<{ id: string }> }>(addrRes.body).data
    .addresses[0]?.id;

  return { accessToken, userId: loginBody.data.user.id, addressId };
}

async function createPaidOrder(
  buyerToken: string,
  addressId: string,
  productId: string,
  variantId: string,
  intentId: string
): Promise<{ orderId: string; grandTotal: number }> {
  await request(app)
    .post('/api/cart/items')
    .set('Authorization', `Bearer ${buyerToken}`)
    .send({ productId, variantId, quantity: 1 });

  vi.spyOn(paymentAdapter, 'createPaymentIntent').mockResolvedValueOnce({
    paymentIntentId: intentId,
    gatewayOrderId: intentId,
    amount: 1000,
    currency: 'INR',
  });

  const checkoutRes = await request(app)
    .post('/api/orders/checkout')
    .set('Authorization', `Bearer ${buyerToken}`)
    .send({
      shippingAddressId: addressId,
      paymentGateway: 'RAZORPAY',
    });
  expect(checkoutRes.status).toBe(201);
  const checkoutBody = asBody<{
    order: { _id: string; pricing: { grandTotal: number } };
  }>(checkoutRes.body);
  const orderId = checkoutBody.data.order._id;
  const grandTotal = checkoutBody.data.order.pricing.grandTotal;

  const rawBody = JSON.stringify({
    event: 'payment.captured',
    created_at: 1733900000,
    payload: {
      payment: {
        entity: {
          id: `pay_${intentId}`,
          order_id: intentId,
          notes: { orderId },
        },
      },
    },
  });
  const sig = crypto
    .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
    .update(Buffer.from(rawBody, 'utf8'))
    .digest('hex');

  const whRes = await request(app)
    .post('/api/webhooks/razorpay')
    .set('Content-Type', 'application/json')
    .set('x-razorpay-signature', sig)
    .set('x-razorpay-event-id', `evt_${intentId}`)
    .send(rawBody);
  expect(whRes.status).toBe(200);

  return { orderId, grandTotal };
}

describe('Phase 4: Order Lifecycle State Machine, Refunds, PDF Invoices & Verified Reviews', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces strict order state transitions, streams PDFKit invoice, and unlocks verified-buyer reviews on DELIVERED', async () => {
    const admin = await createUserAndToken('p4-admin@example.com', 'admin');
    const buyer1 = await createUserAndToken('p4-buyer1@example.com', 'customer');
    const buyer2 = await createUserAndToken('p4-buyer2@example.com', 'customer');
    const outsider = await createUserAndToken('p4-outsider@example.com', 'customer');

    const catRes = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'Peripherals' });
    const catId = asBody<{ category: { _id: string } }>(catRes.body).data.category._id;

    const prodRes = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Ergonomic Split Keyboard',
        description: 'Columnar split mechanical keyboard with tenting kit.',
        categoryId: catId,
        variants: [
          {
            sku: 'PER-SPLT-01',
            attributes: { switch: 'Silent Tactile' },
            price: 350000,
            stock: 8,
          },
        ],
      });
    const product = asBody<{
      product: { _id: string; variants: Array<{ _id: string }> };
    }>(prodRes.body).data.product;
    const productId = product._id;
    const variantId = product.variants[0]?._id ?? '';

    const { orderId } = await createPaidOrder(
      buyer1.accessToken,
      buyer1.addressId ?? '',
      productId,
      variantId,
      'order_rp_p4_01'
    );

    // Non-owner cannot view order or download invoice -> 403
    const outsiderOrderRes = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${outsider.accessToken}`);
    expect(outsiderOrderRes.status).toBe(403);

    const outsiderInvoiceRes = await request(app)
      .get(`/api/orders/${orderId}/invoice`)
      .set('Authorization', `Bearer ${outsider.accessToken}`);
    expect(outsiderInvoiceRes.status).toBe(403);

    // Owner downloads PDFKit invoice for PAID order -> valid %PDF- binary
    const invoiceRes = await request(app)
      .get(`/api/orders/${orderId}/invoice`)
      .set('Authorization', `Bearer ${buyer1.accessToken}`);
    expect(invoiceRes.status).toBe(200);
    expect(invoiceRes.headers['content-type']).toContain('application/pdf');
    expect(invoiceRes.body instanceof Buffer).toBe(true);
    expect((invoiceRes.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // Invalid state transition PAID -> DELIVERED rejected with 400
    const skipToDelivered = await request(app)
      .patch(`/api/admin/orders/${orderId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ orderStatus: 'DELIVERED' });
    expect(skipToDelivered.status).toBe(400);
    expect(asBody<null>(skipToDelivered.body).error?.code).toBe(
      'INVALID_STATE_TRANSITION'
    );

    // PAID -> PROCESSING
    const procRes = await request(app)
      .patch(`/api/admin/orders/${orderId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ orderStatus: 'PROCESSING' });
    expect(procRes.status).toBe(200);

    // PROCESSING -> SHIPPED requires trackingNumber + courierName
    const missingTrackRes = await request(app)
      .patch(`/api/admin/orders/${orderId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ orderStatus: 'SHIPPED' });
    expect(missingTrackRes.status).toBe(400);

    const shipRes = await request(app)
      .patch(`/api/admin/orders/${orderId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        orderStatus: 'SHIPPED',
        courierName: 'BlueDart',
        trackingNumber: 'BD-99887766',
      });
    expect(shipRes.status).toBe(200);

    // Unverified buyer & buyer before DELIVERED cannot review -> 403
    const earlyReview = await request(app)
      .post(`/api/products/${productId}/reviews`)
      .set('Authorization', `Bearer ${buyer1.accessToken}`)
      .send({ rating: 5, comment: 'Waiting for delivery still.' });
    expect(earlyReview.status).toBe(403);

    const outsiderReview = await request(app)
      .post(`/api/products/${productId}/reviews`)
      .set('Authorization', `Bearer ${outsider.accessToken}`)
      .send({ rating: 1, comment: 'Never bought this product!' });
    expect(outsiderReview.status).toBe(403);

    // SHIPPED -> DELIVERED unlocks review eligibility
    const deliverRes = await request(app)
      .patch(`/api/admin/orders/${orderId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ orderStatus: 'DELIVERED' });
    expect(deliverRes.status).toBe(200);

    // Verify shipping & delivery emails were emitted
    const subjects = getCapturedTestEmails().map((e) => e.subject);
    expect(subjects.some((s) => s.startsWith('Order Shipped:'))).toBe(true);
    expect(subjects.some((s) => s.startsWith('Order Delivered:'))).toBe(true);

    // Buyer 1 submits 5-star review
    const rev1Res = await request(app)
      .post(`/api/products/${productId}/reviews`)
      .set('Authorization', `Bearer ${buyer1.accessToken}`)
      .send({ rating: 5, comment: 'Superb tactile switches and solid build!' });
    expect(rev1Res.status).toBe(201);
    expect(
      asBody<{ productRating: { averageRating: number; numReviews: number } }>(
        rev1Res.body
      ).data.productRating
    ).toEqual({ averageRating: 5, numReviews: 1 });

    // Duplicate review by same user -> 409 CONFLICT
    const dupRev = await request(app)
      .post(`/api/products/${productId}/reviews`)
      .set('Authorization', `Bearer ${buyer1.accessToken}`)
      .send({ rating: 4, comment: 'Trying to review a second time.' });
    expect(dupRev.status).toBe(409);

    // Buyer 2 completes purchase -> DELIVERED -> submits 4-star review -> avg 4.5
    const order2 = await createPaidOrder(
      buyer2.accessToken,
      buyer2.addressId ?? '',
      productId,
      variantId,
      'order_rp_p4_02'
    );
    await request(app)
      .patch(`/api/admin/orders/${order2.orderId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ orderStatus: 'PROCESSING' });
    await request(app)
      .patch(`/api/admin/orders/${order2.orderId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        orderStatus: 'SHIPPED',
        courierName: 'Delhivery',
        trackingNumber: 'DLV-123456',
      });
    await request(app)
      .patch(`/api/admin/orders/${order2.orderId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ orderStatus: 'DELIVERED' });

    const rev2Res = await request(app)
      .post(`/api/products/${productId}/reviews`)
      .set('Authorization', `Bearer ${buyer2.accessToken}`)
      .send({ rating: 4, comment: 'Great ergonomics, slight learning curve.' });
    expect(rev2Res.status).toBe(201);

    const updatedProd = await Product.findById(productId).lean();
    expect(updatedProd?.averageRating).toBe(4.5);
    expect(updatedProd?.numReviews).toBe(2);

    // Public GET reviews lists both reviews
    const listRevRes = await request(app).get(`/api/products/${productId}/reviews`);
    expect(listRevRes.status).toBe(200);
    expect(asBody<{ reviews: unknown[] }>(listRevRes.body).data.reviews).toHaveLength(2);
  });

  it('cancels PAID order by customer, triggers gateway refund, restores variant stock, and enforces terminal states', async () => {
    const admin = await createUserAndToken('p4-ref-admin@example.com', 'admin');
    const buyer = await createUserAndToken('p4-ref-buyer@example.com', 'customer');

    const catRes = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'Monitors' });
    const catId = asBody<{ category: { _id: string } }>(catRes.body).data.category._id;

    const prodRes = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: '4K OLED Monitor',
        description: '32-inch 240Hz QD-OLED reference monitor.',
        categoryId: catId,
        variants: [
          {
            sku: 'MON-OLED-32',
            attributes: { size: '32 inch' },
            price: 800000,
            stock: 5,
          },
        ],
      });
    const product = asBody<{
      product: { _id: string; variants: Array<{ _id: string }> };
    }>(prodRes.body).data.product;
    const productId = product._id;
    const variantId = product.variants[0]?._id ?? '';

    const { orderId, grandTotal } = await createPaidOrder(
      buyer.accessToken,
      buyer.addressId ?? '',
      productId,
      variantId,
      'order_rp_p4_refund'
    );

    // Stock decremented from 5 to 4
    expect((await Product.findById(productId).lean())?.variants[0]?.stock).toBe(4);

    const refundSpy = vi
      .spyOn(paymentAdapter, 'refundGatewayPayment')
      .mockResolvedValueOnce({ refundId: 'rfnd_test_001' });

    const cancelRes = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${buyer.accessToken}`);

    const cancelBody = asBody<{
      order: { orderStatus: string; paymentStatus: string };
    }>(cancelRes.body);
    expect(cancelRes.status).toBe(200);
    expect(cancelBody.data.order.orderStatus).toBe('CANCELLED');
    expect(cancelBody.data.order.paymentStatus).toBe('REFUNDED');
    expect(refundSpy).toHaveBeenCalledWith({
      gateway: 'RAZORPAY',
      paymentIntentId: 'order_rp_p4_refund',
      amount: grandTotal,
    });

    // Stock restored back to 5 and refund email sent
    expect((await Product.findById(productId).lean())?.variants[0]?.stock).toBe(5);
    expect(
      getCapturedTestEmails().some((e) => e.subject.startsWith('Refund Processed:'))
    ).toBe(true);

    // Terminal state CANCELLED rejects further transitions
    const postCancelTransition = await request(app)
      .patch(`/api/admin/orders/${orderId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ orderStatus: 'PROCESSING' });
    expect(postCancelTransition.status).toBe(400);
    expect(asBody<null>(postCancelTransition.body).error?.code).toBe(
      'INVALID_STATE_TRANSITION'
    );

    // Customer history endpoint lists the order
    const myOrdersRes = await request(app)
      .get('/api/orders/me')
      .set('Authorization', `Bearer ${buyer.accessToken}`);
    expect(myOrdersRes.status).toBe(200);
    expect(asBody<{ orders: unknown[] }>(myOrdersRes.body).data.orders).toHaveLength(1);
  });
});
