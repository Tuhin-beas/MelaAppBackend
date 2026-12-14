import { Request, Response } from 'express';
import {
  createOfflineBill,
  getOfflineState,
  syncOfflineQueue,
  updateShadowZoneMode,
} from '../services/offline.service';
import {
  CreateOfflineBillInput,
  SyncOfflineQueueInput,
} from '../types/offline.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

function getAuthContext(req: Request): { userId: string; shopId: string } {
  if (!req.user?.sub || !req.user?.shopId) {
    throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');
  }
  return { userId: req.user.sub, shopId: req.user.shopId };
}

export const getOffline = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { shopId } = getAuthContext(req);
    const data = await getOfflineState(shopId);

    res.status(200).json({
      success: true,
      data,
    });
  },
);

export const patchOfflineMode = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { shopId } = getAuthContext(req);
    const { shadowZoneEnabled } = (req.body ?? {}) as {
      shadowZoneEnabled?: unknown;
    };

    if (typeof shadowZoneEnabled !== 'boolean') {
      throw new AppError(
        400,
        'Field "shadowZoneEnabled" (boolean) is required.',
        'VALIDATION_ERROR',
      );
    }

    const data = await updateShadowZoneMode(shopId, shadowZoneEnabled);

    res.status(200).json({
      success: true,
      data,
    });
  },
);

export const postCreateOfflineBill = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { userId, shopId } = getAuthContext(req);
    const body = (req.body ?? {}) as CreateOfflineBillInput;

    const data = await createOfflineBill(userId, shopId, body);

    res.status(201).json({
      success: true,
      message: `Offline Bill ${data.bill?.billCode ?? ''} queued.`,
      data,
    });
  },
);

export const postSyncOfflineQueue = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { userId, shopId } = getAuthContext(req);
    const body = (req.body ?? {}) as SyncOfflineQueueInput;

    const data = await syncOfflineQueue(
      userId,
      shopId,
      body.melaName,
      body.localBills,
    );

    res.status(200).json({
      success: true,
      message:
        data.syncedCount > 0
          ? `Synchronized ${data.syncedCount} offline bills to server.`
          : 'All bills are already synced with server.',
      data,
    });
  },
);
