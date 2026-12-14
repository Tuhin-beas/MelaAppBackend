import { Request, Response } from 'express';
import {
  getDashboardSummary,
  syncOfflineBills,
  updateShopConnectivity,
} from '../services/dashboard.service';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

function getShopIdOrThrow(req: Request): string {
  const shopId = req.user?.shopId;
  if (!shopId) {
    throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');
  }
  return shopId;
}

export const getDashboard = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const shopId = getShopIdOrThrow(req);
    const melaName =
      typeof req.query.melaName === 'string' ? req.query.melaName : undefined;

    const summary = await getDashboardSummary(shopId, melaName);

    res.status(200).json({
      success: true,
      data: summary,
    });
  },
);

export const postSyncOfflineBills = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const shopId = getShopIdOrThrow(req);
    const melaName =
      typeof req.body?.melaName === 'string' ? req.body.melaName : undefined;

    const result = await syncOfflineBills(shopId, melaName);

    res.status(200).json({
      success: true,
      message:
        result.syncedCount > 0
          ? `Synchronized ${result.syncedCount} offline bills to server.`
          : 'All bills are already synced with server.',
      data: result,
    });
  },
);

export const patchConnectivity = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const shopId = getShopIdOrThrow(req);
    const { isOnline } = (req.body ?? {}) as { isOnline?: unknown };

    if (typeof isOnline !== 'boolean') {
      throw new AppError(
        400,
        'Field "isOnline" (boolean) is required.',
        'VALIDATION_ERROR',
      );
    }

    const result = await updateShopConnectivity(shopId, isOnline);

    res.status(200).json({
      success: true,
      data: result,
    });
  },
);
