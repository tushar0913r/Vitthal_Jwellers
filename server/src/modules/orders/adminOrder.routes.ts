import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import * as orderController from './order.controller.js';
import { adminUpdateOrderStatusSchema, listAdminOrdersSchema } from './order.schema.js';

export const adminOrderRouter = Router();

adminOrderRouter.use(authenticate, authorize('admin'));

adminOrderRouter.get(
  '/',
  validate(listAdminOrdersSchema),
  orderController.listAdminOrders
);

adminOrderRouter.patch(
  '/:id',
  validate(adminUpdateOrderStatusSchema),
  orderController.adminUpdateOrderStatus
);
