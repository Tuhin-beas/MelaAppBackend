import 'dotenv/config';
import bcrypt from 'bcryptjs';
import {
  BillMode,
  BillSyncStatus,
  BulkOrderStatus,
  PrismaClient,
  ProductStatus,
  UserRole,
} from '@prisma/client';

const prisma = new PrismaClient();

const DEFAULT_SHOP = {
  shopId: 'SHP-BNK-042',
  stallNo: '#B-14',
  shgName: 'Maa Tara SHG Terracotta & Handloom',
  melaName: 'State Sabala Mela 2026',
  isOnline: true,
};

interface SeedUserInput {
  mobileNumber: string;
  userCode: string;
  pin: string;
  fullName: string;
  role: UserRole;
  shopId: string;
  stallNo: string;
  shgName: string;
  assignedMela: string;
}

const DEFAULT_USERS: SeedUserInput[] = [
  {
    mobileNumber: '9830012345',
    userCode: 'USR-ART-001',
    pin: '123456',
    fullName: 'Smt. Rina Mahato',
    role: UserRole.ARTISAN_SHOP_OWNER,
    shopId: DEFAULT_SHOP.shopId,
    stallNo: DEFAULT_SHOP.stallNo,
    shgName: 'Maa Tara SHG Terracotta & Handloom',
    assignedMela: DEFAULT_SHOP.melaName,
  },
  {
    mobileNumber: '9830012346',
    userCode: 'USR-VOL-001',
    pin: '123456',
    fullName: 'Sri Subhash Das',
    role: UserRole.TAGGED_VOLUNTEER,
    shopId: DEFAULT_SHOP.shopId,
    stallNo: DEFAULT_SHOP.stallNo,
    shgName: 'Maa Tara SHG Terracotta & Handloom',
    assignedMela: DEFAULT_SHOP.melaName,
  },
  {
    mobileNumber: '9830012347',
    userCode: 'USR-SUP-001',
    pin: '123456',
    fullName: 'Sri Anirban Sen',
    role: UserRole.FIELD_SUPERVISOR_AUDITOR,
    shopId: DEFAULT_SHOP.shopId,
    stallNo: DEFAULT_SHOP.stallNo,
    shgName: 'WBSRLM District Audit Cell',
    assignedMela: DEFAULT_SHOP.melaName,
  },
  {
    mobileNumber: '9830012348',
    userCode: 'USR-OPR-001',
    pin: '123456',
    fullName: 'Suman Das',
    role: UserRole.ASSISTANT_BILLING_OPERATOR,
    shopId: DEFAULT_SHOP.shopId,
    stallNo: DEFAULT_SHOP.stallNo,
    shgName: 'Maa Tara SHG Terracotta & Handloom',
    assignedMela: DEFAULT_SHOP.melaName,
  },
];

