import {
  BillSyncStatus,
  Product,
  ProductStatus,
  UserRole,
} from '@prisma/client';
import * as XLSX from 'xlsx';
import { prisma } from '../config/prisma';
import {
  CreateProductInput,
  ExcelImportRowError,
  ProductItemDto,
  ProductsListDto,
} from '../types/product.types';
import { AppError } from '../utils/AppError';
import { getDashboardSummary } from './dashboard.service';

const SUBMITTER_ROLE_LABELS: Record<UserRole, string> = {
  ARTISAN_SHOP_OWNER: 'Submitted by Artisan',
  TAGGED_VOLUNTEER: 'Submitted by Volunteer',
  FIELD_SUPERVISOR_AUDITOR: 'Submitted by Supervisor',
  ASSISTANT_BILLING_OPERATOR: 'Submitted by Operator',
};

function toNumber(value: unknown): number {
  if (value === null || value === undefined) {
    return 0;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function parsePositivePrice(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) / 100 : NaN;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/rs\.?/gi, '').replace(/₹/g, '').replace(/,/g, '').trim();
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

function toProductDto(product: Product): ProductItemDto {
  const statusLabel: ProductItemDto['status'] =
    product.status === ProductStatus.ACTIVE
      ? 'Active'
      : product.status === ProductStatus.PENDING_APPROVAL
      ? 'Pending Approval'
      : 'Inactive';

  // Only Excel-imported legacy products receive the "Legacy Reused" badge
  const badge: ProductItemDto['badge'] =
    product.status === ProductStatus.PENDING_APPROVAL
      ? 'Pending Admin Approval'
      : product.isLegacyReused && product.status === ProductStatus.ACTIVE
      ? 'Legacy Reused'
      : undefined;

  return {
    id: product.id,
    code: product.code,
    name: product.name,
    shortName: product.shortName ?? product.name,
    isLegacyReused: product.isLegacyReused,
    ...(badge ? { badge } : {}),
    eventPrice: toNumber(product.eventPrice),
    unit: product.unit,
    status: statusLabel,
    statusCode: product.status,
    ...(product.submittedBy ? { submittedBy: product.submittedBy } : {}),
    updatedAt: product.updatedAt.toISOString(),
  };
}

function normalizeProductNameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeHeaderKey(key: string): string {
  return key.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function pickCell(
  normalizedRow: Record<string, unknown>,
  candidates: string[],
): unknown {
  for (const key of candidates) {
    const value = normalizedRow[key];
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return value;
    }
  }
  return undefined;
}

async function ensureDefaultUnitOption(
  productId: string,
  unit: string,
  eventPrice: number,
  previousPrice?: number,
): Promise<void> {
  const options = await prisma.productUnitOption.findMany({
    where: { productId },
    orderBy: { sortOrder: 'asc' },
  });

  if (options.length === 0) {
    await prisma.productUnitOption.create({
      data: {
        productId,
        label: `${unit} (Rs. ${eventPrice.toLocaleString('en-IN')})`,
        cleanUnit: unit,
        ratePerUnit: eventPrice,
        isDefault: true,
        sortOrder: 0,
      },
    });
    return;
  }

  // Update single-option or exact-price-matching option when eventPrice changes
  if (options.length === 1) {
    const single = options[0];
    await prisma.productUnitOption.update({
      where: { id: single.id },
      data: {
        label: `${unit} (Rs. ${eventPrice.toLocaleString('en-IN')})`,
        cleanUnit: unit,
        ratePerUnit: eventPrice,
      },
    });
  } else if (previousPrice !== undefined) {
    const matching = options.find(
      opt => Math.abs(toNumber(opt.ratePerUnit) - previousPrice) < 0.01,
    );
    if (matching) {
      await prisma.productUnitOption.update({
        where: { id: matching.id },
        data: {
          label: `${matching.cleanUnit} (Rs. ${eventPrice.toLocaleString('en-IN')})`,
          ratePerUnit: eventPrice,
        },
      });
    }
  }
}

export async function listProducts(shopId: string): Promise<ProductsListDto> {
  const shop = await prisma.shop.findUnique({ where: { shopId } });
  if (!shop) {
    throw new AppError(404, `Shop ${shopId} was not found.`, 'SHOP_NOT_FOUND');
  }

  const [products, offlineSyncCount] = await Promise.all([
    prisma.product.findMany({
      where: {
        shopId,
        status: { not: ProductStatus.INACTIVE },
      },
      orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.bill.count({
      where: { shopId, syncStatus: BillSyncStatus.PENDING },
    }),
  ]);

  const activeCount = products.filter(
    p => p.status === ProductStatus.ACTIVE,
  ).length;
  const pendingCount = products.filter(
    p => p.status === ProductStatus.PENDING_APPROVAL,
  ).length;

  return {
    products: products.map(toProductDto),
    activeCount,
    pendingCount,
    totalCount: products.length,
    shop: {
      shopId: shop.shopId,
      stallNo: shop.stallNo,
      isOnline: shop.isOnline,
    },
    offlineSyncCount,
  };
}

export async function createProductForApproval(
  userId: string,
  shopId: string,
  input: CreateProductInput,
) {
  const name = (input.name ?? '').trim().replace(/\s+/g, ' ');
  const unit = input.unit?.trim() || 'Piece';
  const eventPrice = parsePositivePrice(input.eventPrice ?? input.rate);

  if (!name) {
    throw new AppError(400, 'Product name is required.', 'VALIDATION_ERROR');
  }
  if (!Number.isFinite(eventPrice) || eventPrice <= 0) {
    throw new AppError(
      400,
      'Please enter a valid positive rate in Rs.',
      'VALIDATION_ERROR',
    );
  }

  const [user, shop, existingProducts] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.shop.findUnique({ where: { shopId } }),
    prisma.product.findMany({
      where: { shopId },
      select: { id: true, name: true },
    }),
  ]);

  if (!user) {
    throw new AppError(404, 'Authenticated user not found.', 'USER_NOT_FOUND');
  }
  if (!shop) {
    throw new AppError(404, `Shop ${shopId} was not found.`, 'SHOP_NOT_FOUND');
  }

  const normalizedNewName = normalizeProductNameKey(name);
  const duplicate = existingProducts.find(
    p => normalizeProductNameKey(p.name) === normalizedNewName,
  );
  if (duplicate) {
    throw new AppError(
      409,
      `Product "${name}" already exists in the catalogue.`,
      'DUPLICATE_PRODUCT',
    );
  }

  const submittedBy = SUBMITTER_ROLE_LABELS[user.role] ?? 'Submitted by Artisan';
  const shortName = input.shortName?.trim() || name;

  const created = await prisma.product.create({
    data: {
      shopId,
      name,
      shortName,
      unit,
      unitClauseLabel: 'Unit',
      eventPrice,
      status: ProductStatus.PENDING_APPROVAL,
      isLegacyReused: false,
      badge: 'Pending Admin Approval',
      submittedBy,
    },
  });

  const [list, dashboard] = await Promise.all([
    listProducts(shopId),
    getDashboardSummary(shopId),
  ]);

  return {
    product: toProductDto(created),
    list,
    dashboard,
  };
}

export async function updateProductRate(
  shopId: string,
  productIdentifier: string,
  rawPrice: unknown,
) {
  const eventPrice = parsePositivePrice(rawPrice);
  if (!Number.isFinite(eventPrice) || eventPrice <= 0) {
    throw new AppError(
      400,
      'Please enter a valid positive rate in Rs.',
      'VALIDATION_ERROR',
    );
  }

  const existing = await prisma.product.findFirst({
    where: {
      shopId,
      OR: [{ id: productIdentifier }, { code: productIdentifier }],
    },
  });

  if (!existing) {
    throw new AppError(
      404,
      `Product ${productIdentifier} was not found.`,
      'PRODUCT_NOT_FOUND',
    );
  }

  const previousPrice = toNumber(existing.eventPrice);

  const updated = await prisma.product.update({
    where: { id: existing.id },
    data: { eventPrice },
  });

  await ensureDefaultUnitOption(
    updated.id,
    updated.unit,
    eventPrice,
    previousPrice,
  );

  const [list, dashboard] = await Promise.all([
    listProducts(shopId),
    getDashboardSummary(shopId),
  ]);

  return {
    product: toProductDto(updated),
    list,
    dashboard,
  };
}

export async function updateProductStatus(
  shopId: string,
  productIdentifier: string,
  rawStatus?: string,
) {
  const normalized = (rawStatus ?? '').trim().toUpperCase();
  const status =
    normalized === 'ACTIVE'
      ? ProductStatus.ACTIVE
      : normalized === 'PENDING_APPROVAL' || normalized === 'PENDING'
      ? ProductStatus.PENDING_APPROVAL
      : normalized === 'INACTIVE'
      ? ProductStatus.INACTIVE
      : null;

  if (!status) {
    throw new AppError(
      400,
      'Status must be ACTIVE, PENDING_APPROVAL, or INACTIVE.',
      'VALIDATION_ERROR',
    );
  }

  const existing = await prisma.product.findFirst({
    where: {
      shopId,
      OR: [{ id: productIdentifier }, { code: productIdentifier }],
    },
  });

  if (!existing) {
    throw new AppError(
      404,
      `Product ${productIdentifier} was not found.`,
      'PRODUCT_NOT_FOUND',
    );
  }

  const badge =
    status === ProductStatus.PENDING_APPROVAL
      ? 'Pending Admin Approval'
      : existing.isLegacyReused && status === ProductStatus.ACTIVE
      ? 'Legacy Reused'
      : null;

  const updated = await prisma.product.update({
    where: { id: existing.id },
    data: { status, badge },
  });

  if (status === ProductStatus.ACTIVE) {
    await ensureDefaultUnitOption(
      updated.id,
      updated.unit,
      toNumber(updated.eventPrice),
    );
  }

  const [list, dashboard] = await Promise.all([
    listProducts(shopId),
    getDashboardSummary(shopId),
  ]);

  return {
    product: toProductDto(updated),
    list,
    dashboard,
  };
}

export async function importProductsFromExcelBuffer(
  shopId: string,
  fileBuffer: Buffer,
  fileName: string,
) {
  const shop = await prisma.shop.findUnique({ where: { shopId } });
  if (!shop) {
    throw new AppError(404, `Shop ${shopId} was not found.`, 'SHOP_NOT_FOUND');
  }

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(fileBuffer, { type: 'buffer' });
  } catch {
    throw new AppError(
      400,
      'Unable to parse the uploaded Excel file. Please upload a valid .xlsx, .xls, or .csv file.',
      'INVALID_EXCEL_FILE',
    );
  }

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new AppError(
      400,
      'Uploaded Excel workbook contains no sheets.',
      'EMPTY_EXCEL_FILE',
    );
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  if (rawRows.length === 0) {
    throw new AppError(
      400,
      'Uploaded Excel sheet has no product rows.',
      'EMPTY_EXCEL_FILE',
    );
  }

  const existingProducts = await prisma.product.findMany({
    where: { shopId },
  });
  const byNormalizedName = new Map<string, Product>();
  for (const prod of existingProducts) {
    byNormalizedName.set(normalizeProductNameKey(prod.name), prod);
  }

  const seenInFile = new Set<string>();
  let importedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  const errors: ExcelImportRowError[] = [];

  for (let i = 0; i < rawRows.length; i += 1) {
    const rowNumber = i + 2; // 1-based Excel row assuming header on row 1
    const rawRow = rawRows[i];
    const normalizedRow: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rawRow)) {
      normalizedRow[normalizeHeaderKey(k)] = v;
    }

    const rawName = pickCell(normalizedRow, [
      'name',
      'productname',
      'itemname',
      'item',
      'product',
      'title',
    ]);
    const name = (typeof rawName === 'string'
      ? rawName
      : String(rawName ?? '')
    )
      .trim()
      .replace(/\s+/g, ' ');

    if (!name) {
      skippedCount += 1;
      errors.push({ rowNumber, reason: 'Missing Product Name' });
      continue;
    }

    const normalizedKey = normalizeProductNameKey(name);
    if (seenInFile.has(normalizedKey)) {
      skippedCount += 1;
      errors.push({
        rowNumber,
        reason: `Duplicate product "${name}" in Excel file`,
      });
      continue;
    }
    seenInFile.add(normalizedKey);

    const rawPrice = pickCell(normalizedRow, [
      'eventprice',
      'rate',
      'price',
      'mrp',
      'raters',
      'amount',
      'unitprice',
    ]);
    const eventPrice = parsePositivePrice(rawPrice);
    if (!Number.isFinite(eventPrice) || eventPrice <= 0) {
      skippedCount += 1;
      errors.push({
        rowNumber,
        reason: `Invalid or missing Rate for "${name}"`,
      });
      continue;
    }

    const rawUnit = pickCell(normalizedRow, ['unit', 'uom', 'unitname']);
    const unit =
      rawUnit !== undefined && String(rawUnit).trim()
        ? String(rawUnit).trim()
        : 'Piece';

    const rawShortName = pickCell(normalizedRow, ['shortname', 'alias']);
    const shortName =
      rawShortName !== undefined && String(rawShortName).trim()
        ? String(rawShortName).trim()
        : name;

    // Legacy Excel uploads are active legacy-reused products and sync immediately to Product Master & Billing
    const status = ProductStatus.ACTIVE;
    const isLegacyReused = true;
    const badge = 'Legacy Reused';

    const existing = byNormalizedName.get(normalizedKey);

    if (existing) {
      const previousPrice = toNumber(existing.eventPrice);
      const updated = await prisma.product.update({
        where: { id: existing.id },
        data: {
          name,
          shortName,
          unit,
          eventPrice,
          status,
          isLegacyReused,
          badge,
        },
      });
      await ensureDefaultUnitOption(updated.id, unit, eventPrice, previousPrice);
      byNormalizedName.set(normalizedKey, updated);
      updatedCount += 1;
    } else {
      const created = await prisma.product.create({
        data: {
          shopId,
          name,
          shortName,
          unit,
          unitClauseLabel: 'Unit',
          eventPrice,
          status,
          isLegacyReused,
          badge,
          submittedBy: null,
        },
      });
      await ensureDefaultUnitOption(created.id, unit, eventPrice);
      byNormalizedName.set(normalizedKey, created);
      importedCount += 1;
    }
  }

  if (importedCount === 0 && updatedCount === 0) {
    throw new AppError(
      400,
      'No valid product rows found in Excel file. Expected columns: Product Name, Unit, Rate.',
      'NO_VALID_EXCEL_ROWS',
      { errors },
    );
  }

  const [list, dashboard] = await Promise.all([
    listProducts(shopId),
    getDashboardSummary(shopId),
  ]);

  return {
    fileName,
    importedCount,
    updatedCount,
    skippedCount,
    totalProcessed: importedCount + updatedCount,
    errors,
    list,
    dashboard,
  };
}

export function buildSampleExcelBuffer(): Buffer {
  const sampleRows = [
    {
      'Product Name': 'Dokra Brass Owl',
      Unit: 'Piece',
      'Rate (Rs.)': 750,
      Badge: 'Legacy Reused',
      Status: 'Active',
    },
    {
      'Product Name': 'Shantiniketan Leather Bag',
      Unit: 'Piece',
      'Rate (Rs.)': 1450,
      Badge: 'Legacy Reused',
      Status: 'Active',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Products');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
