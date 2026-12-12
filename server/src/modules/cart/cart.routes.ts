import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { validate } from '../../middlewares/validate.js';
import * as cartController from './cart.controller.js';
import {
  addCartItemSchema,
  mergeCartSchema,
  removeCartItemSchema,
  updateCartItemSchema,
} from './cart.schema.js';

export const cartRouter = Router();

cartRouter.use(authenticate);

cartRouter.get('/', cartController.getCart);
cartRouter.post('/items', validate(addCartItemSchema), cartController.addCartItem);
cartRouter.patch(
  '/items/:variantId',
  validate(updateCartItemSchema),
  cartController.updateCartItemQuantity
);
cartRouter.delete(
  '/items/:variantId',
  validate(removeCartItemSchema),
  cartController.removeCartItem
);
cartRouter.post('/merge', validate(mergeCartSchema), cartController.mergeGuestCart);
