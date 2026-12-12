import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShoppingBag, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProductCardSkeleton } from '../../components/ui/Skeleton';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatMoney } from '../../lib/formatMoney';
import type { ApiSuccess, Product } from '../../lib/types';
import { useAuthStore } from '../auth/authStore';
import { useCart } from '../cart/useCart';

export function WishlistPage() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const { addItemAsync } = useCart();

  const wishlistQuery = useQuery({
    queryKey: ['wishlist'],
    queryFn: async () => {
      const res =
        await api.get<ApiSuccess<{ wishlist: Product[] }>>('/users/me/wishlist');
      return res.data.data.wishlist;
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (productId: string) => {
      const res = await api.delete<ApiSuccess<{ wishlist: Product[] }>>(
        `/users/me/wishlist/${productId}`
      );
      return res.data.data.wishlist;
    },
    onMutate: async (productId) => {
      await queryClient.cancelQueries({ queryKey: ['wishlist'] });
      const prev = queryClient.getQueryData<Product[]>(['wishlist']);
      if (prev) {
        queryClient.setQueryData(
          ['wishlist'],
          prev.filter((p) => p._id !== productId)
        );
      }
      if (user) {
        setUser({
          ...user,
          wishlist: user.wishlist.filter((id) => id !== productId),
        });
      }
      return { prev };
    },
    onError: (err, _id, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(['wishlist'], ctx.prev);
      pushToast(getApiErrorMessage(err), 'error');
    },
    onSuccess: (wishlist) => {
      queryClient.setQueryData(['wishlist'], wishlist);
    },
  });

  const moveToCartMutation = useMutation({
    mutationFn: async (product: Product) => {
      const firstInStock = product.variants.find((v) => v.stock > 0);
      if (!firstInStock) {
        throw new Error('No in-stock variant available for this item');
      }

      await addItemAsync({
        productId: product._id,
        variantId: firstInStock._id,
        quantity: 1,
        name: product.name,
        slug: product.slug,
        sku: firstInStock.sku,
        attributes: firstInStock.attributes ?? {},
        image: product.images[0]?.url ?? null,
        unitPrice: firstInStock.price ?? product.basePrice,
        stock: firstInStock.stock,
      });

      await removeMutation.mutateAsync(product._id);
    },
    onError: (err) => {
      pushToast(getApiErrorMessage(err), 'error');
    },
  });

  const items = wishlistQuery.data ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#0F2E2A]">Your Wishlist</h1>

      {wishlistQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-[#BAE7E0] bg-white p-12 text-center">
          <p className="mb-4 text-slate-600">Your wishlist is empty.</p>
          <Link
            to="/products"
            className="inline-block rounded-xl bg-[#BAE7E0] px-5 py-2.5 text-sm font-semibold text-[#0F2E2A] hover:bg-[#a3ded5]"
          >
            Discover Jewelry
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((product) => {
            const firstInStock = product.variants.find((v) => v.stock > 0);
            return (
              <div
                key={product._id}
                className="flex flex-col justify-between rounded-2xl border border-[#BAE7E0] bg-white p-4"
              >
                <div>
                  <Link to={`/products/${product.slug}`}>
                    <img
                      src={
                        product.images[0]?.url ??
                        'https://placehold.co/300x300/E8F6F4/0F2E2A?text=Vitthal+Jwellers'
                      }
                      alt={product.name}
                      className="mb-3 aspect-square w-full rounded-xl object-cover"
                    />
                    <h2 className="text-sm font-semibold text-[#0F2E2A] hover:underline">
                      {product.name}
                    </h2>
                  </Link>
                  <p className="mt-1 text-base font-bold text-[#0F2E2A]">
                    {formatMoney(product.basePrice)}
                  </p>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    disabled={!firstInStock || moveToCartMutation.isPending}
                    onClick={() => moveToCartMutation.mutate(product)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#BAE7E0] px-3 py-2 text-xs font-semibold text-[#0F2E2A] hover:bg-[#a3ded5] disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    {firstInStock ? 'Move to Cart' : 'Out of Stock'}
                  </button>
                  <button
                    type="button"
                    aria-label="Remove from wishlist"
                    onClick={() => removeMutation.mutate(product._id)}
                    className="rounded-xl border border-[#BAE7E0] bg-[#E8F6F4] p-2 text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
