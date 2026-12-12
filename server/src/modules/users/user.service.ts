import bcrypt from 'bcrypt';
import { Types } from 'mongoose';
import { env } from '../../config/env.js';
import type { UserRole } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { Product } from '../products/product.model.js';
import { User, type IAddress, type UserDocument } from './user.model.js';
import type {
  ChangePasswordInput,
  CreateAddressInput,
  ListAdminUsersQuery,
  UpdateAddressInput,
  UpdateProfileInput,
} from './user.schema.js';

export interface PublicAddress {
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

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isVerified: boolean;
  isSuspended: boolean;
  addresses: PublicAddress[];
  wishlist: string[];
  createdAt: Date;
  updatedAt: Date;
}

export function toPublicAddress(address: IAddress): PublicAddress {
  return {
    id: address._id.toString(),
    fullName: address.fullName,
    phone: address.phone,
    line1: address.line1,
    ...(address.line2 !== undefined ? { line2: address.line2 } : {}),
    city: address.city,
    state: address.state,
    postalCode: address.postalCode,
    country: address.country,
    isDefault: address.isDefault,
  };
}

export function toPublicUser(user: UserDocument): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isVerified: user.isVerified,
    isSuspended: user.isSuspended,
    addresses: user.addresses.map((addr) => toPublicAddress(addr)),
    wishlist: user.wishlist.map((id) => id.toString()),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function getMe(userId: string): Promise<PublicUser> {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }
  return toPublicUser(user);
}

export async function updateProfile(
  userId: string,
  input: UpdateProfileInput
): Promise<PublicUser> {
  const user = await User.findByIdAndUpdate(
    userId,
    { $set: { name: input.name } },
    { new: true, runValidators: true }
  );
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }
  return toPublicUser(user);
}

export async function changePassword(
  userId: string,
  input: ChangePasswordInput
): Promise<void> {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  const isMatch = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!isMatch) {
    throw new AppError(401, 'UNAUTHORIZED', 'Current password is incorrect');
  }

  const newHash = await bcrypt.hash(input.newPassword, env.BCRYPT_ROUNDS);
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        passwordHash: newHash,
        refreshTokenHashes: [],
      },
    }
  );
}

export async function addAddress(
  userId: string,
  input: CreateAddressInput
): Promise<PublicAddress[]> {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  if (user.addresses.length >= 10) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Maximum of 10 shipping addresses allowed'
    );
  }

  const shouldBeDefault = input.isDefault || user.addresses.length === 0;
  if (shouldBeDefault) {
    for (const addr of user.addresses) {
      addr.isDefault = false;
    }
  }

  user.addresses.push({
    _id: new Types.ObjectId(),
    fullName: input.fullName,
    phone: input.phone,
    line1: input.line1,
    ...(input.line2 !== undefined ? { line2: input.line2 } : {}),
    city: input.city,
    state: input.state,
    postalCode: input.postalCode,
    country: input.country,
    isDefault: shouldBeDefault,
  });

  await user.save();
  return user.addresses.map((addr) => toPublicAddress(addr));
}

export async function updateAddress(
  userId: string,
  addressId: string,
  input: UpdateAddressInput
): Promise<PublicAddress[]> {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  const target = user.addresses.id(addressId);
  if (!target) {
    throw new AppError(404, 'NOT_FOUND', 'Address not found');
  }

  if (input.isDefault === true) {
    for (const addr of user.addresses) {
      addr.isDefault = false;
    }
  }

  if (input.fullName !== undefined) target.fullName = input.fullName;
  if (input.phone !== undefined) target.phone = input.phone;
  if (input.line1 !== undefined) target.line1 = input.line1;
  if (input.line2 !== undefined) target.line2 = input.line2;
  if (input.city !== undefined) target.city = input.city;
  if (input.state !== undefined) target.state = input.state;
  if (input.postalCode !== undefined) target.postalCode = input.postalCode;
  if (input.country !== undefined) target.country = input.country;
  if (input.isDefault !== undefined) target.isDefault = input.isDefault;

  await user.save();
  return user.addresses.map((addr) => toPublicAddress(addr));
}

export async function deleteAddress(
  userId: string,
  addressId: string
): Promise<PublicAddress[]> {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  const target = user.addresses.id(addressId);
  if (!target) {
    throw new AppError(404, 'NOT_FOUND', 'Address not found');
  }

  const wasDefault = target.isDefault;
  target.deleteOne();

  if (wasDefault && user.addresses.length > 0 && user.addresses[0]) {
    user.addresses[0].isDefault = true;
  }

  await user.save();
  return user.addresses.map((addr) => toPublicAddress(addr));
}

export async function listUsersAdmin(query: ListAdminUsersQuery): Promise<{
  users: PublicUser[];
  totalItems: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const filter: Record<string, unknown> = {};
  if (query.q) {
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { email: { $regex: escaped, $options: 'i' } },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [users, totalItems] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
    User.countDocuments(filter),
  ]);

  return {
    users: users.map((u) => toPublicUser(u)),
    totalItems,
    page: query.page,
    limit: query.limit,
    totalPages: Math.max(1, Math.ceil(totalItems / query.limit)),
  };
}

export async function setUserSuspensionAdmin(
  targetUserId: string,
  actorUserId: string,
  isSuspended: boolean
): Promise<PublicUser> {
  if (targetUserId === actorUserId && isSuspended) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Admins cannot suspend their own account'
    );
  }

  const update: Record<string, unknown> = { isSuspended };
  if (isSuspended) {
    update.refreshTokenHashes = [];
  }

  const user = await User.findByIdAndUpdate(
    targetUserId,
    { $set: update },
    { new: true }
  );
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }
  return toPublicUser(user);
}

export async function getWishlist(userId: string) {
  const user = await User.findById(userId).select('wishlist').lean();
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  if (user.wishlist.length === 0) {
    return [];
  }

  return Product.find({
    _id: { $in: user.wishlist },
    isActive: true,
  })
    .select('name slug basePrice images averageRating numReviews variants')
    .lean();
}

export async function addToWishlist(userId: string, productId: string) {
  const product = await Product.findOne({ _id: productId, isActive: true })
    .select('_id')
    .lean();
  if (!product) {
    throw new AppError(404, 'NOT_FOUND', 'Product not found');
  }

  await User.updateOne(
    { _id: userId },
    { $addToSet: { wishlist: new Types.ObjectId(productId) } }
  );

  return getWishlist(userId);
}

export async function removeFromWishlist(userId: string, productId: string) {
  await User.updateOne(
    { _id: userId },
    { $pull: { wishlist: new Types.ObjectId(productId) } }
  );

  return getWishlist(userId);
}
