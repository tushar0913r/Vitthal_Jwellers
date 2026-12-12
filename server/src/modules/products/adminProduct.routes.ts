import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { imageUpload } from '../../middlewares/upload.js';
import { validate } from '../../middlewares/validate.js';
import * as productController from './product.controller.js';
import {
  createProductSchema,
  deleteProductImageSchema,
  listAdminProductsQuerySchema,
  productIdParamSchema,
  updateProductSchema,
  updateVariantStockSchema,
  uploadProductImagesSchema,
} from './product.schema.js';

export const adminProductRouter = Router();

adminProductRouter.use(authenticate, authorize('admin'));

adminProductRouter.get(
  '/',
  validate(listAdminProductsQuerySchema),
  productController.listAdminProducts
);

adminProductRouter.post(
  '/',
  validate(createProductSchema),
  productController.createProduct
);

adminProductRouter.patch(
  '/:id',
  validate(updateProductSchema),
  productController.updateProduct
);

adminProductRouter.delete(
  '/:id',
  validate(productIdParamSchema),
  productController.softDeleteProduct
);

adminProductRouter.patch(
  '/:id/variants/:vid/stock',
  validate(updateVariantStockSchema),
  productController.updateVariantStock
);

adminProductRouter.post(
  '/:id/images',
  imageUpload.array('images', 5),
  validate(uploadProductImagesSchema),
  productController.uploadProductImages
);

adminProductRouter.delete(
  '/:id/images/:publicId',
  validate(deleteProductImageSchema),
  productController.deleteProductImage
);
