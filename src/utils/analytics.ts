import {
  AnalyticsSummaryMetrics,
  Batch,
  CategoryLossItem,
  MovementTypeSummary,
  Product,
  ProductInsight,
  ProductLossItem,
  StockMovement,
  TimeFilter,
  TimelineBucket,
  WastageReasonItem,
} from '@/src/types';
import {
  classifyBatchExpiry,
  diffCalendarDays,
  getShopLocalDateString,
  SHOP_TIMEZONE,
} from './date';
import { roundQuantity } from './inventory';

/**
 * Calculates start and end calendar dates (YYYY-MM-DD) for a time filter in shop timezone.
 */
export function getTimeFilterDateRange(
  filter: TimeFilter,
  todayStr: string = getShopLocalDateString(new Date(), SHOP_TIMEZONE)
): { startDate: string | null; endDate: string } {
  const [yearStr, monthStr] = todayStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);

  switch (filter) {
    case '7d':
      return {
        startDate: offsetDays(todayStr, -6),
        endDate: todayStr,
      };
    case '30d':
      return {
        startDate: offsetDays(todayStr, -29),
        endDate: todayStr,
      };
    case '90d':
      return {
        startDate: offsetDays(todayStr, -89),
        endDate: todayStr,
      };
    case 'this_month': {
      const startOfMonth = `${year}-${String(month).padStart(2, '0')}-01`;
      return {
        startDate: startOfMonth,
        endDate: todayStr,
      };
    }
    case 'this_year': {
      const startOfYear = `${year}-01-01`;
      return {
        startDate: startOfYear,
        endDate: todayStr,
      };
    }
    case 'all':
    default:
      return {
        startDate: null,
        endDate: todayStr,
      };
  }
}

/**
 * Safely offsets a YYYY-MM-DD calendar date string by N days in UTC milliseconds.
 */
export function offsetDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  const resYear = utc.getUTCFullYear();
  const resMonth = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const resDay = String(utc.getUTCDate()).padStart(2, '0');
  return `${resYear}-${resMonth}-${resDay}`;
}

/**
 * Checks if a YYYY-MM-DD date is within range [startDate, endDate].
 */
export function isDateInRange(
  dateStr: string,
  startDate: string | null,
  endDate: string
): boolean {
  if (startDate && dateStr < startDate) {
    return false;
  }
  if (dateStr > endDate) {
    return false;
  }
  return true;
}

export interface AnalyticsCalculationResult {
  summary: AnalyticsSummaryMetrics;
  wastageReasons: WastageReasonItem[];
  topProductLosses: ProductLossItem[];
  categoryLosses: CategoryLossItem[];
  timelineBuckets: TimelineBucket[];
  movementBreakdown: MovementTypeSummary[];
  insights: ProductInsight[];
  dateRange: { startDate: string | null; endDate: string };
  filter: TimeFilter;
}

/**
 * Core analytics calculation engine using real Firestore product, batch, and movement records.
 */
