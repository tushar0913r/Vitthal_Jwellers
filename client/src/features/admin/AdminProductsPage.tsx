import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatMoney } from '../../lib/formatMoney';
import type { ApiSuccess, Category, HomeSection, Product } from '../../lib/types';

interface VariantLabelDraft {
  key: string;
  value: string;
}

interface VariantDraft {
  sku: string;
  priceRupees: string;
  stock: string;
  labels: VariantLabelDraft[];
}

interface NewProductDraft {
  name: string;
  description: string;
  categoryId: string;
  homeSections: HomeSection[];
  variants: VariantDraft[];
}

const HOME_SECTION_OPTIONS: ReadonlyArray<{ value: HomeSection; label: string }> = [
  { value: 'featured', label: 'Featured Picks' },
  { value: 'best_sellers', label: 'Best Sellers' },
  { value: 'newest', label: 'New Arrivals' },
];

const createDefaultVariant = (): VariantDraft => ({
  sku: '',
  priceRupees: '1999',
  stock: '10',
  labels: [{ key: 'Variant', value: 'Default' }],
});

const createInitialProductDraft = (): NewProductDraft => ({
  name: '',
  description: '',
  categoryId: '',
  homeSections: [],
  variants: [createDefaultVariant()],
});

function buildVariantAttributes(labels: VariantLabelDraft[]): Record<string, string> {
  const attributes: Record<string, string> = {};
  for (const label of labels) {
    const k = label.key.trim();
    const v = label.value.trim();
    if (k && v) {
      attributes[k] = v;
    }
  }
  return attributes;
}

