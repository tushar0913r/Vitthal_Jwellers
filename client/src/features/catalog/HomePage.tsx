import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProductCardSkeleton } from '../../components/ui/Skeleton';
import { api } from '../../lib/api';
import type { ApiSuccess, Category, Product } from '../../lib/types';
import { ProductCard } from './ProductCard';

interface HomeData {
  categories: Category[];
  featured: Product[];
  bestSellers: Product[];
  newest: Product[];
}

export function HomePage() {
  const { data, isLoading } = useQuery({
    queryKey: ['catalog', 'home'],
    queryFn: async () => {
      const res = await api.get<ApiSuccess<HomeData>>('/products/home');
      return res.data.data;
    },
  });

  const renderGrid = (items: Product[] | undefined) => {
    if (isLoading) {
      return (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <ProductCardSkeleton key={idx} />
          ))}
        </div>
      );
    }

    if (!items || items.length === 0) {
      return <p className="text-sm text-slate-500">No products available yet.</p>;
    }

    return (
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((product) => (
          <ProductCard key={product._id} product={product} />
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-12">
      <section className="overflow-hidden rounded-3xl border border-[#BAE7E0] bg-gradient-to-br from-[#BAE7E0] via-[#E8F6F4] to-[#BAE7E0] px-8 py-14 text-[#0F2E2A] sm:px-12">
        <div className="max-w-2xl space-y-4">
          <span className="inline-block rounded-full border border-[#0F2E2A]/15 bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#0F2E2A]">
            Vitthal Jwellers Heritage Collection
          </span>
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
            Timeless handcrafted bangles, necklaces, and fine rings.
          </h1>
          <p className="text-base text-[#0F2E2A]/80">
            Certified hallmarked jewelry with transparent pricing, real-time stock
            reservation, and instant digital tax invoices.
          </p>
          <div className="pt-2">
            <Link
              to="/products"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F2E2A] px-6 py-3 text-sm font-semibold text-[#E8F6F4] transition hover:bg-[#163f39]"
            >
              Explore Collection
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {data && data.categories.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-bold text-[#0F2E2A]">Shop by Category</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {data.categories.map((cat) => (
              <Link
                key={cat._id}
                to={`/products?category=${cat.slug}`}
                className="flex items-center justify-between rounded-2xl border border-[#BAE7E0] bg-white px-5 py-4 text-sm font-semibold text-[#0F2E2A] transition hover:bg-[#BAE7E0]/40"
              >
                <span>{cat.name}</span>
                <ArrowRight className="h-4 w-4 text-[#0F2E2A]/60" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold text-[#0F2E2A]">Featured Picks</h2>
          <Link
            to="/products"
            className="text-sm font-semibold text-[#0F2E2A] underline hover:opacity-80"
          >
            View all
          </Link>
        </div>
        {renderGrid(data?.featured)}
      </section>

      <section>
        <h2 className="mb-5 text-xl font-bold text-[#0F2E2A]">Best Sellers</h2>
        {renderGrid(data?.bestSellers)}
      </section>

      <section>
        <h2 className="mb-5 text-xl font-bold text-[#0F2E2A]">New Arrivals</h2>
        {renderGrid(data?.newest)}
      </section>
    </div>
  );
}
