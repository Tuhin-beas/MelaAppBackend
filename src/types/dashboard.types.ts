export interface DashboardShopDto {
  shopId: string;
  stallNo: string;
  shgName: string;
  melaName: string;
  isOnline: boolean;
}

export interface DashboardMetricsDto {
  totalMelaSales: number;
  totalBillsCount: number;
  totalItemsSold: number;
  activeBulkOrdersValue: number;
  activeBulkOrdersCount: number;
  averageRating: number;
  totalReviewsCount: number;
  activeProductsCount: number;
  billHistoryCount: number;
  offlineSyncCount: number;
}

export interface SalesmanSplitItemDto {
  name: string;
  roleLabel: string;
  displayName: string;
  billsCount: number;
  totalAmount: number;
}

export interface DashboardSummaryDto {
  shop: DashboardShopDto;
  metrics: DashboardMetricsDto;
  salesmanSplit: SalesmanSplitItemDto[];
}

export interface SyncOfflineResponseDto {
  syncedCount: number;
  dashboard: DashboardSummaryDto;
}
