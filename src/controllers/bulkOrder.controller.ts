import { Request, Response } from 'express';
import {
  createBulkOrder,
  listBulkOrders,
  updateBulkOrderStatus,
} from '../services/bulkOrder.service';
import {
  CreateBulkOrderInput,
  UpdateBulkOrderStatusInput,
} from '../types/bulkOrder.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

function getAuthContext(req: Request): { userId: string; shopId: string } {
  if (!req.user?.sub || !req.user?.shopId) {
    throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');
  }
  return { userId: req.user.sub, shopId: req.user.shopId };
}

export const getBulkOrders = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { shopId } = getAuthContext(req);
    const data = await listBulkOrders(shopId);

    res.status(200).json({
      success: true,
      data,
    });
  },
);

export const postCreateBulkOrder = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { userId, shopId } = getAuthContext(req);
    const body = (req.body ?? {}) as CreateBulkOrderInput;

    const result = await createBulkOrder(userId, shopId, body);

    res.status(201).json({
      success: true,
      message: `Bulk Order ${result.order.orderCode} saved successfully.`,
      data: result,
    });
  },
);

export const patchBulkOrderStatus = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { shopId } = getAuthContext(req);
    const orderId = String(req.params.orderId ?? '').trim();
    if (!orderId) {
      throw new AppError(
        400,
        'Bulk order ID or order code is required.',
        'VALIDATION_ERROR',
      );
    }

    const body = (req.body ?? {}) as UpdateBulkOrderStatusInput;
    const result = await updateBulkOrderStatus(
      shopId,
      orderId,
      body.orderStatus,
      body.melaName,
    );

    res.status(200).json({
      success: true,
      message: `Bulk Order ${result.order.orderCode} status updated to ${result.order.status}.`,
      data: result,
    });
  },
);
