import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, XCircle } from 'lucide-react';
import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Skeleton } from '../../components/ui/Skeleton';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatMoney } from '../../lib/formatMoney';
import type { ApiSuccess, Order } from '../../lib/types';
import { CART_QUERY_KEY } from '../cart/useCart';

export function OrderDetailPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const orderQuery = useQuery({
    queryKey: ['order', id],
    enabled: Boolean(id),
    refetchInterval: (query) =>
      query.state.data?.orderStatus === 'PENDING' ? 3000 : false,
    queryFn: async () => {
      const res = await api.get<ApiSuccess<{ order: Order }>>(`/orders/${id}`);
      return res.data.data.order;
    },
  });

  useEffect(() => {
    if (orderQuery.data?.paymentStatus === 'PAID') {
      void queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
    }
  }, [orderQuery.data?.paymentStatus, queryClient]);

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<ApiSuccess<{ order: Order }>>(`/orders/${id}/cancel`);
      return res.data.data.order;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['order', id], updated);
      pushToast('Order cancelled and refund initiated', 'success');
    },
    onError: (err) => {
      pushToast(getApiErrorMessage(err), 'error');
    },
  });

  const handleDownloadInvoice = async (orderNumber: string) => {
    try {
      const res = await api.get<Blob>(`/orders/${id}/invoice`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `invoice-${orderNumber}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      pushToast(getApiErrorMessage(err), 'error');
    }
  };

  if (orderQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  const order = orderQuery.data;
  if (!order) {
    return <p className="text-slate-600">Order not found.</p>;
  }

  const canCancel = order.orderStatus === 'PAID' || order.orderStatus === 'PROCESSING';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{order.orderNumber}</h1>
          <p className="text-sm text-slate-500">
            Status: <strong>{order.orderStatus}</strong> · Payment:{' '}
            <strong>{order.paymentStatus}</strong>
          </p>
          {order.trackingNumber && (
            <p className="mt-1 text-xs text-indigo-700">
              Tracking: {order.courierName} — {order.trackingNumber}
            </p>
          )}
        </div>
        <div className="flex gap-3">
          {order.paymentStatus === 'PAID' && (
            <button
              type="button"
              onClick={() => {
                void handleDownloadInvoice(order.orderNumber);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              PDF Invoice
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              disabled={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" />
              Cancel Order
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">Items Snapshot</h2>
          <ul className="divide-y divide-slate-100">
            {order.items.map((item) => (
              <li
                key={item.variantId}
                className="flex items-center justify-between py-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-900">{item.name}</p>
                  <p className="text-xs text-slate-500">
                    SKU: {item.sku} · Qty: {item.quantity}
                  </p>
                </div>
                <span className="font-semibold text-slate-900">
                  {formatMoney(item.unitPrice * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <h2 className="pt-4 text-base font-bold text-slate-900">Status Timeline</h2>
          <ol className="space-y-3 border-l-2 border-indigo-100 pl-4">
            {order.statusHistory.map((entry, idx) => (
              <li key={idx} className="text-sm">
                <p className="font-semibold text-slate-900">{entry.status}</p>
                <p className="text-xs text-slate-500">
                  {new Date(entry.changedAt).toLocaleString()}
                  {entry.note ? ` — ${entry.note}` : ''}
                </p>
              </li>
            ))}
          </ol>
        </div>

        <div className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-sm">
          <h2 className="text-base font-bold text-slate-900">Totals & Shipping</h2>
          <dl className="space-y-2 text-slate-600">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd>{formatMoney(order.pricing.subtotal)}</dd>
            </div>
            {order.pricing.discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Discount</dt>
                <dd>-{formatMoney(order.pricing.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt>Tax</dt>
              <dd>{formatMoney(order.pricing.tax)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Shipping</dt>
              <dd>{formatMoney(order.pricing.shippingFee)}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-2 font-bold text-slate-900">
              <dt>Grand Total</dt>
              <dd>{formatMoney(order.pricing.grandTotal)}</dd>
            </div>
          </dl>
          <div className="border-t border-slate-100 pt-3 text-xs text-slate-600">
            <p className="font-semibold text-slate-900">
              {order.shippingAddress.fullName}
            </p>
            <p>{order.shippingAddress.line1}</p>
            <p>
              {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
              {order.shippingAddress.postalCode}
            </p>
            <p>{order.shippingAddress.country}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
