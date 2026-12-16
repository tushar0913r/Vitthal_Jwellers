import {
  Heart,
  LogOut,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  User as UserIcon,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Modal } from '../components/ui/Modal';
import { ToastContainer, useToastStore } from '../components/ui/Toast';
import { useAuthStore } from '../features/auth/authStore';
import { CartDrawer } from '../features/cart/CartDrawer';
import { useCartStore } from '../features/cart/cartStore';
import { CART_QUERY_KEY, useCart } from '../features/cart/useCart';
import { api } from '../lib/api';

export function Layout() {
  const [searchTerm, setSearchTerm] = useState('');
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [logoutConfirmed, setLogoutConfirmed] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);
  const openDrawer = useCartStore((s) => s.openDrawer);
  const { cart } = useCart();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const wishlistCount = user?.wishlist.length ?? 0;

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    void navigate(trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : '/products');
  };

  const openLogoutConfirm = () => {
    setLogoutConfirmed(false);
    setIsLogoutModalOpen(true);
  };

  const handleTwoFactorLogout = async () => {
    if (!logoutConfirmed) return;
    setIsLoggingOut(true);
    try {
      await api.post('/auth/logout');
    } catch {
      // Clear local session regardless of network outcome
    } finally {
      setIsLoggingOut(false);
    }
    clearSession();
    queryClient.removeQueries({ queryKey: CART_QUERY_KEY });
    setIsLogoutModalOpen(false);
    setLogoutConfirmed(false);
    pushToast('Signed out of Vitthal Jwellers', 'info');
    void navigate('/');
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#E8F6F4]">
      <header className="sticky top-0 z-40 border-b border-[#BAE7E0] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link
              to="/"
              className="flex items-center gap-2 text-xl font-bold tracking-tight text-[#0F2E2A]"
            >
              <span className="rounded-lg bg-[#BAE7E0] px-2 py-0.5 text-sm font-extrabold text-[#0F2E2A]">
                VJ
              </span>
              <span>Vitthal Jwellers</span>
            </Link>
            <nav className="hidden items-center gap-5 text-sm font-medium text-slate-700 md:flex">
              <Link
                to="/products"
                className="rounded-lg px-2 py-1 hover:bg-[#E8F6F4] hover:text-[#0F2E2A]"
              >
                Shop All
              </Link>
              <Link
                to="/products?category=bangles"
                className="rounded-lg px-2 py-1 hover:bg-[#E8F6F4] hover:text-[#0F2E2A]"
              >
                Bangles
              </Link>
              <Link
                to="/products?category=necklace"
                className="rounded-lg px-2 py-1 hover:bg-[#E8F6F4] hover:text-[#0F2E2A]"
              >
                Necklace
              </Link>
              <Link
                to="/products?category=rings"
                className="rounded-lg px-2 py-1 hover:bg-[#E8F6F4] hover:text-[#0F2E2A]"
              >
                Rings
              </Link>
            </nav>
          </div>

          <form
            onSubmit={handleSearch}
            className="order-3 w-full sm:order-2 sm:max-w-xs md:max-w-sm"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search bangles, necklaces, rings..."
                aria-label="Search products"
                className="w-full rounded-xl border border-[#BAE7E0] bg-[#E8F6F4] py-2 pl-9 pr-4 text-sm text-[#0F2E2A] outline-none focus:border-[#0F2E2A] focus:bg-white focus:ring-2 focus:ring-[#BAE7E0]"
              />
            </div>
          </form>

          <div className="order-2 flex items-center gap-2 sm:order-3">
            {user?.role === 'admin' && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#BAE7E0] px-3 py-2 text-xs font-semibold text-[#0F2E2A] hover:bg-[#a3ded5]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            )}

            {user && user.role !== 'admin' && (
              <>
                <Link
                  to="/wishlist"
                  aria-label="Wishlist"
                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-slate-700 hover:bg-[#E8F6F4]"
                >
                  <Heart
                    className={`h-5 w-5 transition ${
                      wishlistCount > 0 ? 'fill-rose-600 text-rose-600' : 'text-slate-600'
                    }`}
                  />
                  {wishlistCount >= 1 && (
                    <span className="rounded-full bg-[#BAE7E0] px-1.5 py-0.5 text-xs font-bold text-[#0F2E2A]">
                      {wishlistCount}
                    </span>
                  )}
                </Link>
                <Link
                  to="/orders"
                  aria-label="My Orders"
                  className="rounded-xl p-2 text-slate-700 hover:bg-[#E8F6F4] hover:text-[#0F2E2A]"
                >
                  <Package className="h-5 w-5" />
                </Link>
              </>
            )}

            {user && (
              <Link
                to="/account"
                aria-label="My Account"
                className="rounded-xl p-2 text-slate-700 hover:bg-[#E8F6F4] hover:text-[#0F2E2A]"
              >
                <UserIcon className="h-5 w-5" />
              </Link>
            )}

            {user?.role !== 'admin' && (
              <button
                type="button"
                onClick={openDrawer}
                aria-label="Open shopping cart"
                className="relative inline-flex items-center gap-1.5 rounded-xl border border-[#BAE7E0] bg-[#E8F6F4] px-3 py-2 text-sm font-semibold text-[#0F2E2A] hover:bg-[#BAE7E0]"
              >
                <ShoppingBag className="h-4 w-4 text-[#0F2E2A]" />
                <span>{cart.totalQuantity}</span>
              </button>
            )}

            {user ? (
              <button
                type="button"
                onClick={openLogoutConfirm}
                aria-label="Sign out"
                className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-[#E8F6F4] hover:text-[#0F2E2A]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : (
              <Link
                to="/login"
                className="rounded-xl bg-[#BAE7E0] px-4 py-2 text-sm font-semibold text-[#0F2E2A] hover:bg-[#a3ded5]"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Outlet />
      </main>

      <footer className="border-t border-[#BAE7E0] bg-white py-8 text-center text-xs font-medium text-slate-600">
        Vitthal Jwellers — Fine Jewelry Storefront
      </footer>

      <Modal
        open={isLogoutModalOpen}
        onClose={() => {
          setIsLogoutModalOpen(false);
          setLogoutConfirmed(false);
        }}
        title="Confirm Sign Out"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Two-step sign-out verification: please confirm below before ending your active
            session with <strong>Vitthal Jwellers</strong>.
          </p>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#BAE7E0] bg-[#E8F6F4] p-3 text-sm font-medium text-[#0F2E2A]">
            <input
              type="checkbox"
              checked={logoutConfirmed}
              onChange={(e) => setLogoutConfirmed(e.target.checked)}
              className="h-4 w-4 rounded border-slate-400"
            />
            <span>Yes, I want to sign out of my account</span>
          </label>
          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setIsLogoutModalOpen(false);
                setLogoutConfirmed(false);
              }}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!logoutConfirmed || isLoggingOut}
              onClick={() => {
                void handleTwoFactorLogout();
              }}
              className="rounded-xl bg-[#BAE7E0] px-4 py-2 text-sm font-semibold text-[#0F2E2A] hover:bg-[#a3ded5] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isLoggingOut ? 'Signing Out...' : 'Confirm Sign Out'}
            </button>
          </div>
        </div>
      </Modal>

      {user?.role !== 'admin' && <CartDrawer />}
      <ToastContainer />
    </div>
  );
}
