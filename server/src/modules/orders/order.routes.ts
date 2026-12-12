import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { checkoutRateLimiter } from '../../middlewares/rateLimit.js';
import { validate } from '../../middlewares/validate.js';
import * as orderController from './order.controller.js';
import {
  checkoutSchema,
  listMyOrdersSchema,
  orderIdParamSchema,
} from './order.schema.js';

export const orderRouter = Router();

orderRouter.use(authenticate);

orderRouter.post(
  '/checkout',
  checkoutRateLimiter,
  validate(checkoutSchema),
  orderController.checkout
);

orderRouter.get('/me', validate(listMyOrdersSchema), orderController.listMyOrders);

orderRouter.get('/:id', validate(orderIdParamSchema), orderController.getOrderById);

orderRouter.post(
  '/:id/cancel',
  validate(orderIdParamSchema),
  orderController.cancelOrder
);

orderRouter.get(
  '/:id/invoice',
  validate(orderIdParamSchema),
  orderController.downloadInvoice
);