async function seedDashboardData(artisanUserId: string): Promise<void> {
  const existingProductsCount = await prisma.product.count({
    where: { shopId: DEFAULT_SHOP.shopId },
  });

  if (existingProductsCount === 0) {
    const productRows: Array<{
      shopId: string;
      name: string;
      unit: string;
      eventPrice: number;
      status: ProductStatus;
      isLegacyReused: boolean;
      badge: string | null;
      submittedBy?: string;
    }> = [
      {
        shopId: DEFAULT_SHOP.shopId,
        name: 'Silk Baluchari Saree',
        unit: 'Piece',
        eventPrice: 4500,
        status: ProductStatus.ACTIVE,
        isLegacyReused: false,
        badge: null,
      },
      {
        shopId: DEFAULT_SHOP.shopId,
        name: 'Wild Forest Honey',
        unit: 'Kg',
        eventPrice: 600,
        status: ProductStatus.ACTIVE,
        isLegacyReused: false,
        badge: null,
      },
      {
        shopId: DEFAULT_SHOP.shopId,
        name: 'Terracotta Horse Pair',
        unit: 'Pair',
        eventPrice: 850,
        status: ProductStatus.PENDING_APPROVAL,
        isLegacyReused: false,
        badge: 'Pending Admin Approval',
        submittedBy: 'Submitted by Volunteer',
      },
    ];

    for (let i = 1; i <= 26; i += 1) {
      productRows.push({
        shopId: DEFAULT_SHOP.shopId,
        name: `Handicraft Item #${i}`,
        unit: i % 2 === 0 ? 'Piece' : 'Set',
        eventPrice: 180 + i * 25,
        status: ProductStatus.ACTIVE,
        isLegacyReused: false,
        badge: null,
      });
    }

    await prisma.product.createMany({ data: productRows });
  }

  await seedBillingCatalogueAndItems();

  const existingBillsCount = await prisma.bill.count({
    where: { shopId: DEFAULT_SHOP.shopId },
  });

  if (existingBillsCount === 0) {
    const baseTime = new Date('2026-12-02T09:00:00+05:30').getTime();
    const billRows: Array<{
      shopId: string;
      billNo: string;
      melaName: string;
      billedByUserId: string | null;
      billedByName: string;
      billedByRole: string;
      customerName: string;
      customerPhone: string;
      itemCount: number;
      totalAmount: number;
      mode: BillMode;
      syncStatus: BillSyncStatus;
      isReprintReady: boolean;
      billedAt: Date;
      syncedAt: Date | null;
    }> = [];

    // 49 bills for Smt. Rina Mahato (Artisan) = Rs. 29,400, 88 items
    // 1 offline pending bill (#OFF-0422 = Rs. 2,200, 1 item)
    billRows.push({
      shopId: DEFAULT_SHOP.shopId,
      billNo: 'OFF-0422',
      melaName: DEFAULT_SHOP.melaName,
      billedByUserId: artisanUserId,
      billedByName: 'Smt. Rina Mahato',
      billedByRole: 'Artisan',
      customerName: 'Walk-in Customer',
      customerPhone: '+91 98300 00001',
      itemCount: 1,
      totalAmount: 2200,
      mode: BillMode.OFFLINE,
      syncStatus: BillSyncStatus.PENDING,
      isReprintReady: false,
      billedAt: new Date(baseTime + 88 * 60 * 1000),
      syncedAt: null,
    });

    // 1 counter bill INV-SBL-0084 = Rs. 1,280, 4 items
    billRows.push({
      shopId: DEFAULT_SHOP.shopId,
      billNo: 'INV-SBL-0084',
      melaName: DEFAULT_SHOP.melaName,
      billedByUserId: artisanUserId,
      billedByName: 'Smt. Rina Mahato',
      billedByRole: 'Artisan',
      customerName: 'Smt. Ananya Sen',
      customerPhone: '+91 98301 22450',
      itemCount: 4,
      totalAmount: 1280,
      mode: BillMode.ONLINE,
      syncStatus: BillSyncStatus.SYNCED,
      isReprintReady: true,
      billedAt: new Date(baseTime + 78 * 60 * 1000),
      syncedAt: new Date(baseTime + 78 * 60 * 1000),
    });

    // Remaining 47 synced bills for Smt. Rina Mahato = Rs. 25,920, 83 items
    // (46 x 550 + 1 x 620 = 25,920; 36 x 2 + 11 x 1 = 83 items)
    for (let i = 1; i <= 47; i += 1) {
      const billedAt = new Date(baseTime + i * 5 * 60 * 1000);
      billRows.push({
        shopId: DEFAULT_SHOP.shopId,
        billNo: `INV-SBL-00${String(i).padStart(2, '0')}`,
        melaName: DEFAULT_SHOP.melaName,
        billedByUserId: artisanUserId,
        billedByName: 'Smt. Rina Mahato',
        billedByRole: 'Artisan',
        customerName: `Mela Customer #${i}`,
        customerPhone: `+91 98300 10${String(i).padStart(3, '0')}`,
        itemCount: i <= 36 ? 2 : 1,
        totalAmount: i === 47 ? 620 : 550,
        mode: BillMode.ONLINE,
        syncStatus: BillSyncStatus.SYNCED,
        isReprintReady: i <= 30,
        billedAt,
        syncedAt: billedAt,
      });
    }

    // 35 bills for Amitava Roy (Tagged Volunteer) = Rs. 19,250, 74 items
    // 1 offline pending bill (#OFF-0421 = Rs. 1,450, 3 items)
    billRows.push({
      shopId: DEFAULT_SHOP.shopId,
      billNo: 'OFF-0421',
      melaName: DEFAULT_SHOP.melaName,
      billedByUserId: null,
      billedByName: 'Amitava Roy',
      billedByRole: 'Tagged Volunteer',
      customerName: 'Walk-in Customer',
      customerPhone: '+91 98300 00002',
      itemCount: 3,
      totalAmount: 1450,
      mode: BillMode.OFFLINE,
      syncStatus: BillSyncStatus.PENDING,
      isReprintReady: false,
      billedAt: new Date(baseTime + 72 * 60 * 1000),
      syncedAt: null,
    });

    // 1 counter bill INV-SBL-0085 = Rs. 5,425, 3 items
    billRows.push({
      shopId: DEFAULT_SHOP.shopId,
      billNo: 'INV-SBL-0085',
      melaName: DEFAULT_SHOP.melaName,
      billedByUserId: null,
      billedByName: 'Amitava Roy',
      billedByRole: 'Tagged Volunteer',
      customerName: 'Sri Subrata Chatterjee',
      customerPhone: '+91 98310 54321',
      itemCount: 3,
      totalAmount: 5425,
      mode: BillMode.ONLINE,
      syncStatus: BillSyncStatus.SYNCED,
      isReprintReady: true,
      billedAt: new Date(baseTime + 105 * 60 * 1000),
      syncedAt: new Date(baseTime + 105 * 60 * 1000),
    });

    // Remaining 33 synced bills for Amitava Roy = Rs. 12,375, 68 items
    // (33 x 375 = 12,375; 2 x 3 + 31 x 2 = 68 items)
    for (let i = 1; i <= 33; i += 1) {
      const seq = 47 + i;
      const billedAt = new Date(baseTime + seq * 5 * 60 * 1000);
      billRows.push({
        shopId: DEFAULT_SHOP.shopId,
        billNo: `INV-SBL-00${String(seq).padStart(2, '0')}`,
        melaName: DEFAULT_SHOP.melaName,
        billedByUserId: null,
        billedByName: 'Amitava Roy',
        billedByRole: 'Tagged Volunteer',
        customerName: `Mela Customer #${seq}`,
        customerPhone: `+91 98300 20${String(i).padStart(3, '0')}`,
        itemCount: i <= 2 ? 3 : 2,
        totalAmount: 375,
        mode: BillMode.ONLINE,
        syncStatus: BillSyncStatus.SYNCED,
        isReprintReady: i <= 22,
        billedAt,
        syncedAt: billedAt,
      });
    }

    await prisma.bill.createMany({ data: billRows });
  }

  const existingBulkOrdersCount = await prisma.bulkOrder.count({
    where: { shopId: DEFAULT_SHOP.shopId },
  });

  if (existingBulkOrdersCount === 0) {
    await prisma.bulkOrder.createMany({
      data: [
        {
          shopId: DEFAULT_SHOP.shopId,
          orderCode: '#BLK-03',
          melaName: DEFAULT_SHOP.melaName,
          buyerName: 'Biswa Bangla Store',
          productDetails: '20 Silk Stoles',
          productSummary: '20 Silk Stoles | Status: Confirmed',
          status: BulkOrderStatus.CONFIRMED,
          estimatedValue: 8000,
          createdByUserId: artisanUserId || null,
          createdByName: 'Smt. Rina Mahato',
        },
        {
          shopId: DEFAULT_SHOP.shopId,
          orderCode: '#BLK-02',
          melaName: DEFAULT_SHOP.melaName,
          buyerName: 'Heritage Boutique',
          productDetails: '15 Terracotta Sets',
          productSummary: '15 Terracotta Sets | Status: Booked',
          status: BulkOrderStatus.BOOKED,
          estimatedValue: 4700,
          createdByUserId: artisanUserId || null,
          createdByName: 'Smt. Rina Mahato',
        },
        {
          shopId: DEFAULT_SHOP.shopId,
          orderCode: '#BLK-01',
          melaName: DEFAULT_SHOP.melaName,
          buyerName: 'Bengal Emporium Pvt. Ltd.',
          productDetails: '10 Cotton Gamcha Sets',
          productSummary: '10 Cotton Gamcha Sets | Status: In Production',
          status: BulkOrderStatus.IN_PRODUCTION,
          estimatedValue: 1500,
          createdByUserId: artisanUserId || null,
          createdByName: 'Smt. Rina Mahato',
        },
      ],
    });
  }

  const existingReviewsCount = await prisma.customerReview.count({
    where: { shopId: DEFAULT_SHOP.shopId },
  });

  if (existingReviewsCount === 0) {
    // 55 x 5 + 14 x 4 = 331 / 69 = 4.797 -> 4.8 average rating across 69 reviews
    const reviewRows = [];
    for (let i = 1; i <= 69; i += 1) {
      reviewRows.push({
        shopId: DEFAULT_SHOP.shopId,
        billNo: i === 1 ? 'INV-SBL-0085' : null,
        rating: i <= 55 ? 5 : 4,
        feedback:
          i === 1
            ? 'Authentic Baluchari weave and fast digital billing'
            : 'Great handloom quality and quick billing experience',
        customerName:
          i === 1 ? 'Sri Subrata Chatterjee' : `Verified Mela Buyer #${i}`,
      });
    }
    await prisma.customerReview.createMany({ data: reviewRows });
  }
}

