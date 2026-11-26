import assert from 'node:assert/strict';
import { en } from '@/src/i18n/en';
import { kn } from '@/src/i18n/kn';
import { Batch, Product } from '@/src/types';
import {
  buildExpiryMonitorRows,
  computeDashboardInventoryMetrics,
  computeFEFOAllocation,
  computeProductInventorySummary,
  getNonExpiredAvailableBatches,
  getRecommendedFEFOBatch,
  sortBatchesFEFO,
} from './inventory';
import { validateStockMovementInput } from './validation';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod_rice',
    shopId: 'shop_1',
    name: 'Sona Masoori Rice',
    normalizedName: 'sona masoori rice',
    category: 'Grains & Staples',
    unit: 'kg',
    minStockThreshold: 5,
    isActive: true,
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
    ...overrides,
  };
}

function makeBatch(overrides: Partial<Batch> = {}): Batch {
  return {
    id: 'batch_1',
    shopId: 'shop_1',
    productId: 'prod_rice',
    batchNumber: 'B1',
    quantityReceived: 10,
    quantityRemaining: 10,
    quantitySold: 0,
    quantityExpired: 0,
    quantityDamagedOrRemoved: 0,
    purchaseDate: '2026-11-20',
    expiryDate: '2026-12-10',
    isActive: true,
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

function collectKeys(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) return [];
  const keys: string[] = [];
  for (const [key, val] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${key}` : key;
    if (typeof val === 'object' && val !== null) {
      keys.push(...collectKeys(val, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

// 1. FEFO sorting, recommendation, and multi-batch allocation preview
{
  const today = '2026-11-26';
  const batches: Batch[] = [
    makeBatch({ id: 'b_later', batchNumber: 'B3', expiryDate: '2026-12-20', quantityRemaining: 8 }),
    makeBatch({ id: 'b_expired', batchNumber: 'B0', expiryDate: '2026-11-24', quantityRemaining: 4 }),
    makeBatch({ id: 'b_soonest', batchNumber: 'B1', expiryDate: '2026-11-28', quantityRemaining: 5 }),
    makeBatch({ id: 'b_empty', batchNumber: 'BZ', expiryDate: '2026-11-27', quantityRemaining: 0 }),
    makeBatch({ id: 'b_mid', batchNumber: 'B2', expiryDate: '2026-12-05', quantityRemaining: 6 }),
  ];

  // sortBatchesFEFO returns active batches with stock > 0 sorted by expiry
  assert.deepEqual(
    sortBatchesFEFO(batches).map((b) => b.id),
    ['b_expired', 'b_soonest', 'b_mid', 'b_later']
  );

  // Non-expired excludes b_expired
  assert.deepEqual(
    getNonExpiredAvailableBatches(batches, today).map((b) => b.id),
    ['b_soonest', 'b_mid', 'b_later']
  );

  // FEFO recommends b_soonest (earliest non-expired)
  assert.equal(getRecommendedFEFOBatch(batches, today)?.id, 'b_soonest');

  // Explicit multi-batch FEFO allocation across b_soonest (5) + b_mid (4) = 9
  const plan = computeFEFOAllocation(batches, 9, today);
  assert.equal(plan.fulfilled, true);
  assert.equal(plan.totalAllocated, 9);
  assert.equal(plan.shortfall, 0);
  assert.deepEqual(
    plan.allocations.map((a) => ({
      id: a.batch.id,
      qty: a.quantity,
      before: a.quantityBefore,
      after: a.quantityAfter,
    })),
    [
      { id: 'b_soonest', qty: 5, before: 5, after: 0 },
      { id: 'b_mid', qty: 4, before: 6, after: 2 },
    ]
  );

  // Shortfall detection when requested exceeds total non-expired stock (5 + 6 + 8 = 19)
  const shortPlan = computeFEFOAllocation(batches, 25, today);
  assert.equal(shortPlan.fulfilled, false);
  assert.equal(shortPlan.totalAllocated, 19);
  assert.equal(shortPlan.shortfall, 6);
}

// 2. Validation rules across all 6 movement types
{
  // Reject non-positive quantity
  assert.equal(
    validateStockMovementInput({
      productId: 'p1',
      batchId: 'b1',
      movementType: 'sale',
      quantity: 0,
      availableStock: 10,
      date: '2026-11-26',
    }).quantity,
    'positive_quantity'
  );

  // Reject negative quantity
  assert.equal(
    validateStockMovementInput({
      productId: 'p1',
      batchId: 'b1',
      movementType: 'sale',
      quantity: -3,
      availableStock: 10,
      date: '2026-11-26',
    }).quantity,
    'positive_quantity'
  );

  // Reject over-deduction
  assert.equal(
    validateStockMovementInput({
      productId: 'p1',
      batchId: 'b1',
      movementType: 'expired_removal',
      quantity: 12,
      availableStock: 5,
      date: '2026-11-26',
    }).quantity,
    'insufficient_stock'
  );

  // Require reason on damaged, supplier_return, adjustment, and expired override sale
  assert.equal(
    validateStockMovementInput({
      productId: 'p1',
      batchId: 'b1',
      movementType: 'damaged',
      quantity: 1,
      availableStock: 5,
      date: '2026-11-26',
      reason: '   ',
    }).reason,
    'reason_required'
  );
  assert.equal(
    validateStockMovementInput({
      productId: 'p1',
      batchId: 'b1',
      movementType: 'supplier_return',
      quantity: 1,
      availableStock: 5,
      date: '2026-11-26',
    }).reason,
    'reason_required'
  );
  assert.equal(
    validateStockMovementInput({
      productId: 'p1',
      batchId: 'b1',
      movementType: 'adjustment',
      adjustmentType: 'increase',
      quantity: 2,
      date: '2026-11-26',
    }).reason,
    'reason_required'
  );
  assert.equal(
    validateStockMovementInput({
      productId: 'p1',
      batchId: 'b1',
      movementType: 'sale',
      quantity: 1,
      availableStock: 5,
      date: '2026-11-26',
      expiredOverrideAuthorized: true,
    }).reason,
    'expired_override_reason_required'
  );

  // Customer return: quarantine/damaged_unsellable does NOT require batchId; restock DOES require batchId
  assert.deepEqual(
    validateStockMovementInput({
      productId: 'p1',
      movementType: 'customer_return',
      returnDisposition: 'quarantine',
      quantity: 2,
      date: '2026-11-26',
    }),
    {}
  );
  assert.equal(
    validateStockMovementInput({
      productId: 'p1',
      movementType: 'customer_return',
      returnDisposition: 'restock',
      quantity: 2,
      date: '2026-11-26',
    }).batchId,
    'batch_required'
  );
}

// 3. Post-movement product/inventory/dashboard/expiry recalculation (including zero stock)
{
  const today = '2026-11-26';
  const product = makeProduct({ minStockThreshold: 4 });
  const batchBefore = makeBatch({ id: 'b1', quantityRemaining: 6, expiryDate: '2026-11-27' });

  // Sale of 3 brings remaining to 3 (<= threshold 4 => low_stock)
  const batchAfterSale = { ...batchBefore, quantityRemaining: 3, quantitySold: 3 };
  const summaryLow = computeProductInventorySummary(product, [batchAfterSale], 5, 5, today);
  assert.equal(summaryLow.totalStock, 3);
  assert.equal(summaryLow.stockStatus, 'low_stock');
  assert.equal(summaryLow.activeBatchCount, 1);

  // Depleting remaining 3 -> 0 (out_of_stock, activeBatchCount = 0, product still present, excluded from expiry monitor)
  const batchDepleted = { ...batchAfterSale, quantityRemaining: 0, quantitySold: 6 };
  const summaryOut = computeProductInventorySummary(product, [batchDepleted], 5, 5, today);
  assert.equal(summaryOut.totalStock, 0);
  assert.equal(summaryOut.stockStatus, 'out_of_stock');
  assert.equal(summaryOut.activeBatchCount, 0);
  assert.equal(summaryOut.earliestExpiryDate, null);

  const dashboard = computeDashboardInventoryMetrics([product], [batchDepleted], 5, today);
  assert.equal(dashboard.uniqueProductCount, 1);
  assert.equal(dashboard.totalStock, 0);
  assert.equal(buildExpiryMonitorRows([product], [batchDepleted], 5, today).length, 0);
}

// 4. Bilingual English & Kannada dictionary parity check
{
  const enKeys = collectKeys(en);
  const knKeys = collectKeys(kn);
  assert.deepEqual(enKeys, knKeys);
}

console.log('STOCK_MOVEMENTS_UNIT_TESTS_PASSED');
