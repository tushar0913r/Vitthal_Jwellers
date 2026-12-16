import { z } from 'zod';

const objectIdString = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource ID format');
const slugRule = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(180)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug must be lowercase alphanumeric with hyphens'
  );

export const createCategorySchema = {
  body: z.object({
    name: z.string().trim().min(2).max(100),
    slug: slugRule.optional(),
    parentId: objectIdString.optional(),
    isActive: z.boolean().optional().default(true),
  }),
};

export const updateCategorySchema = {
  params: z.object({ id: objectIdString }),
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      slug: slugRule.optional(),
      parentId: objectIdString.nullable().optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
};

const variantInputSchema = z.object({
  _id: objectIdString.optional(),
  sku: z.string().trim().min(2).max(64).toUpperCase(),
  attributes: z.record(z.string().trim().min(1), z.string().trim().min(1)),
  price: z.number().int().min(0),
  stock: z.number().int().min(0),
});

const productImageInputSchema = z.object({
  url: z.string().url(),
  publicId: z.string().trim().min(1),
  alt: z.string().trim().min(1).max(200),
});

const homeSectionSchema = z.enum(['featured', 'best_sellers', 'newest']);

export const createProductSchema = {
  body: z.object({
    name: z.string().trim().min(2).max(200),
    slug: slugRule.optional(),
    description: z.string().trim().min(10).max(5000),
    categoryId: objectIdString,
    variants: z.array(variantInputSchema).min(1, 'At least one variant is required'),
    images: z.array(productImageInputSchema).optional().default([]),
    isFeatured: z.boolean().optional().default(false),
    homeSections: z.array(homeSectionSchema).optional().default([]),
    isActive: z.boolean().optional().default(true),
  }),
};

export const updateProductSchema = {
  params: z.object({ id: objectIdString }),
  body: z
    .object({
      name: z.string().trim().min(2).max(200).optional(),
      slug: slugRule.optional(),
      description: z.string().trim().min(10).max(5000).optional(),
      categoryId: objectIdString.optional(),
      variants: z.array(variantInputSchema).min(1).optional(),
      isFeatured: z.boolean().optional(),
      homeSections: z.array(homeSectionSchema).optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
};

export const productIdParamSchema = {
  params: z.object({ id: objectIdString }),
};

export const productSlugParamSchema = {
  params: z.object({ slug: z.string().trim().min(1).max(220).toLowerCase() }),
};

export const updateVariantStockSchema = {
  params: z.object({
    id: objectIdString,
    vid: objectIdString,
  }),
  body: z.object({
    stock: z.number().int().min(0),
  }),
};

export const uploadProductImagesSchema = {
  params: z.object({ id: objectIdString }),
  body: z.object({
    alt: z.string().trim().max(200).optional(),
  }),
};

export const deleteProductImageSchema = {
  params: z.object({
    id: objectIdString,
    publicId: z.string().trim().min(1),
  }),
};

export const listProductsQuerySchema = {
  query: z.object({
    q: z.string().trim().max(100).optional(),
    category: z.string().trim().max(120).optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    inStock: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => val === 'true'),
    sort: z
      .enum(['price_asc', 'price_desc', 'newest', 'rating'])
      .optional()
      .default('newest'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  }),
};

export const listAdminProductsQuerySchema = {
  query: z.object({
    q: z.string().trim().max(100).optional(),
    includeInactive: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => val === 'true'),
    lowStockOnly: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => val === 'true'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
};

export type CreateCategoryInput = z.infer<typeof createCategorySchema.body>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema.body>;
export type CreateProductInput = z.infer<typeof createProductSchema.body>;
export type UpdateProductInput = z.infer<typeof updateProductSchema.body>;
export type UpdateVariantStockInput = z.infer<typeof updateVariantStockSchema.body>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema.query>;
export type ListAdminProductsQuery = z.infer<typeof listAdminProductsQuerySchema.query>;
