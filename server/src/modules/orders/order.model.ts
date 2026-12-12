import mongoose, { type HydratedDocument, Schema, type Types } from 'mongoose';
import type { PaymentGateway } from '../../config/payment.js';

export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
export type OrderStatus =
  'PENDING' | 'PAID' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'REFUNDED';

export interface IOrderItem {
  productId: Types.ObjectId;
  variantId: Types.ObjectId;
  sku: string;
  name: string;
  image: string;
  attributes: Record<string, string>;
  unitPrice: number;
  quantity: number;
}

export interface IOrderShippingAddress {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface IOrderPricing {
  subtotal: number;
  couponCode?: string;
  discount: number;
  tax: number;
  shippingFee: number;
  grandTotal: number;
}

export interface IOrderStatusHistoryEntry {
  status: OrderStatus;
  changedAt: Date;
  actorId?: Types.ObjectId;
  note?: string;
}

export interface IOrder {
  orderNumber: string;
  userId: Types.ObjectId;
  items: IOrderItem[];
  shippingAddress: IOrderShippingAddress;
  pricing: IOrderPricing;
  paymentGateway: PaymentGateway;
  paymentIntentId?: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  trackingNumber?: string;
  courierName?: string;
  expiresAt: Date;
  statusHistory: IOrderStatusHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

export type OrderDocument = HydratedDocument<IOrder>;

const integerValidator = {
  validator: Number.isInteger,
  message: 'Monetary and quantity values must be integers',
};

const orderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    variantId: { type: Schema.Types.ObjectId, required: true },
    sku: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    image: { type: String, trim: true, default: '' },
    attributes: { type: Schema.Types.Mixed, required: true, default: {} },
    unitPrice: { type: Number, required: true, min: 0, validate: integerValidator },
    quantity: { type: Number, required: true, min: 1, validate: integerValidator },
  },
  { _id: false }
);

const orderShippingAddressSchema = new Schema<IOrderShippingAddress>(
  {
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    line1: { type: String, required: true, trim: true },
    line2: { type: String, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    postalCode: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const orderPricingSchema = new Schema<IOrderPricing>(
  {
    subtotal: { type: Number, required: true, min: 0, validate: integerValidator },
    couponCode: { type: String, trim: true, uppercase: true },
    discount: { type: Number, required: true, min: 0, validate: integerValidator },
    tax: { type: Number, required: true, min: 0, validate: integerValidator },
    shippingFee: { type: Number, required: true, min: 0, validate: integerValidator },
    grandTotal: { type: Number, required: true, min: 0, validate: integerValidator },
  },
  { _id: false }
);

const statusHistorySchema = new Schema<IOrderStatusHistoryEntry>(
  {
    status: {
      type: String,
      enum: [
        'PENDING',
        'PAID',
        'PROCESSING',
        'SHIPPED',
        'DELIVERED',
        'CANCELLED',
        'REFUNDED',
      ],
      required: true,
    },
    changedAt: { type: Date, required: true, default: Date.now },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, trim: true, maxlength: 300 },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: {
      type: String,
      required: true,
      trim: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (arr: IOrderItem[]): boolean => arr.length >= 1,
        message: 'Order must contain at least one item',
      },
    },
    shippingAddress: {
      type: orderShippingAddressSchema,
      required: true,
    },
    pricing: {
      type: orderPricingSchema,
      required: true,
    },
    paymentGateway: {
      type: String,
      enum: ['RAZORPAY', 'STRIPE'],
      required: true,
    },
    paymentIntentId: {
      type: String,
      trim: true,
    },
    paymentStatus: {
      type: String,
      enum: ['PENDING', 'PAID', 'FAILED', 'REFUNDED'],
      required: true,
      default: 'PENDING',
    },
    orderStatus: {
      type: String,
      enum: [
        'PENDING',
        'PAID',
        'PROCESSING',
        'SHIPPED',
        'DELIVERED',
        'CANCELLED',
        'REFUNDED',
      ],
      required: true,
      default: 'PENDING',
    },
    trackingNumber: { type: String, trim: true },
    courierName: { type: String, trim: true },
    expiresAt: {
      type: Date,
      required: true,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

orderSchema.index({ orderNumber: 1 }, { unique: true });
orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ paymentIntentId: 1 }, { unique: true, sparse: true });
orderSchema.index({ paymentStatus: 1, expiresAt: 1 });
orderSchema.index({ orderStatus: 1, createdAt: -1 });

export const Order = mongoose.model<IOrder>('Order', orderSchema);
