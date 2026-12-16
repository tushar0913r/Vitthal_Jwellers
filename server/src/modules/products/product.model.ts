import mongoose, { type HydratedDocument, Schema, type Types } from 'mongoose';

export interface IVariant {
  _id: Types.ObjectId;
  sku: string;
  attributes: Record<string, string>;
  price: number;
  stock: number;
}

export interface IProductImage {
  url: string;
  publicId: string;
  alt: string;
}

export type HomeSection = 'featured' | 'best_sellers' | 'newest';

export interface IProduct {
  name: string;
  slug: string;
  description: string;
  categoryId: Types.ObjectId;
  basePrice: number;
  variants: Types.DocumentArray<IVariant>;
  images: IProductImage[];
  averageRating: number;
  numReviews: number;
  isFeatured: boolean;
  homeSections: HomeSection[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type ProductDocument = HydratedDocument<IProduct>;

const variantSchema = new Schema<IVariant>(
  {
    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 64,
    },
    attributes: {
      type: Schema.Types.Mixed,
      required: true,
      default: {},
    },
    price: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Variant price must be an integer in smallest currency unit',
      },
    },
    stock: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Variant stock must be an integer >= 0',
      },
    },
  },
  { _id: true }
);

const productImageSchema = new Schema<IProductImage>(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    alt: { type: String, required: true, trim: true, maxlength: 200 },
  },
  { _id: false }
);

const productSchema = new Schema<IProduct>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 200,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 220,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
    },
    basePrice: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'basePrice must be an integer in smallest currency unit',
      },
    },
    variants: {
      type: [variantSchema],
      required: true,
      validate: {
        validator: (arr: IVariant[]): boolean => arr.length >= 1,
        message: 'Product must contain at least one variant',
      },
    },
    images: {
      type: [productImageSchema],
      default: [],
    },
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    numReviews: {
      type: Number,
      default: 0,
      min: 0,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    homeSections: {
      type: [String],
      enum: ['featured', 'best_sellers', 'newest'],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

productSchema.pre('validate', function (next) {
  if (this.variants.length > 0) {
    this.basePrice = Math.min(...this.variants.map((v) => v.price));
  }
  next();
});

productSchema.index({ slug: 1 }, { unique: true });
productSchema.index({ categoryId: 1, basePrice: 1, isActive: 1 });
productSchema.index({ name: 'text', description: 'text' });
productSchema.index({ 'variants.sku': 1 }, { unique: true, sparse: true });

export const Product = mongoose.model<IProduct>('Product', productSchema);
