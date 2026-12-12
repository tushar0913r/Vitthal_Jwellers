import { create } from 'zustand';
import { api } from '../../lib/api';
import type { ApiSuccess, GuestCartItem, HydratedCart } from '../../lib/types';

const STORAGE_KEY = 'mern_ecommerce_guest_cart';

function loadGuestCart(): GuestCartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GuestCartItem[]) : [];
  } catch {
    return [];
  }
}

function saveGuestCart(items: GuestCartItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

interface CartUiState {
  isDrawerOpen: boolean;
  guestItems: GuestCartItem[];
  openDrawer: () => void;
  closeDrawer: () => void;
  addGuestItem: (item: GuestCartItem) => void;
  updateGuestQuantity: (variantId: string, quantity: number) => void;
  removeGuestItem: (variantId: string) => void;
  clearGuestCart: () => void;
  mergeIntoServerCart: () => Promise<HydratedCart | null>;
}

export const useCartStore = create<CartUiState>((set, get) => ({
  isDrawerOpen: false,
  guestItems: loadGuestCart(),
  openDrawer: () => set({ isDrawerOpen: true }),
  closeDrawer: () => set({ isDrawerOpen: false }),
  addGuestItem: (incoming) => {
    const current = get().guestItems;
    const existing = current.find(
      (i) => i.productId === incoming.productId && i.variantId === incoming.variantId
    );
    const updated = existing
      ? current.map((i) =>
          i.productId === incoming.productId && i.variantId === incoming.variantId
            ? {
                ...i,
                quantity: Math.min(i.quantity + incoming.quantity, incoming.stock),
                unitPrice: incoming.unitPrice,
                stock: incoming.stock,
              }
            : i
        )
      : [
          ...current,
          { ...incoming, quantity: Math.min(incoming.quantity, incoming.stock) },
        ];
    saveGuestCart(updated);
    set({ guestItems: updated });
  },
  updateGuestQuantity: (variantId, quantity) => {
    const updated = get().guestItems.map((i) =>
      i.variantId === variantId
        ? { ...i, quantity: Math.max(1, Math.min(quantity, i.stock)) }
        : i
    );
    saveGuestCart(updated);
    set({ guestItems: updated });
  },
  removeGuestItem: (variantId) => {
    const updated = get().guestItems.filter((i) => i.variantId !== variantId);
    saveGuestCart(updated);
    set({ guestItems: updated });
  },
  clearGuestCart: () => {
    saveGuestCart([]);
    set({ guestItems: [] });
  },
  mergeIntoServerCart: async () => {
    const items = get().guestItems;
    if (items.length === 0) return null;
    const res = await api.post<ApiSuccess<{ cart: HydratedCart }>>('/cart/merge', {
      items: items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId,
        quantity: i.quantity,
      })),
    });
    saveGuestCart([]);
    set({ guestItems: [] });
    return res.data.data.cart;
  },
}));
