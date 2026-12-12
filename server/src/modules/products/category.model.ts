import mongoose, { type HydratedDocument, Schema, type Types } from 'mongoose';

export interface ICategory {
  name: string;
  slug: string;
  parentId?: Types.ObjectId;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type CategoryDocument = HydratedDocument<ICategory>;

const categorySchema = new Schema<ICategory>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 120,
    },
    parentId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: false,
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

categorySchema.index({ slug: 1 }, { unique: true });

export const Category = mongoose.model<ICategory>('Category', categorySchema);
