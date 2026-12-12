import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import * as paymentAdapter from '../config/payment.js';
import { reapExpiredPendingOrders } from '../jobs/abandonedOrderReaper.js';
import { Coupon } from '../modules/coupons/coupon.model.js';
import { Order } from '../modules/orders/order.model.js';
import { Product } from '../modules/products/product.model.js';
import { User } from '../modules/users/user.model.js';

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

async function setupCustomerWithAddress(email: string): Promise<{
  accessToken: string;
  userId: string;
  addressId: string;
}> {
  await request(app).post('/api/auth/register').send({
    name: 'Concurrent Buyer',
    email,
    password: 'Password123',
  });
  const loginRes = await request(app).post('/api/auth/login').send({
    email,
    password: 'Password123',
  });
  const loginBody = asBody<{ accessToken: string; user: { id: string } }>(loginRes.body);
  const accessToken = loginBody.data.accessToken;

  const addrRes = await request(app)
    .post('/api/users/me/addresses')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({
      fullName: 'Concurrent Buyer',
      phone: '+919999999999',
      line1: '100 Concurrency Ave',
      city: 'Bengaluru',
      state: 'KA',
      postalCode: '560001',
      country: 'India',
      isDefault: true,
    });
  const addrBody = asBody<{ addresses: Array<{ id: string }> }>(addrRes.body);
  return {
    accessToken,
    userId: loginBody.data.user.id,
    addressId: addrBody.data.addresses[0]?.id ?? '',
  };
}

describe('Phase 3: Checkout Concurrency & Abandoned Stock Reaper', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prevents overselling under simultaneous Promise.all checkouts when stock is 1', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Admin User',
      email: 'admin-conc@example.com',
      password: 'Password123',
    });
    await User.updateOne(
      { email: 'admin-conc@example.com' },
      { $set: { role: 'admin' } }
    );
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin-conc@example.com',
      password: 'Password123',
    });
    const adminToken = asBody<{ accessToken: string }>(adminLogin.body).data.accessToken;

    const catRes = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Limited Drops' });
    const catId = asBody<{ category: { _id: string } }>(catRes.body).data.category._id;

    const prodRes = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Limited Edition Sneaker',
        description: 'Single-unit limited drop sneaker.',
        categoryId: catId,
        variants: [
          {
            sku: 'DROP-SNK-01',
            attributes: { size: '10' },
            price: 120000,
            stock: 1,
          },
        ],
      });
    const product = asBody<{
      product: { _id: string; variants: Array<{ _id: string }> };
    }>(prodRes.body).data.product;
    const productId = product._id;
    const variantId = product.variants[0]?._id ?? '';

    const [buyerA, buyerB] = await Promise.all([
      setupCustomerWithAddress('buyer-a@example.com'),
      setupCustomerWithAddress('buyer-b@example.com'),
    ]);

    await Promise.all([
      request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${buyerA.accessToken}`)
        .send({ productId, variantId, quantity: 1 }),
      request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${buyerB.accessToken}`)
        .send({ productId, variantId, quantity: 1 }),
    ]);

    let intentCounter = 0;
    vi.spyOn(paymentAdapter, 'createPaymentIntent').mockImplementation((input) => {
      intentCounter += 1;
      return Promise.resolve({
        paymentIntentId: `order_rp_conc_${String(intentCounter)}`,
        gatewayOrderId: `order_rp_conc_${String(intentCounter)}`,
        amount: input.amount,
        currency: 'INR',
      });
    });

    const [resA, resB] = await Promise.all([
      request(app)
        .post('/api/orders/checkout')
        .set('Authorization', `Bearer ${buyerA.accessToken}`)
        .send({
          shippingAddressId: buyerA.addressId,
          paymentGateway: 'RAZORPAY',
        }),
      request(app)
        .post('/api/orders/checkout')
        .set('Authorization', `Bearer ${buyerB.accessToken}`)
        .send({
          shippingAddressId: buyerB.addressId,
          paymentGateway: 'RAZORPAY',
        }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const failedRes = resA.status === 409 ? resA : resB;
    expect(asBody<null>(failedRes.body).error?.code).toBe('OUT_OF_STOCK');

    const finalProduct = await Product.findById(productId).lean();
    expect(finalProduct?.variants[0]?.stock).toBe(0);

    const ordersCount = await Order.countDocuments();
    expect(ordersCount).toBe(1);
  });

  it('reaps expired PENDING orders and restores variant stock and coupon usage', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Admin Reaper',
      email: 'admin-reaper@example.com',
      password: 'Password123',
    });
    await User.updateOne(
      { email: 'admin-reaper@example.com' },
      { $set: { role: 'admin' } }
    );
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin-reaper@example.com',
      password: 'Password123',
    });
    const adminToken = asBody<{ accessToken: string }>(adminLogin.body).data.accessToken;

    const catRes = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Reaper Goods' });
    const catId = asBody<{ category: { _id: string } }>(catRes.body).data.category._id;

    const prodRes = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Chronograph Watch',
        description: 'Automatic chronograph timepiece.',
        categoryId: catId,
        variants: [
          {
            sku: 'REAP-WTCH-01',
            attributes: { dial: 'Blue' },
            price: 600000,
            stock: 5,
          },
        ],
      });
    const product = asBody<{
      product: { _id: string; variants: Array<{ _id: string }> };
    }>(prodRes.body).data.product;
    const productId = product._id;
    const variantId = product.variants[0]?._id ?? '';

    await request(app)
      .post('/api/admin/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'REAP500',
        discountType: 'FLAT',
        discountValue: 50000,
        minCartSubtotal: 100000,
        maxGlobalUses: 10,
        maxUsesPerUser: 1,
        expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      });

    const buyer = await setupCustomerWithAddress('reap-buyer@example.com');
    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${buyer.accessToken}`)
      .send({ productId, variantId, quantity: 2 });

    vi.spyOn(paymentAdapter, 'createPaymentIntent').mockResolvedValueOnce({
      paymentIntentId: 'pi_reap_test_1',
      clientSecret: 'cs_test_1',
      amount: 1000,
      currency: 'USD',
    });

    const checkoutRes = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${buyer.accessToken}`)
      .send({
        shippingAddressId: buyer.addressId,
        couponCode: 'REAP500',
        paymentGateway: 'STRIPE',
      });
    expect(checkoutRes.status).toBe(201);
    const orderId = asBody<{ order: { _id: string } }>(checkoutRes.body).data.order._id;

    // Stock should be 3 and coupon uses 1
    expect((await Product.findById(productId).lean())?.variants[0]?.stock).toBe(3);
    expect((await Coupon.findOne({ code: 'REAP500' }).lean())?.currentGlobalUses).toBe(1);

    // Expire the order manually and run the reaper
    await Order.updateOne(
      { _id: orderId },
      { $set: { expiresAt: new Date(Date.now() - 60_000) } }
    );

    const reaped = await reapExpiredPendingOrders();
    expect(reaped).toBe(1);

    const reapedOrder = await Order.findById(orderId).lean();
    expect(reapedOrder?.orderStatus).toBe('CANCELLED');
    expect(reapedOrder?.paymentStatus).toBe('FAILED');

    expect((await Product.findById(productId).lean())?.variants[0]?.stock).toBe(5);
    const couponAfter = await Coupon.findOne({ code: 'REAP500' }).lean();
    expect(couponAfter?.currentGlobalUses).toBe(0);
    expect(couponAfter?.usedBy).toHaveLength(0);
  });
});
