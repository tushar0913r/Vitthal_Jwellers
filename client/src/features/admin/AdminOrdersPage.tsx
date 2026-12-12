import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatMoney } from '../../lib/formatMoney';
import type { ApiSuccess, Order, OrderStatus } from '../../lib/types';

export function AdminOrdersPage() {
  const [statusFilter, setStatusFilter] = useState('');
  const [shipOrderId, setShipOrderId] = useState<string | null>(null);
  const [courierName, setCourierName] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const ordersQuery = useQuery({
    queryKey: ['admin', 'orders', statusFilter],
    queryFn: async () => {
      const res = await api.get<ApiSuccess<{ orders: Order[] }>>('/admin/orders', {
        params: statusFilter ? { status: statusFilter } : undefined,
      });
      return res.data.data.orders;
    },
  });

  const transitionMutation = useMutation({
    mutationFn: async (vars: {
      id: string;
      orderStatus: OrderStatus;
      courierName?: string;
      trackingNumber?: string;
    }) => {
      await api.patch(`/admin/orders/${vars.id}`, {
        orderStatus: vars.orderStatus,
        ...(vars.courierName ? { courierName: vars.courierName } : {}),
        ...(vars.trackingNumber ? { trackingNumber: vars.trackingNumber } : {}),
      });
    },
    onSuccess: async () => {
      setShipOrderId(null);
      setCourierName('');
      setTrackingNumber('');
      pushToast('Order status updated', 'success');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-between">
        <h2 className="text-lg font-bold text-slate-900">Order Fulfillment</h2>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="PAID">PAID</option>
          <option value="PROCESSING">PROCESSING</option>
          <option value="SHIPPED">SHIPPED</option>
          <option value="DELIVERED">DELIVERED</option>
          <option value="CANCELLED">CANCELLED</option>
          <option value="REFUNDED">REFUNDED</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="p-4">Order</th>
              <th className="p-4">Status</th>
              <th className="p-4">Payment</th>
              <th className="p-4">Total</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ordersQuery.data?.map((order) => (
              <tr key={order._id}>
                <td className="p-4 font-semibold text-slate-900">{order.orderNumber}</td>
                <td className="p-4">{order.orderStatus}</td>
                <td className="p-4">{order.paymentStatus}</td>
                <td className="p-4 font-medium">
                  {formatMoney(order.pricing.grandTotal)}
                </td>
                <td className="space-x-2 p-4 text-right">
                  {order.orderStatus === 'PAID' && (
                    <button
                      type="button"
                      onClick={() =>
                        transitionMutation.mutate({
                          id: order._id,
                          orderStatus: 'PROCESSING',
                        })
                      }
                      className="rounded-lg bg-[#BAE7E0] px-3 py-1.5 text-xs font-semibold text-[#0F2E2A]"
                    >
                      Mark Processing
                    </button>
                  )}
                  {order.orderStatus === 'PROCESSING' && (
                    <button
                      type="button"
                      onClick={() => setShipOrderId(order._id)}
                      className="rounded-lg bg-[#BAE7E0] px-3 py-1.5 text-xs font-semibold text-[#0F2E2A]"
                    >
                      Ship Order
                    </button>
                  )}
                  {order.orderStatus === 'SHIPPED' && (
                    <button
                      type="button"
                      onClick={() =>
                        transitionMutation.mutate({
                          id: order._id,
                          orderStatus: 'DELIVERED',
                        })
                      }
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Mark Delivered
                    </button>
                  )}
                  {order.orderStatus === 'DELIVERED' && (
                    <button
                      type="button"
                      onClick={() =>
                        transitionMutation.mutate({
                          id: order._id,
                          orderStatus: 'REFUNDED',
                        })
                      }
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Refund
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={Boolean(shipOrderId)}
        onClose={() => setShipOrderId(null)}
        title="Enter Shipment Tracking"
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!shipOrderId) return;
            transitionMutation.mutate({
              id: shipOrderId,
              orderStatus: 'SHIPPED',
              courierName,
              trackingNumber,
            });
          }}
          className="space-y-4"
        >
          <Input
            label="Courier Name"
            required
            value={courierName}
            onChange={(e) => setCourierName(e.target.value)}
          />
          <Input
            label="Tracking Number"
            required
            value={trackingNumber}
            onChange={(e) => setTrackingNumber(e.target.value)}
          />
          <button
            type="submit"
            disabled={transitionMutation.isPending}
            className="w-full rounded-xl bg-[#BAE7E0] py-2.5 text-sm font-semibold text-[#0F2E2A]"
          >
            Confirm Shipment
          </button>
        </form>
      </Modal>
    </div>
  );
}
