import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { validate } from '../../middlewares/validate.js';
import * as userController from './user.controller.js';
import {
  addressIdParamSchema,
  changePasswordSchema,
  createAddressSchema,
  updateAddressSchema,
  updateProfileSchema,
  wishlistProductParamSchema,
} from './user.schema.js';

export const userRouter = Router();

userRouter.use(authenticate);

userRouter.get('/me', userController.getMe);
userRouter.patch('/me', validate(updateProfileSchema), userController.updateProfile);
userRouter.patch(
  '/me/password',
  validate(changePasswordSchema),
  userController.changePassword
);

userRouter.post(
  '/me/addresses',
  validate(createAddressSchema),
  userController.addAddress
);
userRouter.patch(
  '/me/addresses/:id',
  validate(updateAddressSchema),
  userController.updateAddress
);
userRouter.delete(
  '/me/addresses/:id',
  validate(addressIdParamSchema),
  userController.deleteAddress
);

userRouter.get('/me/wishlist', userController.getWishlist);
userRouter.post(
  '/me/wishlist/:productId',
  validate(wishlistProductParamSchema),
  userController.addToWishlist
);
userRouter.delete(
  '/me/wishlist/:productId',
  validate(wishlistProductParamSchema),
  userController.removeFromWishlist
);
