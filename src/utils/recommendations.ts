import {
  Batch,
  Product,
  RecommendationCategory,
  RecommendationConfidence,
  RecommendationEngineResult,
  SmartPurchaseRecommendation,
  StockMovement,
} from '@/src/types';
import {
  classifyBatchExpiry,
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_WARNING_DAYS,
  formatShopDisplayDate,
  getShopLocalDateString,
  SHOP_TIMEZONE,
} from './date';
import { roundQuantity } from './inventory';

/**
 * Identifies presentation/seed demo products and batches so they do not
 * distort real purchasing recommendations or fabricate historical patterns.
 */
export function isDemoProduct(product: Product): boolean {
  const lower = product.name.trim().toLowerCase();
  return lower === 'amul taaza milk (demo)' || lower.endsWith('(demo)');
}

export function isDemoBatch(batch: Batch): boolean {
  const bn = (batch.batchNumber ?? '').trim().toUpperCase();
  if (bn === 'DEMO-EXPIRED-001' || bn.startsWith('DEMO-')) {
    return true;
  }
  if (batch.notes && batch.notes.toLowerCase().includes('college project presentation demo')) {
    return true;
  }
  return false;
}

interface BatchOutcome {
  batch: Batch;
  isCompleted: boolean;
  expiryWasted: number;
  damagedWasted: number;
  otherWasted: number;
  totalWasted: number;
  soldQty: number;
  usefulConsumed: number;
  lossInr: number;
  expiryStatus: ReturnType<typeof classifyBatchExpiry>['status'];
  daysRemaining: number;
}

function getConfidenceLevel(completedBatchesCount: number): RecommendationConfidence {
  if (completedBatchesCount < 2) return 'insufficient';
  if (completedBatchesCount === 2) return 'limited';
  if (completedBatchesCount < 5) return 'moderate';
  return 'high';
}

const CATEGORY_SORT_PRIORITY: Record<RecommendationCategory, number> = {
  purchase_cautiously: 0,
  restock_suggested: 1,
  at_risk: 2,
  insufficient_data: 3,
  overstocked: 4,
};

/**
 * Rule-based, transparent Smart Purchasing Recommendation engine.
 * Computes actionable per-product recommendations strictly from Firestore
 * products, batches, and stock movements—excluding demo records and never
 * fabricating demand or sales history.
 */
