import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Input } from '../../components/ui/Input';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';
import type { ApiSuccess, Coupon } from '../../lib/types';

export function AdminCouponsPage() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FLAT'>('PERCENT');
  const [discountValue, setDiscountValue] = useState('15');
  const [maxGlobalUses, setMaxGlobalUses] = useState('100');

  const couponsQuery = useQuery({
    queryKey: ['admin', 'coupons'],
    queryFn: async () => {
      const res = await api.get<ApiSuccess<{ coupons: Coupon[] }>>('/admin/coupons');
      return res.data.data.coupons;
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      await api.post('/admin/coupons', {
        code: code.toUpperCase(),
        discountType,
        discountValue: Number(discountValue),
        minCartSubtotal: 0,
        maxGlobalUses: Number(maxGlobalUses),
        maxUsesPerUser: 1,
        expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString(),
      });
    },
    onSuccess: async () => {
      setCode('');
      pushToast('Coupon created', 'success');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'coupons'] });
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  const toggleMutation = useMutation({
    mutationFn: async (vars: { id: string; isActive: boolean }) => {
      await api.patch(`/admin/coupons/${vars.id}`, {
        isActive: !vars.isActive,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'coupons'] });
    },
    onError: (err) => pushToast(getApiErrorMessage(err), 'error'),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          createMutation.mutate();
        }}
        className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-6"
      >
        <h2 className="text-base font-bold text-slate-900">Create Coupon</h2>
        <Input
          label="Code"
          required
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Type</label>
          <select
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as 'PERCENT' | 'FLAT')}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="PERCENT">Percent (%)</option>
            <option value="FLAT">Flat (smallest unit)</option>
          </select>
        </div>
        <Input
          label="Value"
          type="number"
          min={1}
          required
          value={discountValue}
          onChange={(e) => setDiscountValue(e.target.value)}
        />
        <Input
          label="Max Global Uses"
          type="number"
          min={1}
          required
          value={maxGlobalUses}
          onChange={(e) => setMaxGlobalUses(e.target.value)}
        />
        <button
          type="submit"
          disabled={createMutation.isPending}
          className="w-full rounded-xl bg-[#BAE7E0] py-2.5 text-sm font-semibold text-[#0F2E2A]"
        >
          Create Coupon
        </button>
      </form>

      <div className="space-y-3 lg:col-span-2">
        {couponsQuery.data?.map((coupon) => (
          <div
            key={coupon._id}
            className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-sm"
          >
            <div>
              <p className="font-bold text-slate-900">{coupon.code}</p>
              <p className="text-xs text-slate-500">
                {coupon.discountType} ({coupon.discountValue}) · Uses:{' '}
                {coupon.currentGlobalUses}/{coupon.maxGlobalUses}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                toggleMutation.mutate({
                  id: coupon._id,
                  isActive: coupon.isActive,
                })
              }
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                coupon.isActive
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {coupon.isActive ? 'Active (Disable)' : 'Inactive (Enable)'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
