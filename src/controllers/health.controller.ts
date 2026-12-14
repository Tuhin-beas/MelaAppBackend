import { Request, Response } from 'express';
import { checkHealth } from '../services/health.service';
import { asyncHandler } from '../utils/asyncHandler';

export const getHealth = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const result = await checkHealth();
    const statusCode = result.status === 'ok' ? 200 : 503;

    res.status(statusCode).json({
      success: result.status === 'ok',
      data: result,
    });
  },
);