export function computeAnalytics(
  products: Product[],
  batches: Batch[],
  movements: StockMovement[],
  filter: TimeFilter = '30d',
  warningPeriodDays = 5,
  language: 'en' | 'kn' = 'en',
  todayStr: string = getShopLocalDateString(new Date(), SHOP_TIMEZONE)
): AnalyticsCalculationResult {
  const dateRange = getTimeFilterDateRange(filter, todayStr);
  const productMap = new Map<string, Product>(products.map((p) => [p.id, p]));
  const batchMap = new Map<string, Batch>(batches.map((b) => [b.id, b]));

  // Active products & batches
  const activeProducts = products.filter((p) => p.isActive);
  const activeBatches = batches.filter((b) => b.isActive && b.quantityRemaining > 0);

  // 1. Current Inventory Status Breakdown (live shop inventory state)
  let totalInventoryQuantity = 0;
  let expiredStockUnits = 0;
  let expiringSoonUnits = 0;
  let freshStockUnits = 0;
  let expiredInRangeLossInr = 0;
  let urgentAtRiskBatch: { product: Product; daysRemaining: number; qty: number } | null = null;

  for (const batch of activeBatches) {
    const qty = batch.quantityRemaining;
    totalInventoryQuantity += qty;

    const { status, daysRemaining } = classifyBatchExpiry(batch.expiryDate, warningPeriodDays, todayStr);
    const product = productMap.get(batch.productId);
    const unitCost = batch.purchasePrice ?? product?.defaultPurchasePrice ?? 0;

    if (status === 'expired') {
      expiredStockUnits += qty;
      if (isDateInRange(batch.expiryDate, dateRange.startDate, dateRange.endDate)) {
        expiredInRangeLossInr += qty * unitCost;
      }
    } else if (status === 'expiring_soon' || status === 'expiring_today') {
      expiringSoonUnits += qty;
      if (
        product &&
        (!urgentAtRiskBatch || daysRemaining < urgentAtRiskBatch.daysRemaining)
      ) {
        urgentAtRiskBatch = { product, daysRemaining, qty };
      }
    } else {
      freshStockUnits += qty;
    }
  }

  totalInventoryQuantity = roundQuantity(totalInventoryQuantity);
  expiredStockUnits = roundQuantity(expiredStockUnits);
  expiringSoonUnits = roundQuantity(expiringSoonUnits);
  freshStockUnits = roundQuantity(freshStockUnits);
  expiredInRangeLossInr = roundQuantity(expiredInRangeLossInr);

  // 2. Filter movements by date range
  const filteredMovements = movements.filter((m) =>
    isDateInRange(m.date, dateRange.startDate, dateRange.endDate)
  );

  // 3. Stock Receipts in range (from batches purchased in date range)
  let receivedUnitsInRange = 0;
  let receivedBatchesCount = 0;
  for (const batch of batches) {
    if (
      batch.quantityReceived > 0 &&
      batch.purchaseDate &&
      isDateInRange(batch.purchaseDate, dateRange.startDate, dateRange.endDate)
    ) {
      receivedUnitsInRange = roundQuantity(receivedUnitsInRange + batch.quantityReceived);
      receivedBatchesCount += 1;
    }
  }

  // 4. Movement Type Aggregation (each movement counted strictly once)
  const movementCounts: Record<string, { quantity: number; count: number }> = {
    sale: { quantity: 0, count: 0 },
    expired_removal: { quantity: 0, count: 0 },
    damaged: { quantity: 0, count: 0 },
    customer_return: { quantity: 0, count: 0 },
    supplier_return: { quantity: 0, count: 0 },
    adjustment: { quantity: 0, count: 0 },
  };

  for (const m of filteredMovements) {
    const entry = movementCounts[m.movementType] || { quantity: 0, count: 0 };
    entry.quantity = roundQuantity(entry.quantity + m.quantity);
    entry.count += 1;
    movementCounts[m.movementType] = entry;
  }

  // 5. Wastage & Loss Aggregation from movements
  // Movements constituting wastage/loss:
  // - expired_removal
  // - damaged
  // - customer_return with returnDisposition === 'damaged_unsellable'
  // - adjustment with adjustmentType === 'decrease'
  let recordedWastageUnits = 0;
  let recordedLossInr = 0;

  const reasonAccumulator: Record<
    'expired' | 'damaged' | 'adjustment_loss' | 'return_loss',
    { quantity: number; loss: number }
  > = {
    expired: { quantity: 0, loss: 0 },
    damaged: { quantity: 0, loss: 0 },
    adjustment_loss: { quantity: 0, loss: 0 },
    return_loss: { quantity: 0, loss: 0 },
  };

  const productLossMap = new Map<
    string,
    {
      productId: string;
      productName: string;
      category: string;
      unit: string;
      quantityWasted: number;
      expiredOnShelfUnits: number;
      estimatedLoss: number;
      expiryLossInr: number;
      eventCount: number;
      reasons: Record<string, number>;
    }
  >();

  const categoryLossMap = new Map<
    string,
    { category: string; quantityWasted: number; estimatedLoss: number }
  >();

  for (const m of filteredMovements) {
    let isWaste = false;
    let reasonKey: 'expired' | 'damaged' | 'adjustment_loss' | 'return_loss' = 'expired';

    if (m.movementType === 'expired_removal') {
      isWaste = true;
      reasonKey = 'expired';
    } else if (m.movementType === 'damaged') {
      isWaste = true;
      reasonKey = 'damaged';
    } else if (
      m.movementType === 'customer_return' &&
      m.returnDisposition === 'damaged_unsellable'
    ) {
      isWaste = true;
      reasonKey = 'return_loss';
    } else if (m.movementType === 'adjustment' && m.adjustmentType === 'decrease') {
      isWaste = true;
      reasonKey = 'adjustment_loss';
    }

    if (!isWaste) {
      continue;
    }

    const batch = m.batchId ? batchMap.get(m.batchId) : undefined;
    const product = productMap.get(m.productId);
    const unitCost = batch?.purchasePrice ?? product?.defaultPurchasePrice ?? 0;
    const loss = roundQuantity(m.quantity * unitCost);

    recordedWastageUnits += m.quantity;
    recordedLossInr += loss;

    reasonAccumulator[reasonKey].quantity += m.quantity;
    reasonAccumulator[reasonKey].loss += loss;

    // Product accumulation
    const prodKey = m.productId;
    const pEntry = productLossMap.get(prodKey) || {
      productId: m.productId,
      productName: m.productName || product?.name || 'Product',
      category: product?.category || 'General',
      unit: m.unit || product?.unit || 'pcs',
      quantityWasted: 0,
      expiredOnShelfUnits: 0,
      estimatedLoss: 0,
      expiryLossInr: 0,
      eventCount: 0,
      reasons: {},
    };
    pEntry.quantityWasted += m.quantity;
    pEntry.estimatedLoss += loss;
    if (reasonKey === 'expired') {
      pEntry.expiryLossInr += loss;
    }
    pEntry.eventCount += 1;
    pEntry.reasons[reasonKey] = (pEntry.reasons[reasonKey] || 0) + m.quantity;
    productLossMap.set(prodKey, pEntry);

    // Category accumulation
    const catKey = product?.category || 'General';
    const cEntry = categoryLossMap.get(catKey) || {
      category: catKey,
      quantityWasted: 0,
      estimatedLoss: 0,
    };
    cEntry.quantityWasted += m.quantity;
    cEntry.estimatedLoss += loss;
    categoryLossMap.set(catKey, cEntry);
  }

  // Also include unresolved expired stock whose expiryDate falls in the selected time filter
  for (const batch of activeBatches) {
    const { status } = classifyBatchExpiry(batch.expiryDate, warningPeriodDays, todayStr);
    if (
      status === 'expired' &&
      isDateInRange(batch.expiryDate, dateRange.startDate, dateRange.endDate)
    ) {
      const product = productMap.get(batch.productId);
      const unitCost = batch.purchasePrice ?? product?.defaultPurchasePrice ?? 0;
      const loss = roundQuantity(batch.quantityRemaining * unitCost);

      const prodKey = batch.productId;
      const pEntry = productLossMap.get(prodKey) || {
        productId: batch.productId,
        productName: product?.name || 'Product',
        category: product?.category || 'General',
        unit: product?.unit || 'pcs',
        quantityWasted: 0,
        expiredOnShelfUnits: 0,
        estimatedLoss: 0,
        expiryLossInr: 0,
        eventCount: 0,
        reasons: {},
      };
      pEntry.expiredOnShelfUnits += batch.quantityRemaining;
      pEntry.estimatedLoss += loss;
      pEntry.expiryLossInr += loss;
      pEntry.reasons.expired = (pEntry.reasons.expired || 0) + batch.quantityRemaining;
      productLossMap.set(prodKey, pEntry);

      const catKey = product?.category || 'General';
      const cEntry = categoryLossMap.get(catKey) || {
        category: catKey,
        quantityWasted: 0,
        estimatedLoss: 0,
      };
      cEntry.estimatedLoss += loss;
      categoryLossMap.set(catKey, cEntry);
    }
  }

  recordedWastageUnits = roundQuantity(recordedWastageUnits);
  recordedLossInr = roundQuantity(recordedLossInr);
  const totalLossInr = roundQuantity(recordedLossInr + expiredInRangeLossInr);

  // 6. Wastage Percentage
  const soldUnits = movementCounts.sale.quantity;
  const totalHandledUnits = roundQuantity(soldUnits + recordedWastageUnits + totalInventoryQuantity);
  const wastagePercentage =
    totalHandledUnits > 0
      ? Math.round((recordedWastageUnits / totalHandledUnits) * 1000) / 10
      : 0;

  // 7. Wastage Reason Breakdown (strictly from recorded stock movements)
  const totalWasteForReasons = recordedWastageUnits > 0 ? recordedWastageUnits : 1;
  const wastageReasons: WastageReasonItem[] = [
    {
      reasonKey: 'expired',
      label: language === 'kn' ? 'ಅವಧಿ ಮೀರಿದ ದಾಸ್ತಾನು' : 'Expired Stock',
      quantity: roundQuantity(reasonAccumulator.expired.quantity),
      estimatedLoss: roundQuantity(reasonAccumulator.expired.loss),
      percentageOfWastage:
        Math.round((reasonAccumulator.expired.quantity / totalWasteForReasons) * 1000) / 10,
    },
    {
      reasonKey: 'damaged',
      label: language === 'kn' ? 'ಹಾನಿಗೊಳಗಾದ ದಾಸ್ತಾನು' : 'Damaged Stock',
      quantity: roundQuantity(reasonAccumulator.damaged.quantity),
      estimatedLoss: roundQuantity(reasonAccumulator.damaged.loss),
      percentageOfWastage:
        Math.round((reasonAccumulator.damaged.quantity / totalWasteForReasons) * 1000) / 10,
    },
    {
      reasonKey: 'adjustment_loss',
      label: language === 'kn' ? 'ದಾಸ್ತಾನು ಹೊಂದಾಣಿಕೆ ಕೊರತೆ' : 'Inventory Adjustments',
      quantity: roundQuantity(reasonAccumulator.adjustment_loss.quantity),
      estimatedLoss: roundQuantity(reasonAccumulator.adjustment_loss.loss),
      percentageOfWastage:
        Math.round((reasonAccumulator.adjustment_loss.quantity / totalWasteForReasons) * 1000) / 10,
    },
    {
      reasonKey: 'return_loss',
      label: language === 'kn' ? 'ಹಾನಿಗೊಳಗಾದ ವಾಪಸಾತಿ' : 'Damaged Customer Returns',
      quantity: roundQuantity(reasonAccumulator.return_loss.quantity),
      estimatedLoss: roundQuantity(reasonAccumulator.return_loss.loss),
      percentageOfWastage:
        Math.round((reasonAccumulator.return_loss.quantity / totalWasteForReasons) * 1000) / 10,
    },
  ];

  // 8. Top Product Losses
  const topProductLosses: ProductLossItem[] = Array.from(productLossMap.values())
    .map((item) => {
      let primaryReason = 'expired';
      let maxQty = -1;
      for (const [r, q] of Object.entries(item.reasons)) {
        if (q > maxQty) {
          maxQty = q;
          primaryReason = r;
        }
      }
      return {
        productId: item.productId,
        productName: item.productName,
        category: item.category,
        unit: item.unit,
        quantityWasted: roundQuantity(item.quantityWasted),
        expiredOnShelfUnits: roundQuantity(item.expiredOnShelfUnits),
        estimatedLoss: roundQuantity(item.estimatedLoss),
        eventCount: item.eventCount,
        primaryReason,
      };
    })
    .sort((a, b) => b.estimatedLoss - a.estimatedLoss || b.quantityWasted - a.quantityWasted);

  const repeatedWastageProduct =
    Array.from(productLossMap.values())
      .filter((p) => p.eventCount >= 2)
      .sort((a, b) => b.eventCount - a.eventCount || b.quantityWasted - a.quantityWasted)[0] ?? null;

  const topExpiryLossProduct =
    Array.from(productLossMap.values())
      .filter((p) => p.expiryLossInr > 0)
      .sort((a, b) => b.expiryLossInr - a.expiryLossInr)[0] ?? null;

  // 9. Category Losses
  const totalCatLoss = totalLossInr > 0 ? totalLossInr : 1;
  const categoryLosses: CategoryLossItem[] = Array.from(categoryLossMap.values())
    .map((c) => ({
      category: c.category,
      quantityWasted: roundQuantity(c.quantityWasted),
      estimatedLoss: roundQuantity(c.estimatedLoss),
      percentageOfLoss: Math.round((c.estimatedLoss / totalCatLoss) * 1000) / 10,
    }))
    .sort((a, b) => b.estimatedLoss - a.estimatedLoss);

  // 10. Timeline Buckets
  const timelineBuckets = buildTimelineBuckets(
    filteredMovements,
    dateRange.startDate,
    dateRange.endDate,
    filter,
    productMap,
    batchMap,
    language
  );

  // 11. Movement Breakdown (Received, Sold, Expired Removed, Damaged, Returns, Adjustments)
  const rawMovementBreakdown: MovementTypeSummary[] = [
    {
      movementType: 'initial_received',
      label: language === 'kn' ? 'ದಾಸ್ತಾನು ಸ್ವೀಕೃತಿ (ಬ್ಯಾಚ್‌ಗಳು)' : 'Received (Batches)',
      quantity: receivedUnitsInRange,
      count: receivedBatchesCount,
    },
    {
      movementType: 'sale',
      label: language === 'kn' ? 'ಮಾರಾಟ' : 'Sold',
      quantity: movementCounts.sale.quantity,
      count: movementCounts.sale.count,
    },
    {
      movementType: 'expired_removal',
      label: language === 'kn' ? 'ಅವಧಿ ಮೀರಿದ ನಿವಾರಣೆ' : 'Expired Removed',
      quantity: movementCounts.expired_removal.quantity,
      count: movementCounts.expired_removal.count,
    },
    {
      movementType: 'damaged',
      label: language === 'kn' ? 'ಹಾನಿ' : 'Damaged',
      quantity: movementCounts.damaged.quantity,
      count: movementCounts.damaged.count,
    },
    {
      movementType: 'customer_return',
      label: language === 'kn' ? 'ಗ್ರಾಹಕರ ವಾಪಸಾತಿ' : 'Customer Returns',
      quantity: movementCounts.customer_return.quantity,
      count: movementCounts.customer_return.count,
    },
    {
      movementType: 'supplier_return',
      label: language === 'kn' ? 'ಪೂರೈಕೆದಾರರಿಗೆ ವಾಪಸಾತಿ' : 'Supplier Returns',
      quantity: movementCounts.supplier_return.quantity,
      count: movementCounts.supplier_return.count,
    },
    {
      movementType: 'adjustment',
      label: language === 'kn' ? 'ಹೊಂದಾಣಿಕೆಗಳು' : 'Adjustments',
      quantity: movementCounts.adjustment.quantity,
      count: movementCounts.adjustment.count,
    },
  ];

  const movementBreakdown: MovementTypeSummary[] = rawMovementBreakdown.filter(
    (entry) =>
      entry.movementType === 'initial_received' ||
      entry.movementType === 'sale' ||
      entry.movementType === 'expired_removal' ||
      entry.movementType === 'damaged' ||
      entry.count > 0
  );

  // 12. Plain-Language Insights Generator
  const insights = generatePlainLanguageInsights({
    totalLossInr,
    recordedWastageUnits,
    expiredStockUnits,
    expiringSoonUnits,
    topProductLosses,
    repeatedWastageProduct,
    topExpiryLossProduct,
    urgentAtRiskBatch,
    categoryLosses,
    warningPeriodDays,
    filter,
    language,
  });

  return {
    summary: {
      totalProducts: activeProducts.length,
      totalInventoryQuantity,
      activeBatchCount: activeBatches.length,
      expiredStockUnits,
      expiringSoonUnits,
      totalRecordedWastageUnits: recordedWastageUnits,
      totalEstimatedLossInr: totalLossInr,
      wastagePercentage,
    },
    wastageReasons,
    topProductLosses,
    categoryLosses,
    timelineBuckets,
    movementBreakdown,
    insights,
    dateRange,
    filter,
  };
}

