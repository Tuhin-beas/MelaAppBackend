import { BillSyncStatus, BulkOrder, BulkOrderStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import {
  BulkOrderItemDto,
  BulkOrdersListDto,
  CreateBulkOrderInput,
} from '../types/bulkOrder.types';
import { AppError } from '../utils/AppError';
import { getDashboardSummary } from './dashboard.service';

const ACTIVE_BULK_STATUSES: BulkOrderStatus[] = [
  BulkOrderStatus.CONFIRMED,
  BulkOrderStatus.BOOKED,
  BulkOrderStatus.IN_PRODUCTION,
];

const STATUS_DISPLAY_LABELS: Record<
  BulkOrderStatus,
  'Confirmed' | 'Booked' | 'In Production' | 'Delivered'
> = {
  CONFIRMED: 'Confirmed',
  BOOKED: 'Booked',
  IN_PRODUCTION: 'In Production',
  DELIVERED: 'Delivered',
  CANCELLED: 'Delivered',
};

const STATUS_COLORS: Record<BulkOrderStatus, string> = {
  CONFIRMED: '#0D9488',
  BOOKED: '#A16207',
  IN_PRODUCTION: '#702D0E',
  DELIVERED: '#15803D',
  CANCELLED: '#B91C1C',
};

function toNumber(value: unknown): number {
  if (value === null || value === undefined) {
    return 0;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function parseEstimatedValue(raw: string | number | undefined): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : NaN;
  }
  if (typeof raw !== 'string') {
    return NaN;
  }
  const cleaned = raw.replace(/rs\.?/gi, '').replace(/,/g, '').trim();
  if (!cleaned) {
    return NaN;
  }
  return Number(cleaned);
}

function parseBulkOrderStatus(rawStatus?: string): BulkOrderStatus | null {
  if (!rawStatus || !rawStatus.trim()) {
    return BulkOrderStatus.BOOKED;
  }
  const normalized = rawStatus.trim().toLowerCase();
  if (normalized.includes('confirm')) return BulkOrderStatus.CONFIRMED;
  if (normalized.includes('book')) return BulkOrderStatus.BOOKED;
  if (normalized.includes('production')) return BulkOrderStatus.IN_PRODUCTION;
  if (normalized.includes('deliver') || normalized.includes('invoiced')) {
    return BulkOrderStatus.DELIVERED;
  }
  if (normalized.includes('cancel')) return BulkOrderStatus.CANCELLED;
  return null;
}

function formatRs(amount: number): string {
  return `Rs. ${amount.toLocaleString('en-IN')}`;
}

function toBulkOrderDto(order: BulkOrder): BulkOrderItemDto {
  const estimatedValue = toNumber(order.estimatedValue);
  return {
    id: order.id,
    orderCode: order.orderCode,
    buyerName: order.buyerName,
    productDetails:
      order.productDetails ?? order.productSummary.split('|')[0].trim(),
    details: order.productSummary,
    status: STATUS_DISPLAY_LABELS[order.status],
    statusCode: order.status,
    estimatedValue,
    amountStr: formatRs(estimatedValue),
    amountColor: STATUS_COLORS[order.status],
    melaName: order.melaName,
    createdByName: order.createdByName,
    createdAt: order.createdAt.toISOString(),
  };
}

async function generateNextOrderCode(): Promise<string> {
  const existing = await prisma.bulkOrder.findMany({
    where: { orderCode: { startsWith: '#BLK-' } },
    select: { orderCode: true },
  });

  let maxNum = 0;
  for (const row of existing) {
    const suffix = row.orderCode.replace('#BLK-', '');
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > maxNum) {
      maxNum = parsed;
    }
  }

  return `#BLK-${String(maxNum + 1).padStart(2, '0')}`;
}

export async function listBulkOrders(
  shopId: string,
): Promise<BulkOrdersListDto> {
  const shop = await prisma.shop.findUnique({ where: { shopId } });
  if (!shop) {
    throw new AppError(404, `Shop ${shopId} was not found.`, 'SHOP_NOT_FOUND');
  }

  const [orders, offlineSyncCount] = await Promise.all([
    prisma.bulkOrder.findMany({
      where: { shopId },
      orderBy: [{ createdAt: 'desc' }, { orderCode: 'desc' }],
    }),
    prisma.bill.count({
      where: { shopId, syncStatus: BillSyncStatus.PENDING },
    }),
  ]);

  const activeOrders = orders.filter(o =>
    ACTIVE_BULK_STATUSES.includes(o.status),
  );
  const activeTotalValue = activeOrders.reduce(
    (sum, o) => sum + toNumber(o.estimatedValue),
    0,
  );

  return {
    orders: orders.map(toBulkOrderDto),
    totalCount: orders.length,
    activeCount: activeOrders.length,
    activeTotalValue,
    shop: {
      shopId: shop.shopId,
      stallNo: shop.stallNo,
      isOnline: shop.isOnline,
    },
    offlineSyncCount,
  };
}

