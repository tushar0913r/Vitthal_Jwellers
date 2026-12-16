import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import * as cloudinaryAdapter from '../config/cloudinary.js';
import { Cart } from '../modules/cart/cart.model.js';
import { User } from '../modules/users/user.model.js';
import { seedDatabase } from '../scripts/seed.js';

const app = createApp();

interface ApiBody<T = unknown> {
  success: boolean;
  message: string;
  data: T;
  meta?: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
  error?: {
    code: string;
    message: string;
  };
}

function asBody<T>(raw: unknown): ApiBody<T> {
  return raw as ApiBody<T>;
}

async function createAndLoginUser(
  email: string,
  role: 'customer' | 'admin' = 'customer'
): Promise<{ accessToken: string; userId: string }> {
  await request(app)
    .post('/api/auth/register')
    .send({
      name: role === 'admin' ? 'Admin User' : 'Shopper User',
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
  const body = asBody<{ accessToken: string; user: { id: string } }>(loginRes.body);
  return {
    accessToken: body.data.accessToken,
    userId: body.data.user.id,
  };
}

interface ProductDto {
  _id: string;
  name: string;
  slug: string;
  basePrice: number;
  isActive: boolean;
  images: Array<{ url: string; publicId: string; alt: string }>;
  variants: Array<{
    _id: string;
    sku: string;
    price: number;
    stock: number;
    attributes: Record<string, string>;
  }>;
}

describe('Phase 2: Catalog, Media Upload, Wishlist, Cart & Seed', () => {
  it('enforces admin RBAC, computes integer basePrice, updates variant stock, and soft-deletes products', async () => {
    const customer = await createAndLoginUser('cust-p2@example.com', 'customer');
    const admin = await createAndLoginUser('admin-p2@example.com', 'admin');

    // Customer cannot create categories or products
    const custCatRes = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ name: 'Bridal Sets' });
    expect(custCatRes.status).toBe(403);

    // Admin creates category
    const catRes = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'Audio Gear' });
    const catBody = asBody<{ category: { _id: string; slug: string } }>(catRes.body);
    expect(catRes.status).toBe(201);
    const categoryId = catBody.data.category._id;

    // Admin creates multi-variant product; basePrice is min(variant.price)
    const prodRes = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Reference Monitor Speaker',
        description: 'Active studio reference monitor with planar tweeter.',
        categoryId,
        isFeatured: true,
        variants: [
          {
            sku: 'MON-STD-BLK',
            attributes: { color: 'Black' },
            price: 2599900,
            stock: 10,
          },
          {
            sku: 'MON-PRO-SLV',
            attributes: { color: 'Silver' },
            price: 2999900,
            stock: 3,
          },
        ],
      });
    const prodBody = asBody<{ product: ProductDto }>(prodRes.body);
    expect(prodRes.status).toBe(201);
    expect(prodBody.data.product.basePrice).toBe(2599900);
    const productId = prodBody.data.product._id;
    const secondVariantId = prodBody.data.product.variants[1]?._id ?? '';

    // Inline variant stock update & low-stock query
    const stockRes = await request(app)
      .patch(`/api/admin/products/${productId}/variants/${secondVariantId}/stock`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ stock: 2 });
    const stockBody = asBody<{ product: ProductDto }>(stockRes.body);
    expect(stockRes.status).toBe(200);
    expect(stockBody.data.product.variants[1]?.stock).toBe(2);

    const lowStockRes = await request(app)
      .get('/api/admin/products')
      .query({ lowStockOnly: 'true' })
      .set('Authorization', `Bearer ${admin.accessToken}`);
    const lowStockBody = asBody<{ products: ProductDto[] }>(lowStockRes.body);
    expect(lowStockRes.status).toBe(200);
    expect(lowStockBody.data.products).toHaveLength(1);

    // Soft-delete hides product from public storefront while preserving DB record
    const deleteRes = await request(app)
      .delete(`/api/admin/products/${productId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    const deleteBody = asBody<{ product: ProductDto }>(deleteRes.body);
    expect(deleteRes.status).toBe(200);
    expect(deleteBody.data.product.isActive).toBe(false);

    const pdpAfterDelete = await request(app).get(
      '/api/products/reference-monitor-speaker'
    );
    expect(pdpAfterDelete.status).toBe(404);
  });

  it('validates image MIME/magic bytes and uploads/deletes Cloudinary assets', async () => {
    const admin = await createAndLoginUser('media-admin@example.com', 'admin');
    const catRes = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'Cameras' });
    const catId = asBody<{ category: { _id: string } }>(catRes.body).data.category._id;

    const prodRes = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Mirrorless Camera',
        description: 'Full frame mirrorless camera body with dual card slots.',
        categoryId: catId,
        variants: [
          {
            sku: 'CAM-BODY-01',
            attributes: { kit: 'Body Only' },
            price: 12999900,
            stock: 4,
          },
        ],
      });
    const productId = asBody<{ product: ProductDto }>(prodRes.body).data.product._id;

    // Disallowed MIME type rejected
    const badMimeRes = await request(app)
      .post(`/api/admin/products/${productId}/images`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .attach('images', Buffer.from('plain text'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });
    expect(badMimeRes.status).toBe(400);

    // Spoofed PNG header rejected by magic bytes check
    const spoofedPngRes = await request(app)
      .post(`/api/admin/products/${productId}/images`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .attach('images', Buffer.from('not-a-real-png-buffer-content'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(spoofedPngRes.status).toBe(400);

    // Valid PNG magic header mocked through Cloudinary adapter
    const uploadSpy = vi
      .spyOn(cloudinaryAdapter, 'uploadBufferToCloudinary')
      .mockResolvedValueOnce({
        url: 'https://res.cloudinary.com/test/image/upload/v1/cam.png',
        publicId: 'mern-ecommerce/products/cam-1',
      });
    const deleteSpy = vi
      .spyOn(cloudinaryAdapter, 'deleteFromCloudinary')
      .mockResolvedValueOnce();

    const validPngBuffer = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const uploadRes = await request(app)
      .post(`/api/admin/products/${productId}/images`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .attach('images', validPngBuffer, {
        filename: 'cam.png',
        contentType: 'image/png',
      });
    const uploadBody = asBody<{ product: ProductDto }>(uploadRes.body);
    expect(uploadRes.status).toBe(200);
    expect(uploadSpy).toHaveBeenCalledTimes(1);
    expect(uploadBody.data.product.images).toHaveLength(1);
    expect(uploadBody.data.product.images[0]?.publicId).toBe(
      'mern-ecommerce/products/cam-1'
    );

    const encodedId = encodeURIComponent('mern-ecommerce/products/cam-1');
    const delImgRes = await request(app)
      .delete(`/api/admin/products/${productId}/images/${encodedId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    const delImgBody = asBody<{ product: ProductDto }>(delImgRes.body);
    expect(delImgRes.status).toBe(200);
    expect(deleteSpy).toHaveBeenCalledWith('mern-ecommerce/products/cam-1');
    expect(delImgBody.data.product.images).toHaveLength(0);

    uploadSpy.mockRestore();
    deleteSpy.mockRestore();
  });

  it('supports storefront search, facet filtering, sorting, PDP related products, and wishlist', async () => {
    const seedSummary = await seedDatabase();
    expect(seedSummary.productCount).toBe(8);

    // Home projections
    const homeRes = await request(app).get('/api/products/home');
    const homeBody = asBody<{
      categories: Array<{ slug: string }>;
      featured: ProductDto[];
      bestSellers: ProductDto[];
      newest: ProductDto[];
    }>(homeRes.body);
    expect(homeRes.status).toBe(200);
    expect(homeBody.data.categories.length).toBe(4);
    expect(homeBody.data.featured.length).toBeGreaterThan(0);

    // Text search + price range + inStock + sort
    const searchRes = await request(app).get('/api/products').query({
      q: 'kundan',
      category: 'bangles',
      minPrice: '500000',
      maxPrice: '2000000',
      inStock: 'true',
      sort: 'price_asc',
    });
    const searchBody = asBody<{ products: ProductDto[] }>(searchRes.body);
    expect(searchRes.status).toBe(200);
    expect(searchBody.data.products.length).toBeGreaterThanOrEqual(1);

    // PDP + related products
    const pdpRes = await request(app).get('/api/products/kundan-gold-heritage-bangles');
    const pdpBody = asBody<{
      product: ProductDto;
      relatedProducts: ProductDto[];
    }>(pdpRes.body);
    expect(pdpRes.status).toBe(200);
    expect(pdpBody.data.product.variants).toHaveLength(2);
    expect(pdpBody.data.relatedProducts.length).toBeGreaterThanOrEqual(1);

    // Wishlist toggle & variant projection for Move to Cart
    const shopper = await createAndLoginUser('wish-user@example.com');
    const prodId = pdpBody.data.product._id;

    const addWish = await request(app)
      .post(`/api/users/me/wishlist/${prodId}`)
      .set('Authorization', `Bearer ${shopper.accessToken}`);
    expect(addWish.status).toBe(200);
    const wishProducts = asBody<{ wishlist: ProductDto[] }>(addWish.body).data.wishlist;
    expect(wishProducts).toHaveLength(1);
    expect(wishProducts[0]?.variants[0]?._id).toBeDefined();
    expect(wishProducts[0]?.variants[0]?.sku).toBe('VJ-BNG-KND-24');

    const removeWish = await request(app)
      .delete(`/api/users/me/wishlist/${prodId}`)
      .set('Authorization', `Bearer ${shopper.accessToken}`);
    expect(removeWish.status).toBe(200);
    expect(
      asBody<{ wishlist: ProductDto[] }>(removeWish.body).data.wishlist
    ).toHaveLength(0);
  });

  it('hydrates live product prices in Cart without storing prices, enforces stock, and merges guest carts', async () => {
    const admin = await createAndLoginUser('cart-admin@example.com', 'admin');
    const shopper = await createAndLoginUser('cart-shopper@example.com', 'customer');

    const catRes = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'Wearables' });
    const catId = asBody<{ category: { _id: string } }>(catRes.body).data.category._id;

    const prodRes = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Smart Fitness Band',
        description: 'OLED wrist wearable with continuous heart rate monitoring.',
        categoryId: catId,
        variants: [
          {
            sku: 'WEAR-BND-01',
            attributes: { color: 'Obsidian' },
            price: 399900,
            stock: 4,
          },
        ],
      });
    const product = asBody<{ product: ProductDto }>(prodRes.body).data.product;
    const productId = product._id;
    const variantId = product.variants[0]?._id ?? '';

    // Cannot add more than live stock
    const overStockRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${shopper.accessToken}`)
      .send({ productId, variantId, quantity: 5 });
    expect(overStockRes.status).toBe(409);
    expect(asBody<null>(overStockRes.body).error?.code).toBe('OUT_OF_STOCK');

    // Add 2 units to DB cart
    const addRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${shopper.accessToken}`)
      .send({ productId, variantId, quantity: 2 });
    const addBody = asBody<{
      cart: { items: Array<{ unitPrice: number; quantity: number }>; subtotal: number };
    }>(addRes.body);
    expect(addRes.status).toBe(200);
    expect(addBody.data.cart.subtotal).toBe(799800);

    // Verify Cart document in MongoDB stores NO price field
    const rawCart = await Cart.findOne({ userId: shopper.userId }).lean();
    expect(rawCart?.items[0]).not.toHaveProperty('price');
    expect(rawCart?.items[0]).not.toHaveProperty('unitPrice');

    // Merge guest cart (2 + 5 = 7 -> capped at live stock 4)
    const mergeRes = await request(app)
      .post('/api/cart/merge')
      .set('Authorization', `Bearer ${shopper.accessToken}`)
      .send({
        items: [{ productId, variantId, quantity: 5 }],
      });
    const mergeBody = asBody<{
      cart: { items: Array<{ quantity: number; unitPrice: number }>; subtotal: number };
    }>(mergeRes.body);
    expect(mergeRes.status).toBe(200);
    expect(mergeBody.data.cart.items[0]?.quantity).toBe(4);
    expect(mergeBody.data.cart.subtotal).toBe(1599600);

    // Admin updates variant price; GET /api/cart dynamically reflects live price
    await request(app)
      .patch(`/api/admin/products/${productId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        variants: [
          {
            _id: variantId,
            sku: 'WEAR-BND-01',
            attributes: { color: 'Obsidian' },
            price: 450000,
            stock: 4,
          },
        ],
      });

    const refreshedCartRes = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${shopper.accessToken}`);
    const refreshedCartBody = asBody<{
      cart: { items: Array<{ unitPrice: number }>; subtotal: number };
    }>(refreshedCartRes.body);
    expect(refreshedCartRes.status).toBe(200);
    expect(refreshedCartBody.data.cart.items[0]?.unitPrice).toBe(450000);
    expect(refreshedCartBody.data.cart.subtotal).toBe(1800000);
  });

  it('runs seedDatabase idempotently', async () => {
    const first = await seedDatabase();
    const second = await seedDatabase();
    expect(first.productCount).toBe(8);
    expect(second.productCount).toBe(8);
  });
});
