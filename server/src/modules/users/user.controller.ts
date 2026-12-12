import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import type {
  ChangePasswordInput,
  CreateAddressInput,
  ListAdminUsersQuery,
  SuspendUserInput,
  UpdateAddressInput,
  UpdateProfileInput,
} from './user.schema.js';
import * as userService from './user.service.js';

function requireUserId(req: Request): string {
  if (!req.user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
  }
  return req.user.id;
}

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const user = await userService.getMe(userId);
  sendSuccess(res, 200, 'Profile fetched', { user });
});

export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const input = req.body as UpdateProfileInput;
  const user = await userService.updateProfile(userId, input);
  sendSuccess(res, 200, 'Profile updated', { user });
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const input = req.body as ChangePasswordInput;
  await userService.changePassword(userId, input);
  sendSuccess(res, 200, 'Password updated successfully', null);
});

export const addAddress = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const input = req.body as CreateAddressInput;
  const addresses = await userService.addAddress(userId, input);
  sendSuccess(res, 201, 'Address added', { addresses });
});

export const updateAddress = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const addressId = req.params.id ?? '';
  const input = req.body as UpdateAddressInput;
  const addresses = await userService.updateAddress(userId, addressId, input);
  sendSuccess(res, 200, 'Address updated', { addresses });
});

export const deleteAddress = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const addressId = req.params.id ?? '';
  const addresses = await userService.deleteAddress(userId, addressId);
  sendSuccess(res, 200, 'Address removed', { addresses });
});

export const listAdminUsers = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListAdminUsersQuery;
  const result = await userService.listUsersAdmin(query);
  sendSuccess(
    res,
    200,
    'Users retrieved',
    { users: result.users },
    {
      page: result.page,
      limit: result.limit,
      totalItems: result.totalItems,
      totalPages: result.totalPages,
    }
  );
});

export const toggleUserSuspension = asyncHandler(async (req: Request, res: Response) => {
  const actorUserId = requireUserId(req);
  const targetUserId = req.params.id ?? '';
  const { isSuspended } = req.body as SuspendUserInput;
  const user = await userService.setUserSuspensionAdmin(
    targetUserId,
    actorUserId,
    isSuspended
  );
  sendSuccess(res, 200, isSuspended ? 'User suspended' : 'User suspension lifted', {
    user,
  });
});

export const getWishlist = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const wishlist = await userService.getWishlist(userId);
  sendSuccess(res, 200, 'Wishlist fetched', { wishlist });
});

export const addToWishlist = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const productId = req.params.productId ?? '';
  const wishlist = await userService.addToWishlist(userId, productId);
  sendSuccess(res, 200, 'Product added to wishlist', { wishlist });
});

export const removeFromWishlist = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const productId = req.params.productId ?? '';
  const wishlist = await userService.removeFromWishlist(userId, productId);
  sendSuccess(res, 200, 'Product removed from wishlist', { wishlist });
});
