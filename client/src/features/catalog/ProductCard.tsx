import { Heart, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatMoney } from '../../lib/formatMoney';
import type { ApiSuccess, Product } from '../../lib/types';
import { useAuthStore } from '../auth/authStore';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const isWishlisted = Boolean(user?.wishlist.includes(product._id));

  const toggleWishlistMutation = useMutation({
    mutationFn: async (currentlyWishlisted: boolean) => {
      if (currentlyWishlisted) {
        const res = await api.delete<ApiSuccess<{ wishlist: Product[] }>>(
          `/users/me/wishlist/${product._id}`
        );
        return res.data.data.wishlist;
      }
      const res = await api.post<ApiSuccess<{ wishlist: Product[] }>>(
        `/users/me/wishlist/${product._id}`
      );
      return res.data.data.wishlist;
    },
    onMutate: (currentlyWishlisted) => {
      if (!user) return { previousWishlist: [] as string[] };
      const previousWishlist = user.wishlist;
      const nextWishlist = currentlyWishlisted
        ? previousWishlist.filter((id) => id !== product._id)
        : [...previousWishlist, product._id];
      setUser({ ...user, wishlist: nextWishlist });
      return { previousWishlist };
    },
    onError: (err, _vars, context) => {
      if (user && context?.previousWishlist) {
        setUser({ ...user, wishlist: context.previousWishlist });
      }
      pushToast(getApiErrorMessage(err), 'error');
    },
    onSuccess: (wishlist) => {
      queryClient.setQueryData(['wishlist'], wishlist);
    },
  });

  const totalStock = product.variants.reduce((sum, v) => sum + v.stock, 0);

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#BAE7E0] bg-white transition hover:shadow-md">
      <Link
        to={`/products/${product.slug}`}
        className="relative aspect-square overflow-hidden bg-[#E8F6F4]"
      >
        <img
          src={
            product.images[0]?.url ??
            'https://placehold.co/400x400/f1f5f9/64748b?text=Product'
          }
          alt={product.images[0]?.alt ?? product.name}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          loading="lazy"
        />
        {totalStock === 0 && (
          <span className="absolute left-3 top-3 rounded-full bg-slate-900/80 px-2.5 py-1 text-xs font-semibold text-white">
            Out of Stock
          </span>
        )}
      </Link>

      {user && user.role !== 'admin' && (
        <button
          type="button"
          onClick={() => toggleWishlistMutation.mutate(isWishlisted)}
          aria-label={
            isWishlisted
              ? `Remove ${product.name} from wishlist`
              : `Add ${product.name} to wishlist`
          }
          className={`absolute right-3 top-3 rounded-full p-2 shadow-sm transition ${
            isWishlisted
              ? 'bg-rose-50 text-rose-600'
              : 'bg-white/90 text-slate-500 hover:text-rose-600'
          }`}
        >
          <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
        </button>
      )}

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <Link
            to={`/products/${product.slug}`}
            className="line-clamp-1 text-sm font-semibold text-[#0F2E2A] hover:underline"
          >
            {product.name}
          </Link>
          <div className="mt-1 flex items-center gap-1 text-xs text-slate-500">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span className="font-medium text-slate-700">
              {product.averageRating.toFixed(1)}
            </span>
            <span>({product.numReviews})</span>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <span className="text-base font-bold text-[#0F2E2A]">
            {formatMoney(product.basePrice)}
          </span>
          <Link
            to={`/products/${product.slug}`}
            className="rounded-lg bg-[#E8F6F4] px-2.5 py-1 text-xs font-semibold text-[#0F2E2A] hover:bg-[#BAE7E0]"
          >
            View options
          </Link>
        </div>
      </div>
    </article>
  );
}