interface BillingCatalogueSeedItem {
  code: string;
  matchNames: string[];
  name: string;
  shortName: string;
  unit: string;
  unitClauseLabel: string;
  eventPrice: number;
  unitOptions: Array<{
    label: string;
    cleanUnit: string;
    ratePerUnit: number;
    isDefault: boolean;
    sortOrder: number;
  }>;
}

const BILLING_CATALOGUE_SEEDS: BillingCatalogueSeedItem[] = [
  {
    code: 'prod-honey',
    matchNames: ['Organic Wild Forest Honey', 'Wild Forest Honey'],
    name: 'Organic Wild Forest Honey',
    shortName: 'Wild Forest Honey',
    unit: 'Kg / Gram',
    unitClauseLabel: 'Unit (Clause 7.2)',
    eventPrice: 600,
    unitOptions: [
      {
        label: 'Gram (Rate: 600/K',
        cleanUnit: 'Gram',
        ratePerUnit: 0.6,
        isDefault: true,
        sortOrder: 0,
      },
      {
        label: 'Kg (Rate: 600/Kg)',
        cleanUnit: 'Kg',
        ratePerUnit: 600,
        isDefault: false,
        sortOrder: 1,
      },
    ],
  },
  {
    code: 'prod-fabric',
    matchNames: ['pure Khadi Dress Material Fabric', 'Handicraft Item #1'],
    name: 'pure Khadi Dress Material Fabric',
    shortName: 'Khadi Dress Fabric',
    unit: 'Metre',
    unitClauseLabel: 'Unit',
    eventPrice: 250,
    unitOptions: [
      {
        label: 'Metre (Rs. 250/m)',
        cleanUnit: 'Metre',
        ratePerUnit: 250,
        isDefault: true,
        sortOrder: 0,
      },
      {
        label: 'Than (Rs. 2,500 / 10m)',
        cleanUnit: 'Than',
        ratePerUnit: 2500,
        isDefault: false,
        sortOrder: 1,
      },
    ],
  },
  {
    code: 'prod-saree',
    matchNames: ['Bishnupur Silk Baluchari Saree', 'Silk Baluchari Saree'],
    name: 'Bishnupur Silk Baluchari Saree',
    shortName: 'Silk Baluchari Saree',
    unit: 'Piece',
    unitClauseLabel: 'Unit',
    eventPrice: 4500,
    unitOptions: [
      {
        label: 'Piece (Rs. 4,500)',
        cleanUnit: 'Piece',
        ratePerUnit: 4500,
        isDefault: true,
        sortOrder: 0,
      },
      {
        label: 'Set of 2 (Rs. 8,800)',
        cleanUnit: 'Set',
        ratePerUnit: 4400,
        isDefault: false,
        sortOrder: 1,
      },
    ],
  },
  {
    code: 'prod-gamcha',
    matchNames: ['Handwoven Cotton Gamcha', 'Handicraft Item #2'],
    name: 'Handwoven Cotton Gamcha',
    shortName: 'Cotton Gamcha',
    unit: 'Nos.',
    unitClauseLabel: 'Unit',
    eventPrice: 180,
    unitOptions: [
      {
        label: 'Nos. (Rs. 180)',
        cleanUnit: 'Nos.',
        ratePerUnit: 180,
        isDefault: true,
        sortOrder: 0,
      },
      {
        label: 'Bundle of 5 (Rs. 850)',
        cleanUnit: 'Bundle',
        ratePerUnit: 170,
        isDefault: false,
        sortOrder: 1,
      },
    ],
  },
];

