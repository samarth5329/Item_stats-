import assert from 'node:assert/strict';
import {
  computeAnalytics,
  getTimeFilterDateRange,
  isDateInRange,
  offsetDays,
} from './analytics';
import { Batch, Product, StockMovement } from '../types';

function runAnalyticsTests() {
  console.log('Running Phase 6 Analytics Calculation Engine Unit Tests...');

  const todayStr = '2026-11-26';

  // Test 1: Date Range calculations
  const range7d = getTimeFilterDateRange('7d', todayStr);
  assert.equal(range7d.startDate, '2026-11-20');
  assert.equal(range7d.endDate, '2026-11-26');

  const range30d = getTimeFilterDateRange('30d', todayStr);
  assert.equal(range30d.startDate, '2026-10-28');
  assert.equal(range30d.endDate, '2026-11-26');

  const rangeMonth = getTimeFilterDateRange('this_month', todayStr);
  assert.equal(rangeMonth.startDate, '2026-11-01');
  assert.equal(rangeMonth.endDate, '2026-11-26');

  const rangeYear = getTimeFilterDateRange('this_year', todayStr);
  assert.equal(rangeYear.startDate, '2026-01-01');
  assert.equal(rangeYear.endDate, '2026-11-26');

  const rangeAll = getTimeFilterDateRange('all', todayStr);
  assert.equal(rangeAll.startDate, null);
  assert.equal(rangeAll.endDate, '2026-11-26');

  // Test 2: In-range checks
  assert.equal(isDateInRange('2026-11-22', range7d.startDate, range7d.endDate), true);
  assert.equal(isDateInRange('2026-11-19', range7d.startDate, range7d.endDate), false);
  assert.equal(isDateInRange('2026-11-27', range7d.startDate, range7d.endDate), false);
  assert.equal(isDateInRange('2020-01-01', rangeAll.startDate, rangeAll.endDate), true);

  // Test 3: Empty inventory and zero movements
  const emptyRes = computeAnalytics([], [], [], '30d', 5, 'en', todayStr);
  assert.equal(emptyRes.summary.totalProducts, 0);
  assert.equal(emptyRes.summary.totalInventoryQuantity, 0);
  assert.equal(emptyRes.summary.activeBatchCount, 0);
  assert.equal(emptyRes.summary.expiredStockUnits, 0);
  assert.equal(emptyRes.summary.expiringSoonUnits, 0);
  assert.equal(emptyRes.summary.totalRecordedWastageUnits, 0);
  assert.equal(emptyRes.summary.totalEstimatedLossInr, 0);
  assert.equal(emptyRes.summary.wastagePercentage, 0);
  assert.equal(emptyRes.insights.length, 1);
  assert.equal(emptyRes.insights[0].type, 'positive');

  // Test 4: Inventory with 1 demo expired batch (Amul Taaza Milk, 5 units, ₹30 cost, expired 2026-11-25)
  const demoProduct: Product = {
    id: 'prod_amul_demo',
    shopId: 'shop_test',
    name: 'Amul Taaza Milk (Demo)',
    normalizedName: 'amul taaza milk demo',
    category: 'Dairy',
    unit: 'pkt',
    defaultPurchasePrice: 30,
    defaultSellingPrice: 35,
    isActive: true,
    createdAt: '2026-11-20T10:00:00Z',
    updatedAt: '2026-11-20T10:00:00Z',
  };

  const demoBatch: Batch = {
    id: 'batch_demo_001',
    shopId: 'shop_test',
    productId: 'prod_amul_demo',
    batchNumber: 'DEMO-EXPIRED-001',
    quantityReceived: 5,
    quantityRemaining: 5,
    quantitySold: 0,
    quantityExpired: 0,
    quantityDamagedOrRemoved: 0,
    purchaseDate: '2026-11-20',
    expiryDate: '2026-11-25',
    purchasePrice: 30,
    sellingPrice: 35,
    isActive: true,
    createdAt: '2026-11-20T10:00:00Z',
    updatedAt: '2026-11-20T10:00:00Z',
  };

  const demoRes = computeAnalytics([demoProduct], [demoBatch], [], '30d', 5, 'en', todayStr);
  assert.equal(demoRes.summary.totalProducts, 1);
  assert.equal(demoRes.summary.totalInventoryQuantity, 5);
  assert.equal(demoRes.summary.activeBatchCount, 1);
  assert.equal(demoRes.summary.expiredStockUnits, 5);
  assert.equal(demoRes.summary.totalEstimatedLossInr, 150); // 5 * 30 = 150
  assert.ok(demoRes.insights.some((i) => i.id === 'insight_active_expired'));

  // Test 5: Recorded stock movements (Sale + Expired removal + Damaged)
  const movements: StockMovement[] = [
    {
      id: 'mov_1',
      shopId: 'shop_test',
      productId: 'prod_amul_demo',
      productName: 'Amul Taaza Milk (Demo)',
      batchId: 'batch_demo_001',
      movementType: 'sale',
      quantity: 10,
      quantityBefore: 20,
      quantityAfter: 10,
      unit: 'pkt',
      date: '2026-11-22',
      createdBy: 'user_1',
      createdAt: '2026-11-22T10:00:00Z',
      idempotencyKey: 'mov_1',
    },
    {
      id: 'mov_2',
      shopId: 'shop_test',
      productId: 'prod_amul_demo',
      productName: 'Amul Taaza Milk (Demo)',
      batchId: 'batch_demo_001',
      movementType: 'expired_removal',
      quantity: 2,
      quantityBefore: 10,
      quantityAfter: 8,
      unit: 'pkt',
      date: '2026-11-24',
      createdBy: 'user_1',
      createdAt: '2026-11-24T10:00:00Z',
      idempotencyKey: 'mov_2',
    },
    {
      id: 'mov_3',
      shopId: 'shop_test',
      productId: 'prod_amul_demo',
      productName: 'Amul Taaza Milk (Demo)',
      batchId: 'batch_demo_001',
      movementType: 'damaged',
      quantity: 1,
      quantityBefore: 8,
      quantityAfter: 7,
      unit: 'pkt',
      date: '2026-11-25',
      createdBy: 'user_1',
      createdAt: '2026-11-25T10:00:00Z',
      idempotencyKey: 'mov_3',
    },
  ];

  const movRes = computeAnalytics([demoProduct], [demoBatch], movements, '30d', 5, 'en', todayStr);
  // Recorded wastage = 2 (expired) + 1 (damaged) = 3 units
  assert.equal(movRes.summary.totalRecordedWastageUnits, 3);
  // Recorded loss = 3 * 30 = 90 INR. Plus 5 * 30 (150 INR) from current expired stock = 240 INR total loss
  assert.equal(movRes.summary.totalEstimatedLossInr, 240);

  // Check wastage reasons
  const expReason = movRes.wastageReasons.find((r) => r.reasonKey === 'expired');
  assert.equal(expReason?.quantity, 2);
  assert.equal(expReason?.estimatedLoss, 60);

  const damReason = movRes.wastageReasons.find((r) => r.reasonKey === 'damaged');
  assert.equal(damReason?.quantity, 1);
  assert.equal(damReason?.estimatedLoss, 30);

  // Check top products loss
  assert.equal(movRes.topProductLosses.length, 1);
  assert.equal(movRes.topProductLosses[0].productId, 'prod_amul_demo');
  assert.equal(movRes.topProductLosses[0].estimatedLoss, 240);

  // Test 6: Kannada language insights
  const knRes = computeAnalytics([demoProduct], [demoBatch], movements, '30d', 5, 'kn', todayStr);
  assert.ok(knRes.insights.length > 0);
  assert.ok(knRes.insights[0].message.includes('₹'));

  // Test 7: initial_received breakdown, this_month daily buckets, and repeated wastage insight
  const initialReceived = movRes.movementBreakdown.find((m) => m.movementType === 'initial_received');
  assert.equal(initialReceived?.quantity, 5);
  assert.equal(initialReceived?.count, 1);

  const monthRes = computeAnalytics([demoProduct], [demoBatch], movements, 'this_month', 5, 'en', todayStr);
  assert.ok(monthRes.timelineBuckets.length >= 26); // daily buckets for Nov 1..Nov 26
  const repeatedInsight = monthRes.insights.find((i) => i.id.startsWith('insight_repeated_waste_'));
  assert.ok(repeatedInsight);
  assert.equal(repeatedInsight.productId, 'prod_amul_demo');

  const activeExpiredInsight = monthRes.insights.find((i) => i.id === 'insight_active_expired');
  assert.equal(activeExpiredInsight?.targetRoute, '/expiry-monitor?filter=expired');

  console.log('ANALYTICS_CALCULATION_TESTS_PASSED');
}

runAnalyticsTests();
