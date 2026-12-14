import { ProductStatus } from '@prisma/client';

export interface ProductItemDto {
  id: string;
  code: string | null;
  name: string;
  shortName: string;
  isLegacyReused: boolean;
  badge?: 'Legacy Reused' | 'Pending Admin Approval';
  eventPrice: number;
  unit: string;
  status: 'Active' | 'Pending Approval' | 'Inactive';
  statusCode: ProductStatus;
  submittedBy?: string;
  updatedAt: string;
}

export interface ProductsListDto {
  products: ProductItemDto[];
  activeCount: number;
  pendingCount: number;
  totalCount: number;
  shop: {
    shopId: string;
    stallNo: string;
    isOnline: boolean;
  };
  offlineSyncCount: number;
}

export interface CreateProductInput {
  name?: string;
  shortName?: string;
  unit?: string;
  eventPrice?: number | string;
  rate?: number | string;
}

export interface UpdateProductRateInput {
  eventPrice?: number | string;
  rate?: number | string;
}

export interface UpdateProductStatusInput {
  status?: string;
}

export interface ExcelImportRowError {
  rowNumber: number;
  reason: string;
}
