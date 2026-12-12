import mongoose from 'mongoose';
import cron, { type ScheduledTask } from 'node-cron';
import { Order } from '../modules/orders/order.model.js';
import { restoreOrderInventoryAndCoupon } from '../modules/orders/order.service.js';

let reaperTask: ScheduledTask | null = null;

export async function reapExpiredPendingOrders(batchSize = 50): Promise<number> {
  const now = new Date();
  const expiredOrders = await Order.find({
    paymentStatus: 'PENDING',
    expiresAt: { $lt: now },
  })
    .select('_id')
    .limit(batchSize)
    .lean();

  let reapedCount = 0;

  for (const candidate of expiredOrders) {
    const session = await mongoose.startSession();
    try {
      const txState = { reaped: false };
      await session.withTransaction(async () => {
        txState.reaped = false;
        const claimed = await Order.findOneAndUpdate(
          {
            _id: candidate._id,
            paymentStatus: 'PENDING',
            expiresAt: { $lt: new Date() },
          },
          {
            $set: {
              paymentStatus: 'FAILED',
              orderStatus: 'CANCELLED',
            },
            $push: {
              statusHistory: {
                status: 'CANCELLED',
                changedAt: new Date(),
                note: 'Payment window expired; stock released by abandoned order reaper',
              },
            },
          },
          { session, new: true }
        );

        if (!claimed) {
          return;
        }

        await restoreOrderInventoryAndCoupon(claimed, session);
        txState.reaped = true;
      });

      if (txState.reaped) {
        reapedCount += 1;
      }
    } finally {
      await session.endSession();
    }
  }

  return reapedCount;
}

export function startAbandonedOrderReaper(): ScheduledTask {
  if (reaperTask) {
    return reaperTask;
  }

  reaperTask = cron.schedule('*/5 * * * *', () => {
    void reapExpiredPendingOrders().catch((err: unknown) => {
      console.error('[abandonedOrderReaper] Failed to reap expired orders:', err);
    });
  });

  return reaperTask;
}

export function stopAbandonedOrderReaper(): void {
  if (reaperTask) {
    void reaperTask.stop();
    reaperTask = null;
  }
}