export function computePurchaseRecommendations(
  products: Product[],
  batches: Batch[],
  movements: StockMovement[],
  options?: {
    warningPeriodDays?: number;
    defaultLowStockThreshold?: number;
    language?: 'en' | 'kn';
    todayStr?: string;
  }
): RecommendationEngineResult {
  const warningPeriodDays = options?.warningPeriodDays ?? DEFAULT_WARNING_DAYS;
  const defaultLowStockThreshold = options?.defaultLowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;
  const language = options?.language ?? 'en';
  const todayStr = options?.todayStr ?? getShopLocalDateString(new Date(), SHOP_TIMEZONE);
  const isKn = language === 'kn';

  // Index stock movements by batchId for deduplicated batch outcome evaluation
  const movementsByBatchId = new Map<string, StockMovement[]>();
  const productUnbatchedWasteMovements = new Map<string, { qty: number; count: number }>();

  for (const m of movements) {
    if (m.batchId) {
      const list = movementsByBatchId.get(m.batchId) || [];
      list.push(m);
      movementsByBatchId.set(m.batchId, list);
    } else if (
      m.movementType === 'expired_removal' ||
      m.movementType === 'damaged' ||
      (m.movementType === 'customer_return' && m.returnDisposition === 'damaged_unsellable') ||
      (m.movementType === 'adjustment' && m.adjustmentType === 'decrease')
    ) {
      const curr = productUnbatchedWasteMovements.get(m.productId) || { qty: 0, count: 0 };
      curr.qty = roundQuantity(curr.qty + m.quantity);
      curr.count += 1;
      productUnbatchedWasteMovements.set(m.productId, curr);
    }
  }

  let excludedDemoCount = 0;
  const recommendations: SmartPurchaseRecommendation[] = [];

  for (const product of products) {
    if (!product.isActive) {
      continue;
    }

    if (isDemoProduct(product)) {
      excludedDemoCount += 1;
      continue;
    }

    const productBatches = batches.filter(
      (b) => b.productId === product.id && b.isActive !== false && !isDemoBatch(b)
    );

    const threshold = product.minStockThreshold ?? defaultLowStockThreshold;

    let currentStock = 0;
    let expiredUnits = 0;
    let expiringSoonUnits = 0;
    let earliestExpiryDate: string | null = null;
    let earliestDaysRemaining: number | null = null;

    let completedBatchesCount = 0;
    let batchesWithWastageCount = 0;
    let batchesWithExpiryWastageCount = 0;
    let totalReceivedUnits = 0;
    let totalWastedUnits = 0;
    let totalExpiryWastedUnits = 0;
    let estimatedFinancialLossInr = 0;

    const outcomes: BatchOutcome[] = [];

    for (const batch of productBatches) {
      const { status, daysRemaining } = classifyBatchExpiry(
        batch.expiryDate,
        warningPeriodDays,
        todayStr
      );

      if (batch.quantityRemaining > 0) {
        currentStock += batch.quantityRemaining;
        if (status === 'expired') {
          expiredUnits += batch.quantityRemaining;
        } else if (status === 'expiring_soon' || status === 'expiring_today') {
          expiringSoonUnits += batch.quantityRemaining;
        }

        if (!earliestExpiryDate || batch.expiryDate < earliestExpiryDate) {
          earliestExpiryDate = batch.expiryDate;
          earliestDaysRemaining = daysRemaining;
        }
      }

      const batchMovs = movementsByBatchId.get(batch.id) || [];
      let movExpired = 0;
      let movDamaged = 0;
      let movOtherLoss = 0;
      let movSold = 0;

      for (const m of batchMovs) {
        if (m.movementType === 'expired_removal') {
          movExpired += m.quantity;
        } else if (m.movementType === 'damaged') {
          movDamaged += m.quantity;
        } else if (
          (m.movementType === 'customer_return' && m.returnDisposition === 'damaged_unsellable') ||
          (m.movementType === 'adjustment' && m.adjustmentType === 'decrease')
        ) {
          movOtherLoss += m.quantity;
        } else if (m.movementType === 'sale') {
          movSold += m.quantity;
        }
      }

      const expiryRemoved = Math.max(movExpired, batch.quantityExpired ?? 0);
      const unremovedExpired =
        status === 'expired' && batch.quantityRemaining > 0 ? batch.quantityRemaining : 0;
      const expiryWasted = roundQuantity(expiryRemoved + unremovedExpired);
      const damagedWasted = Math.max(movDamaged, batch.quantityDamagedOrRemoved ?? 0);
      const otherWasted = roundQuantity(movOtherLoss);
      const totalWasted = roundQuantity(expiryWasted + damagedWasted + otherWasted);
      const soldQty = roundQuantity(Math.max(movSold, batch.quantitySold ?? 0));

      const isCompleted = batch.quantityRemaining === 0 || status === 'expired';
      const costPerUnit = batch.purchasePrice ?? product.defaultPurchasePrice ?? 0;
      const lossInr = roundQuantity(totalWasted * costPerUnit);

      // Useful non-wasted throughput for completed batches
      const nonWastedOut = Math.max(
        0,
        batch.quantityReceived - totalWasted - (status === 'expired' ? 0 : batch.quantityRemaining)
      );
      const usefulConsumed = isCompleted
        ? roundQuantity(Math.min(batch.quantityReceived, Math.max(soldQty, nonWastedOut)))
        : 0;

      totalReceivedUnits += batch.quantityReceived;
      totalWastedUnits += totalWasted;
      totalExpiryWastedUnits += expiryWasted;
      estimatedFinancialLossInr += lossInr;

      if (isCompleted) {
        completedBatchesCount += 1;
      }
      if (totalWasted > 0) {
        batchesWithWastageCount += 1;
      }
      if (expiryWasted > 0) {
        batchesWithExpiryWastageCount += 1;
      }

      outcomes.push({
        batch,
        isCompleted,
        expiryWasted,
        damagedWasted,
        otherWasted,
        totalWasted,
        soldQty,
        usefulConsumed,
        lossInr,
        expiryStatus: status,
        daysRemaining,
      });
    }

    // Account for any unbatched product wastage movements without double-counting
    const unbatched = productUnbatchedWasteMovements.get(product.id);
    if (unbatched && unbatched.qty > 0) {
      totalWastedUnits += unbatched.qty;
      estimatedFinancialLossInr += roundQuantity(
        unbatched.qty * (product.defaultPurchasePrice ?? 0)
      );
    }

    currentStock = roundQuantity(currentStock);
    expiredUnits = roundQuantity(expiredUnits);
    expiringSoonUnits = roundQuantity(expiringSoonUnits);
    const sellableStock = roundQuantity(Math.max(0, currentStock - expiredUnits));
    totalReceivedUnits = roundQuantity(totalReceivedUnits);
    totalWastedUnits = roundQuantity(totalWastedUnits);
    totalExpiryWastedUnits = roundQuantity(totalExpiryWastedUnits);
    estimatedFinancialLossInr = roundQuantity(estimatedFinancialLossInr);

    const wastageRatePercent =
      totalReceivedUnits > 0
        ? Math.round((totalWastedUnits / totalReceivedUnits) * 1000) / 10
        : 0;

    const confidence = getConfidenceLevel(completedBatchesCount);

    // Average useful consumption across completed batches
    const completedOutcomes = outcomes.filter((o) => o.isCompleted);
    const totalUsefulConsumed = completedOutcomes.reduce((sum, o) => sum + o.usefulConsumed, 0);
    const avgUsefulPerBatch =
      completedBatchesCount > 0 ? totalUsefulConsumed / completedBatchesCount : 0;

    // Repeated wastage & high risk flags
    const hasRepeatedWastage =
      (batchesWithWastageCount >= 2 && wastageRatePercent >= 15) ||
      batchesWithExpiryWastageCount >= 2 ||
      (completedBatchesCount >= 2 && wastageRatePercent >= 25);

    const hasAtRiskInventory = expiredUnits > 0 || expiringSoonUnits > 0;
    const isSufficientOrOverstocked = sellableStock > threshold;

    // Conservative suggested purchase calculation (only when >= 2 completed batches)
    let suggestedPurchaseQty: number | null = null;
    if (completedBatchesCount >= 2 && avgUsefulPerBatch > 0 && !isSufficientOrOverstocked) {
      const wastePenalty = hasRepeatedWastage
        ? Math.max(0.5, 1 - wastageRatePercent / 100)
        : Math.max(0.75, 1 - wastageRatePercent / 200);
      const confidenceMultiplier = confidence === 'limited' ? 0.85 : 0.95;
      const targetCycleQty = avgUsefulPerBatch * wastePenalty * confidenceMultiplier;
      const needed = Math.max(0, targetCycleQty - sellableStock);
      if (needed >= 0.5) {
        suggestedPurchaseQty = Math.max(1, Math.round(needed));
      }
    }

    // Mutually exclusive recommendation categorization
    let recommendationCategory: RecommendationCategory;
    if (hasRepeatedWastage) {
      recommendationCategory = 'purchase_cautiously';
    } else if (hasAtRiskInventory) {
      recommendationCategory = 'at_risk';
    } else if (isSufficientOrOverstocked) {
      recommendationCategory = 'overstocked';
    } else if (completedBatchesCount < 2 || suggestedPurchaseQty === null || suggestedPurchaseQty <= 0) {
      recommendationCategory = 'insufficient_data';
      // Ensure we never invent a quantity when categorized as insufficient_data
      if (completedBatchesCount < 2) {
        suggestedPurchaseQty = null;
      }
    } else {
      recommendationCategory = 'restock_suggested';
    }

    // Generate plain-language localized messaging answering:
    // 1. What to do? 2. Why? 3. Supporting data 4. Confidence
    const { actionTitle, explanation, quantityNote } = buildRecommendationCopy({
      product,
      category: recommendationCategory,
      confidence,
      currentStock,
      sellableStock,
      expiredUnits,
      expiringSoonUnits,
      earliestExpiryDate,
      totalBatchesCount: productBatches.length,
      completedBatchesCount,
      batchesWithWastageCount,
      batchesWithExpiryWastageCount,
      totalWastedUnits,
      totalExpiryWastedUnits,
      wastageRatePercent,
      estimatedFinancialLossInr,
      suggestedPurchaseQty,
      threshold,
      isKn,
    });

    recommendations.push({
      id: `rec_${product.id}`,
      productId: product.id,
      productName: product.name,
      category: product.category,
      unit: product.unit,
      imageUrl: product.imageUrl,
      supplier: product.supplier,
      recommendationCategory,
      confidence,
      currentStock,
      sellableStock,
      expiredUnits,
      expiringSoonUnits,
      earliestExpiryDate,
      earliestDaysRemaining,
      totalBatchesCount: productBatches.length,
      completedBatchesCount,
      batchesWithWastageCount,
      batchesWithExpiryWastageCount,
      totalReceivedUnits,
      totalWastedUnits,
      wastageRatePercent,
      estimatedFinancialLossInr,
      suggestedPurchaseQty,
      actionTitle,
      explanation,
      quantityNote,
    });
  }

  // Sort by category priority, then by financial loss / low stock urgency
  recommendations.sort((a, b) => {
    const pDiff =
      CATEGORY_SORT_PRIORITY[a.recommendationCategory] -
      CATEGORY_SORT_PRIORITY[b.recommendationCategory];
    if (pDiff !== 0) return pDiff;
    if (b.estimatedFinancialLossInr !== a.estimatedFinancialLossInr) {
      return b.estimatedFinancialLossInr - a.estimatedFinancialLossInr;
    }
    return a.sellableStock - b.sellableStock;
  });

  const countsByCategory: Record<RecommendationCategory | 'all', number> = {
    all: recommendations.length,
    restock_suggested: 0,
    purchase_cautiously: 0,
    overstocked: 0,
    at_risk: 0,
    insufficient_data: 0,
  };

  for (const r of recommendations) {
    countsByCategory[r.recommendationCategory] += 1;
  }

  return {
    recommendations,
    excludedDemoCount,
    countsByCategory,
  };
}

