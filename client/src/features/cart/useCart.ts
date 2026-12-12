import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';
import type { ApiSuccess, GuestCartItem, HydratedCart } from '../../lib/types';
import { useAuthStore } from '../auth/authStore';
import { useCartStore } from './cartStore';

export const CART_QUERY_KEY = ['cart'] as const;

export function useCart() {
  const user = useAuthStore((s) => s.user);
  const { guestItems, addGuestItem, updateGuestQuantity, removeGuestItem, openDrawer } =
    useCartStore();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const serverCartQuery = useQuery({
    queryKey: CART_QUERY_KEY,
    enabled: Boolean(user),
    queryFn: async () => {
      const res = await api.get<ApiSuccess<{ cart: HydratedCart }>>('/cart');
      return res.data.data.cart;
    },
  });

  const addItemMutation = useMutation({
    mutationFn: async (item: GuestCartItem) => {
      const res = await api.post<ApiSuccess<{ cart: HydratedCart }>>('/cart/items', {
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
      });
      return res.data.data.cart;
    },
    onSuccess: (cart) => {
      queryClient.setQueryData(CART_QUERY_KEY, cart);
      pushToast('Added to cart', 'success');
      openDrawer();
    },
    onError: (err) => {
      pushToast(getApiErrorMessage(err), 'error');
    },
  });

  const updateQtyMutation = useMutation({
    mutationFn: async (vars: { variantId: string; quantity: number }) => {
      const res = await api.patch<ApiSuccess<{ cart: HydratedCart }>>(
        `/cart/items/${vars.variantId}`,
        { quantity: vars.quantity }
      );
      return res.data.data.cart;
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: CART_QUERY_KEY });
      const previous = queryClient.getQueryData<HydratedCart>(CART_QUERY_KEY);
      if (previous) {
        const items = previous.items.map((item) =>
          item.variantId === vars.variantId
            ? {
                ...item,
                quantity: vars.quantity,
                lineTotal: item.unitPrice * vars.quantity,
              }
            : item
        );
        queryClient.setQueryData<HydratedCart>(CART_QUERY_KEY, {
          items,
          subtotal: items.reduce((sum, i) => sum + i.lineTotal, 0),
          totalQuantity: items.reduce((sum, i) => sum + i.quantity, 0),
        });
      }
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(CART_QUERY_KEY, context.previous);
      }
      pushToast(getApiErrorMessage(err), 'error');
    },
    onSuccess: (cart) => {
      queryClient.setQueryData(CART_QUERY_KEY, cart);
    },
  });

  const removeItemMutation = useMutation({
    mutationFn: async (variantId: string) => {
      const res = await api.delete<ApiSuccess<{ cart: HydratedCart }>>(
        `/cart/items/${variantId}`
      );
      return res.data.data.cart;
    },
    onMutate: async (variantId) => {
      await queryClient.cancelQueries({ queryKey: CART_QUERY_KEY });
      const previous = queryClient.getQueryData<HydratedCart>(CART_QUERY_KEY);
      if (previous) {
        const items = previous.items.filter((i) => i.variantId !== variantId);
        queryClient.setQueryData<HydratedCart>(CART_QUERY_KEY, {
          items,
          subtotal: items.reduce((sum, i) => sum + i.lineTotal, 0),
          totalQuantity: items.reduce((sum, i) => sum + i.quantity, 0),
        });
      }
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(CART_QUERY_KEY, context.previous);
      }
      pushToast(getApiErrorMessage(err), 'error');
    },
    onSuccess: (cart) => {
      queryClient.setQueryData(CART_QUERY_KEY, cart);
      pushToast('Item removed from cart', 'info');
    },
  });

  const guestHydrated: HydratedCart = {
    items: guestItems.map((i) => ({
      ...i,
      lineTotal: i.unitPrice * i.quantity,
    })),
    subtotal: guestItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    totalQuantity: guestItems.reduce((sum, i) => sum + i.quantity, 0),
  };

  const cart: HydratedCart = user
    ? (serverCartQuery.data ?? { items: [], subtotal: 0, totalQuantity: 0 })
    : guestHydrated;

  const addItem = (item: GuestCartItem) => {
    if (user) {
      addItemMutation.mutate(item);
    } else {
      addGuestItem(item);
      pushToast('Added to cart', 'success');
      openDrawer();
    }
  };

  const addItemAsync = async (item: GuestCartItem): Promise<void> => {
    if (user) {
      await addItemMutation.mutateAsync(item);
    } else {
      addGuestItem(item);
      pushToast('Added to cart', 'success');
      openDrawer();
    }
  };

  const updateQuantity = (variantId: string, quantity: number) => {
    if (user) {
      updateQtyMutation.mutate({ variantId, quantity });
    } else {
      updateGuestQuantity(variantId, quantity);
    }
  };

  const removeItem = (variantId: string) => {
    if (user) {
      removeItemMutation.mutate(variantId);
    } else {
      removeGuestItem(variantId);
      pushToast('Item removed from cart', 'info');
    }
  };

  return {
    cart,
    isLoading: user ? serverCartQuery.isLoading : false,
    addItem,
    addItemAsync,
    updateQuantity,
    removeItem,
    isUpdating:
      addItemMutation.isPending ||
      updateQtyMutation.isPending ||
      removeItemMutation.isPending,
  };
}
