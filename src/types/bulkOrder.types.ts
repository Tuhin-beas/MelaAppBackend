import { BulkOrderStatus } from '@prisma/client';

export interface BulkOrderItemDto {
  id: string;
  orderCode: string;
  buyerName: string;
  productDetails: string;
  details: string;
  status: 'Confirmed' | 'Booked' | 'In Production' | 'Delivered';
  statusCode: BulkOrderStatus;
  estimatedValue: number;
  amountStr: string;
  amountColor: string;
  melaName: string;
  createdByName: string | null;
  createdAt: string;
}

export interface BulkOrdersListDto {
  orders: BulkOrderItemDto[];
  totalCount: number;
  activeCount: number;
  activeTotalValue: number;
  shop: {
    shopId: string;
    stallNo: string;
    isOnline: boolean;
  };
  offlineSyncCount: number;
}

export interface CreateBulkOrderInput {
  buyerName?: string;
  productAndQty?: string;
  estimatedValue?: string | number;
  orderStatus?: string;
  melaName?: string;
}

export interface UpdateBulkOrderStatusInput {
  orderStatus?: string;
  melaName?: string;
}
