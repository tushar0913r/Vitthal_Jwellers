import { Types, type FilterQuery, type SortOrder } from 'mongoose';
import * as cloudinaryAdapter from '../../config/cloudinary.js';
import { isValidImageMagicBytes } from '../../middlewares/upload.js';
import { AppError } from '../../utils/AppError.js';
import { Category, type ICategory } from './category.model.js';
import { Product, type IProduct } from './product.model.js';
import type {
  CreateCategoryInput,
  CreateProductInput,
  ListAdminProductsQuery,
  ListProductsQuery,
  UpdateCategoryInput,
  UpdateProductInput,
} from './product.schema.js';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const PROJECTION_CARD =
  'name slug basePrice images averageRating numReviews variants.stock isFeatured createdAt';

export async function listPublicCategories(): Promise<
  Array<ICategory & { _id: Types.ObjectId }>
> {
  return Category.find({ isActive: true })
    .select('name slug parentId isActive')
    .sort({ name: 1 })
    .lean();
}

export async function listAdminCategories(): Promise<
  Array<ICategory & { _id: Types.ObjectId }>
> {
  return Category.find().sort({ name: 1 }).lean();
}

export async function createCategory(
  input: CreateCategoryInput
): Promise<ICategory & { _id: Types.ObjectId }> {
  const slug = input.slug ?? slugify(input.name);
  if (input.parentId) {
    const parent = await Category.findById(input.parentId).select('_id').lean();
    if (!parent) {
      throw new AppError(404, 'NOT_FOUND', 'Parent category not found');
    }
  }

  const created = await Category.create({
    name: input.name,
    slug,
    ...(input.parentId ? { parentId: new Types.ObjectId(input.parentId) } : {}),
    isActive: input.isActive,
  });

  return created.toObject();
}

export async function updateCategory(
  categoryId: string,
  input: UpdateCategoryInput
): Promise<ICategory & { _id: Types.ObjectId }> {
  if (input.parentId) {
    if (input.parentId === categoryId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Category cannot be its own parent');
    }
    const parent = await Category.findById(input.parentId).select('_id').lean();
    if (!parent) {
      throw new AppError(404, 'NOT_FOUND', 'Parent category not found');
    }
  }

  const updateSet: Record<string, unknown> = {};
  const updateUnset: Record<string, 1> = {};

  if (input.name !== undefined) updateSet.name = input.name;
  if (input.slug !== undefined) updateSet.slug = input.slug;
  if (input.isActive !== undefined) updateSet.isActive = input.isActive;
  if (input.parentId === null) {
    updateUnset.parentId = 1;
  } else if (input.parentId !== undefined) {
    updateSet.parentId = new Types.ObjectId(input.parentId);
  }

  const updateDoc: Record<string, unknown> = {};
  if (Object.keys(updateSet).length > 0) updateDoc.$set = updateSet;
  if (Object.keys(updateUnset).length > 0) updateDoc.$unset = updateUnset;

  const updated = await Category.findByIdAndUpdate(categoryId, updateDoc, {
    new: true,
    runValidators: true,
  }).lean();

  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Category not found');
  }

  return updated;
}

export async function getHomeCatalog(): Promise<{
  categories: Array<ICategory & { _id: Types.ObjectId }>;
  featured: Array<Partial<IProduct> & { _id: Types.ObjectId }>;
  bestSellers: Array<Partial<IProduct> & { _id: Types.ObjectId }>;
  newest: Array<Partial<IProduct> & { _id: Types.ObjectId }>;
}> {
  const [
    categories,
    featured,
    taggedBestSellers,
    fallbackBestSellers,
    taggedNewest,
    fallbackNewest,
  ] = await Promise.all([
    Category.find({ isActive: true })
      .select('name slug parentId')
      .sort({ name: 1 })
      .limit(12)
      .lean(),
    Product.find({
      isActive: true,
      $or: [{ homeSections: 'featured' }, { isFeatured: true }],
    })
      .select(PROJECTION_CARD)
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    Product.find({ isActive: true, homeSections: 'best_sellers' })
      .select(PROJECTION_CARD)
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    Product.find({ isActive: true })
      .select(PROJECTION_CARD)
      .sort({ numReviews: -1, averageRating: -1 })
      .limit(8)
      .lean(),
    Product.find({ isActive: true, homeSections: 'newest' })
      .select(PROJECTION_CARD)
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    Product.find({ isActive: true })
      .select(PROJECTION_CARD)
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
  ]);

  const mergeSection = (
    tagged: Array<Partial<IProduct> & { _id: Types.ObjectId }>,
    fallback: Array<Partial<IProduct> & { _id: Types.ObjectId }>
  ) => {
    const seen = new Set(tagged.map((p) => p._id.toString()));
    const combined = [...tagged];
    for (const item of fallback) {
      if (combined.length >= 8) break;
      if (!seen.has(item._id.toString())) {
        seen.add(item._id.toString());
        combined.push(item);
      }
    }
    return combined.slice(0, 8);
  };

  return {
    categories,
    featured,
    bestSellers: mergeSection(taggedBestSellers, fallbackBestSellers),
    newest: mergeSection(taggedNewest, fallbackNewest),
  };
}

