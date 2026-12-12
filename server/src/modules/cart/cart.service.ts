import { Types } from 'mongoose';
import { AppError } from '../../utils/AppError.js';
import { Product } from '../products/product.model.js';
import { Cart, type ICartItem } from './cart.model.js';
import type { AddCartItemInput, MergeCartInput } from './cart.schema.js';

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

async function hydrateCartItems(rawItems: ICartItem[]): Promise<HydratedCart> {
  if (rawItems.length === 0) {
    return { items: [], subtotal: 0, totalQuantity: 0 };
  }

  const productIds = Array.from(
    new Set(rawItems.map((item) => item.productId.toString()))
  ).map((id) => new Types.ObjectId(id));

  const products = await Product.find({
    _id: { $in: productIds },
    isActive: true,
  })
    .select('name slug images variants isActive')
    .lean();

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));
  const items: HydratedCartItem[] = [];
  let subtotal = 0;
  let totalQuantity = 0;

  for (const item of rawItems) {
    const product = productMap.get(item.productId.toString());
    if (!product) {
      continue;
    }

    const variant = product.variants.find(
      (v) => v._id.toString() === item.variantId.toString()
    );
    if (!variant) {
      continue;
    }

    const lineTotal = variant.price * item.quantity;
    subtotal += lineTotal;
    totalQuantity += item.quantity;

    items.push({
      productId: product._id.toString(),
      variantId: variant._id.toString(),
      name: product.name,
      slug: product.slug,
      sku: variant.sku,
      attributes: variant.attributes,
      image: product.images[0]?.url ?? null,
      unitPrice: variant.price,
      quantity: item.quantity,
      lineTotal,
      stock: variant.stock,
    });
  }

  return { items, subtotal, totalQuantity };
}

export async function getCart(userId: string): Promise<HydratedCart> {
  const cart = await Cart.findOne({ userId }).lean();
  if (!cart) {
    return { items: [], subtotal: 0, totalQuantity: 0 };
  }
  return hydrateCartItems(cart.items);
}

export async function addCartItem(
  userId: string,
  input: AddCartItemInput
): Promise<HydratedCart> {
  const product = await Product.findOne({
    _id: input.productId,
    isActive: true,
  })
    .select('variants isActive')
    .lean();

  if (!product) {
    throw new AppError(404, 'NOT_FOUND', 'Product not found');
  }

  const variant = product.variants.find((v) => v._id.toString() === input.variantId);
  if (!variant) {
    throw new AppError(404, 'NOT_FOUND', 'Product variant not found');
  }

  const cart = await Cart.findOne({ userId });
  const existingItem = cart?.items.find(
    (item) =>
      item.productId.toString() === input.productId &&
      item.variantId.toString() === input.variantId
  );

  const nextQuantity = (existingItem?.quantity ?? 0) + input.quantity;
  if (variant.stock <= 0 || nextQuantity > variant.stock) {
    throw new AppError(
      409,
      'OUT_OF_STOCK',
      `Only ${String(variant.stock)} unit(s) available in stock`
    );
  }

  if (!cart) {
    const created = await Cart.create({
      userId: new Types.ObjectId(userId),
      items: [
        {
          productId: new Types.ObjectId(input.productId),
          variantId: new Types.ObjectId(input.variantId),
          quantity: input.quantity,
        },
      ],
    });
    return hydrateCartItems(created.items);
  }

  if (existingItem) {
    existingItem.quantity = nextQuantity;
  } else {
    cart.items.push({
      productId: new Types.ObjectId(input.productId),
      variantId: new Types.ObjectId(input.variantId),
      quantity: input.quantity,
    });
  }

  await cart.save();
  return hydrateCartItems(cart.items);
}

export async function updateCartItemQuantity(
  userId: string,
  variantId: string,
  quantity: number
): Promise<HydratedCart> {
  const cart = await Cart.findOne({ userId });
  if (!cart) {
    throw new AppError(404, 'NOT_FOUND', 'Cart item not found');
  }

  const targetItem = cart.items.find((item) => item.variantId.toString() === variantId);
  if (!targetItem) {
    throw new AppError(404, 'NOT_FOUND', 'Cart item not found');
  }

  const product = await Product.findOne({
    _id: targetItem.productId,
    isActive: true,
  })
    .select('variants isActive')
    .lean();

  if (!product) {
    throw new AppError(404, 'NOT_FOUND', 'Product is no longer available');
  }

  const variant = product.variants.find((v) => v._id.toString() === variantId);
  if (!variant) {
    throw new AppError(404, 'NOT_FOUND', 'Product variant not found');
  }

  if (variant.stock <= 0 || quantity > variant.stock) {
    throw new AppError(
      409,
      'OUT_OF_STOCK',
      `Only ${String(variant.stock)} unit(s) available in stock`
    );
  }

  targetItem.quantity = quantity;
  await cart.save();
  return hydrateCartItems(cart.items);
}

export async function removeCartItem(
  userId: string,
  variantId: string
): Promise<HydratedCart> {
  const updated = await Cart.findOneAndUpdate(
    { userId },
    { $pull: { items: { variantId: new Types.ObjectId(variantId) } } },
    { new: true }
  ).lean();

  if (!updated) {
    return { items: [], subtotal: 0, totalQuantity: 0 };
  }
  return hydrateCartItems(updated.items);
}

export async function mergeGuestCart(
  userId: string,
  guestItems: MergeCartInput['items']
): Promise<HydratedCart> {
  const existingCart = await Cart.findOne({ userId }).lean();
  const combinedMap = new Map<
    string,
    { productId: string; variantId: string; quantity: number }
  >();

  for (const item of existingCart?.items ?? []) {
    const key = `${item.productId.toString()}:${item.variantId.toString()}`;
    combinedMap.set(key, {
      productId: item.productId.toString(),
      variantId: item.variantId.toString(),
      quantity: item.quantity,
    });
  }

  for (const guestItem of guestItems) {
    const key = `${guestItem.productId}:${guestItem.variantId}`;
    const current = combinedMap.get(key);
    if (current) {
      current.quantity += guestItem.quantity;
    } else {
      combinedMap.set(key, {
        productId: guestItem.productId,
        variantId: guestItem.variantId,
        quantity: guestItem.quantity,
      });
    }
  }

  const entries = Array.from(combinedMap.values());
  if (entries.length === 0) {
    return { items: [], subtotal: 0, totalQuantity: 0 };
  }

  const productIds = Array.from(new Set(entries.map((e) => e.productId))).map(
    (id) => new Types.ObjectId(id)
  );
  const products = await Product.find({
    _id: { $in: productIds },
    isActive: true,
  })
    .select('variants isActive')
    .lean();

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));
  const mergedItems: ICartItem[] = [];

  for (const entry of entries) {
    const product = productMap.get(entry.productId);
    if (!product) continue;

    const variant = product.variants.find((v) => v._id.toString() === entry.variantId);
    if (!variant || variant.stock <= 0) continue;

    const cappedQuantity = Math.min(entry.quantity, variant.stock);
    if (cappedQuantity >= 1) {
      mergedItems.push({
        productId: new Types.ObjectId(entry.productId),
        variantId: new Types.ObjectId(entry.variantId),
        quantity: cappedQuantity,
      });
    }
  }

  const updated = await Cart.findOneAndUpdate(
    { userId: new Types.ObjectId(userId) },
    { $set: { items: mergedItems } },
    { upsert: true, new: true }
  ).lean();

  return hydrateCartItems(updated.items);
}
