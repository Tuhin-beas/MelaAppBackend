import { Request, Response } from 'express';
import {
  createBill,
  getBillingCatalogue,
  listBills,
  recordBillReprint,
  recordBillShare,
  submitCustomerRating,
} from '../services/billing.service';
import { CreateBillInput, CreateRatingInput } from '../types/billing.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

function getAuthContext(req: Request): { userId: string; shopId: string } {
  if (!req.user?.sub || !req.user?.shopId) {
    throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');
  }
  return { userId: req.user.sub, shopId: req.user.shopId };
}

export const getProductsCatalogue = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { shopId } = getAuthContext(req);
    const search =
      typeof req.query.search === 'string' ? req.query.search : undefined;

    const data = await getBillingCatalogue(shopId, search);

    res.status(200).json({
      success: true,
      data,
    });
  },
);

export const postCreateBill = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { userId, shopId } = getAuthContext(req);
    const body = (req.body ?? {}) as CreateBillInput;

    const result = await createBill(userId, shopId, body);

    res.status(201).json({
      success: true,
      message: `Bill #${result.bill.invoiceNo} generated successfully.`,
      data: result,
    });
  },
);

export const getBillsHistory = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { shopId } = getAuthContext(req);
    const search =
      typeof req.query.search === 'string' ? req.query.search : undefined;
    const limitParam =
      typeof req.query.limit === 'string'
        ? Number.parseInt(req.query.limit, 10)
        : 50;
    const limit = Number.isFinite(limitParam) ? limitParam : 50;

    const data = await listBills(shopId, search, limit);

    res.status(200).json({
      success: true,
      data,
    });
  },
);

export const postReprintBill = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { shopId } = getAuthContext(req);
    const billNo = String(req.params.billNo ?? '').trim();
    if (!billNo) {
      throw new AppError(400, 'Bill number is required.', 'VALIDATION_ERROR');
    }

    const data = await recordBillReprint(shopId, billNo);

    res.status(200).json({
      success: true,
      data,
    });
  },
);

export const postShareBill = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { shopId } = getAuthContext(req);
    const billNo = String(req.params.billNo ?? '').trim();
    if (!billNo) {
      throw new AppError(400, 'Bill number is required.', 'VALIDATION_ERROR');
    }

    const data = await recordBillShare(shopId, billNo);

    res.status(200).json({
      success: true,
      data,
    });
  },
);

export const postRating = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { shopId } = getAuthContext(req);
    const body = (req.body ?? {}) as CreateRatingInput;

    const data = await submitCustomerRating(shopId, body);

    res.status(201).json({
      success: true,
      message: 'Customer rating saved successfully.',
      data,
    });
  },
);
