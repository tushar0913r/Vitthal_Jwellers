import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import type {
  CreateCategoryInput,
  CreateProductInput,
  ListAdminProductsQuery,
  ListProductsQuery,
  UpdateCategoryInput,
  UpdateProductInput,
  UpdateVariantStockInput,
} from './product.schema.js';
import * as productService from './product.service.js';

export const listPublicCategories = asyncHandler(async (_req: Request, res: Response) => {
  const categories = await productService.listPublicCategories();
  sendSuccess(res, 200, 'Categories fetched', { categories });
});

export const listAdminCategories = asyncHandler(async (_req: Request, res: Response) => {
  const categories = await productService.listAdminCategories();
  sendSuccess(res, 200, 'Admin categories fetched', { categories });
});

export const createCategory = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as CreateCategoryInput;
  const category = await productService.createCategory(input);
  sendSuccess(res, 201, 'Category created', { category });
});

export const updateCategory = asyncHandler(async (req: Request, res: Response) => {
  const categoryId = req.params.id ?? '';
  const input = req.body as UpdateCategoryInput;
  const category = await productService.updateCategory(categoryId, input);
  sendSuccess(res, 200, 'Category updated', { category });
});

export const getHomeCatalog = asyncHandler(async (_req: Request, res: Response) => {
  const home = await productService.getHomeCatalog();
  sendSuccess(res, 200, 'Storefront home catalog fetched', home);
});

export const listProducts = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListProductsQuery;
  const result = await productService.listProducts(query);
  sendSuccess(
    res,
    200,
    'Products fetched',
    { products: result.products },
    {
      page: result.page,
      limit: result.limit,
      totalItems: result.totalItems,
      totalPages: result.totalPages,
    }
  );
});

export const getProductBySlug = asyncHandler(async (req: Request, res: Response) => {
  const slug = req.params.slug ?? '';
  const result = await productService.getProductBySlug(slug);
  sendSuccess(res, 200, 'Product fetched', result);
});

export const listAdminProducts = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListAdminProductsQuery;
  const result = await productService.listAdminProducts(query);
  sendSuccess(
    res,
    200,
    'Admin products fetched',
    { products: result.products },
    {
      page: result.page,
      limit: result.limit,
      totalItems: result.totalItems,
      totalPages: result.totalPages,
    }
  );
});

export const createProduct = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as CreateProductInput;
  const product = await productService.createProduct(input);
  sendSuccess(res, 201, 'Product created', { product });
});

export const updateProduct = asyncHandler(async (req: Request, res: Response) => {
  const productId = req.params.id ?? '';
  const input = req.body as UpdateProductInput;
  const product = await productService.updateProduct(productId, input);
  sendSuccess(res, 200, 'Product updated', { product });
});

export const softDeleteProduct = asyncHandler(async (req: Request, res: Response) => {
  const productId = req.params.id ?? '';
  const product = await productService.softDeleteProduct(productId);
  sendSuccess(res, 200, 'Product archived (soft-deleted)', { product });
});

export const updateVariantStock = asyncHandler(async (req: Request, res: Response) => {
  const productId = req.params.id ?? '';
  const variantId = req.params.vid ?? '';
  const { stock } = req.body as UpdateVariantStockInput;
  const product = await productService.updateVariantStock(productId, variantId, stock);
  sendSuccess(res, 200, 'Variant stock updated', { product });
});

export const uploadProductImages = asyncHandler(async (req: Request, res: Response) => {
  const productId = req.params.id ?? '';
  const files = Array.isArray(req.files) ? req.files : [];
  const body = req.body as { alt?: string };
  const product = await productService.uploadProductImages(productId, files, body.alt);
  sendSuccess(res, 200, 'Product images uploaded', { product });
});

export const deleteProductImage = asyncHandler(async (req: Request, res: Response) => {
  const productId = req.params.id ?? '';
  const publicId = req.params.publicId ?? req.params[0] ?? '';
  const product = await productService.deleteProductImage(productId, publicId);
  sendSuccess(res, 200, 'Product image deleted', { product });
});