export async function listProducts(query: ListProductsQuery): Promise<{
  products: Array<Partial<IProduct> & { _id: Types.ObjectId }>;
  totalItems: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const filter: FilterQuery<IProduct> = { isActive: true };

  if (query.q) {
    filter.$text = { $search: query.q };
  }

  if (query.category) {
    if (Types.ObjectId.isValid(query.category)) {
      filter.categoryId = new Types.ObjectId(query.category);
    } else {
      const cat = await Category.findOne({
        slug: query.category.toLowerCase(),
        isActive: true,
      })
        .select('_id')
        .lean();
      if (!cat) {
        return {
          products: [],
          totalItems: 0,
          page: query.page,
          limit: query.limit,
          totalPages: 1,
        };
      }
      filter.categoryId = cat._id;
    }
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const priceFilter: { $gte?: number; $lte?: number } = {};
    if (query.minPrice !== undefined) priceFilter.$gte = query.minPrice;
    if (query.maxPrice !== undefined) priceFilter.$lte = query.maxPrice;
    filter.basePrice = priceFilter;
  }

  if (query.minRating !== undefined) {
    filter.averageRating = { $gte: query.minRating };
  }

  if (query.inStock) {
    filter['variants.stock'] = { $gt: 0 };
  }

  const sortMap: Record<ListProductsQuery['sort'], Record<string, SortOrder>> = {
    price_asc: { basePrice: 1, _id: 1 },
    price_desc: { basePrice: -1, _id: 1 },
    rating: { averageRating: -1, numReviews: -1, _id: 1 },
    newest: { createdAt: -1, _id: 1 },
  };

  const skip = (query.page - 1) * query.limit;

  const [products, totalItems] = await Promise.all([
    Product.find(filter)
      .select(
        'name slug basePrice images averageRating numReviews variants categoryId isFeatured createdAt'
      )
      .sort(sortMap[query.sort])
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Product.countDocuments(filter),
  ]);

  return {
    products,
    totalItems,
    page: query.page,
    limit: query.limit,
    totalPages: Math.max(1, Math.ceil(totalItems / query.limit)),
  };
}

export async function getProductBySlug(slug: string): Promise<{
  product: IProduct & { _id: Types.ObjectId };
  relatedProducts: Array<Partial<IProduct> & { _id: Types.ObjectId }>;
}> {
  const product = await Product.findOne({ slug: slug.toLowerCase(), isActive: true })
    .populate('categoryId', 'name slug')
    .lean();

  if (!product) {
    throw new AppError(404, 'NOT_FOUND', 'Product not found');
  }

  const categoryRef = product.categoryId as unknown as
    { _id: Types.ObjectId } | Types.ObjectId;
  const categoryObjectId = '_id' in categoryRef ? categoryRef._id : categoryRef;

  const relatedProducts = await Product.find({
    categoryId: categoryObjectId,
    _id: { $ne: product._id },
    isActive: true,
  })
    .select(PROJECTION_CARD)
    .sort({ averageRating: -1, createdAt: -1 })
    .limit(4)
    .lean();

  return { product, relatedProducts };
}

export async function listAdminProducts(query: ListAdminProductsQuery): Promise<{
  products: Array<IProduct & { _id: Types.ObjectId }>;
  totalItems: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const filter: FilterQuery<IProduct> = {};
  if (!query.includeInactive) {
    filter.isActive = true;
  }
  if (query.lowStockOnly) {
    filter['variants.stock'] = { $lte: 5 };
  }
  if (query.q) {
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { 'variants.sku': { $regex: escaped, $options: 'i' } },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [products, totalItems] = await Promise.all([
    Product.find(filter)
      .populate('categoryId', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Product.countDocuments(filter),
  ]);

  return {
    products,
    totalItems,
    page: query.page,
    limit: query.limit,
    totalPages: Math.max(1, Math.ceil(totalItems / query.limit)),
  };
}

export async function createProduct(
  input: CreateProductInput
): Promise<IProduct & { _id: Types.ObjectId }> {
  const category = await Category.findById(input.categoryId).select('_id').lean();
  if (!category) {
    throw new AppError(404, 'NOT_FOUND', 'Category not found');
  }

  const skus = input.variants.map((v) => v.sku.toUpperCase());
  if (new Set(skus).size !== skus.length) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Duplicate SKU found in product variants'
    );
  }

  const slug = input.slug ?? slugify(input.name);
  const basePrice = Math.min(...input.variants.map((v) => v.price));

  const homeSections = input.homeSections;
  const isFeatured = input.isFeatured || homeSections.includes('featured');

  const created = await Product.create({
    name: input.name,
    slug,
    description: input.description,
    categoryId: new Types.ObjectId(input.categoryId),
    basePrice,
    variants: input.variants.map((v) => ({
      ...(v._id ? { _id: new Types.ObjectId(v._id) } : {}),
      sku: v.sku,
      attributes: v.attributes,
      price: v.price,
      stock: v.stock,
    })),
    images: input.images,
    isFeatured,
    homeSections,
    isActive: input.isActive,
  });

  return created.toObject();
}

