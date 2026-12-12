import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { createApp } from '../app.js';
import { Order } from '../modules/orders/order.model.js';
import { User } from '../modules/users/user.model.js';

const app = createApp();

interface ApiBody<T = unknown> {
  success: boolean;
  message: string;
  data: T;
  error?: { code: string; message: string };
}

function asBody<T>(raw: unknown): ApiBody<T> {
  return raw as ApiBody<T>;
}

describe('Phase 5: Admin $facet Analytics Aggregation', () => {
  it('enforces admin RBAC and returns KPIs, revenue trend, status breakdown, and top products', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Customer Analytics',
      email: 'cust-an@example.com',
      password: 'Password123',
    });
    const custLogin = await request(app).post('/api/auth/login').send({
      email: 'cust-an@example.com',
      password: 'Password123',
    });
    const custToken = asBody<{ accessToken: string; user: { id: string } }>(
      custLogin.body
    ).data;

    await request(app).post('/api/auth/register').send({
      name: 'Admin Analytics',
      email: 'admin-an@example.com',
      password: 'Password123',
    });
    await User.updateOne({ email: 'admin-an@example.com' }, { $set: { role: 'admin' } });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin-an@example.com',
      password: 'Password123',
    });
    const adminToken = asBody<{ accessToken: string }>(adminLogin.body).data.accessToken;

    const forbiddenRes = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${custToken.accessToken}`);
    expect(forbiddenRes.status).toBe(403);

    const prodA = new Types.ObjectId();
    const prodB = new Types.ObjectId();
    const variantId = new Types.ObjectId();
    const userId = new Types.ObjectId(custToken.user.id);
    const addr = {
      fullName: 'Test Buyer',
      phone: '+919999999999',
      line1: '1 Main St',
      city: 'Bengaluru',
      state: 'KA',
      postalCode: '560001',
      country: 'India',
    };

    await Order.create([
      {
        orderNumber: 'ORD-2026-AN0001',
        userId,
        items: [
          {
            productId: prodA,
            variantId,
            sku: 'SKU-A',
            name: 'Alpha Headphones',
            image: '',
            attributes: {},
            unitPrice: 100000,
            quantity: 2,
          },
        ],
        shippingAddress: addr,
        pricing: {
          subtotal: 200000,
          discount: 0,
          tax: 36000,
          shippingFee: 0,
          grandTotal: 236000,
        },
        paymentGateway: 'RAZORPAY',
        paymentIntentId: 'rp_an_1',
        paymentStatus: 'PAID',
        orderStatus: 'DELIVERED',
        expiresAt: new Date(Date.now() + 600000),
      },
      {
        orderNumber: 'ORD-2026-AN0002',
        userId,
        items: [
          {
            productId: prodB,
            variantId,
            sku: 'SKU-B',
            name: 'Beta Mouse',
            image: '',
            attributes: {},
            unitPrice: 50000,
            quantity: 1,
          },
        ],
        shippingAddress: addr,
        pricing: {
          subtotal: 50000,
          discount: 0,
          tax: 9000,
          shippingFee: 9900,
          grandTotal: 68900,
        },
        paymentGateway: 'RAZORPAY',
        paymentIntentId: 'rp_an_2',
        paymentStatus: 'PAID',
        orderStatus: 'PAID',
        expiresAt: new Date(Date.now() + 600000),
      },
      {
        orderNumber: 'ORD-2026-AN0003',
        userId,
        items: [
          {
            productId: prodB,
            variantId,
            sku: 'SKU-B',
            name: 'Beta Mouse',
            image: '',
            attributes: {},
            unitPrice: 50000,
            quantity: 1,
          },
        ],
        shippingAddress: addr,
        pricing: {
          subtotal: 50000,
          discount: 0,
          tax: 9000,
          shippingFee: 9900,
          grandTotal: 68900,
        },
        paymentGateway: 'RAZORPAY',
        paymentIntentId: 'rp_an_3',
        paymentStatus: 'FAILED',
        orderStatus: 'CANCELLED',
        expiresAt: new Date(Date.now() + 600000),
      },
    ]);

    const res = await request(app)
      .get('/api/admin/analytics')
      .query({ range: '30d' })
      .set('Authorization', `Bearer ${adminToken}`);

    const body = asBody<{
      range: string;
      kpis: { totalRevenue: number; paidOrdersCount: number; averageOrderValue: number };
      revenueTrend: Array<{ period: string; revenue: number; orders: number }>;
      statusBreakdown: Array<{ status: string; count: number }>;
      topProducts: Array<{
        productId: string;
        name: string;
        unitsSold: number;
        revenue: number;
      }>;
    }>(res.body);

    expect(res.status).toBe(200);
    expect(body.data.kpis).toEqual({
      totalRevenue: 304900,
      paidOrdersCount: 2,
      averageOrderValue: 152450,
    });
    expect(body.data.revenueTrend.length).toBeGreaterThanOrEqual(1);
    expect(body.data.statusBreakdown).toEqual(
      expect.arrayContaining([
        { status: 'DELIVERED', count: 1 },
        { status: 'PAID', count: 1 },
        { status: 'CANCELLED', count: 1 },
      ])
    );
    expect(body.data.topProducts[0]?.name).toBe('Alpha Headphones');
    expect(body.data.topProducts[0]?.unitsSold).toBe(2);
  });
});
