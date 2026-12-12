import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import * as paymentAdapter from '../config/payment.js';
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

describe('Phase 3: Server-Authoritative Pricing & Snapshot Immutability', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('ignores client-tampered prices/totals/statuses and computes integer grandTotal server-side', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Pricing Admin',
      email: 'pricing-admin@example.com',
      password: 'Password123',
    });
    await User.updateOne(
      { email: 'pricing-admin@example.com' },
      { $set: { role: 'admin' } }
    );
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'pricing-admin@example.com',
      password: 'Password123',
    });
    const adminToken = asBody<{ accessToken: string }>(adminLogin.body).data.accessToken;

    const catRes = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Audio' });
    const catId = asBody<{ category: { _id: string } }>(catRes.body).data.category._id;

    // Unit price: 250,000 paise (2500.00). Qty 2 -> subtotal 500,000 paise.
    const prodRes = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Studio DAC',
        description: 'Balanced desktop digital-to-analog converter.',
        categoryId: catId,
        images: [
          {
            url: 'https://res.cloudinary.com/demo/image/upload/v1/dac.jpg',
            publicId: 'test/dac',
            alt: 'Studio DAC',
          },
        ],
        variants: [
          {
            sku: 'AUD-DAC-01',
            attributes: { finish: 'Anodized Black' },
            price: 250000,
            stock: 10,
          },
        ],
      });
    const product = asBody<{
      product: { _id: string; variants: Array<{ _id: string }> };
    }>(prodRes.body).data.product;
    const productId = product._id;
    const variantId = product.variants[0]?._id ?? '';

    // Coupon: 20% off capped at 50,000 paise -> discount = 50,000
    // Taxable = 500,000 - 50,000 = 450,000
    // Tax (18% = 1800 bps) = 81,000
    // Shipping (taxable 450,000 < 500,000 threshold) = 9,900
    // Authoritative grandTotal = 450,000 + 81,000 + 9,900 = 540,900
    await request(app)
      .post('/api/admin/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'SAVE20CAP',
        discountType: 'PERCENT',
        discountValue: 20,
        maxDiscountCap: 50000,
        minCartSubtotal: 100000,
        maxGlobalUses: 100,
        maxUsesPerUser: 2,
        expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      });

    await request(app).post('/api/auth/register').send({
      name: 'Tamper User',
      email: 'tamper@example.com',
      password: 'Password123',
    });
    const userLogin = await request(app).post('/api/auth/login').send({
      email: 'tamper@example.com',
      password: 'Password123',
    });
    const userToken = asBody<{ accessToken: string }>(userLogin.body).data.accessToken;

    const addrRes = await request(app)
      .post('/api/users/me/addresses')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        fullName: 'Tamper User',
        phone: '+919999999999',
        line1: '10 Security Lane',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'India',
        isDefault: true,
      });
    const addressId =
      asBody<{ addresses: Array<{ id: string }> }>(addrRes.body).data.addresses[0]?.id ??
      '';

    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ productId, variantId, quantity: 2 });

    // Dry-run coupon validation matches authoritative pricing
    const validateRes = await request(app)
      .post('/api/coupons/validate')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ couponCode: 'SAVE20CAP' });
    const validateBody = asBody<{
      valid: boolean;
      pricing: {
        subtotal: number;
        discount: number;
        tax: number;
        shippingFee: number;
        grandTotal: number;
      };
    }>(validateRes.body);
    expect(validateRes.status).toBe(200);
    expect(validateBody.data.pricing).toEqual({
      subtotal: 500000,
      couponCode: 'SAVE20CAP',
      discount: 50000,
      tax: 81000,
      shippingFee: 9900,
      grandTotal: 540900,
    });

    const intentSpy = vi
      .spyOn(paymentAdapter, 'createPaymentIntent')
      .mockResolvedValueOnce({
        paymentIntentId: 'order_rp_tamper_1',
        gatewayOrderId: 'order_rp_tamper_1',
        amount: 540900,
        currency: 'INR',
      });

    // Attacker injects forged pricing & payment status into checkout body
    const checkoutRes = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        shippingAddressId: addressId,
        couponCode: 'SAVE20CAP',
        paymentGateway: 'RAZORPAY',
        unitPrice: 1,
        subtotal: 2,
        discount: 999999,
        tax: 0,
        shippingFee: 0,
        grandTotal: 1,
        paymentStatus: 'PAID',
        orderStatus: 'DELIVERED',
      });

    expect(checkoutRes.status).toBe(201);
    const checkoutBody = asBody<{
      order: {
        pricing: {
          subtotal: number;
          discount: number;
          tax: number;
          shippingFee: number;
          grandTotal: number;
        };
        paymentStatus: string;
        orderStatus: string;
        items: Array<{
          name: string;
          sku: string;
          unitPrice: number;
          quantity: number;
        }>;
      };
    }>(checkoutRes.body);

    expect(checkoutBody.data.order.pricing.grandTotal).toBe(540900);
    expect(checkoutBody.data.order.pricing.discount).toBe(50000);
    expect(checkoutBody.data.order.pricing.tax).toBe(81000);
    expect(checkoutBody.data.order.pricing.shippingFee).toBe(9900);
    expect(checkoutBody.data.order.paymentStatus).toBe('PENDING');
    expect(checkoutBody.data.order.orderStatus).toBe('PENDING');
    expect(checkoutBody.data.order.items[0]?.unitPrice).toBe(250000);
    expect(checkoutBody.data.order.items[0]?.sku).toBe('AUD-DAC-01');
    expect(intentSpy).toHaveBeenCalledWith(expect.objectContaining({ amount: 540900 }));
  });
});
