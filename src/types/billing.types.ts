export interface BillingUnitOptionDto {
  id: string;
  label: string;
  cleanUnit: string;
  ratePerUnit: number;
  isDefault: boolean;
}

export interface BillingProductDto {
  id: string;
  code: string | null;
  name: string;
  shortName: string;
  isLegacyReused: boolean;
  unitClauseLabel: string;
  catalogueUnit: string;
  catalogueRate: number;
  defaultUnitLabel: string;
  defaultRatePerUnit: number;
  unitOptions: BillingUnitOptionDto[];
}

export interface CreateBillItemInput {
  productId?: string;
  productName?: string;
  shortName?: string;
  quantity: number | string;
  unitLabel: string;
  cleanUnit?: string;
  ratePerUnit: number;
}

export interface CreateBillInput {
  customerName?: string;
  customerPhone?: string;
  melaName?: string;
  isOffline?: boolean;
  items: CreateBillItemInput[];
}

export interface BillHistoryItemLineDto {
  name: string;
  quantityDisplay: string;
  amount: number;
}

export interface BillRecordDto {
  id: string;
  billNo: string;
  amount: number;
  status: 'Synced' | 'Pending';
  mode: 'ONLINE' | 'OFFLINE';
  time: string;
  billedAt: string;
  billedBy: string;
  customerName: string;
  customerPhone: string;
  reprintCount: number;
  items: BillHistoryItemLineDto[];
}

export interface CreateRatingInput {
  billNo?: string;
  rating: number;
  feedback?: string;
  customerName?: string;
}
