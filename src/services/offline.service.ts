import { BillMode, BillSyncStatus, Prisma, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import {
  CreateOfflineBillInput,
  OfflineQueueItemDto,
  OfflineStateDto,
} from '../types/offline.types';
import { AppError } from '../utils/AppError';
import { getDashboardSummary } from './dashboard.service';

const SHORT_ROLE_LABELS: Record<UserRole, string> = {
  ARTISAN_SHOP_OWNER: 'Artisan',
  TAGGED_VOLUNTEER: 'Volunteer',
  FIELD_SUPERVISOR_AUDITOR: 'Supervisor',
  ASSISTANT_BILLING_OPERATOR: 'Operator',
};

function toNumber(value: unknown): number {
  if (value === null || value === undefined) {
    return 0;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function parsePositiveAmount(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) / 100 : NaN;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    if (!cleaned) {
      return NaN;
    }
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed > 0
      ? Math.round(parsed * 100) / 100
      : NaN;
  }
  return NaN;
}

function parseQtyAndUnit(rawQtyAndUnit: string): {
  quantity: number;
  cleanUnit: string;
} {
  const trimmed = rawQtyAndUnit.trim();
  const match = trimmed.match(/^([0-9]+(?:\.[0-9]+)?)\s*(.*)$/);
  if (match) {
    const qty = Number(match[1]);
    const unit = match[2].trim() || 'Unit';
    if (Number.isFinite(qty) && qty > 0) {
      return { quantity: qty, cleanUnit: unit };
    }
  }
  return { quantity: 1, cleanUnit: trimmed || 'Unit' };
}

function formatTimeIst(date: Date): string {
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

async function generateNextOfflineBillNo(
  tx: Prisma.TransactionClient,
): Promise<string> {
  const existing = await tx.bill.findMany({
    where: { billNo: { startsWith: 'OFF-' } },
    select: { billNo: true },
  });

  let maxNum = 420;
  for (const row of existing) {
    const suffix = row.billNo.slice('OFF-'.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > maxNum) {
      maxNum = parsed;
    }
  }

  return `OFF-${String(maxNum + 1).padStart(4, '0')}`;
}

export async function getOfflineState(shopId: string): Promise<OfflineStateDto> {
  const shop = await prisma.shop.findUnique({ where: { shopId } });
  if (!shop) {
    throw new AppError(404, `Shop ${shopId} was not found.`, 'SHOP_NOT_FOUND');
  }

  const pendingBills = await prisma.bill.findMany({
    where: {
      shopId,
      syncStatus: BillSyncStatus.PENDING,
    },
    include: { items: true },
    orderBy: [{ billedAt: 'asc' }, { billNo: 'asc' }],
  });

  const queue: OfflineQueueItemDto[] = pendingBills.map(bill => {
    const amount = toNumber(bill.totalAmount);
    const firstItem = bill.items[0];
    const itemCountStr =
      firstItem?.unitLabel?.trim() ||
      `${bill.itemCount} Item${bill.itemCount === 1 ? '' : 's'}`;
    const shortRole = bill.billedByRole.includes('Volunteer')
      ? 'Volunteer'
      : bill.billedByRole;

    return {
      id: bill.id,
      billCode: `#${bill.billNo}`,
      billNo: bill.billNo,
      timeStr: formatTimeIst(bill.billedAt),
      itemCountStr,
      billedBy: `By ${shortRole}`,
      amount,
      amountStr: `Rs. ${amount.toLocaleString('en-IN')}`,
      productDesc: firstItem?.productName ?? 'Offline Counter Sale',
    };
  });

  return {
    shadowZoneEnabled: shop.shadowZoneEnabled,
    offlineSyncCount: queue.length,
    shop: {
      shopId: shop.shopId,
      stallNo: shop.stallNo,
      isOnline: shop.isOnline,
    },
    queue,
  };
}

export async function updateShadowZoneMode(
  shopId: string,
  shadowZoneEnabled: boolean,
): Promise<{ shadowZoneEnabled: boolean }> {
  const updated = await prisma.shop.update({
    where: { shopId },
    data: { shadowZoneEnabled },
    select: { shadowZoneEnabled: true },
  });

  return updated;
}

export async function createOfflineBill(
  userId: string,
  shopId: string,
  input: CreateOfflineBillInput,
) {
  const productDesc = input.productDesc?.trim() ?? '';
  const qtyAndUnit = input.qtyAndUnit?.trim() ?? '';
  const amount = parsePositiveAmount(input.manualValue);

  if (!productDesc) {
    throw new AppError(
      400,
      'Please enter Product Name / Description.',
      'VALIDATION_ERROR',
    );
  }
  if (!qtyAndUnit) {
    throw new AppError(400, 'Please specify Qty & Unit.', 'VALIDATION_ERROR');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new AppError(
      400,
      'Please enter a valid Manual Value in Rs.',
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
  if (!shop.shadowZoneEnabled) {
    throw new AppError(
      400,
      'Offline Shadow-Zone Billing is currently DISABLED. Switch mode to enable it.',
      'OFFLINE_MODE_DISABLED',
    );
  }

  const { quantity, cleanUnit } = parseQtyAndUnit(qtyAndUnit);
  const ratePerUnit = Math.round((amount / quantity) * 100) / 100;
  const billedByRole = SHORT_ROLE_LABELS[user.role] ?? 'Artisan';
  const melaName = input.melaName?.trim() || shop.melaName;
  const now = new Date();

  const created = await prisma.$transaction(async tx => {
    const billNo = await generateNextOfflineBillNo(tx);
    return tx.bill.create({
      data: {
        shopId,
        billNo,
        melaName,
        billedByUserId: user.id,
        billedByName: user.fullName,
        billedByRole,
        customerName: 'Walk-in Customer',
        customerPhone: '',
        itemCount: 1,
        totalAmount: amount,
        mode: BillMode.OFFLINE,
        syncStatus: BillSyncStatus.PENDING,
        isReprintReady: false,
        billedAt: now,
        syncedAt: null,
        items: {
          create: [
            {
              productName: productDesc,
              shortName: productDesc,
              quantity,
              unitLabel: qtyAndUnit,
              cleanUnit,
              ratePerUnit,
              lineTotal: amount,
            },
          ],
        },
      },
      include: { items: true },
    });
  });

  const [state, dashboard] = await Promise.all([
    getOfflineState(shopId),
    getDashboardSummary(shopId, melaName),
  ]);

  const createdItem = state.queue.find(q => q.id === created.id);

  return {
    bill: createdItem,
    state,
    dashboard,
  };
}

export async function syncOfflineQueue(
  userId: string,
  shopId: string,
  melaNameOverride?: string,
  localBills?: CreateOfflineBillInput[],
) {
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

  const billedByRole = SHORT_ROLE_LABELS[user.role] ?? 'Artisan';
  const melaName = melaNameOverride?.trim() || shop.melaName;
  const now = new Date();
  let uploadedLocalCount = 0;

  const syncedDbCount = await prisma.$transaction(async tx => {
    if (Array.isArray(localBills) && localBills.length > 0) {
      for (const item of localBills) {
        const desc = item.productDesc?.trim();
        const qtyUnit = item.qtyAndUnit?.trim();
        const amount = parsePositiveAmount(item.manualValue);
        if (!desc || !qtyUnit || !Number.isFinite(amount) || amount <= 0) {
          continue;
        }
        const { quantity, cleanUnit } = parseQtyAndUnit(qtyUnit);
        const ratePerUnit = Math.round((amount / quantity) * 100) / 100;
        const billNo = await generateNextOfflineBillNo(tx);

        await tx.bill.create({
          data: {
            shopId,
            billNo,
            melaName,
            billedByUserId: user.id,
            billedByName: user.fullName,
            billedByRole,
            customerName: 'Walk-in Customer',
            customerPhone: '',
            itemCount: 1,
            totalAmount: amount,
            mode: BillMode.OFFLINE,
            syncStatus: BillSyncStatus.SYNCED,
            isReprintReady: true,
            billedAt: now,
            syncedAt: now,
            items: {
              create: [
                {
                  productName: desc,
                  shortName: desc,
                  quantity,
                  unitLabel: qtyUnit,
                  cleanUnit,
                  ratePerUnit,
                  lineTotal: amount,
                },
              ],
            },
          },
        });
        uploadedLocalCount += 1;
      }
    }

    const updated = await tx.bill.updateMany({
      where: {
        shopId,
        syncStatus: BillSyncStatus.PENDING,
      },
      data: {
        syncStatus: BillSyncStatus.SYNCED,
        isReprintReady: true,
        syncedAt: now,
      },
    });

    return updated.count;
  });

  const [state, dashboard] = await Promise.all([
    getOfflineState(shopId),
    getDashboardSummary(shopId, melaName),
  ]);

  return {
    syncedCount: syncedDbCount + uploadedLocalCount,
    uploadedLocalCount,
    state,
    dashboard,
  };
}