/**
 * Builds time-series buckets for the trend chart.
 */
function buildTimelineBuckets(
  movements: StockMovement[],
  startDate: string | null,
  endDate: string,
  filter: TimeFilter,
  productMap: Map<string, Product>,
  batchMap: Map<string, Batch>,
  language: 'en' | 'kn'
): TimelineBucket[] {
  const isKn = language === 'kn';
  const bucketMap = new Map<
    string,
    { label: string; wastedUnits: number; estimatedLoss: number; count: number }
  >();

  const wastageMovements = movements.filter(
    (m) =>
      m.movementType === 'expired_removal' ||
      m.movementType === 'damaged' ||
      (m.movementType === 'customer_return' && m.returnDisposition === 'damaged_unsellable') ||
      (m.movementType === 'adjustment' && m.adjustmentType === 'decrease')
  );

  const useDailyBuckets = filter === '7d' || filter === '30d' || filter === 'this_month';

  if (useDailyBuckets) {
    const start =
      startDate ||
      offsetDays(endDate, filter === '7d' ? -6 : -29);
    const dayCount = Math.max(0, diffCalendarDays(start, endDate));
    for (let i = 0; i <= dayCount; i += 1) {
      const dayKey = offsetDays(start, i);
      const [, m, d] = dayKey.split('-').map(Number);
      const label = `${d} ${getMonthAbbr(m, isKn)}`;
      bucketMap.set(dayKey, { label, wastedUnits: 0, estimatedLoss: 0, count: 0 });
    }
  } else {
    const nowYear = Number(endDate.slice(0, 4));
    const nowMonth = Number(endDate.slice(5, 7));

    let numMonths = 6;
    if (filter === '90d') {
      numMonths = 3;
    } else if (filter === 'this_year') {
      numMonths = nowMonth;
    } else if (filter === 'all' && wastageMovements.length > 0) {
      const earliestDate = wastageMovements.reduce(
        (min, m) => (m.date < min ? m.date : min),
        endDate
      );
      const eYear = Number(earliestDate.slice(0, 4));
      const eMonth = Number(earliestDate.slice(5, 7));
      const span = (nowYear - eYear) * 12 + (nowMonth - eMonth) + 1;
      numMonths = Math.min(24, Math.max(6, span));
    }

    for (let i = numMonths - 1; i >= 0; i -= 1) {
      let y = nowYear;
      let m = nowMonth - i;
      while (m <= 0) {
        y -= 1;
        m += 12;
      }
      const monthKey = `${y}-${String(m).padStart(2, '0')}`;
      const label = `${getMonthAbbr(m, isKn)} ${y}`;
      bucketMap.set(monthKey, { label, wastedUnits: 0, estimatedLoss: 0, count: 0 });
    }
  }

  for (const m of wastageMovements) {
    const key = useDailyBuckets ? m.date : m.date.slice(0, 7);
    const bucket = bucketMap.get(key);
    if (bucket) {
      const batch = m.batchId ? batchMap.get(m.batchId) : undefined;
      const product = productMap.get(m.productId);
      const cost = batch?.purchasePrice ?? product?.defaultPurchasePrice ?? 0;
      bucket.wastedUnits = roundQuantity(bucket.wastedUnits + m.quantity);
      bucket.estimatedLoss = roundQuantity(bucket.estimatedLoss + m.quantity * cost);
      bucket.count += 1;
    }
  }

  return Array.from(bucketMap.entries()).map(([periodKey, val]) => ({
    periodKey,
    label: val.label,
    wastedUnits: val.wastedUnits,
    estimatedLoss: val.estimatedLoss,
    movementCount: val.count,
  }));
}

