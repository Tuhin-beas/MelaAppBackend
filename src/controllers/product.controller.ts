import { Request, Response } from 'express';
import {
  buildSampleExcelBuffer,
  createProductForApproval,
  importProductsFromExcelBuffer,
  listProducts,
  updateProductRate,
  updateProductStatus,
} from '../services/product.service';
import {
  CreateProductInput,
  UpdateProductRateInput,
  UpdateProductStatusInput,
} from '../types/product.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

function getAuthContext(req: Request): { userId: string; shopId: string } {
  if (!req.user?.sub || !req.user?.shopId) {
    throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');
  }
  return { userId: req.user.sub, shopId: req.user.shopId };
}

export const getProducts = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { shopId } = getAuthContext(req);
    const data = await listProducts(shopId);

    res.status(200).json({
      success: true,
      data,
    });
  },
);

export const postCreateProduct = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { userId, shopId } = getAuthContext(req);
    const body = (req.body ?? {}) as CreateProductInput;
    const data = await createProductForApproval(userId, shopId, body);

    res.status(201).json({
      success: true,
      message: `"${data.product.name}" submitted for Admin Approval.`,
      data,
    });
  },
);

export const patchProductRate = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { shopId } = getAuthContext(req);
    const productId = String(req.params.productId ?? '').trim();
    if (!productId) {
      throw new AppError(400, 'Product ID is required.', 'VALIDATION_ERROR');
    }

    const body = (req.body ?? {}) as UpdateProductRateInput;
    const data = await updateProductRate(
      shopId,
      productId,
      body.eventPrice ?? body.rate,
    );

    res.status(200).json({
      success: true,
      message: `Updated rate for "${data.product.name}" to Rs. ${data.product.eventPrice}.`,
      data,
    });
  },
);

export const patchProductStatus = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { shopId } = getAuthContext(req);
    const productId = String(req.params.productId ?? '').trim();
    if (!productId) {
      throw new AppError(400, 'Product ID is required.', 'VALIDATION_ERROR');
    }

    const body = (req.body ?? {}) as UpdateProductStatusInput;
    const data = await updateProductStatus(shopId, productId, body.status);

    res.status(200).json({
      success: true,
      message: `Updated status for "${data.product.name}" to ${data.product.status}.`,
      data,
    });
  },
);

export const postImportExcel = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { shopId } = getAuthContext(req);
    const file = req.file;

    if (!file || !file.buffer) {
      throw new AppError(
        400,
        'Please attach an Excel file (.xlsx, .xls, or .csv) under form field "file".',
        'FILE_REQUIRED',
      );
    }

    const data = await importProductsFromExcelBuffer(
      shopId,
      file.buffer,
      file.originalname || 'products.xlsx',
    );

    res.status(200).json({
      success: true,
      message: `Imported ${data.importedCount} new and updated ${data.updatedCount} existing products from ${data.fileName}.`,
      data,
    });
  },
);

export const getImportTemplate = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const buffer = buildSampleExcelBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="mela_products_template.xlsx"',
    );
    res.status(200).send(buffer);
  },
);
