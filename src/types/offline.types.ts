export interface OfflineQueueItemDto {
  id: string;
  billCode: string;
  billNo: string;
  timeStr: string;
  itemCountStr: string;
  billedBy: string;
  amount: number;
  amountStr: string;
  productDesc: string;
}

export interface OfflineStateDto {
  shadowZoneEnabled: boolean;
  offlineSyncCount: number;
  shop: {
    shopId: string;
    stallNo: string;
    isOnline: boolean;
  };
  queue: OfflineQueueItemDto[];
}

export interface CreateOfflineBillInput {
  productDesc?: string;
  qtyAndUnit?: string;
  manualValue?: number | string;
  melaName?: string;
}

export interface SyncOfflineQueueInput {
  melaName?: string;
  localBills?: CreateOfflineBillInput[];
}
