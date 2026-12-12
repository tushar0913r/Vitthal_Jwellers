import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Skeleton } from '../../components/ui/Skeleton';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/formatMoney';
import type { AnalyticsSummary, ApiSuccess } from '../../lib/types';

export function AdminAnalyticsPage() {
  const [range, setRange] = useState<'7d' | '30d' | '90d' | '1y'>('30d');

  const analyticsQuery = useQuery({
    queryKey: ['admin', 'analytics', range],
    queryFn: async () => {
      const res = await api.get<ApiSuccess<AnalyticsSummary>>('/admin/analytics', {
        params: { range },
      });
      return res.data.data;
    },
  });

  if (analyticsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </div>
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  const data = analyticsQuery.data;
  const maxTrendRevenue = Math.max(
    1,
    ...(data?.revenueTrend.map((r) => r.revenue) ?? [1])
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">Revenue & KPIs</h2>
        <select
          aria-label="Analytics date range"
          value={range}
          onChange={(e) => setRange(e.target.value as '7d' | '30d' | '90d' | '1y')}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
        >
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="90d">Last 90 days</option>
          <option value="1y">Last 12 months</option>
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Revenue</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatMoney(data?.kpis.totalRevenue ?? 0)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Paid Orders</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {data?.kpis.paidOrdersCount ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Average Order Value</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatMoney(data?.kpis.averageOrderValue ?? 0)}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2">
          <h3 className="mb-4 text-sm font-bold text-slate-900">Revenue Trend</h3>
          {!data?.revenueTrend.length ? (
            <p className="text-sm text-slate-500">
              No paid orders recorded in this range.
            </p>
          ) : (
            <div className="flex h-52 items-end gap-2 overflow-x-auto pt-4">
              {data.revenueTrend.map((point) => {
                const heightPct = Math.max(
                  6,
                  Math.round((point.revenue / maxTrendRevenue) * 100)
                );
                return (
                  <div
                    key={point.period}
                    className="flex min-w-[44px] flex-1 flex-col items-center gap-2"
                  >
                    <div className="flex h-40 w-full items-end justify-center">
                      <div
                        title={`${point.period}: ${formatMoney(point.revenue)} (${point.orders} orders)`}
                        style={{ height: `${heightPct}%` }}
                        className="w-8 rounded-t-lg bg-[#BAE7E0] transition hover:bg-[#a3ded5]"
                      />
                    </div>
                    <span className="text-[10px] font-medium text-slate-500">
                      {point.period.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="mb-4 text-sm font-bold text-slate-900">
            Order Status Breakdown
          </h3>
          <ul className="space-y-2.5 text-sm">
            {data?.statusBreakdown.map((row) => (
              <li
                key={row.status}
                className="flex items-center justify-between rounded-xl bg-[#E8F6F4] px-3 py-2"
              >
                <span className="font-medium text-slate-700">{row.status}</span>
                <span className="font-bold text-slate-900">{row.count}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="mb-4 text-sm font-bold text-slate-900">Top 5 Selling Products</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="pb-2">Product</th>
                <th className="pb-2">Units Sold</th>
                <th className="pb-2 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.topProducts.map((prod) => (
                <tr key={prod.productId}>
                  <td className="py-2.5 font-medium text-slate-900">{prod.name}</td>
                  <td className="py-2.5 text-slate-600">{prod.unitsSold}</td>
                  <td className="py-2.5 text-right font-semibold text-slate-900">
                    {formatMoney(prod.revenue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
