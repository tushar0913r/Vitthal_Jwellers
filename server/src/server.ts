import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import {
  startAbandonedOrderReaper,
  stopAbandonedOrderReaper,
} from './jobs/abandonedOrderReaper.js';

async function bootstrap(): Promise<void> {
  await connectDatabase(env.MONGODB_URI);
  startAbandonedOrderReaper();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.info(`Server running on port ${String(env.PORT)} (${env.NODE_ENV})`);
  });

  const shutdown = (signal: string): void => {
    console.info(`Received ${signal}, shutting down gracefully...`);
    stopAbandonedOrderReaper();
    server.close(() => {
      void disconnectDatabase().finally(() => {
        process.exit(0);
      });
    });
  };

  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });
}

bootstrap().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
