import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { reviewRouter } from '../reviews/review.routes.js';
import * as productController from './product.controller.js';
import { listProductsQuerySchema, productSlugParamSchema } from './product.schema.js';

export const productRouter = Router();

productRouter.get('/home', productController.getHomeCatalog);
productRouter.get('/', validate(listProductsQuerySchema), productController.listProducts);
productRouter.use('/:productId/reviews', reviewRouter);
productRouter.get(
  '/:slug',
  validate(productSlugParamSchema),
  productController.getProductBySlug
);