export async function updateProduct(
  productId: string,
  input: UpdateProductInput
): Promise<IProduct & { _id: Types.ObjectId }> {
  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError(404, 'NOT_FOUND', 'Product not found');
  }

  if (input.categoryId !== undefined) {
    const category = await Category.findById(input.categoryId).select('_id').lean();
    if (!category) {
      throw new AppError(404, 'NOT_FOUND', 'Category not found');
    }
    product.categoryId = new Types.ObjectId(input.categoryId);
  }

  if (input.name !== undefined) product.name = input.name;
  if (input.slug !== undefined) product.slug = input.slug;
  if (input.description !== undefined) product.description = input.description;
  if (input.isFeatured !== undefined) product.isFeatured = input.isFeatured;
  if (input.homeSections !== undefined) {
    product.homeSections = input.homeSections;
    product.isFeatured = input.homeSections.includes('featured');
  }
  if (input.isActive !== undefined) product.isActive = input.isActive;

  if (input.variants !== undefined) {
    const skus = input.variants.map((v) => v.sku.toUpperCase());
    if (new Set(skus).size !== skus.length) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Duplicate SKU found in product variants'
      );
    }
    product.set(
      'variants',
      input.variants.map((v) => ({
        _id: v._id ? new Types.ObjectId(v._id) : new Types.ObjectId(),
        sku: v.sku,
        attributes: v.attributes,
        price: v.price,
        stock: v.stock,
      }))
    );
    product.basePrice = Math.min(...input.variants.map((v) => v.price));
  }

  await product.save();
  return product.toObject();
}

export async function softDeleteProduct(
  productId: string
): Promise<IProduct & { _id: Types.ObjectId }> {
  const updated = await Product.findByIdAndUpdate(
    productId,
    { $set: { isActive: false } },
    { new: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Product not found');
  }

  return updated;
}

export async function updateVariantStock(
  productId: string,
  variantId: string,
  stock: number
): Promise<IProduct & { _id: Types.ObjectId }> {
  const updated = await Product.findOneAndUpdate(
    { _id: productId, 'variants._id': variantId },
    { $set: { 'variants.$.stock': stock } },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Product or variant not found');
  }

  return updated;
}

export async function uploadProductImages(
  productId: string,
  files: Express.Multer.File[],
  altOverride?: string
): Promise<IProduct & { _id: Types.ObjectId }> {
  if (files.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'At least one image file is required');
  }

  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError(404, 'NOT_FOUND', 'Product not found');
  }

  for (const file of files) {
    if (!isValidImageMagicBytes(file.buffer, file.mimetype)) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'File contents do not match an allowed JPEG, PNG, or WebP signature'
      );
    }
  }

  const uploadedImages = await Promise.all(
    files.map(async (file) => {
      const result = await cloudinaryAdapter.uploadBufferToCloudinary(
        file.buffer,
        'mern-ecommerce/products'
      );
      return {
        url: result.url,
        publicId: result.publicId,
        alt: altOverride && altOverride.length > 0 ? altOverride : product.name,
      };
    })
  );

  product.images.push(...uploadedImages);
  await product.save();
  return product.toObject();
}

export async function deleteProductImage(
  productId: string,
  publicId: string
): Promise<IProduct & { _id: Types.ObjectId }> {
  const decodedPublicId = decodeURIComponent(publicId);
  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError(404, 'NOT_FOUND', 'Product not found');
  }

  const imageExists = product.images.some((img) => img.publicId === decodedPublicId);
  if (!imageExists) {
    throw new AppError(404, 'NOT_FOUND', 'Image not found on this product');
  }

  await cloudinaryAdapter.deleteFromCloudinary(decodedPublicId);
  product.images = product.images.filter((img) => img.publicId !== decodedPublicId);
  await product.save();
  return product.toObject();
}
