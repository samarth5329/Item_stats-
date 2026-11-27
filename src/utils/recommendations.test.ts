import assert from 'node:assert/strict';
import {
  computePurchaseRecommendations,
  isDemoBatch,
  isDemoProduct,
} from './recommendations';
import { Batch, Product, StockMovement } from '../types';

function makeProduct(overrides: Partial<Product>): Product {
  return {
    id: 'prod_1',
    shopId: 'shop_1',
    name: 'Test Product',
    normalizedName: 'test product',
    category: 'Dairy',
    unit: 'pkt',
    defaultPurchasePrice: 20,
    minStockThreshold: 5,
    isActive: true,
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-01T10:00:00Z',
    ...overrides,
  };
}

function makeBatch(overrides: Partial<Batch>): Batch {
  return {
    id: 'batch_1',
    shopId: 'shop_1',
    productId: 'prod_1',
    quantityReceived: 10,
    quantityRemaining: 0,
    quantitySold: 10,
    quantityExpired: 0,
    quantityDamagedOrRemoved: 0,
    purchaseDate: '2026-10-01',
    expiryDate: '2026-10-15',
    purchasePrice: 20,
    isActive: true,
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-01T10:00:00Z',
    ...overrides,
  };
}

function runRecommendationTests() {
  console.log('Running Phase 7 Smart Purchasing Recommendations Unit Tests...');
  const todayStr = '2026-11-27';

  // Scenario 1: Empty Inventory
  const emptyResult = computePurchaseRecommendations([], [], [], { todayStr });
  assert.equal(emptyResult.recommendations.length, 0);
  assert.equal(emptyResult.excludedDemoCount, 0);
  assert.equal(emptyResult.countsByCategory.all, 0);

  // Scenario 2: New Product (only 1 batch -> insufficient history, no invented quantity)
  const newProd = makeProduct({ id: 'prod_new', name: 'Organic Curd', minStockThreshold: 5 });
  const newBatch = makeBatch({
    id: 'b_new_1',
    productId: 'prod_new',
    quantityReceived: 10,
    quantityRemaining: 2,
    quantitySold: 8,
    purchaseDate: '2026-11-20',
    expiryDate: '2026-12-10',
  });
  const newProdRes = computePurchaseRecommendations([newProd], [newBatch], [], { todayStr });
  assert.equal(newProdRes.recommendations.length, 1);
  assert.equal(newProdRes.recommendations[0].recommendationCategory, 'insufficient_data');
  assert.equal(newProdRes.recommendations[0].confidence, 'insufficient');
  assert.equal(newProdRes.recommendations[0].suggestedPurchaseQty, null);

  // Scenario 3: Repeated Expiry (2+ batches with expiry wastage)
  const expProd = makeProduct({ id: 'prod_exp', name: 'Paneer Fresh', minStockThreshold: 5 });
  const expBatches = [
    makeBatch({
      id: 'b_exp_1',
      productId: 'prod_exp',
      quantityReceived: 10,
      quantityRemaining: 0,
      quantitySold: 6,
      quantityExpired: 4,
      purchaseDate: '2026-10-01',
      expiryDate: '2026-10-07',
    }),
    makeBatch({
      id: 'b_exp_2',
      productId: 'prod_exp',
      quantityReceived: 10,
      quantityRemaining: 0,
      quantitySold: 7,
      quantityExpired: 3,
      purchaseDate: '2026-10-15',
      expiryDate: '2026-10-21',
    }),
    makeBatch({
      id: 'b_exp_3',
      productId: 'prod_exp',
      quantityReceived: 10,
      quantityRemaining: 2,
      quantitySold: 8,
      quantityExpired: 0,
      purchaseDate: '2026-11-20',
      expiryDate: '2026-12-12',
    }),
  ];
  const expRes = computePurchaseRecommendations([expProd], expBatches, [], { todayStr });
  assert.equal(expRes.recommendations[0].recommendationCategory, 'purchase_cautiously');
  assert.equal(expRes.recommendations[0].batchesWithExpiryWastageCount, 2);
  assert.equal(expRes.recommendations[0].totalWastedUnits, 7);
  assert.equal(expRes.recommendations[0].estimatedFinancialLossInr, 140); // 7 * 20
  assert.equal(expRes.recommendations[0].confidence, 'limited');

  // Scenario 4: Sufficient Current Stock (Overstocked -> Do not restock)
  const stockProd = makeProduct({ id: 'prod_over', name: 'Toor Dal', minStockThreshold: 5 });
  const stockBatches = [
    makeBatch({ id: 'bo1', productId: 'prod_over', quantityReceived: 20, quantityRemaining: 0, quantitySold: 20, expiryDate: '2027-03-01' }),
    makeBatch({ id: 'bo2', productId: 'prod_over', quantityReceived: 20, quantityRemaining: 0, quantitySold: 20, expiryDate: '2027-04-01' }),
    makeBatch({ id: 'bo3', productId: 'prod_over', quantityReceived: 25, quantityRemaining: 24, quantitySold: 1, expiryDate: '2027-06-01' }),
  ];
  const overRes = computePurchaseRecommendations([stockProd], stockBatches, [], { todayStr });
  assert.equal(overRes.recommendations[0].recommendationCategory, 'overstocked');
  assert.equal(overRes.recommendations[0].suggestedPurchaseQty, null);
  assert.equal(overRes.recommendations[0].currentStock, 24);

  // Scenario 5: Low Stock + High Confidence Completed History -> Restock Suggested
  const lowProd = makeProduct({ id: 'prod_low', name: 'Basmati Rice', minStockThreshold: 5 });
  const lowBatches = [
    makeBatch({ id: 'bl1', productId: 'prod_low', quantityReceived: 15, quantityRemaining: 0, quantitySold: 15 }),
    makeBatch({ id: 'bl2', productId: 'prod_low', quantityReceived: 15, quantityRemaining: 0, quantitySold: 15 }),
    makeBatch({ id: 'bl3', productId: 'prod_low', quantityReceived: 15, quantityRemaining: 0, quantitySold: 15 }),
    makeBatch({ id: 'bl4', productId: 'prod_low', quantityReceived: 15, quantityRemaining: 0, quantitySold: 15 }),
    makeBatch({ id: 'bl5', productId: 'prod_low', quantityReceived: 15, quantityRemaining: 0, quantitySold: 15 }),
    makeBatch({ id: 'bl6', productId: 'prod_low', quantityReceived: 15, quantityRemaining: 3, quantitySold: 12, expiryDate: '2027-05-01' }),
  ];
  const lowRes = computePurchaseRecommendations([lowProd], lowBatches, [], { todayStr });
  assert.equal(lowRes.recommendations[0].recommendationCategory, 'restock_suggested');
  assert.equal(lowRes.recommendations[0].confidence, 'high');
  assert.ok((lowRes.recommendations[0].suggestedPurchaseQty ?? 0) >= 10);

  // Scenario 6: At Risk (currently expiring soon, no repeated wastage history)
  const riskProd = makeProduct({ id: 'prod_risk', name: 'Whole Wheat Bread', minStockThreshold: 5 });
  const riskBatches = [
    makeBatch({
      id: 'br1',
      productId: 'prod_risk',
      quantityReceived: 8,
      quantityRemaining: 4,
      quantitySold: 4,
      purchaseDate: '2026-11-24',
      expiryDate: '2026-11-29', // 2 days left -> expiring_soon
    }),
  ];
  const riskRes = computePurchaseRecommendations([riskProd], riskBatches, [], { todayStr });
  assert.equal(riskRes.recommendations[0].recommendationCategory, 'at_risk');
  assert.equal(riskRes.recommendations[0].expiringSoonUnits, 4);

  // Scenario 7: Demo Product Exclusion
  const demoProd = makeProduct({ id: 'prod_demo', name: 'Amul Taaza Milk (Demo)' });
  const demoBatch = makeBatch({
    id: 'b_demo',
    productId: 'prod_demo',
    batchNumber: 'DEMO-EXPIRED-001',
    quantityReceived: 5,
    quantityRemaining: 5,
    purchaseDate: '2026-11-20',
    expiryDate: '2026-11-25',
  });
  assert.equal(isDemoProduct(demoProd), true);
  assert.equal(isDemoBatch(demoBatch), true);
  const demoOnlyRes = computePurchaseRecommendations([demoProd], [demoBatch], [], { todayStr });
  assert.equal(demoOnlyRes.recommendations.length, 0);
  assert.equal(demoOnlyRes.excludedDemoCount, 1);

  // Scenario 8: Stock movements deduplication (same batch having both counter and movement does NOT double-count)
  const dedupeMovements: StockMovement[] = [
    {
      id: 'm1',
      shopId: 'shop_1',
      productId: 'prod_exp',
      productName: 'Paneer Fresh',
      batchId: 'b_exp_1',
      movementType: 'expired_removal',
      quantity: 4,
      quantityBefore: 4,
      quantityAfter: 0,
      unit: 'pkt',
      date: '2026-10-08',
      createdBy: 'u1',
      createdAt: '2026-10-08T10:00:00Z',
      idempotencyKey: 'm1',
    },
  ];
  const dedupeRes = computePurchaseRecommendations([expProd], expBatches, dedupeMovements, { todayStr });
  assert.equal(dedupeRes.recommendations[0].totalWastedUnits, 7); // 4 + 3, NOT 4 + 4 + 3

  // Scenario 9: Kannada Localization
  const knRes = computePurchaseRecommendations([lowProd], lowBatches, [], {
    todayStr,
    language: 'kn',
  });
  assert.ok(knRes.recommendations[0].actionTitle.includes('ಮರುದಾಸ್ತಾನು'));
  assert.ok(knRes.recommendations[0].explanation.length > 0);

  console.log('PHASE_7_RECOMMENDATION_TESTS_PASSED');
}

runRecommendationTests();