export async function createBulkOrder(
  userId: string,
  shopId: string,
  input: CreateBulkOrderInput,
) {
  const buyerName = input.buyerName?.trim() ?? '';
  const productAndQty = input.productAndQty?.trim() ?? '';

  if (!buyerName) {
    throw new AppError(
      400,
      'Buyer / Organization Name is required.',
      'VALIDATION_ERROR',
    );
  }
  if (!productAndQty) {
    throw new AppError(
      400,
      'Product & Bulk Quantity is required.',
      'VALIDATION_ERROR',
    );
  }

  const estimatedValue = parseEstimatedValue(input.estimatedValue);
  if (!Number.isFinite(estimatedValue) || estimatedValue <= 0) {
    throw new AppError(
      400,
      'Estimated Value must be a valid positive amount.',
      'VALIDATION_ERROR',
    );
  }

  const status = parseBulkOrderStatus(input.orderStatus);
  if (!status) {
    throw new AppError(
      400,
      'Invalid bulk order status selected.',
      'VALIDATION_ERROR',
    );
  }

  const [user, shop] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.shop.findUnique({ where: { shopId } }),
  ]);

  if (!user) {
    throw new AppError(404, 'Authenticated user not found.', 'USER_NOT_FOUND');
  }
  if (!shop) {
    throw new AppError(404, `Shop ${shopId} was not found.`, 'SHOP_NOT_FOUND');
  }

  const orderCode = await generateNextOrderCode();
  const shortDetails = productAndQty.split('@')[0].trim();
  const statusLabel = STATUS_DISPLAY_LABELS[status];
  const melaName = input.melaName?.trim() || shop.melaName;

  const created = await prisma.bulkOrder.create({
    data: {
      shopId,
      orderCode,
      melaName,
      buyerName,
      productDetails: productAndQty,
      productSummary: `${shortDetails} | Status: ${statusLabel}`,
      status,
      estimatedValue: Math.round(estimatedValue * 100) / 100,
      createdByUserId: user.id,
      createdByName: user.fullName,
    },
  });

  const [list, dashboard] = await Promise.all([
    listBulkOrders(shopId),
    getDashboardSummary(shopId, melaName),
  ]);

  return {
    order: toBulkOrderDto(created),
    list,
    dashboard,
  };
}

export async function updateBulkOrderStatus(
  shopId: string,
  orderIdentifier: string,
  rawStatus?: string,
  melaNameOverride?: string,
) {
  const status = parseBulkOrderStatus(rawStatus);
  if (!status) {
    throw new AppError(
      400,
      'Valid orderStatus is required.',
      'VALIDATION_ERROR',
    );
  }

  const normalizedCode = orderIdentifier.startsWith('#')
    ? orderIdentifier
    : `#${orderIdentifier}`;

  const existing = await prisma.bulkOrder.findFirst({
    where: {
      shopId,
      OR: [
        { id: orderIdentifier },
        { orderCode: orderIdentifier },
        { orderCode: normalizedCode },
      ],
    },
  });

  if (!existing) {
    throw new AppError(
      404,
      `Bulk order ${orderIdentifier} was not found.`,
      'BULK_ORDER_NOT_FOUND',
    );
  }

  const baseSummary = existing.productSummary.split(' | Status:')[0].trim();
  const statusLabel = STATUS_DISPLAY_LABELS[status];

  const updated = await prisma.bulkOrder.update({
    where: { id: existing.id },
    data: {
      status,
      productSummary: `${baseSummary} | Status: ${statusLabel}`,
    },
  });

  const [list, dashboard] = await Promise.all([
    listBulkOrders(shopId),
    getDashboardSummary(shopId, melaNameOverride),
  ]);

  return {
    order: toBulkOrderDto(updated),
    list,
    dashboard,
  };
}
