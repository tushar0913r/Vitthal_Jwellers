export type UserRole = 'customer' | 'admin';

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorPayload {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Array<{ field: string; issue: string }>;
  };
}

export interface Address {
  id: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isVerified: boolean;
  isSuspended: boolean;
  addresses: Address[];
  wishlist: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  parentId?: string;
  isActive: boolean;
}

export interface ProductVariant {
  _id: string;
  sku: string;
  attributes: Record<string, string>;
  price: number;
  stock: number;
}

export interface ProductImage {
  url: string;
  publicId: string;
  alt: string;
}

export type HomeSection = 'featured' | 'best_sellers' | 'newest';

export interface Product {
  _id: string;
  name: string;
  slug: string;
  description: string;
  categoryId: string | { _id: string; name: string; slug: string };
  basePrice: number;
  variants: ProductVariant[];
  images: ProductImage[];
  averageRating: number;
  numReviews: number;
  isFeatured: boolean;
  homeSections?: HomeSection[];
  isActive: boolean;
  createdAt?: string;
}

export interface HydratedCartItem {
  productId: string;
  variantId: string;
  name: string;
  slug: string;
  sku: string;
  attributes: Record<string, string>;
  image: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  stock: number;
}

export interface HydratedCart {
  items: HydratedCartItem[];
  subtotal: number;
  totalQuantity: number;
}

export interface GuestCartItem {
  productId: string;
  variantId: string;
  quantity: number;
  // Display snapshot for guest drawer before login; server never trusts these
  name: string;
  slug: string;
  sku: string;
  attributes: Record<string, string>;
  image: string | null;
  unitPrice: number;
  stock: number;
}

export type OrderStatus =
  'PENDING' | 'PAID' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'REFUNDED';

export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
export type PaymentGateway = 'RAZORPAY' | 'STRIPE';

export interface OrderPricing {
  subtotal: number;
  couponCode?: string;
  discount: number;
  tax: number;
  shippingFee: number;
  grandTotal: number;
}

export interface OrderItem {
  productId: string;
  variantId: string;
  sku: string;
  name: string;
  image: string;
  attributes: Record<string, string>;
  unitPrice: number;
  quantity: number;
}

export interface Order {
  _id: string;
  orderNumber: string;
  userId: string;
  items: OrderItem[];
  shippingAddress: Omit<Address, 'id' | 'isDefault'>;
  pricing: OrderPricing;
  paymentGateway: PaymentGateway;
  paymentIntentId?: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  trackingNumber?: string;
  courierName?: string;
  statusHistory: Array<{
    status: OrderStatus;
    changedAt: string;
    note?: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewItem {
  _id: string;
  userId: { _id: string; name: string } | string;
  productId: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface Coupon {
  _id: string;
  code: string;
  discountType: 'PERCENT' | 'FLAT';
  discountValue: number;
  maxDiscountCap?: number;
  minCartSubtotal: number;
  maxGlobalUses: number;
  currentGlobalUses: number;
  maxUsesPerUser: number;
  expiresAt: string;
  isActive: boolean;
}

export interface AnalyticsSummary {
  range: '7d' | '30d' | '90d' | '1y';
  kpis: {
    totalRevenue: number;
    paidOrdersCount: number;
    averageOrderValue: number;
  };
  revenueTrend: Array<{ period: string; revenue: number; orders: number }>;
  statusBreakdown: Array<{ status: string; count: number }>;
  topProducts: Array<{
    productId: string;
    name: string;
    unitsSold: number;
    revenue: number;
  }>;
}
