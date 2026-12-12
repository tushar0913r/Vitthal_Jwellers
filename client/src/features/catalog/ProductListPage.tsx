import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ProductCardSkeleton } from '../../components/ui/Skeleton';
import { api } from '../../lib/api';
import type { ApiSuccess, Category, PaginationMeta, Product } from '../../lib/types';
import { ProductCard } from './ProductCard';

export function ProductListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQ = searchParams.get('q') ?? '';
  const [searchInput, setSearchInput] = useState(urlQ);

  useEffect(() => {
    setSearchInput(urlQ);
  }, [urlQ]);

  // 350ms debounced search bound to URL search params
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      if (trimmed !== urlQ) {
        const next = new URLSearchParams(searchParams);
        if (trimmed) next.set('q', trimmed);
        else next.delete('q');
        next.set('page', '1');
        setSearchParams(next, { replace: true });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, urlQ, searchParams, setSearchParams]);

  const category = searchParams.get('category') ?? '';
  const sort = searchParams.get('sort') ?? 'newest';
  const minPrice = searchParams.get('minPrice') ?? '';
  const maxPrice = searchParams.get('maxPrice') ?? '';
  const inStock = searchParams.get('inStock') === 'true';
  const page = Number(searchParams.get('page') ?? '1');

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.set('page', '1');
    setSearchParams(next);
  };

  const categoriesQuery = useQuery({
    queryKey: ['categories', 'public'],
    queryFn: async () => {
      const res = await api.get<ApiSuccess<{ categories: Category[] }>>('/categories');
      return res.data.data.categories;
    },
  });

  const productsQuery = useQuery({
    queryKey: [
      'products',
      { q: urlQ, category, sort, minPrice, maxPrice, inStock, page },
    ],
    queryFn: async () => {
      const res = await api.get<ApiSuccess<{ products: Product[] }>>('/products', {
        params: {
          ...(urlQ ? { q: urlQ } : {}),
          ...(category ? { category } : {}),
          ...(minPrice ? { minPrice: Number(minPrice) * 100 } : {}),
          ...(maxPrice ? { maxPrice: Number(maxPrice) * 100 } : {}),
          ...(inStock ? { inStock: 'true' } : {}),
          sort,
          page,
          limit: 12,
        },
      });
      return {
        products: res.data.data.products,
        meta: res.data.meta as PaginationMeta,
      };
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-[#BAE7E0] bg-white p-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Search
            </label>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Keywords..."
              className="w-full rounded-xl border border-[#BAE7E0] px-3 py-2 text-sm outline-none focus:border-[#0F2E2A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => updateParam('category', e.target.value)}
              className="w-full rounded-xl border border-[#BAE7E0] px-3 py-2 text-sm outline-none focus:border-[#0F2E2A]"
            >
              <option value="">All Categories</option>
              {categoriesQuery.data?.map((cat) => (
                <option key={cat._id} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Min Price (INR)
            </label>
            <input
              type="number"
              min={0}
              value={minPrice}
              onChange={(e) => updateParam('minPrice', e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-[#BAE7E0] px-3 py-2 text-sm outline-none focus:border-[#0F2E2A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Max Price (INR)
            </label>
            <input
              type="number"
              min={0}
              value={maxPrice}
              onChange={(e) => updateParam('maxPrice', e.target.value)}
              placeholder="Any"
              className="w-full rounded-xl border border-[#BAE7E0] px-3 py-2 text-sm outline-none focus:border-[#0F2E2A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Sort By
            </label>
            <select
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value)}
              className="w-full rounded-xl border border-[#BAE7E0] px-3 py-2 text-sm outline-none focus:border-[#0F2E2A]"
            >
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Top Rated</option>
            </select>
          </div>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={inStock}
            onChange={(e) => updateParam('inStock', e.target.checked ? 'true' : '')}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
          In Stock Only
        </label>
      </div>

      {productsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <ProductCardSkeleton key={idx} />
          ))}
        </div>
      ) : productsQuery.data?.products.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <p className="text-base font-semibold text-slate-900">
            No products matched your filters
          </p>
          <button
            type="button"
            onClick={() => setSearchParams(new URLSearchParams())}
            className="mt-4 rounded-xl bg-[#BAE7E0] px-4 py-2 text-sm font-semibold text-[#0F2E2A] hover:bg-[#a3ded5]"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {productsQuery.data?.products.map((product) => (
              <ProductCard key={product._id} product={product} />
            ))}
          </div>

          {productsQuery.data?.meta && productsQuery.data.meta.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => updateParam('page', String(page - 1))}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-sm text-slate-600">
                Page {page} of {productsQuery.data.meta.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= productsQuery.data.meta.totalPages}
                onClick={() => updateParam('page', String(page + 1))}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
