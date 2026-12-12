import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { sanitizeRequest } from './middlewares/sanitize.js';
import { adminAnalyticsRouter } from './modules/analytics/analytics.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { cartRouter } from './modules/cart/cart.routes.js';
import { adminCouponRouter } from './modules/coupons/adminCoupon.routes.js';
import { couponRouter } from './modules/coupons/coupon.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { adminOrderRouter } from './modules/orders/adminOrder.routes.js';
import { orderRouter } from './modules/orders/order.routes.js';
import { adminCategoryRouter } from './modules/products/adminCategory.routes.js';
import { adminProductRouter } from './modules/products/adminProduct.routes.js';
import { categoryRouter } from './modules/products/category.routes.js';
import { productRouter } from './modules/products/product.routes.js';
import { adminUserRouter } from './modules/users/adminUser.routes.js';
import { userRouter } from './modules/users/user.routes.js';
import { webhookRouter } from './modules/webhooks/webhook.routes.js';

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', 1);

  // 1. Webhook raw-body routes MUST mount BEFORE express.json() for HMAC-SHA256 verification
  app.use('/api/webhooks', express.raw({ type: 'application/json' }), webhookRouter);

  // 2. Security headers
  app.use(helmet());

  // 3. Strict CORS allowlist with credentials
  app.use(
    cors({
      origin: env.ALLOWED_ORIGINS,
      credentials: true,
    })
  );

  // 4. Body & cookie parsing
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // 5. NoSQL operator sanitization
  app.use(sanitizeRequest);

  // 6. Application routes (rate limiters & Zod validation applied per route)
  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/users', userRouter);
  app.use('/api/categories', categoryRouter);
  app.use('/api/products', productRouter);
  app.use('/api/cart', cartRouter);
  app.use('/api/coupons', couponRouter);
  app.use('/api/orders', orderRouter);
  app.use('/api/admin/users', adminUserRouter);
  app.use('/api/admin/categories', adminCategoryRouter);
  app.use('/api/admin/products', adminProductRouter);
  app.use('/api/admin/coupons', adminCouponRouter);
  app.use('/api/admin/orders', adminOrderRouter);
  app.use('/api/admin/analytics', adminAnalyticsRouter);

  // 7. 404 catch-all and centralized error handler
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
