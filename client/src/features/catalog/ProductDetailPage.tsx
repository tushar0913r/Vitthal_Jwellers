import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ShoppingBag, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Skeleton } from '../../components/ui/Skeleton';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/formatMoney';
import type { ApiSuccess, Product } from '../../lib/types';
import { useAuthStore } from '../auth/authStore';
import { useCart } from '../cart/useCart';
import { ProductReviews } from '../reviews/ProductReviews';
import { ProductCard } from './ProductCard';

export function ProductDetailPage() {
  const { slug = '' } = useParams();
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const user = useAuthStore((s) => s.user);
  const { addItem } = useCart();

  const { data, isLoading } = useQuery({
    queryKey: ['product', slug],
    enabled: Boolean(slug),
    queryFn: async () => {
      const res = await api.get<
        ApiSuccess<{ product: Product; relatedProducts: Product[] }>
      >(`/products/${slug}`);
      return res.data.data;
    },
  });

  useEffect(() => {
    if (data?.product.variants[0]) {
      setSelectedVariantId(data.product.variants[0]._id);
      setSelectedImageIdx(0);
      setQty(1);
    }
  }, [data?.product._id]);

  if (isLoading) {
    return (
      <div className="grid gap-8 lg:grid-cols-2">
        <Skeleton className="aspect-square w-full rounded-2xl" />
        <div className="space-y-4">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-6 w-1/4" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  if (!data?.product) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
        <h1 className="text-xl font-bold text-slate-900">Product not found</h1>
      </div>
    );
  }

  const { product, relatedProducts } = data;
  const activeVariant =
    product.variants.find((v) => v._id === selectedVariantId) ?? product.variants[0];

  const stock = activeVariant?.stock ?? 0;
  const stockBadge =
    stock === 0
      ? { label: 'Out of Stock', cls: 'bg-rose-100 text-rose-700' }
      : stock <= 5
        ? {
            label: `Only ${stock} left`,
            cls: 'bg-amber-100 text-amber-800',
          }
        : { label: 'In Stock', cls: 'bg-emerald-100 text-emerald-800' };

  const activeImage = product.images[selectedImageIdx] ??
    product.images[0] ?? {
      url: 'https://placehold.co/600x600/f1f5f9/64748b?text=Product',
      alt: product.name,
    };

  return (
    <div className="space-y-14">
      <div className="grid gap-10 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="aspect-square overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <img
              src={activeImage.url}
              alt={activeImage.alt}
              className="h-full w-full object-cover"
            />
          </div>
          {product.images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto">
              {product.images.map((img, idx) => (
                <button
                  key={img.publicId}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  className={`h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 ${
                    selectedImageIdx === idx ? 'border-[#0F2E2A]' : 'border-[#BAE7E0]'
                  }`}
                >
                  <img
                    src={img.url}
                    alt={img.alt}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div>
            <div className="mb-2 flex items-center gap-3">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${stockBadge.cls}`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {stockBadge.label}
              </span>
              <span className="inline-flex items-center gap-1 text-sm text-slate-600">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                {product.averageRating.toFixed(1)} ({product.numReviews} reviews)
              </span>
            </div>
            <h1 className="text-3xl font-bold text-slate-900">{product.name}</h1>
            <p className="mt-3 text-2xl font-bold text-slate-900">
              {formatMoney(activeVariant?.price ?? product.basePrice)}
            </p>
          </div>

          <p className="leading-relaxed text-slate-600">{product.description}</p>

          <div>
            <h2 className="mb-2.5 text-sm font-semibold text-slate-800">
              Select Variant ({activeVariant?.sku})
            </h2>
            <div className="flex flex-wrap gap-2.5">
              {product.variants.map((variant) => {
                const label = Object.entries(variant.attributes)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(' / ');
                const selected = variant._id === activeVariant?._id;
                return (
                  <button
                    key={variant._id}
                    type="button"
                    onClick={() => {
                      setSelectedVariantId(variant._id);
                      setQty(1);
                    }}
                    className={`rounded-xl border px-4 py-2 text-sm font-medium transition ${
                      selected
                        ? 'border-[#0F2E2A] bg-[#BAE7E0] text-[#0F2E2A]'
                        : 'border-[#BAE7E0] bg-white text-slate-700 hover:bg-[#E8F6F4]'
                    }`}
                  >
                    {label || variant.sku}
                  </button>
                );
              })}
            </div>
          </div>

          {user?.role !== 'admin' && (
            <div className="flex items-center gap-4 pt-2">
              <input
                type="number"
                min={1}
                max={Math.max(1, stock)}
                value={qty}
                disabled={stock === 0}
                onChange={(e) =>
                  setQty(Math.max(1, Math.min(Number(e.target.value) || 1, stock)))
                }
                aria-label="Quantity"
                className="w-20 rounded-xl border border-slate-300 px-3 py-3 text-center text-sm font-semibold"
              />
              <button
                type="button"
                disabled={stock === 0 || !activeVariant}
                onClick={() => {
                  if (!activeVariant) return;
                  addItem({
                    productId: product._id,
                    variantId: activeVariant._id,
                    quantity: qty,
                    name: product.name,
                    slug: product.slug,
                    sku: activeVariant.sku,
                    attributes: activeVariant.attributes,
                    image: product.images[0]?.url ?? null,
                    unitPrice: activeVariant.price,
                    stock: activeVariant.stock,
                  });
                }}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#BAE7E0] px-6 py-3.5 text-sm font-semibold text-[#0F2E2A] transition hover:bg-[#a3ded5] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
              >
                <ShoppingBag className="h-4 w-4" />
                {stock === 0 ? 'Out of Stock' : 'Add to Cart'}
              </button>
            </div>
          )}
        </div>
      </div>

      <ProductReviews productId={product._id} />

      {relatedProducts.length > 0 && (
        <section>
          <h2 className="mb-5 text-xl font-bold text-slate-900">Related Products</h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {relatedProducts.map((item) => (
              <ProductCard key={item._id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