function getMonthAbbr(monthIndex: number, isKn: boolean): string {
  const enMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const knMonths = ['ಜನ', 'ಫೆಬ್ರ', 'ಮಾರ್ಚ್', 'ಏಪ್ರಿ', 'ಮೇ', 'ಜೂನ್', 'ಜುಲೈ', 'ಆಗ', 'ಸೆಪ್ಟೆಂ', 'ಅಕ್ಟೋ', 'ನವೆಂ', 'ಡಿಸೆಂ'];
  const idx = Math.max(0, Math.min(11, monthIndex - 1));
  return isKn ? knMonths[idx] : enMonths[idx];
}

/**
 * Generates grounded plain-language insights supported by actual data.
 */
function generatePlainLanguageInsights(params: {
  totalLossInr: number;
  recordedWastageUnits: number;
  expiredStockUnits: number;
  expiringSoonUnits: number;
  topProductLosses: ProductLossItem[];
  repeatedWastageProduct: { productId: string; productName: string; unit: string; quantityWasted: number; eventCount: number } | null;
  topExpiryLossProduct: { productId: string; productName: string; expiryLossInr: number } | null;
  urgentAtRiskBatch: { product: Product; daysRemaining: number; qty: number } | null;
  categoryLosses: CategoryLossItem[];
  warningPeriodDays: number;
  filter: TimeFilter;
  language: 'en' | 'kn';
}): ProductInsight[] {
  const {
    totalLossInr,
    expiredStockUnits,
    expiringSoonUnits,
    topProductLosses,
    repeatedWastageProduct,
    topExpiryLossProduct,
    urgentAtRiskBatch,
    categoryLosses,
    warningPeriodDays,
    filter,
    language,
  } = params;
  const isKn = language === 'kn';
  const insights: ProductInsight[] = [];

  const filterNames: Record<TimeFilter, { en: string; kn: string }> = {
    '7d': { en: 'in the last 7 days', kn: 'ಕಳೆದ 7 ದಿನಗಳಲ್ಲಿ' },
    '30d': { en: 'in the last 30 days', kn: 'ಕಳೆದ 30 ದಿನಗಳಲ್ಲಿ' },
    '90d': { en: 'in the last 90 days', kn: 'ಕಳೆದ 90 ದಿನಗಳಲ್ಲಿ' },
    this_month: { en: 'this month', kn: 'ಈ ತಿಂಗಳು' },
    this_year: { en: 'this year', kn: 'ಈ ವರ್ಷ' },
    all: { en: 'overall', kn: 'ಒಟ್ಟಾರೆಯಾಗಿ' },
  };

  const periodText = isKn ? filterNames[filter].kn : filterNames[filter].en;

  // 1. Total Financial Loss Insight
  if (totalLossInr > 0) {
    insights.push({
      id: 'insight_total_loss',
      type: 'high_loss',
      title: isKn ? 'ದಾಸ್ತಾನು ನಷ್ಟದ ಸಾರಾಂಶ' : 'Recorded Wastage & Expiry Loss',
      message: isKn
        ? `${periodText} ಒಟ್ಟು ₹${totalLossInr.toLocaleString('kn-IN')} ಮೌಲ್ಯದ ದಾಸ್ತಾನು ನಷ್ಟವಾಗಿದೆ.`
        : `₹${totalLossInr.toLocaleString('en-IN')} worth of stock was lost to wastage or expiry ${periodText}.`,
      severity: totalLossInr > 500 ? 'high' : 'medium',
    });
  }

  // 2. Highest Recorded Loss Product Insight
  const topProduct = topProductLosses[0];
  if (topProduct && topProduct.estimatedLoss > 0) {
    const affectedQty = roundQuantity(topProduct.quantityWasted + (topProduct.expiredOnShelfUnits ?? 0));
    insights.push({
      id: `insight_top_product_${topProduct.productId}`,
      type: 'high_waste',
      title: isKn ? 'ಅತಿ ಹೆಚ್ಚು ನಷ್ಟವಾದ ಉತ್ಪನ್ನ' : 'Highest Recorded Loss Product',
      message: isKn
        ? `"${topProduct.productName}" ಉತ್ಪನ್ನವು ಅತಿ ಹೆಚ್ಚು ನಷ್ಟವನ್ನು ದಾಖಲಿಸಿದೆ (₹${topProduct.estimatedLoss.toLocaleString('kn-IN')}, ${affectedQty} ${topProduct.unit}).`
        : `"${topProduct.productName}" contributed the highest loss (₹${topProduct.estimatedLoss.toLocaleString('en-IN')}, ${affectedQty} ${topProduct.unit}).`,
      productId: topProduct.productId,
      severity: 'high',
    });
  }

  // 3. Repeated Wastage Product Insight
  if (repeatedWastageProduct) {
    insights.push({
      id: `insight_repeated_waste_${repeatedWastageProduct.productId}`,
      type: 'high_waste',
      title: isKn ? 'ಪದೇ ಪದೇ ವ್ಯರ್ಥವಾಗುತ್ತಿರುವ ಉತ್ಪನ್ನ' : 'Repeated Wastage Detected',
      message: isKn
        ? `"${repeatedWastageProduct.productName}" ${repeatedWastageProduct.eventCount} ಬಾರಿ ವ್ಯರ್ಥವಾಗಿದೆ (ಒಟ್ಟು ${roundQuantity(repeatedWastageProduct.quantityWasted)} ${repeatedWastageProduct.unit}).`
        : `"${repeatedWastageProduct.productName}" recorded ${repeatedWastageProduct.eventCount} separate wastage events (${roundQuantity(repeatedWastageProduct.quantityWasted)} ${repeatedWastageProduct.unit} total).`,
      productId: repeatedWastageProduct.productId,
      severity: 'high',
    });
  }

  // 4. High Expiry-Related Loss Product (if distinct from top product or notable)
  if (
    topExpiryLossProduct &&
    (!topProduct || topExpiryLossProduct.productId !== topProduct.productId)
  ) {
    insights.push({
      id: `insight_expiry_loss_${topExpiryLossProduct.productId}`,
      type: 'expiry_risk',
      title: isKn ? 'ಅವಧಿ ಮುಕ್ತಾಯ ನಷ್ಟ ಹೆಚ್ಚಿರುವ ಉತ್ಪನ್ನ' : 'High Expiry-Related Loss',
      message: isKn
        ? `"${topExpiryLossProduct.productName}" ಅವಧಿ ಮುಕ್ತಾಯದಿಂದ ₹${roundQuantity(topExpiryLossProduct.expiryLossInr).toLocaleString('kn-IN')} ನಷ್ಟವಾಗಿದೆ.`
        : `"${topExpiryLossProduct.productName}" incurred ₹${roundQuantity(topExpiryLossProduct.expiryLossInr).toLocaleString('en-IN')} in expiry-related losses.`,
      productId: topExpiryLossProduct.productId,
      severity: 'medium',
    });
  }

  // 5. Current Expired Stock in Inventory (navigates to Expiry Monitor)
  if (expiredStockUnits > 0) {
    insights.push({
      id: 'insight_active_expired',
      type: 'expiry_risk',
      title: isKn ? 'ಅವಧಿ ಮೀರಿದ ದಾಸ್ತಾನು ನಿವಾರಣೆ ಅಗತ್ಯ' : 'Expired Stock Requires Removal',
      message: isKn
        ? `ದಾಸ್ತಾನಿನಲ್ಲಿ ${expiredStockUnits} ಯೂನಿಟ್‌ಗಳಷ್ಟು ಅವಧಿ ಮೀರಿದ ವಸ್ತುಗಳಿವೆ. ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ ನಿವಾರಿಸಿ.`
        : `${expiredStockUnits} units of already-expired stock remain in inventory. Review and remove to prevent accidental sale.`,
      targetRoute: '/expiry-monitor?filter=expired',
      severity: 'high',
    });
  }

  // 6. Products Currently At Risk of Expiring (clickable to most urgent product)
  if (expiringSoonUnits > 0 && urgentAtRiskBatch) {
    const p = urgentAtRiskBatch.product;
    const daysMsg =
      urgentAtRiskBatch.daysRemaining === 0
        ? isKn ? 'ಇಂದು ಅವಧಿ ಮುಗಿಯುತ್ತದೆ' : 'expires today'
        : isKn
        ? `${urgentAtRiskBatch.daysRemaining} ದಿನಗಳಲ್ಲಿ ಅವಧಿ ಮುಗಿಯುತ್ತದೆ`
        : `expires in ${urgentAtRiskBatch.daysRemaining} day(s)`;

    insights.push({
      id: `insight_expiring_soon_${p.id}`,
      type: 'expiry_risk',
      title: isKn ? 'ಅವಧಿ ಸಮೀಪಿಸುತ್ತಿರುವ ಉತ್ಪನ್ನ' : 'Product At Risk of Expiring',
      message: isKn
        ? `"${p.name}" (${urgentAtRiskBatch.qty} ${p.unit}) ${daysMsg}. ಒಟ್ಟು ${expiringSoonUnits} ಯೂನಿಟ್‌ಗಳು ಮುಂದಿನ ${warningPeriodDays} ದಿನಗಳಲ್ಲಿ ಮುಕ್ತಾಯಗೊಳ್ಳಲಿವೆ.`
        : `"${p.name}" (${urgentAtRiskBatch.qty} ${p.unit}) ${daysMsg}. ${expiringSoonUnits} total units expire within ${warningPeriodDays} days.`,
      productId: p.id,
      severity: 'medium',
    });
  }

  // 7. Category Loss Pattern
  const topCategory = categoryLosses[0];
  if (topCategory && topCategory.estimatedLoss > 0 && categoryLosses.length > 1) {
    insights.push({
      id: `insight_top_cat_${topCategory.category}`,
      type: 'category_loss',
      title: isKn ? 'ಹೆಚ್ಚಿನ ವ್ಯರ್ಥದ ವಿಭಾಗ' : 'Top Wastage Category',
      message: isKn
        ? `"${topCategory.category}" ವಿಭಾಗದಲ್ಲಿ ಹೆಚ್ಚಿನ ನಷ್ಟವಾಗಿದೆ (₹${topCategory.estimatedLoss.toLocaleString('kn-IN')}, ಒಟ್ಟು ನಷ್ಟದ ${topCategory.percentageOfLoss}%).`
        : `"${topCategory.category}" is the leading category for stock losses (₹${topCategory.estimatedLoss.toLocaleString('en-IN')}, ${topCategory.percentageOfLoss}% of total losses).`,
      severity: 'info',
    });
  }

  // 8. Positive state when no wastage or expiry risk exists
  if (insights.length === 0) {
    insights.push({
      id: 'insight_clean_slate',
      type: 'positive',
      title: isKn ? 'ಉತ್ತಮ ದಾಸ್ತಾನು ನಿರ್ವಹಣೆ' : 'Zero Wastage Recorded',
      message: isKn
        ? `${periodText} ಯಾವುದೇ ದಾಸ್ತಾನು ವ್ಯರ್ಥ ದಾಖಲಾಗಿಲ್ಲ. ಅತ್ಯುತ್ತಮ ನಿರ್ವಹಣೆ!`
        : `No stock wastage or expiry losses were recorded ${periodText}. Great inventory control!`,
      severity: 'positive',
    });
  }

  return insights;
}
