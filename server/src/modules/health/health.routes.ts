import { Router, type Request, type Response } from 'express';
import { getDbConnectionState } from '../../config/db.js';
import { sendSuccess } from '../../utils/ApiResponse.js';

export const healthRouter = Router();

healthRouter.get('/', (_req: Request, res: Response) => {
  const db = getDbConnectionState();
  const isHealthy = db.readyState === 1;
  const statusCode = isHealthy ? 200 : 503;

  if (!isHealthy) {
    res.status(statusCode).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Service unavailable: database is not connected',
      },
    });
    return;
  }

  sendSuccess(res, 200, 'Service is healthy', {
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    database: db.status,
    timestamp: new Date().toISOString(),
  });
});