async function seedBillingCatalogueAndItems(): Promise<void> {
  const productByCode: Record<string, string> = {};

  for (const item of BILLING_CATALOGUE_SEEDS) {
    let product = await prisma.product.findFirst({
      where: {
        shopId: DEFAULT_SHOP.shopId,
        OR: [{ code: item.code }, { name: { in: item.matchNames } }],
      },
    });

    if (product) {
      product = await prisma.product.update({
        where: { id: product.id },
        data: {
          code: item.code,
          name: item.name,
          shortName: item.shortName,
          unit: item.unit,
          unitClauseLabel: item.unitClauseLabel,
          eventPrice: item.eventPrice,
        },
      });
    } else {
      product = await prisma.product.create({
        data: {
          shopId: DEFAULT_SHOP.shopId,
          code: item.code,
          name: item.name,
          shortName: item.shortName,
          unit: item.unit,
          unitClauseLabel: item.unitClauseLabel,
          eventPrice: item.eventPrice,
          status: ProductStatus.ACTIVE,
          isLegacyReused: false,
          badge: null,
        },
      });
    }

    productByCode[item.code] = product.id;

    const existingUnitCount = await prisma.productUnitOption.count({
      where: { productId: product.id },
    });

    if (existingUnitCount === 0) {
      await prisma.productUnitOption.createMany({
        data: item.unitOptions.map(opt => ({
          productId: product!.id,
          label: opt.label,
          cleanUnit: opt.cleanUnit,
          ratePerUnit: opt.ratePerUnit,
          isDefault: opt.isDefault,
          sortOrder: opt.sortOrder,
        })),
      });
    }
  }

  // Ensure INV-SBL-0085 and INV-SBL-0084 have BillItem rows for BillHistoryScreen
  const inv85 = await prisma.bill.findUnique({
    where: { billNo: 'INV-SBL-0085' },
    include: { items: true },
  });
  if (inv85 && inv85.items.length === 0) {
    await prisma.billItem.createMany({
      data: [
        {
          billId: inv85.id,
          productId: productByCode['prod-honey'] ?? null,
          productName: 'Organic Wild Forest Honey',
          shortName: 'Wild Forest Honey',
          quantity: 500,
          unitLabel: 'Gram (Rate: 600/K',
          cleanUnit: 'Gram',
          ratePerUnit: 0.6,
          lineTotal: 300,
        },
        {
          billId: inv85.id,
          productId: productByCode['prod-fabric'] ?? null,
          productName: 'pure Khadi Dress Material Fabric',
          shortName: 'Khadi Dress Fabric',
          quantity: 2.5,
          unitLabel: 'Metre (Rs. 250/m)',
          cleanUnit: 'Metre',
          ratePerUnit: 250,
          lineTotal: 625,
        },
        {
          billId: inv85.id,
          productId: productByCode['prod-saree'] ?? null,
          productName: 'Bishnupur Silk Baluchari Saree',
          shortName: 'Silk Baluchari Saree',
          quantity: 1,
          unitLabel: 'Piece (Rs. 4,500)',
          cleanUnit: 'Piece',
          ratePerUnit: 4500,
          lineTotal: 4500,
        },
      ],
    });
  }

  const inv84 = await prisma.bill.findUnique({
    where: { billNo: 'INV-SBL-0084' },
    include: { items: true },
  });
  if (inv84 && inv84.items.length === 0) {
    await prisma.billItem.createMany({
      data: [
        {
          billId: inv84.id,
          productId: productByCode['prod-gamcha'] ?? null,
          productName: 'Handwoven Cotton Gamcha',
          shortName: 'Cotton Gamcha',
          quantity: 2,
          unitLabel: 'Nos. (Rs. 180)',
          cleanUnit: 'Nos.',
          ratePerUnit: 180,
          lineTotal: 360,
        },
        {
          billId: inv84.id,
          productId: null,
          productName: 'Terracotta Horse Pair',
          shortName: 'Terracotta Horse Pair',
          quantity: 2,
          unitLabel: 'Set (Rs. 460)',
          cleanUnit: 'Set',
          ratePerUnit: 460,
          lineTotal: 920,
        },
      ],
    });
  }
}

