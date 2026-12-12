import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import type {
  AddCartItemInput,
  MergeCartInput,
  UpdateCartItemInput,
} from './cart.schema.js';
import * as cartService from './cart.service.js';

function requireUserId(req: Request): string {
  if (!req.user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
  }
  return req.user.id;
}

export const getCart = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const cart = await cartService.getCart(userId);
  sendSuccess(res, 200, 'Cart fetched', { cart });
});

export const addCartItem = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const input = req.body as AddCartItemInput;
  const cart = await cartService.addCartItem(userId, input);
  sendSuccess(res, 200, 'Item added to cart', { cart });
});

export const updateCartItemQuantity = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = requireUserId(req);
    const variantId = req.params.variantId ?? '';
    const { quantity } = req.body as UpdateCartItemInput;
    const cart = await cartService.updateCartItemQuantity(userId, variantId, quantity);
    sendSuccess(res, 200, 'Cart item updated', { cart });
  }
);

export const removeCartItem = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const variantId = req.params.variantId ?? '';
  const cart = await cartService.removeCartItem(userId, variantId);
  sendSuccess(res, 200, 'Item removed from cart', { cart });
});

export const mergeGuestCart = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { items } = req.body as MergeCartInput;
  const cart = await cartService.mergeGuestCart(userId, items);
  sendSuccess(res, 200, 'Guest cart merged', { cart });
});
