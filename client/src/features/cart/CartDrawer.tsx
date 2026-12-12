import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatMoney } from '../../lib/formatMoney';
import { useAuthStore } from '../auth/authStore';
import { useCartStore } from './cartStore';
import { useCart } from './useCart';

export function CartDrawer() {
  const { isDrawerOpen, closeDrawer } = useCartStore();
  const { cart, updateQuantity, removeItem } = useCart();
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDrawerOpen, closeDrawer]);

  if (!isDrawerOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart"
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeDrawer();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#BAE7E0] bg-[#E8F6F4] px-6 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[#0F2E2A]" />
            <h2 className="text-lg font-semibold text-[#0F2E2A]">
              Your Cart ({cart.totalQuantity})
            </h2>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close cart drawer"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {cart.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <ShoppingBag className="mb-3 h-12 w-12 text-slate-300" />
              <p className="mb-1 text-base font-medium text-slate-900">
                Your cart is empty
              </p>
              <p className="mb-5 text-sm text-slate-500">
                Explore our curated products to get started.
              </p>
              <Link
                to="/products"
                onClick={closeDrawer}
                className="rounded-xl bg-[#BAE7E0] px-5 py-2.5 text-sm font-semibold text-[#0F2E2A] hover:bg-[#a3ded5]"
              >
                Browse Collection
              </Link>
            </div>
          ) : (
            <ul className="space-y-4">
              {cart.items.map((item) => (
                <li
                  key={item.variantId}
                  className="flex gap-4 rounded-xl border border-slate-200 p-3"
                >
                  <img
                    src={
                      item.image ?? 'https://placehold.co/96x96/f1f5f9/64748b?text=Item'
                    }
                    alt={item.name}
                    className="h-20 w-20 rounded-lg object-cover bg-slate-100"
                  />
                  <div className="flex flex-1 flex-col justify-between">
                    <div>
                      <Link
                        to={`/products/${item.slug}`}
                        onClick={closeDrawer}
                        className="text-sm font-semibold text-[#0F2E2A] hover:underline"
                      >
                        {item.name}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {Object.entries(item.attributes)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(' · ')}
                      </p>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center rounded-lg border border-slate-200">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          disabled={item.quantity <= 1}
                          onClick={() =>
                            updateQuantity(item.variantId, item.quantity - 1)
                          }
                          className="p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-semibold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          disabled={item.quantity >= item.stock}
                          onClick={() =>
                            updateQuantity(item.variantId, item.quantity + 1)
                          }
                          className="p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-semibold text-slate-900">
                          {formatMoney(item.lineTotal)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => removeItem(item.variantId)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {cart.items.length > 0 && (
          <div className="border-t border-slate-200 p-6">
            <div className="mb-4 flex items-center justify-between text-base font-semibold text-slate-900">
              <span>Subtotal</span>
              <span>{formatMoney(cart.subtotal)}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                closeDrawer();
                void navigate(user ? '/checkout' : '/login?redirect=/checkout');
              }}
              className="w-full rounded-xl bg-[#BAE7E0] py-3 text-sm font-semibold text-[#0F2E2A] transition hover:bg-[#a3ded5]"
            >
              {user ? 'Proceed to Checkout' : 'Sign In to Checkout'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
