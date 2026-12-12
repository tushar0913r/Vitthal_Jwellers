import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import * as productController from './product.controller.js';
import { createCategorySchema, updateCategorySchema } from './product.schema.js';

export const adminCategoryRouter = Router();

adminCategoryRouter.use(authenticate, authorize('admin'));

adminCategoryRouter.get('/', productController.listAdminCategories);
adminCategoryRouter.post(
  '/',
  validate(createCategorySchema),
  productController.createCategory
);
adminCategoryRouter.patch(
  '/:id',
  validate(updateCategorySchema),
  productController.updateCategory
);
