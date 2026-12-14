import { BillSyncStatus, BulkOrderStatus, ProductStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import {
  DashboardSummaryDto,
  SalesmanSplitItemDto,
  SyncOfflineResponseDto,
} from '../types/dashboard.types';
import { AppError } from '../utils/AppError';

function toNumber(value: unknown): number {
  if (value === null || value === undefined) {
    return 0;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

export async function getDashboardSummary(
  shopId: string,
  melaNameOverride?: string,
): Promise<DashboardSummaryDto> {
  const shop = await prisma.shop.findUnique({
    where: { shopId },
  });

  if (!shop) {
    throw new AppError(404, `Shop ${shopId} was not found.`, 'SHOP_NOT_FOUND');
  }

  const [
    billTotals,
    offlineSyncCount,
    billHistoryCount,
    groupedSplits,
    bulkOrderTotals,
    activeProductsCount,
    reviewStats,
  ] = await Promise.all([
    prisma.bill.aggregate({
      where: { shopId },
      _sum: { totalAmount: true, itemCount: true },
      _count: { id: true },
    }),
    prisma.bill.count({
      where: { shopId, syncStatus: BillSyncStatus.PENDING },
    }),
    prisma.bill.count({
      where: { shopId, isReprintReady: true },
    }),
    prisma.bill.groupBy({
      by: ['billedByName', 'billedByRole'],
      where: { shopId },
      _count: { id: true },
      _sum: { totalAmount: true },
      orderBy: { _sum: { totalAmount: 'desc' } },
    }),
    prisma.bulkOrder.aggregate({
      where: {
        shopId,
        status: {
          in: [
            BulkOrderStatus.CONFIRMED,
            BulkOrderStatus.BOOKED,
            BulkOrderStatus.IN_PRODUCTION,
          ],
        },
      },
      _count: { id: true },
      _sum: { estimatedValue: true },
    }),
    prisma.product.count({
      where: { shopId, status: ProductStatus.ACTIVE },
    }),
    prisma.customerReview.aggregate({
      where: { shopId },
      _count: { id: true },
      _avg: { rating: true },
    }),
  ]);

  const salesmanSplit: SalesmanSplitItemDto[] = groupedSplits.map(row => ({
    name: row.billedByName,
    roleLabel: row.billedByRole,
    displayName: `${row.billedByName} (${row.billedByRole})`,
    billsCount: row._count.id,
    totalAmount: toNumber(row._sum.totalAmount),
  }));

  const rawAverage = toNumber(reviewStats._avg.rating);
  const averageRating = Math.round(rawAverage * 10) / 10;

  return {
    shop: {
      shopId: shop.shopId,
      stallNo: shop.stallNo,
      shgName: shop.shgName,
      melaName: melaNameOverride?.trim() || shop.melaName,
      isOnline: shop.isOnline,
    },
    metrics: {
      totalMelaSales: toNumber(billTotals._sum.totalAmount),
      totalBillsCount: billTotals._count.id,
      totalItemsSold: toNumber(billTotals._sum.itemCount),
      activeBulkOrdersValue: toNumber(bulkOrderTotals._sum.estimatedValue),
      activeBulkOrdersCount: bulkOrderTotals._count.id,
      averageRating,
      totalReviewsCount: reviewStats._count.id,
      activeProductsCount,
      billHistoryCount,
      offlineSyncCount,
    },
    salesmanSplit,
  };
}

export async function syncOfflineBills(
  shopId: string,
  melaNameOverride?: string,
): Promise<SyncOfflineResponseDto> {
  const shop = await prisma.shop.findUnique({ where: { shopId } });
  if (!shop) {
    throw new AppError(404, `Shop ${shopId} was not found.`, 'SHOP_NOT_FOUND');
  }

  const updateResult = await prisma.bill.updateMany({
    where: {
      shopId,
      syncStatus: BillSyncStatus.PENDING,
    },
    data: {
      syncStatus: BillSyncStatus.SYNCED,
      isReprintReady: true,
      syncedAt: new Date(),
    },
  });

  const dashboard = await getDashboardSummary(shopId, melaNameOverride);

  return {
    syncedCount: updateResult.count,
    dashboard,
  };
}

export async function updateShopConnectivity(
  shopId: string,
  isOnline: boolean,
): Promise<{ isOnline: boolean }> {
  if (typeof isOnline !== 'boolean') {
    throw new AppError(
      400,
      'isOnline must be a boolean value.',
      'VALIDATION_ERROR',
    );
  }

  const updated = await prisma.shop.update({
    where: { shopId },
    data: { isOnline },
    select: { isOnline: true },
  });

  return updated;
}
