import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Archive, Plus, Upload } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatMoney } from '../../lib/formatMoney';
import type { ApiSuccess, Category, Product } from '../../lib/types';

export function AdminProductsPage() {
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [newProduct, setNewProduct] = useState({
    name: '',
    description: '',
    categoryId: '',
    sku: '',
    color: 'Default',
    priceRupees: '1999',
    stock: '10',
    isFeatured: false,
  });

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: async () => {
      const res =
        await api.get<ApiSuccess<{ categories: Category[] }>>('/admin/categories');
      return res.data.data.categories;
    },
  });

  const productsQuery = useQuery({
    queryKey: ['admin', 'products', lowStockOnly],
    queryFn: async () => {
      const res = await api.get<ApiSuccess<{ products: Product[] }>>('/admin/products', {
        params: { lowStockOnly: lowStockOnly ? 'true' : 'false', limit: 50 },
      });
      return res.data.data.products;
    },
  });

  const updateStockMutation = useMutation({
    mutationFn: async (vars: { productId: string; variantId: string; stock: number }) => {
      await api.patch(
        `/admin/products/${vars.productId}/variants/${vars.variantId}/stock`,
        { stock: vars.stock }
      );
    },
    onSuccess: async () => {
      pushToast('Stock updated', 'success');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  const archiveMutation = useMutation({
    mutationFn: async (productId: string) => {
      await api.delete(`/admin/products/${productId}`);
    },
    onSuccess: async () => {
      pushToast('Product soft-deleted (archived)', 'info');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const pricePaise = Math.round(Number(newProduct.priceRupees) * 100);
      await api.post('/admin/products', {
        name: newProduct.name,
        description: newProduct.description,
        categoryId: newProduct.categoryId || categoriesQuery.data?.[0]?._id,
        isFeatured: newProduct.isFeatured,
        variants: [
          {
            sku: newProduct.sku.toUpperCase(),
            attributes: { variant: newProduct.color },
            price: pricePaise,
            stock: Number(newProduct.stock),
          },
        ],
      });
    },
    onSuccess: async () => {
      setIsCreateOpen(false);
      pushToast('Product created', 'success');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  const uploadImageMutation = useMutation({
    mutationFn: async (vars: { productId: string; file: File }) => {
      const form = new FormData();
      form.append('images', vars.file);
      await api.post(`/admin/products/${vars.productId}/images`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: async () => {
      pushToast('Image uploaded to Cloudinary', 'success');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setLowStockOnly((v) => !v)}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold ${
            lowStockOnly
              ? 'border-amber-400 bg-amber-50 text-amber-900'
              : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          {lowStockOnly ? 'Showing Low Stock (≤ 5)' : 'Filter Low Stock (≤ 5)'}
        </button>

        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#BAE7E0] px-4 py-2 text-xs font-semibold text-[#0F2E2A] hover:bg-[#a3ded5]"
        >
          <Plus className="h-4 w-4" />
          New Product
        </button>
      </div>

      <div className="space-y-4">
        {productsQuery.data?.map((product) => (
          <div
            key={product._id}
            className="rounded-2xl border border-slate-200 bg-white p-5"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{product.name}</h3>
                <p className="text-xs text-slate-500">
                  Base price: {formatMoney(product.basePrice)} · {product.images.length}{' '}
                  image(s)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" />
                  Upload Image
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        uploadImageMutation.mutate({
                          productId: product._id,
                          file,
                        });
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => archiveMutation.mutate(product._id)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Archive
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {product.variants.map((variant) => {
                const draftVal = stockDrafts[variant._id] ?? variant.stock;
                return (
                  <div
                    key={variant._id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{variant.sku}</span>{' '}
                      · {formatMoney(variant.price)}
                      {variant.stock <= 5 && (
                        <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                          Low stock
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        value={draftVal}
                        onChange={(e) =>
                          setStockDrafts({
                            ...stockDrafts,
                            [variant._id]: Math.max(0, Number(e.target.value)),
                          })
                        }
                        aria-label={`Stock for ${variant.sku}`}
                        className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateStockMutation.mutate({
                            productId: product._id,
                            variantId: variant._id,
                            stock: draftVal,
                          })
                        }
                        className="rounded-lg bg-slate-900 px-3 py-1 font-semibold text-white hover:bg-slate-800"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create Product"
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Product Name"
            required
            value={newProduct.name}
            onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
          />
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Category
            </label>
            <select
              value={newProduct.categoryId || categoriesQuery.data?.[0]?._id || ''}
              onChange={(e) =>
                setNewProduct({ ...newProduct, categoryId: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {categoriesQuery.data?.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-slate-700">Description</label>
            <textarea
              rows={3}
              minLength={10}
              required
              value={newProduct.description}
              onChange={(e) =>
                setNewProduct({ ...newProduct, description: e.target.value })
              }
              className="rounded-xl border border-slate-300 p-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Variant SKU"
              required
              value={newProduct.sku}
              onChange={(e) => setNewProduct({ ...newProduct, sku: e.target.value })}
            />
            <Input
              label="Variant Label"
              required
              value={newProduct.color}
              onChange={(e) => setNewProduct({ ...newProduct, color: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Price (INR)"
              type="number"
              min={1}
              required
              value={newProduct.priceRupees}
              onChange={(e) =>
                setNewProduct({ ...newProduct, priceRupees: e.target.value })
              }
            />
            <Input
              label="Initial Stock"
              type="number"
              min={0}
              required
              value={newProduct.stock}
              onChange={(e) => setNewProduct({ ...newProduct, stock: e.target.value })}
            />
          </div>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="mt-2 w-full rounded-xl bg-[#BAE7E0] py-2.5 text-sm font-semibold text-[#0F2E2A]"
          >
            Create Product
          </button>
        </form>
      </Modal>
    </div>
  );
}
