import {
  BillMode,
  BillSyncStatus,
  Prisma,
  ProductStatus,
  UserRole,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import {
  BillRecordDto,
  BillingProductDto,
  CreateBillInput,
  CreateRatingInput,
} from '../types/billing.types';
import { AppError } from '../utils/AppError';
import { getDashboardSummary } from './dashboard.service';

const SHORT_ROLE_LABELS: Record<UserRole, string> = {
  ARTISAN_SHOP_OWNER: 'Artisan',
  TAGGED_VOLUNTEER: 'Tagged Volunteer',
  FIELD_SUPERVISOR_AUDITOR: 'Supervisor / Auditor',
  ASSISTANT_BILLING_OPERATOR: 'Billing Operator',
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function toNumber(value: unknown): number {
  if (value === null || value === undefined) {
    return 0;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function deriveCleanUnit(unitLabel: string, fallback?: string): string {
  if (fallback && fallback.trim()) {
    return fallback.trim();
  }
  const lbl = unitLabel.toLowerCase();
  if (lbl.includes('gram')) return 'Gram';
  if (lbl.includes('kg')) return 'Kg';
  if (lbl.includes('metre')) return 'Metre';
  if (lbl.includes('piece')) return 'Piece';
  if (lbl.includes('nos')) return 'Nos.';
  if (lbl.includes('than')) return 'Than';
  if (lbl.includes('bundle')) return 'Bundle';
  if (lbl.includes('set')) return 'Set';
  return unitLabel.split(' ')[0].replace(/[^a-zA-Z.]/g, '') || 'Unit';
}

function formatTimeIst(date: Date): string {
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

async function generateNextBillNo(
  tx: Prisma.TransactionClient,
  isOffline: boolean,
): Promise<string> {
  const prefix = isOffline ? 'OFF-' : 'INV-SBL-';
  const existing = await tx.bill.findMany({
    where: { billNo: { startsWith: prefix } },
    select: { billNo: true },
  });

  let maxNum = isOffline ? 420 : 85;
  for (const row of existing) {
    const suffix = row.billNo.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > maxNum) {
      maxNum = parsed;
    }
  }

  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
}

export async function getBillingCatalogue(
  shopId: string,
  search?: string,
): Promise<{
  products: BillingProductDto[];
  nextInvoiceNo: string;
  shop: { shopId: string; stallNo: string; isOnline: boolean };
  offlineSyncCount: number;
}> {
  const shop = await prisma.shop.findUnique({ where: { shopId } });
  if (!shop) {
    throw new AppError(404, `Shop ${shopId} was not found.`, 'SHOP_NOT_FOUND');
  }

  const trimmedSearch = search?.trim();
  const [rawProducts, offlineSyncCount, nextInvoiceNo] = await Promise.all([
    prisma.product.findMany({
      where: {
        shopId,
        status: ProductStatus.ACTIVE,
        ...(trimmedSearch
          ? {
              OR: [
                { name: { contains: trimmedSearch, mode: 'insensitive' } },
                { shortName: { contains: trimmedSearch, mode: 'insensitive' } },
                { unit: { contains: trimmedSearch, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        unitOptions: {
          orderBy: { sortOrder: 'asc' },
        },
      },
      orderBy: [{ code: 'asc' }, { name: 'asc' }],
    }),
    prisma.bill.count({
      where: { shopId, syncStatus: BillSyncStatus.PENDING },
    }),
    prisma.$transaction(tx => generateNextBillNo(tx, !shop.isOnline)),
  ]);

  // Keep core billing products first, then legacy-reused Excel products (newest first), then remaining active products
  const sortedProducts = [...rawProducts].sort((a, b) => {
    const aTier = a.code ? 0 : a.isLegacyReused ? 1 : 2;
    const bTier = b.code ? 0 : b.isLegacyReused ? 1 : 2;
    if (aTier !== bTier) {
      return aTier - bTier;
    }
    if (aTier === 1) {
      return b.updatedAt.getTime() - a.updatedAt.getTime();
    }
    const aHasUnits = a.unitOptions.length > 0 ? 0 : 1;
    const bHasUnits = b.unitOptions.length > 0 ? 0 : 1;
    return aHasUnits - bHasUnits;
  });

  const products: BillingProductDto[] = sortedProducts.map(product => {
    const baseRate = toNumber(product.eventPrice);
    const options =
      product.unitOptions.length > 0
        ? product.unitOptions.map(opt => ({
            id: opt.id,
            label: opt.label,
            cleanUnit: opt.cleanUnit,
            ratePerUnit: toNumber(opt.ratePerUnit),
            isDefault: opt.isDefault,
          }))
        : [
            {
              id: `${product.id}-default`,
              label: `${product.unit} (Rs. ${baseRate.toLocaleString('en-IN')})`,
              cleanUnit: product.unit,
              ratePerUnit: baseRate,
              isDefault: true,
            },
          ];

    const defaultOpt = options.find(opt => opt.isDefault) ?? options[0];

    return {
      id: product.code ?? product.id,
      code: product.code,
      name: product.name,
      shortName: product.shortName ?? product.name,
      isLegacyReused: product.isLegacyReused,
      unitClauseLabel: product.unitClauseLabel,
      catalogueUnit: product.unit,
      catalogueRate: baseRate,
      defaultUnitLabel: defaultOpt.label,
      defaultRatePerUnit: defaultOpt.ratePerUnit,
      unitOptions: options,
    };
  });

  return {
    products,
    nextInvoiceNo,
    shop: {
      shopId: shop.shopId,
      stallNo: shop.stallNo,
      isOnline: shop.isOnline,
    },
    offlineSyncCount,
  };
}

export async function createBill(
  userId: string,
  shopId: string,
  input: CreateBillInput,
) {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new AppError(
      400,
      'At least one cart item is required to generate a bill.',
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

  const productLookupKeys = input.items
    .map(item => item.productId?.trim())
    .filter((id): id is string => Boolean(id));

  const matchedProducts = productLookupKeys.length
    ? await prisma.product.findMany({
        where: {
          shopId,
          OR: [
            { id: { in: productLookupKeys } },
            { code: { in: productLookupKeys } },
          ],
        },
        include: { unitOptions: true },
      })
    : [];

  const productMap = new Map<string, (typeof matchedProducts)[number]>();
  for (const prod of matchedProducts) {
    productMap.set(prod.id, prod);
    if (prod.code) {
      productMap.set(prod.code, prod);
    }
  }

  const normalizedItems = input.items.map((item, idx) => {
    const qty = Number(item.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new AppError(
        400,
        `Item #${idx + 1} must have a valid positive quantity.`,
        'VALIDATION_ERROR',
      );
    }

    const dbProduct = item.productId ? productMap.get(item.productId) : undefined;
    const matchedOption = dbProduct?.unitOptions.find(
      opt => opt.label === item.unitLabel,
    );

    const clientRate = Number(item.ratePerUnit);
    const verifiedRate = matchedOption
      ? toNumber(matchedOption.ratePerUnit)
      : Number.isFinite(clientRate) && clientRate >= 0
      ? clientRate
      : dbProduct
      ? toNumber(dbProduct.eventPrice)
      : -1;

    if (verifiedRate < 0) {
      throw new AppError(
        400,
        `Item #${idx + 1} has an invalid rate.`,
        'VALIDATION_ERROR',
      );
    }

    const productName =
      dbProduct?.name ?? item.productName?.trim() ?? item.shortName?.trim();
    if (!productName) {
      throw new AppError(
        400,
        `Item #${idx + 1} is missing product name.`,
        'VALIDATION_ERROR',
      );
    }

    const shortName =
      dbProduct?.shortName ?? item.shortName?.trim() ?? productName;
    const unitLabel =
      matchedOption?.label ?? item.unitLabel?.trim() ?? dbProduct?.unit ?? 'Unit';
    const cleanUnit = deriveCleanUnit(
      unitLabel,
      matchedOption?.cleanUnit ?? item.cleanUnit,
    );
    const lineTotal = round2(qty * verifiedRate);

    return {
      productId: dbProduct?.id ?? null,
      productName,
      shortName,
      quantity: qty,
      unitLabel,
      cleanUnit,
      ratePerUnit: verifiedRate,
      lineTotal,
    };
  });

  const totalAmount = round2(
    normalizedItems.reduce((sum, item) => sum + item.lineTotal, 0),
  );
  const itemCount = normalizedItems.length;
  const isOffline =
    typeof input.isOffline === 'boolean' ? input.isOffline : !shop.isOnline;
  const now = new Date();
  const billedByRole = SHORT_ROLE_LABELS[user.role] ?? 'Artisan';
  const melaName = input.melaName?.trim() || shop.melaName;
  const customerName = input.customerName?.trim() || 'Walk-in Customer';
  const customerPhone = input.customerPhone?.trim() || '';

  const createdBill = await prisma.$transaction(async tx => {
    const billNo = await generateNextBillNo(tx, isOffline);
    return tx.bill.create({
      data: {
        shopId,
        billNo,
        melaName,
        billedByUserId: user.id,
        billedByName: user.fullName,
        billedByRole,
        customerName,
        customerPhone,
        itemCount,
        totalAmount,
        mode: isOffline ? BillMode.OFFLINE : BillMode.ONLINE,
        syncStatus: isOffline ? BillSyncStatus.PENDING : BillSyncStatus.SYNCED,
        isReprintReady: !isOffline,
        billedAt: now,
        syncedAt: isOffline ? null : now,
        items: {
          create: normalizedItems,
        },
      },
      include: { items: true },
    });
  });

  const dashboard = await getDashboardSummary(shopId, melaName);

  return {
    bill: {
      id: createdBill.id,
      invoiceNo: createdBill.billNo,
      totalAmount: toNumber(createdBill.totalAmount),
      customerName: createdBill.customerName ?? 'Walk-in Customer',
      customerPhone: createdBill.customerPhone ?? '',
      shopId: createdBill.shopId,
      stallNo: shop.stallNo,
      billedBy: `${createdBill.billedByName} (${createdBill.billedByRole})`,
      mode: createdBill.mode,
      syncStatus: createdBill.syncStatus,
      billedAt: createdBill.billedAt.toISOString(),
      items: createdBill.items.map(item => ({
        id: item.productId ?? item.id,
        name: item.productName,
        shortName: item.shortName,
        quantityStr: String(toNumber(item.quantity)),
        selectedUnitLabel: item.unitLabel,
        cleanUnit: item.cleanUnit,
        ratePerUnit: toNumber(item.ratePerUnit),
        lineTotal: toNumber(item.lineTotal),
      })),
    },
    dashboard,
  };
}

export async function listBills(
  shopId: string,
  search?: string,
  limit = 50,
): Promise<{
  bills: BillRecordDto[];
  offlineSyncCount: number;
  shop: { shopId: string; stallNo: string; isOnline: boolean };
}> {
  const shop = await prisma.shop.findUnique({ where: { shopId } });
  if (!shop) {
    throw new AppError(404, `Shop ${shopId} was not found.`, 'SHOP_NOT_FOUND');
  }

  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const trimmed = search?.trim();

  const [rawBills, offlineSyncCount] = await Promise.all([
    prisma.bill.findMany({
      where: {
        shopId,
        ...(trimmed
          ? {
              OR: [
                { billNo: { contains: trimmed, mode: 'insensitive' } },
                { customerName: { contains: trimmed, mode: 'insensitive' } },
                { billedByName: { contains: trimmed, mode: 'insensitive' } },
                { billedByRole: { contains: trimmed, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: { items: true },
      orderBy: { billedAt: 'desc' },
      take: safeLimit,
    }),
    prisma.bill.count({
      where: { shopId, syncStatus: BillSyncStatus.PENDING },
    }),
  ]);

  const bills: BillRecordDto[] = rawBills.map(bill => ({
    id: bill.id,
    billNo: bill.billNo,
    amount: toNumber(bill.totalAmount),
    status: bill.syncStatus === BillSyncStatus.SYNCED ? 'Synced' : 'Pending',
    mode: bill.mode,
    time: formatTimeIst(bill.billedAt),
    billedAt: bill.billedAt.toISOString(),
    billedBy: `${bill.billedByName} (${bill.billedByRole})`,
    customerName: bill.customerName ?? 'Walk-in Customer',
    customerPhone: bill.customerPhone ?? '',
    reprintCount: bill.reprintCount,
    items:
      bill.items.length > 0
        ? bill.items.map(item => ({
            name: item.shortName,
            quantityDisplay: `${toNumber(item.quantity)} ${item.cleanUnit}`,
            amount: toNumber(item.lineTotal),
          }))
        : [
            {
              name: 'Counter Sale Items',
              quantityDisplay: `${bill.itemCount} Item${bill.itemCount === 1 ? '' : 's'}`,
              amount: toNumber(bill.totalAmount),
            },
          ],
  }));

  return {
    bills,
    offlineSyncCount,
    shop: {
      shopId: shop.shopId,
      stallNo: shop.stallNo,
      isOnline: shop.isOnline,
    },
  };
}

export async function recordBillReprint(shopId: string, billNo: string) {
  const existing = await prisma.bill.findFirst({
    where: { shopId, billNo },
  });
  if (!existing) {
    throw new AppError(404, `Bill #${billNo} not found.`, 'BILL_NOT_FOUND');
  }

  const updated = await prisma.bill.update({
    where: { id: existing.id },
    data: { reprintCount: { increment: 1 } },
    select: { billNo: true, reprintCount: true },
  });

  return updated;
}

export async function recordBillShare(shopId: string, billNo: string) {
  const existing = await prisma.bill.findFirst({
    where: { shopId, billNo },
  });
  if (!existing) {
    throw new AppError(404, `Bill #${billNo} not found.`, 'BILL_NOT_FOUND');
  }

  const updated = await prisma.bill.update({
    where: { id: existing.id },
    data: { whatsappSharedAt: new Date() },
    select: { billNo: true, whatsappSharedAt: true },
  });

  return updated;
}

export async function submitCustomerRating(
  shopId: string,
  input: CreateRatingInput,
) {
  const rating = Number(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new AppError(
      400,
      'Rating must be an integer between 1 and 5.',
      'VALIDATION_ERROR',
    );
  }

  const shop = await prisma.shop.findUnique({ where: { shopId } });
  if (!shop) {
    throw new AppError(404, `Shop ${shopId} was not found.`, 'SHOP_NOT_FOUND');
  }

  const review = await prisma.customerReview.create({
    data: {
      shopId,
      billNo: input.billNo?.trim() || null,
      rating,
      feedback: input.feedback?.trim() || null,
      customerName: input.customerName?.trim() || null,
    },
  });

  const dashboard = await getDashboardSummary(shopId);

  return {
    review: {
      id: review.id,
      billNo: review.billNo,
      rating: review.rating,
      feedback: review.feedback,
      createdAt: review.createdAt.toISOString(),
    },
    dashboard,
  };
}