export function AdminProductsPage() {
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [newProduct, setNewProduct] = useState<NewProductDraft>(
    createInitialProductDraft
  );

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
        params: {
          includeInactive: 'true',
          lowStockOnly: lowStockOnly ? 'true' : 'false',
          limit: 50,
        },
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

  const toggleArchiveMutation = useMutation({
    mutationFn: async (vars: { productId: string; currentlyActive: boolean }) => {
      if (vars.currentlyActive) {
        await api.delete(`/admin/products/${vars.productId}`);
      } else {
        await api.patch(`/admin/products/${vars.productId}`, { isActive: true });
      }
    },
    onSuccess: async (_data, vars) => {
      pushToast(
        vars.currentlyActive ? 'Product archived' : 'Product unarchived and active',
        'info'
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'products'] }),
        queryClient.invalidateQueries({ queryKey: ['catalog', 'home'] }),
      ]);
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  const updateHomeSectionsMutation = useMutation({
    mutationFn: async (vars: { productId: string; homeSections: HomeSection[] }) => {
      await api.patch(`/admin/products/${vars.productId}`, {
        homeSections: vars.homeSections,
      });
    },
    onSuccess: async () => {
      pushToast('Home page display updated', 'success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'products'] }),
        queryClient.invalidateQueries({ queryKey: ['catalog', 'home'] }),
      ]);
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const variants = newProduct.variants.map((variant) => ({
        sku: variant.sku.trim().toUpperCase(),
        attributes: buildVariantAttributes(variant.labels),
        price: Math.round(Number(variant.priceRupees) * 100),
        stock: Number(variant.stock),
      }));

      await api.post('/admin/products', {
        name: newProduct.name.trim(),
        description: newProduct.description.trim(),
        categoryId: newProduct.categoryId || categoriesQuery.data?.[0]?._id,
        homeSections: newProduct.homeSections,
        isFeatured: newProduct.homeSections.includes('featured'),
        variants,
      });
    },
    onSuccess: async () => {
      setIsCreateOpen(false);
      setNewProduct(createInitialProductDraft());
      pushToast('Product created', 'success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'products'] }),
        queryClient.invalidateQueries({ queryKey: ['catalog', 'home'] }),
      ]);
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  const toggleNewProductHomeSection = (section: HomeSection) => {
    setNewProduct((prev) => ({
      ...prev,
      homeSections: prev.homeSections.includes(section)
        ? prev.homeSections.filter((s) => s !== section)
        : [...prev.homeSections, section],
    }));
  };

  const toggleExistingProductHomeSection = (product: Product, section: HomeSection) => {
    const current = product.homeSections ?? (product.isFeatured ? ['featured'] : []);
    const next = current.includes(section)
      ? current.filter((s) => s !== section)
      : [...current, section];
    updateHomeSectionsMutation.mutate({
      productId: product._id,
      homeSections: next,
    });
  };

  const updateVariantField = (
    variantIdx: number,
    field: 'sku' | 'priceRupees' | 'stock',
    value: string
  ) => {
    setNewProduct((prev) => ({
      ...prev,
      variants: prev.variants.map((v, idx) =>
        idx === variantIdx ? { ...v, [field]: value } : v
      ),
    }));
  };

  const updateVariantLabel = (
    variantIdx: number,
    labelIdx: number,
    field: 'key' | 'value',
    value: string
  ) => {
    setNewProduct((prev) => ({
      ...prev,
      variants: prev.variants.map((v, vIdx) =>
        vIdx === variantIdx
          ? {
              ...v,
              labels: v.labels.map((lbl, lIdx) =>
                lIdx === labelIdx ? { ...lbl, [field]: value } : lbl
              ),
            }
          : v
      ),
    }));
  };

  const addVariantLabel = (variantIdx: number) => {
    setNewProduct((prev) => ({
      ...prev,
      variants: prev.variants.map((v, idx) =>
        idx === variantIdx ? { ...v, labels: [...v.labels, { key: '', value: '' }] } : v
      ),
    }));
  };

  const removeVariantLabel = (variantIdx: number, labelIdx: number) => {
    setNewProduct((prev) => ({
      ...prev,
      variants: prev.variants.map((v, idx) =>
        idx === variantIdx && v.labels.length > 1
          ? { ...v, labels: v.labels.filter((_, lIdx) => lIdx !== labelIdx) }
          : v
      ),
    }));
  };

  const addVariantDraft = () => {
    setNewProduct((prev) => ({
      ...prev,
      variants: [...prev.variants, createDefaultVariant()],
    }));
  };

  const removeVariantDraft = (variantIdx: number) => {
    setNewProduct((prev) =>
      prev.variants.length > 1
        ? { ...prev, variants: prev.variants.filter((_, idx) => idx !== variantIdx) }
        : prev
    );
  };

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    const hasInvalidLabels = newProduct.variants.some(
      (variant) => Object.keys(buildVariantAttributes(variant.labels)).length === 0
    );
    if (hasInvalidLabels) {
      pushToast(
        'Each variant must have at least one non-empty label key and value',
        'error'
      );
      return;
    }
    createMutation.mutate();
  };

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
        {productsQuery.data?.map((product) => {
          const activeSections =
            product.homeSections ?? (product.isFeatured ? ['featured'] : []);
          return (
            <div
              key={product._id}
              className={`rounded-2xl border p-5 ${
                product.isActive
                  ? 'border-slate-200 bg-white'
                  : 'border-amber-200 bg-amber-50/40'
              }`}
            >
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{product.name}</h3>
                    {!product.isActive && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                        Archived
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Base price: {formatMoney(product.basePrice)} · {product.images.length}{' '}
                    image(s)
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-500">
                      Home display:
                    </span>
                    {HOME_SECTION_OPTIONS.map((section) => {
                      const selected = activeSections.includes(section.value);
                      return (
                        <button
                          key={section.value}
                          type="button"
                          disabled={updateHomeSectionsMutation.isPending}
                          onClick={() =>
                            toggleExistingProductHomeSection(product, section.value)
                          }
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                            selected
                              ? 'bg-[#BAE7E0] text-[#0F2E2A]'
                              : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                          }`}
                        >
                          {section.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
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
                    disabled={toggleArchiveMutation.isPending}
                    onClick={() =>
                      toggleArchiveMutation.mutate({
                        productId: product._id,
                        currentlyActive: product.isActive,
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      product.isActive
                        ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    {product.isActive ? (
                      <>
                        <Archive className="h-3.5 w-3.5" />
                        Archive
                      </>
                    ) : (
                      <>
                        <ArchiveRestore className="h-3.5 w-3.5" />
                        Unarchive
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {product.variants.map((variant) => {
                  const draftVal = stockDrafts[variant._id] ?? variant.stock;
                  const labelText = Object.entries(variant.attributes)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(' · ');
                  return (
                    <div
                      key={variant._id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">
                          {variant.sku}
                        </span>
                        {labelText ? (
                          <span className="text-slate-500"> ({labelText})</span>
                        ) : null}{' '}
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
          );
        })}
      </div>

      <Modal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create Product"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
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

          <div className="rounded-xl border border-slate-200 bg-[#E8F6F4]/60 p-3">
            <p className="mb-2 text-sm font-medium text-slate-700">
              Display on Home Page
            </p>
            <div className="flex flex-wrap gap-3">
              {HOME_SECTION_OPTIONS.map((section) => {
                const checked = newProduct.homeSections.includes(section.value);
                return (
                  <label
                    key={section.value}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleNewProductHomeSection(section.value)}
                      className="rounded border-slate-300 accent-[#0F2E2A]"
                    />
                    {section.label}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-800">
                Variants ({newProduct.variants.length})
              </p>
              <button
                type="button"
                onClick={addVariantDraft}
                className="inline-flex items-center gap-1 rounded-lg bg-[#E8F6F4] px-2.5 py-1 text-xs font-semibold text-[#0F2E2A] hover:bg-[#BAE7E0]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Variant
              </button>
            </div>

            {newProduct.variants.map((variant, vIdx) => (
              <div
                key={vIdx}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600">
                    Variant #{vIdx + 1}
                  </span>
                  {newProduct.variants.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeVariantDraft(vIdx)}
                      aria-label={`Remove variant ${vIdx + 1}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <Input
                    label="SKU"
                    required
                    value={variant.sku}
                    onChange={(e) => updateVariantField(vIdx, 'sku', e.target.value)}
                  />
                  <Input
                    label="Price (INR)"
                    type="number"
                    min={1}
                    required
                    value={variant.priceRupees}
                    onChange={(e) =>
                      updateVariantField(vIdx, 'priceRupees', e.target.value)
                    }
                  />
                  <Input
                    label="Stock"
                    type="number"
                    min={0}
                    required
                    value={variant.stock}
                    onChange={(e) => updateVariantField(vIdx, 'stock', e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600">
                      Variant Labels
                    </span>
                    <button
                      type="button"
                      onClick={() => addVariantLabel(vIdx)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F2E2A] hover:underline"
                    >
                      <Plus className="h-3 w-3" />
                      Add Label
                    </button>
                  </div>
                  {variant.labels.map((label, lIdx) => (
                    <div key={lIdx} className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Label name (e.g. Metal)"
                        value={label.key}
                        onChange={(e) =>
                          updateVariantLabel(vIdx, lIdx, 'key', e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Value (e.g. 22K Gold)"
                        value={label.value}
                        onChange={(e) =>
                          updateVariantLabel(vIdx, lIdx, 'value', e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      {variant.labels.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeVariantLabel(vIdx, lIdx)}
                          aria-label={`Remove label ${lIdx + 1}`}
                          className="rounded-lg p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={createMutation.isPending}
            className="mt-2 w-full rounded-xl bg-[#BAE7E0] py-2.5 text-sm font-semibold text-[#0F2E2A] hover:bg-[#a3ded5]"
          >
            Create Product
          </button>
        </form>
      </Modal>
    </div>
  );
}
