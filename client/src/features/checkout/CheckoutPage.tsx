import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CreditCard, MapPin, Plus, Tag } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatMoney } from '../../lib/formatMoney';
import type {
  Address,
  ApiSuccess,
  Order,
  OrderPricing,
  PaymentGateway,
} from '../../lib/types';
import { useAuthStore } from '../auth/authStore';
import { CART_QUERY_KEY, useCart } from '../cart/useCart';

interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
  };
  handler: () => void;
  modal?: {
    ondismiss?: () => void;
  };
}

interface RazorpayInstance {
  open: () => void;
}

type RazorpayConstructor = new (options: RazorpayCheckoutOptions) => RazorpayInstance;

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    const win = window as unknown as { Razorpay?: RazorpayConstructor };
    if (win.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutPage() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const { cart } = useCart();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const defaultAddressId =
    user?.addresses.find((a) => a.isDefault)?.id ?? user?.addresses[0]?.id ?? '';
  const [selectedAddressId, setSelectedAddressId] = useState(defaultAddressId);
  const [couponCode, setCouponCode] = useState('');
  const [validatedPricing, setValidatedPricing] = useState<OrderPricing | null>(null);
  const [gateway, setGateway] = useState<PaymentGateway>('RAZORPAY');
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);

  const [newAddress, setNewAddress] = useState({
    fullName: user?.name ?? '',
    phone: '',
    line1: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
  });

  const validateCouponMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<
        ApiSuccess<{ valid: true; couponCode: string; pricing: OrderPricing }>
      >('/coupons/validate', { couponCode });
      return res.data.data;
    },
    onSuccess: (data) => {
      setValidatedPricing(data.pricing);
      pushToast(`Coupon ${data.couponCode} applied!`, 'success');
    },
    onError: (err) => {
      setValidatedPricing(null);
      pushToast(getApiErrorMessage(err), 'error');
    },
  });

  const addAddressMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<ApiSuccess<{ addresses: Address[] }>>(
        '/users/me/addresses',
        { ...newAddress, isDefault: true }
      );
      return res.data.data.addresses;
    },
    onSuccess: (addresses) => {
      if (user) {
        setUser({ ...user, addresses });
      }
      const latest = addresses[addresses.length - 1];
      if (latest) setSelectedAddressId(latest.id);
      setIsAddressModalOpen(false);
      pushToast('Shipping address saved', 'success');
    },
    onError: (err) => {
      pushToast(getApiErrorMessage(err), 'error');
    },
  });

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<
        ApiSuccess<{
          order: Order;
          payment: {
            paymentIntentId: string;
            gatewayOrderId?: string;
            keyId?: string;
            amount: number;
            currency: string;
          };
        }>
      >('/orders/checkout', {
        shippingAddressId: selectedAddressId,
        ...(validatedPricing?.couponCode
          ? { couponCode: validatedPricing.couponCode }
          : {}),
        paymentGateway: gateway,
      });
      return res.data.data;
    },
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });

      if (gateway === 'RAZORPAY' && data.payment.gatewayOrderId && data.payment.keyId) {
        const loaded = await loadRazorpayScript();
        const win = window as unknown as { Razorpay?: RazorpayConstructor };
        if (loaded && win.Razorpay) {
          const rzp = new win.Razorpay({
            key: data.payment.keyId,
            amount: data.payment.amount,
            currency: data.payment.currency,
            name: 'Vitthal Jwellers',
            description: `Order ${data.order.orderNumber}`,
            order_id: data.payment.gatewayOrderId,
            prefill: {
              ...(user?.name ? { name: user.name } : {}),
              ...(user?.email ? { email: user.email } : {}),
            },
            handler: () => {
              pushToast(
                'Payment submitted! Confirming with gateway webhook...',
                'success'
              );
              void navigate(`/orders/${data.order._id}`);
            },
            modal: {
              ondismiss: () => {
                pushToast(
                  `Order ${data.order.orderNumber} reserved while payment is pending.`,
                  'info'
                );
                void navigate(`/orders/${data.order._id}`);
              },
            },
          });
          rzp.open();
          return;
        }
      }

      pushToast(
        `Order ${data.order.orderNumber} reserved (${data.payment.paymentIntentId})`,
        'success'
      );
      void navigate(`/orders/${data.order._id}`);
    },
    onError: (err) => {
      pushToast(getApiErrorMessage(err), 'error');
    },
  });

  if (cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <h1 className="mb-2 text-xl font-bold text-slate-900">Your cart is empty</h1>
        <p className="mb-6 text-sm text-slate-500">
          Add items to your cart before checking out.
        </p>
        <Link
          to="/products"
          className="inline-block rounded-xl bg-[#BAE7E0] px-5 py-2.5 text-sm font-semibold text-[#0F2E2A] hover:bg-[#a3ded5]"
        >
          Browse Products
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <section className="rounded-2xl border border-[#BAE7E0] bg-white p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#0F2E2A]">
              <MapPin className="h-5 w-5 text-[#0F2E2A]" />
              Shipping Address
            </h2>
            <button
              type="button"
              onClick={() => setIsAddressModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#BAE7E0] bg-[#E8F6F4] px-3 py-1.5 text-xs font-semibold text-[#0F2E2A] hover:bg-[#BAE7E0]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Address
            </button>
          </div>

          {!user?.addresses.length ? (
            <p className="text-sm text-slate-500">
              No saved addresses yet. Add a shipping address to continue.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {user.addresses.map((addr) => (
                <label
                  key={addr.id}
                  className={`cursor-pointer rounded-xl border p-4 transition ${
                    selectedAddressId === addr.id
                      ? 'border-[#0F2E2A] bg-[#E8F6F4]'
                      : 'border-[#BAE7E0] hover:bg-[#E8F6F4]/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="shippingAddress"
                    value={addr.id}
                    checked={selectedAddressId === addr.id}
                    onChange={() => setSelectedAddressId(addr.id)}
                    className="sr-only"
                  />
                  <p className="text-sm font-semibold text-slate-900">{addr.fullName}</p>
                  <p className="text-xs text-slate-600">
                    {addr.line1}, {addr.city}, {addr.state} {addr.postalCode}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{addr.phone}</p>
                </label>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#BAE7E0] bg-white p-6">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-[#0F2E2A]">
            <CreditCard className="h-5 w-5 text-[#0F2E2A]" />
            Payment Gateway
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['RAZORPAY', 'STRIPE'] as const).map((gw) => (
              <label
                key={gw}
                className={`flex cursor-pointer items-center justify-between rounded-xl border p-4 ${
                  gateway === gw ? 'border-[#0F2E2A] bg-[#E8F6F4]' : 'border-[#BAE7E0]'
                }`}
              >
                <span className="text-sm font-semibold text-slate-900">
                  {gw === 'RAZORPAY' ? 'Razorpay (INR)' : 'Stripe (USD)'}
                </span>
                <input
                  type="radio"
                  name="gateway"
                  checked={gateway === gw}
                  onChange={() => setGateway(gw)}
                />
              </label>
            ))}
          </div>
        </section>
      </div>

      <aside className="h-fit space-y-5 rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-bold text-slate-900">Order Summary</h2>

        <div className="flex gap-2">
          <input
            type="text"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
            placeholder="Promo code"
            aria-label="Coupon code"
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase"
          />
          <button
            type="button"
            disabled={!couponCode.trim() || validateCouponMutation.isPending}
            onClick={() => validateCouponMutation.mutate()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Tag className="h-3.5 w-3.5" />
            Apply
          </button>
        </div>

        <dl className="space-y-2 border-t border-slate-100 pt-4 text-sm">
          <div className="flex justify-between text-slate-600">
            <dt>Subtotal ({cart.totalQuantity} items)</dt>
            <dd>{formatMoney(validatedPricing?.subtotal ?? cart.subtotal)}</dd>
          </div>
          {validatedPricing && (
            <>
              {validatedPricing.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <dt>Discount ({validatedPricing.couponCode})</dt>
                  <dd>-{formatMoney(validatedPricing.discount)}</dd>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <dt>Estimated Tax</dt>
                <dd>{formatMoney(validatedPricing.tax)}</dd>
              </div>
              <div className="flex justify-between text-slate-600">
                <dt>Shipping</dt>
                <dd>
                  {validatedPricing.shippingFee === 0
                    ? 'Free'
                    : formatMoney(validatedPricing.shippingFee)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-slate-900">
                <dt>Authoritative Total</dt>
                <dd>{formatMoney(validatedPricing.grandTotal)}</dd>
              </div>
            </>
          )}
        </dl>

        <button
          type="button"
          disabled={!selectedAddressId || checkoutMutation.isPending}
          onClick={() => checkoutMutation.mutate()}
          className="w-full rounded-xl bg-[#BAE7E0] py-3.5 text-sm font-semibold text-[#0F2E2A] transition hover:bg-[#a3ded5] disabled:bg-slate-200 disabled:text-slate-500"
        >
          {checkoutMutation.isPending ? 'Reserving Inventory...' : 'Place Order & Pay'}
        </button>
      </aside>

      <Modal
        open={isAddressModalOpen}
        onClose={() => setIsAddressModalOpen(false)}
        title="Add Shipping Address"
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            addAddressMutation.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Full Name"
            required
            value={newAddress.fullName}
            onChange={(e) => setNewAddress({ ...newAddress, fullName: e.target.value })}
          />
          <Input
            label="Phone"
            required
            value={newAddress.phone}
            onChange={(e) => setNewAddress({ ...newAddress, phone: e.target.value })}
          />
          <Input
            label="Address Line 1"
            required
            value={newAddress.line1}
            onChange={(e) => setNewAddress({ ...newAddress, line1: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="City"
              required
              value={newAddress.city}
              onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
            />
            <Input
              label="State"
              required
              value={newAddress.state}
              onChange={(e) => setNewAddress({ ...newAddress, state: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Postal Code"
              required
              value={newAddress.postalCode}
              onChange={(e) =>
                setNewAddress({ ...newAddress, postalCode: e.target.value })
              }
            />
            <Input
              label="Country"
              required
              value={newAddress.country}
              onChange={(e) => setNewAddress({ ...newAddress, country: e.target.value })}
            />
          </div>
          <button
            type="submit"
            disabled={addAddressMutation.isPending}
            className="mt-2 w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Save Address
          </button>
        </form>
      </Modal>
    </div>
  );
}