async function main(): Promise<void> {
  const parsedRounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? '12');
  const saltRounds = Number.isInteger(parsedRounds) && parsedRounds >= 8 ? parsedRounds : 12;

  await prisma.shop.upsert({
    where: { shopId: DEFAULT_SHOP.shopId },
    update: {
      stallNo: DEFAULT_SHOP.stallNo,
      shgName: DEFAULT_SHOP.shgName,
      melaName: DEFAULT_SHOP.melaName,
    },
    create: DEFAULT_SHOP,
  });

  let artisanUserId = '';

  for (const user of DEFAULT_USERS) {
    const pinHash = await bcrypt.hash(user.pin, saltRounds);

    const saved = await prisma.user.upsert({
      where: { mobileNumber: user.mobileNumber },
      update: {
        userCode: user.userCode,
        pinHash,
        fullName: user.fullName,
        role: user.role,
        shopId: user.shopId,
        stallNo: user.stallNo,
        shgName: user.shgName,
        assignedMela: user.assignedMela,
        isActive: true,
      },
      create: {
        mobileNumber: user.mobileNumber,
        userCode: user.userCode,
        pinHash,
        fullName: user.fullName,
        role: user.role,
        shopId: user.shopId,
        stallNo: user.stallNo,
        shgName: user.shgName,
        assignedMela: user.assignedMela,
        isActive: true,
      },
    });

    if (user.role === UserRole.ARTISAN_SHOP_OWNER) {
      artisanUserId = saved.id;
    }
  }

  await seedDashboardData(artisanUserId);

  console.log(
    `Seeded ${DEFAULT_USERS.length} users and dashboard data for ${DEFAULT_SHOP.shopId} successfully.`,
  );
}

main()
  .catch(error => {
    console.error('Database seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
