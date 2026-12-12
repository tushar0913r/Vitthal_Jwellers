import mongoose, { type HydratedDocument, Schema, type Types } from 'mongoose';

export type DiscountType = 'PERCENT' | 'FLAT';

export interface ICouponUsage {
  userId: Types.ObjectId;
  count: number;
}

export interface ICoupon {
  code: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountCap?: number;
  minCartSubtotal: number;
  maxGlobalUses: number;
  currentGlobalUses: number;
  maxUsesPerUser: number;
  usedBy: ICouponUsage[];
  expiresAt: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type CouponDocument = HydratedDocument<ICoupon>;

const couponUsageSchema = new Schema<ICouponUsage>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    count: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Coupon usage count must be an integer',
      },
    },
  },
  { _id: false }
);

const couponSchema = new Schema<ICoupon>(
  {
    code: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      minlength: 2,
      maxlength: 32,
    },
    discountType: {
      type: String,
      enum: ['PERCENT', 'FLAT'],
      required: true,
    },
    discountValue: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'discountValue must be an integer',
      },
    },
    maxDiscountCap: {
      type: Number,
      min: 1,
      validate: {
        validator: (val: number | undefined): boolean =>
          val === undefined || Number.isInteger(val),
        message: 'maxDiscountCap must be an integer',
      },
    },
    minCartSubtotal: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: 'minCartSubtotal must be an integer',
      },
    },
    maxGlobalUses: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'maxGlobalUses must be an integer',
      },
    },
    currentGlobalUses: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'currentGlobalUses must be an integer',
      },
    },
    maxUsesPerUser: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
      validate: {
        validator: Number.isInteger,
        message: 'maxUsesPerUser must be an integer',
      },
    },
    usedBy: {
      type: [couponUsageSchema],
      default: [],
    },
    expiresAt: {
      type: Date,
      required: true,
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

couponSchema.index({ code: 1 }, { unique: true });

export const Coupon = mongoose.model<ICoupon>('Coupon', couponSchema);
