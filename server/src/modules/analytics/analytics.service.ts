import { Order } from '../orders/order.model.js';
import type { AnalyticsQuery } from './analytics.schema.js';

interface KpiRow {
  totalRevenue: number;
  paidOrdersCount: number;
  averageOrderValue: number;
}

interface RevenueTrendRow {
  period: string;
  revenue: number;
  orders: number;
}

interface StatusBreakdownRow {
  status: string;
  count: number;
}

interface TopProductRow {
  productId: string;
  name: string;
  unitsSold: number;
  revenue: number;
}

interface AnalyticsFacetResult {
  kpis: KpiRow[];
  revenueTrend: RevenueTrendRow[];
  statusBreakdown: StatusBreakdownRow[];
  topProducts: TopProductRow[];
}

export interface AnalyticsSummary {
  range: AnalyticsQuery['range'];
  kpis: KpiRow;
  revenueTrend: RevenueTrendRow[];
  statusBreakdown: StatusBreakdownRow[];
  topProducts: TopProductRow[];
}

const RANGE_DAYS: Record<AnalyticsQuery['range'], number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '1y': 365,
};

export async function getAdminAnalytics(
  range: AnalyticsQuery['range']
): Promise<AnalyticsSummary> {
  const days = RANGE_DAYS[range];
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const dateFormat = range === '1y' ? '%Y-%m' : '%Y-%m-%d';

  const [result] = await Order.aggregate<AnalyticsFacetResult>([
    {
      $match: {
        createdAt: { $gte: startDate },
      },
    },
    {
      $facet: {
        kpis: [
          { $match: { paymentStatus: 'PAID' } },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$pricing.grandTotal' },
              paidOrdersCount: { $sum: 1 },
              averageOrderValue: { $avg: '$pricing.grandTotal' },
            },
          },
          {
            $project: {
              _id: 0,
              totalRevenue: 1,
              paidOrdersCount: 1,
              averageOrderValue: { $round: ['$averageOrderValue', 0] },
            },
          },
        ],
        revenueTrend: [
          { $match: { paymentStatus: 'PAID' } },
          {
            $group: {
              _id: {
                $dateToString: { format: dateFormat, date: '$createdAt' },
              },
              revenue: { $sum: '$pricing.grandTotal' },
              orders: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
          {
            $project: {
              _id: 0,
              period: '$_id',
              revenue: 1,
              orders: 1,
            },
          },
        ],
        statusBreakdown: [
          {
            $group: {
              _id: '$orderStatus',
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          {
            $project: {
              _id: 0,
              status: '$_id',
              count: 1,
            },
          },
        ],
        topProducts: [
          { $match: { paymentStatus: 'PAID' } },
          { $unwind: '$items' },
          {
            $group: {
              _id: '$items.productId',
              name: { $first: '$items.name' },
              unitsSold: { $sum: '$items.quantity' },
              revenue: {
                $sum: { $multiply: ['$items.unitPrice', '$items.quantity'] },
              },
            },
          },
          { $sort: { revenue: -1, unitsSold: -1 } },
          { $limit: 5 },
          {
            $project: {
              _id: 0,
              productId: { $toString: '$_id' },
              name: 1,
              unitsSold: 1,
              revenue: 1,
            },
          },
        ],
      },
    },
  ]);

  const defaultKpis: KpiRow = {
    totalRevenue: 0,
    paidOrdersCount: 0,
    averageOrderValue: 0,
  };

  return {
    range,
    kpis: result?.kpis[0] ?? defaultKpis,
    revenueTrend: result?.revenueTrend ?? [],
    statusBreakdown: result?.statusBreakdown ?? [],
    topProducts: result?.topProducts ?? [],
  };
}
