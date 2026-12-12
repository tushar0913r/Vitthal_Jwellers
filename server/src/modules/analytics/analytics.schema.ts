import { z } from 'zod';

export const analyticsQuerySchema = {
  query: z.object({
    range: z.enum(['7d', '30d', '90d', '1y']).optional().default('30d'),
  }),
};

export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema.query>;
