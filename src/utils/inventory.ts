import { Batch, ExpiryStatus, Product, StockStatus } from '@/src/types';
import {
  classifyBatchExpiry,
  classifyStockStatus,
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_WARNING_DAYS,
  getShopLocalDateString,
  SHOP_TIMEZONE,
} from './date';

export interface ProductInventorySummary {
  product: Product;
  batches: Batch[];
  activeBatchCount: number;
  totalBatchCount: number;
  totalStock: number;
  earliestExpiryDate: string | null;
  earliestExpiryStatus: ExpiryStatus | null;
  earliestDaysRemaining: number | null;
  stockStatus: StockStatus;
}

export interface DashboardInventoryMetrics {
  uniqueProductCount: number;
  totalStock: number;
  freshStock: number;
  expiringSoonStock: number;
  expiredStock: number;
}

export type ExpiryMonitorFilterTab =
  | 'all'
  | 'expired'
  | 'expiring_today'
  | 'expiring_soon'
  | 'fresh';

export interface ExpiryMonitorRow {
  batch: Batch;
  product: Product;
  expiryStatus: ExpiryStatus;
  daysRemaining: number;
  urgencyRank: number;
}

const EXPIRY_URGENCY_RANK: Record<ExpiryStatus, number> = {
  expired: 0,
  expiring_today: 1,
  expiring_soon: 2,
  fresh: 3,
};

