import { useQuery } from '@tanstack/react-query';
import { Package } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Skeleton } from '../../components/ui/Skeleton';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/formatMoney';
import type { ApiSuccess, Order, PaginationMeta } from '../../lib/types';

export function OrdersPage() {
  const [page, setPage] = useState(1);

  const ordersQuery = useQuery({
    queryKey: ['orders', 'me', page],
    queryFn: async () => {
      const res = await api.get<ApiSuccess<{ orders: Order[] }>>('/orders/me', {
        params: { page, limit: 10 },
      });
      return {
        orders: res.data.data.orders,
        meta: res.data.meta as PaginationMeta,
      };
    },
  });

  if (ordersQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
      </div>
    );
  }

  const orders = ordersQuery.data?.orders ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">My Orders</h1>

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <Package className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="mb-4 text-slate-600">You have not placed any orders yet.</p>
          <Link
            to="/products"
            className="inline-block rounded-xl bg-[#BAE7E0] px-5 py-2.5 text-sm font-semibold text-[#0F2E2A]"
          >
            Start Shopping
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <Link
              key={order._id}
              to={`/orders/${order._id}`}
              className="block rounded-2xl border border-[#BAE7E0] bg-white p-5 transition hover:bg-[#E8F6F4]"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-slate-900">{order.orderNumber}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(order.createdAt).toLocaleDateString()} ·{' '}
                    {order.items.length} item(s)
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                    {order.orderStatus}
                  </span>
                  <span className="text-base font-bold text-slate-900">
                    {formatMoney(order.pricing.grandTotal)}
                  </span>
                </div>
              </div>
            </Link>
          ))}

          {ordersQuery.data?.meta && ordersQuery.data.meta.totalPages > 1 && (
            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= ordersQuery.data.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