function buildRecommendationCopy(params: {
  product: Product;
  category: RecommendationCategory;
  confidence: RecommendationConfidence;
  currentStock: number;
  sellableStock: number;
  expiredUnits: number;
  expiringSoonUnits: number;
  earliestExpiryDate: string | null;
  totalBatchesCount: number;
  completedBatchesCount: number;
  batchesWithWastageCount: number;
  batchesWithExpiryWastageCount: number;
  totalWastedUnits: number;
  totalExpiryWastedUnits: number;
  wastageRatePercent: number;
  estimatedFinancialLossInr: number;
  suggestedPurchaseQty: number | null;
  threshold: number;
  isKn: boolean;
}): { actionTitle: string; explanation: string; quantityNote: string } {
  const {
    product,
    category,
    sellableStock,
    expiredUnits,
    expiringSoonUnits,
    earliestExpiryDate,
    totalBatchesCount,
    completedBatchesCount,
    batchesWithWastageCount,
    batchesWithExpiryWastageCount,
    totalWastedUnits,
    wastageRatePercent,
    estimatedFinancialLossInr,
    suggestedPurchaseQty,
    threshold,
    isKn,
  } = params;
  const u = product.unit;
  const lang = isKn ? 'kn' : 'en';
  const formattedDate = earliestExpiryDate
    ? formatShopDisplayDate(earliestExpiryDate, lang)
    : '';

  if (category === 'purchase_cautiously') {
    const isExpiryMain = batchesWithExpiryWastageCount >= 2;
    const actionTitle = isKn
      ? 'ಎಚ್ಚರಿಕೆಯಿಂದ ಖರೀದಿಸಿ — ಕಡಿಮೆ ಪ್ರಮಾಣಕ್ಕೆ ಆದ್ಯತೆ ನೀಡಿ'
      : 'Purchase Cautiously — Consider Smaller Quantity';

    const reasonText = isExpiryMain
      ? isKn
        ? `ನಿಮ್ಮ ${totalBatchesCount} ಬ್ಯಾಚ್‌ಗಳಲ್ಲಿ ${batchesWithExpiryWastageCount} ಬ್ಯಾಚ್‌ಗಳು ಅವಧಿ ಮೀರಿ ವ್ಯರ್ಥವಾಗಿವೆ (${totalWastedUnits} ${u}, ${wastageRatePercent}% ವ್ಯರ್ಥ).`
        : `${batchesWithExpiryWastageCount} of your ${totalBatchesCount} batches experienced expiry-related wastage (${totalWastedUnits} ${u}, ${wastageRatePercent}% waste rate).`
      : isKn
      ? `ನಿಮ್ಮ ${totalBatchesCount} ಬ್ಯಾಚ್‌ಗಳಲ್ಲಿ ${batchesWithWastageCount} ಬ್ಯಾಚ್‌ಗಳಲ್ಲಿ ವ್ಯರ್ಥವಾಗಿದೆ (${wastageRatePercent}% ವ್ಯರ್ಥ, ಅಂದಾಜು ₹${estimatedFinancialLossInr} ನಷ್ಟ).`
      : `${batchesWithWastageCount} of your ${totalBatchesCount} batches experienced wastage (${wastageRatePercent}% waste rate, ₹${estimatedFinancialLossInr} estimated loss).`;

    const stockSuffix =
      sellableStock > threshold
        ? isKn
          ? ` ಪ್ರಸ್ತುತ ${sellableStock} ${u} ಮಾರಾಟಕ್ಕೆ ಲಭ್ಯವಿದೆ; ಈಗಲೇ ಹೊಸ ಆರ್ಡರ್ ಅಗತ್ಯವಿಲ್ಲ.`
          : ` You still have ${sellableStock} ${u} sellable stock remaining, so avoid restocking right now.`
        : isKn
        ? ` ಪ್ರಸ್ತುತ ${sellableStock} ${u} ಮಾತ್ರ ಲಭ್ಯವಿದೆ.`
        : ` Currently ${sellableStock} ${u} sellable stock remains.`;

    const quantityNote =
      sellableStock > threshold
        ? isKn
          ? 'ಹೆಚ್ಚುವರಿ ದಾಸ್ತಾನು ಇರುವುದರಿಂದ ಸದ್ಯಕ್ಕೆ ಖರೀದಿ ಶಿಫಾರಸು ಮಾಡಿಲ್ಲ.'
          : 'No immediate purchase recommended while existing stock remains.'
        : suggestedPurchaseQty !== null
        ? isKn
          ? `ವ್ಯರ್ಥವನ್ನು ತಪ್ಪಿಸಲು ಕಡಿಮೆ ಪ್ರಮಾಣದಲ್ಲಿ (~${suggestedPurchaseQty} ${u}) ಮಾತ್ರ ಖರೀದಿಸಿ.`
          : `Consider a reduced order of approximately ${suggestedPurchaseQty} ${u} instead of previous batch sizes.`
        : isKn
        ? 'ವಿಶ್ವಾಸಾರ್ಹ ಖರೀದಿ ಪ್ರಮಾಣವನ್ನು ಲೆಕ್ಕಹಾಕಲು ಸಾಕಷ್ಟು ಐತಿಹಾಸಿಕ ಡೇಟಾ ಇಲ್ಲ.'
        : 'Insufficient historical data to calculate a reliable purchase quantity.';

    return {
      actionTitle,
      explanation: `${reasonText}${stockSuffix}`,
      quantityNote,
    };
  }

  if (category === 'at_risk') {
    const actionTitle =
      expiredUnits > 0
        ? isKn
          ? 'ಹೊಸ ಖರೀದಿಗೂ ಮೊದಲು ಅವಧಿ ಮೀರಿದ ದಾಸ್ತಾನು ತೆರವುಗೊಳಿಸಿ'
          : 'Clear Expired Stock Before Restocking'
        : isKn
        ? 'ಅವಧಿ ಸಮೀಪಿಸುತ್ತಿರುವ ದಾಸ್ತಾನು ಮೊದಲು ಮಾರಾಟ ಮಾಡಿ'
        : 'Prioritize Selling Expiring Stock First';

    const explanation =
      expiredUnits > 0
        ? isKn
          ? `ಈಗಾಗಲೇ ${expiredUnits} ${u} ಅವಧಿ ಮೀರಿದ ದಾಸ್ತಾನು ಬಾಕಿ ಇದೆ (${formattedDate}). ಹೊಸ ಸ್ಟಾಕ್ ತರುವ ಮೊದಲು ಇದನ್ನು ಪರಿಶೀಲಿಸಿ ನಿವಾರಿಸಿ.`
          : `${expiredUnits} ${u} have already expired (${formattedDate}). Review and remove expired stock before purchasing fresh inventory.`
        : isKn
        ? `${expiringSoonUnits} ${u} ದಾಸ್ತಾನು ಶೀಘ್ರದಲ್ಲೇ (${formattedDate}) ಅವಧಿ ಮುಗಿಯಲಿದೆ. ಇದನ್ನು ಮೊದಲು ಮಾರಾಟ ಮಾಡಲು ಗಮನಹರಿಸಿ.`
        : `${expiringSoonUnits} ${u} are approaching expiry (${formattedDate}). Focus on selling current stock before reordering.`;

    const quantityNote = isKn
      ? 'ಅಪಾಯದಲ್ಲಿರುವ ಬ್ಯಾಚ್‌ಗಳನ್ನು ಇತ್ಯರ್ಥಪಡಿಸುವವರೆಗೆ ಹೊಸ ಖರೀದಿ ತಡೆಹಿಡಿಯಲಾಗಿದೆ.'
      : 'Hold new orders until existing at-risk stock is sold or removed.';

    return { actionTitle, explanation, quantityNote };
  }

  if (category === 'overstocked') {
    const actionTitle = isKn
      ? 'ಹೆಚ್ಚುವರಿ ಖರೀದಿ ಅಗತ್ಯವಿಲ್ಲ — ದಾಸ್ತಾನು ಸಾಕಷ್ಟಿದೆ'
      : 'Sufficient Stock — Do Not Restock Yet';

    const explanation = isKn
      ? `ನಿಮ್ಮ ಬಳಿ ಈಗಾಗಲೇ ${sellableStock} ${u} ಮಾರಾಟಕ್ಕೆ ಯೋಗ್ಯ ದಾಸ್ತಾನು ಇದೆ (ಕನಿಷ್ಠ ಮಿತಿ: ${threshold} ${u}). ಸದ್ಯಕ್ಕೆ ಹೆಚ್ಚುವರಿ ಖರೀದಿ ಶಿಫಾರಸು ಮಾಡಲಾಗುವುದಿಲ್ಲ.`
      : `You already have ${sellableStock} ${u} in stock (minimum threshold: ${threshold} ${u}). No additional purchase is currently recommended.`;

    const quantityNote = isKn
      ? 'ಸಾಕಷ್ಟು ದಾಸ್ತಾನು ಲಭ್ಯವಿರುವುದರಿಂದ 0 ಯೂನಿಟ್ ಶಿಫಾರಸು ಮಾಡಲಾಗಿದೆ.'
      : 'Recommended purchase: 0 units while inventory exceeds minimum threshold.';

    return { actionTitle, explanation, quantityNote };
  }

  if (category === 'insufficient_data') {
    const actionTitle = isKn
      ? 'ವಿಶ್ವಾಸಾರ್ಹ ಶಿಫಾರಸಿಗೆ ಸಾಕಷ್ಟು ಇತಿಹಾಸ ಲಭ್ಯವಿಲ್ಲ'
      : 'Insufficient History for Quantity Prediction';

    const explanation =
      totalBatchesCount === 0
        ? isKn
          ? `ಈ ಉತ್ಪನ್ನಕ್ಕೆ ಇನ್ನೂ ಯಾವುದೇ ಬ್ಯಾಚ್ ದಾಖಲಾಗಿಲ್ಲ. ಕನಿಷ್ಠ 2 ಪೂರ್ಣಗೊಂಡ ಬ್ಯಾಚ್‌ಗಳ ನಂತರ ಶಿಫಾರಸು ಸಿದ್ಧವಾಗುತ್ತದೆ.`
          : `No stock batches have been recorded yet. At least 2 completed batches are required before suggesting a purchase quantity.`
        : isKn
        ? `ಪ್ರಸ್ತುತ ${sellableStock} ${u} ದಾಸ್ತಾನು ಇದೆ ಮತ್ತು ಕೇವಲ ${completedBatchesCount} ಪೂರ್ಣಗೊಂಡ ಬ್ಯಾಚ್ ದಾಖಲಾಗಿದೆ. ವಿಶ್ವಾಸಾರ್ಹ ಖರೀದಿ ಪ್ರಮಾಣಕ್ಕೆ ಕನಿಷ್ಠ 2 ಪೂರ್ಣಗೊಂಡ ಬ್ಯಾಚ್‌ಗಳು ಅಗತ್ಯವಿದೆ.`
        : `You currently have ${sellableStock} ${u} remaining with ${completedBatchesCount} completed batch recorded. At least 2 completed batches are needed to recommend a reliable quantity.`;

    const quantityNote = isKn
      ? 'ವಿಶ್ವಾಸಾರ್ಹ ಖರೀದಿ ಪ್ರಮಾಣವನ್ನು ಲೆಕ್ಕಹಾಕಲು ಸಾಕಷ್ಟು ಐತಿಹಾಸಿಕ ಡೇಟಾ ಇಲ್ಲ.'
      : 'Insufficient historical data to calculate a reliable purchase quantity.';

    return { actionTitle, explanation, quantityNote };
  }

  // restock_suggested
  const qty = suggestedPurchaseQty ?? 0;
  const actionTitle = isKn
    ? `ಸುಮಾರು ${qty} ${u} ಮರುದಾಸ್ತಾನು ಮಾಡಲು ಪರಿಗಣಿಸಿ`
    : `Consider Restocking ~${qty} ${u}`;

  const explanation = isKn
    ? `ನಿಮ್ಮ ಬಳಿ ಪ್ರಸ್ತುತ ${sellableStock} ${u} ಮಾತ್ರ ಉಳಿದಿದೆ (ಕನಿಷ್ಠ ಮಿತಿ: ${threshold} ${u}). ಹಿಂದಿನ ${completedBatchesCount} ಪೂರ್ಣಗೊಂಡ ಬ್ಯಾಚ್‌ಗಳ (${wastageRatePercent}% ವ್ಯರ್ಥ) ಆಧಾರದ ಮೇಲೆ ಸುಮಾರು ${qty} ${u} ಖರೀದಿಸುವುದು ಸೂಕ್ತ.`
    : `You currently have ${sellableStock} ${u} remaining (below minimum threshold of ${threshold} ${u}). Based on ${completedBatchesCount} completed batches (${wastageRatePercent}% wastage), consider restocking approximately ${qty} ${u}.`;

  const quantityNote = isKn
    ? `ಶಿಫಾರಸು ಮಾಡಿದ ಪ್ರಮಾಣ: ~${qty} ${u} (ಹಿಂದಿನ ಬ್ಯಾಚ್ ಬಳಕೆಯ ಸಂಪ್ರದಾಯಶೀಲ ಅಂದಾಜು).`
    : `Suggested quantity: ~${qty} ${u} (conservative estimate from completed batch history).`;

  return { actionTitle, explanation, quantityNote };
}