export function roundQuantity(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Computes live product inventory summary dynamically from its independent batch records.
 */
export function computeProductInventorySummary(
  product: Product,
  allShopBatches: Batch[],
  warningPeriodDays: number = DEFAULT_WARNING_DAYS,
  defaultLowStockThreshold: number = DEFAULT_LOW_STOCK_THRESHOLD,
  todayStr: string = getShopLocalDateString(new Date(), SHOP_TIMEZONE)
): ProductInventorySummary {
  const productBatches = allShopBatches
    .filter((b) => b.productId === product.id && b.isActive)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const batchesWithStock = productBatches.filter((b) => b.quantityRemaining > 0);
  const totalStock = roundQuantity(
    batchesWithStock.reduce((sum, batch) => sum + batch.quantityRemaining, 0)
  );

  const earliestBatch = batchesWithStock[0] ?? null;
  const expiryInfo = earliestBatch
    ? classifyBatchExpiry(earliestBatch.expiryDate, warningPeriodDays, todayStr)
    : null;

  const threshold = product.minStockThreshold ?? defaultLowStockThreshold;
  const stockStatus = classifyStockStatus(totalStock, threshold);

  return {
    product,
    batches: productBatches,
    activeBatchCount: batchesWithStock.length,
    totalBatchCount: productBatches.length,
    totalStock,
    earliestExpiryDate: earliestBatch ? earliestBatch.expiryDate : null,
    earliestExpiryStatus: expiryInfo ? expiryInfo.status : null,
    earliestDaysRemaining: expiryInfo ? expiryInfo.daysRemaining : null,
    stockStatus,
  };
}

/**
 * Computes real dashboard stock breakdown dynamically from active products and batches.
 */
export function computeDashboardInventoryMetrics(
  products: Product[],
  batches: Batch[],
  warningPeriodDays: number = DEFAULT_WARNING_DAYS,
  todayStr: string = getShopLocalDateString(new Date(), SHOP_TIMEZONE)
): DashboardInventoryMetrics {
  const activeProductIds = new Set(
    products.filter((product) => product.isActive).map((product) => product.id)
  );

  let freshStock = 0;
  let expiringSoonStock = 0;
  let expiredStock = 0;

  for (const batch of batches) {
    if (!batch.isActive || !activeProductIds.has(batch.productId) || batch.quantityRemaining <= 0) {
      continue;
    }

    const { status } = classifyBatchExpiry(batch.expiryDate, warningPeriodDays, todayStr);
    if (status === 'fresh') {
      freshStock += batch.quantityRemaining;
    } else if (status === 'expiring_soon' || status === 'expiring_today') {
      expiringSoonStock += batch.quantityRemaining;
    } else {
      expiredStock += batch.quantityRemaining;
    }
  }

  freshStock = roundQuantity(freshStock);
  expiringSoonStock = roundQuantity(expiringSoonStock);
  expiredStock = roundQuantity(expiredStock);

  return {
    uniqueProductCount: activeProductIds.size,
    totalStock: roundQuantity(freshStock + expiringSoonStock + expiredStock),
    freshStock,
    expiringSoonStock,
    expiredStock,
  };
}

/**
 * Builds urgency-sorted Expiry Monitor batch rows directly from active batch records
 * with quantityRemaining > 0 using Asia/Kolkata calendar-date classification.
 */
export function buildExpiryMonitorRows(
  products: Product[],
  batches: Batch[],
  withinDays: number = DEFAULT_WARNING_DAYS,
  todayStr: string = getShopLocalDateString(new Date(), SHOP_TIMEZONE)
): ExpiryMonitorRow[] {
  const productById = new Map<string, Product>();
  for (const product of products) {
    if (product.isActive) {
      productById.set(product.id, product);
    }
  }

  const rows: ExpiryMonitorRow[] = [];

  for (const batch of batches) {
    if (!batch.isActive || batch.quantityRemaining <= 0) {
      continue;
    }

    const product = productById.get(batch.productId);
    if (!product) {
      continue;
    }

    const { status, daysRemaining } = classifyBatchExpiry(
      batch.expiryDate,
      withinDays,
      todayStr
    );

    rows.push({
      batch,
      product,
      expiryStatus: status,
      daysRemaining,
      urgencyRank: EXPIRY_URGENCY_RANK[status],
    });
  }

  return rows.sort((a, b) => {
    if (a.urgencyRank !== b.urgencyRank) {
      return a.urgencyRank - b.urgencyRank;
    }
    const dateCmp = a.batch.expiryDate.localeCompare(b.batch.expiryDate);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    const nameCmp = a.product.name.localeCompare(b.product.name);
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.batch.id.localeCompare(b.batch.id);
  });
}

export function filterExpiryMonitorRows(
  rows: ExpiryMonitorRow[],
  filterTab: ExpiryMonitorFilterTab
): ExpiryMonitorRow[] {
  if (filterTab === 'all') {
    return rows;
  }
  return rows.filter((row) => row.expiryStatus === filterTab);
}

export interface FEFOAllocationItem {
  batch: Batch;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
}

export interface FEFOAllocationPlan {
  allocations: FEFOAllocationItem[];
  totalAllocated: number;
  fulfilled: boolean;
  shortfall: number;
}

/**
 * Returns active batches with remaining stock sorted by FEFO (earliest expiry first).
 */
export function sortBatchesFEFO(batches: Batch[]): Batch[] {
  return batches
    .filter((b) => b.isActive && b.quantityRemaining > 0)
    .sort((a, b) => {
      const expCmp = a.expiryDate.localeCompare(b.expiryDate);
      if (expCmp !== 0) return expCmp;
      const purCmp = a.purchaseDate.localeCompare(b.purchaseDate);
      if (purCmp !== 0) return purCmp;
      return a.id.localeCompare(b.id);
    });
}

/**
 * Returns non-expired active batches with remaining stock sorted by earliest expiry (FEFO).
 */
export function getNonExpiredAvailableBatches(
  batches: Batch[],
  todayStr: string = getShopLocalDateString(new Date(), SHOP_TIMEZONE)
): Batch[] {
  return sortBatchesFEFO(batches).filter((batch) => batch.expiryDate >= todayStr);
}

/**
 * Returns the single recommended FEFO batch (earliest non-expired batch with available stock).
 */
export function getRecommendedFEFOBatch(
  batches: Batch[],
  todayStr: string = getShopLocalDateString(new Date(), SHOP_TIMEZONE)
): Batch | null {
  return getNonExpiredAvailableBatches(batches, todayStr)[0] ?? null;
}

/**
 * Computes an explicit FEFO multi-batch allocation preview across non-expired batches.
 * Never mutates input batches.
 */
export function computeFEFOAllocation(
  batches: Batch[],
  requestedQuantity: number,
  todayStr: string = getShopLocalDateString(new Date(), SHOP_TIMEZONE)
): FEFOAllocationPlan {
  const cleanRequested = roundQuantity(Math.max(0, requestedQuantity));
  if (!Number.isFinite(cleanRequested) || cleanRequested <= 0) {
    return {
      allocations: [],
      totalAllocated: 0,
      fulfilled: false,
      shortfall: 0,
    };
  }

  const eligibleBatches = getNonExpiredAvailableBatches(batches, todayStr);
  const allocations: FEFOAllocationItem[] = [];
  let remainingToAllocate = cleanRequested;
  let totalAllocated = 0;

  for (const batch of eligibleBatches) {
    if (remainingToAllocate <= 0) break;
    const take = roundQuantity(Math.min(batch.quantityRemaining, remainingToAllocate));
    if (take <= 0) continue;
    const after = roundQuantity(Math.max(0, batch.quantityRemaining - take));
    allocations.push({
      batch,
      quantity: take,
      quantityBefore: batch.quantityRemaining,
      quantityAfter: after,
    });
    totalAllocated = roundQuantity(totalAllocated + take);
    remainingToAllocate = roundQuantity(Math.max(0, remainingToAllocate - take));
  }

  return {
    allocations,
    totalAllocated,
    fulfilled: remainingToAllocate === 0 && totalAllocated > 0,
    shortfall: remainingToAllocate,
  };
}
