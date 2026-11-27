import assert from 'node:assert/strict';
import {
  isValidHttpUrl,
  validateBatchInput,
  validateProductInput,
  validateStockMovementInput,
} from './validation';

// 1. URL Protocol Security & XSS Prevention
assert.equal(isValidHttpUrl('https://example.com/milk.png'), true);
assert.equal(isValidHttpUrl('http://cdn.local/item.jpg'), true);
assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
assert.equal(isValidHttpUrl('data:text/html,<script>alert(1)</script>'), false);
assert.equal(isValidHttpUrl('vbscript:msgbox(1)'), false);
assert.equal(isValidHttpUrl('not a url'), false);

// 2. Product Validation
const validProductErrors = validateProductInput({
  name: 'Amul Taaza Milk',
  category: 'Dairy',
  unit: 'pkt',
  imageUrl: 'https://example.com/amul.png',
  defaultPurchasePrice: 30,
  defaultSellingPrice: 35,
  minStockThreshold: 5,
});
assert.deepEqual(validProductErrors, {});

const badProductErrors = validateProductInput({
  name: '   ',
  category: '',
  unit: '',
  imageUrl: 'javascript:alert(1)',
  defaultPurchasePrice: -5,
  defaultSellingPrice: -1,
  minStockThreshold: -2,
});
assert.equal(badProductErrors.name, 'required');
assert.equal(badProductErrors.category, 'required');
assert.equal(badProductErrors.unit, 'required');
assert.equal(badProductErrors.imageUrl, 'invalid_url');
assert.equal(badProductErrors.defaultPurchasePrice, 'non_negative_price');
assert.equal(badProductErrors.defaultSellingPrice, 'non_negative_price');
assert.equal(badProductErrors.minStockThreshold, 'non_negative_threshold');

// 3. Batch Validation
const validBatchErrors = validateBatchInput({
  productId: 'prod_1',
  batchNumber: 'BATCH-001',
  quantityReceived: 10,
  quantityRemaining: 6,
  purchaseDate: '2026-11-20',
  expiryDate: '2026-11-30',
  purchasePrice: 25,
});
assert.deepEqual(validBatchErrors, {});

const invalidBatchErrors = validateBatchInput({
  productId: '',
  quantityReceived: 5,
  quantityRemaining: 8,
  purchaseDate: '2026-11-25',
  expiryDate: '2026-11-20',
  purchasePrice: -1,
});
assert.equal(invalidBatchErrors.productId, 'required');
assert.equal(invalidBatchErrors.quantityRemaining, 'remaining_exceeds_received');
assert.equal(invalidBatchErrors.expiryDate, 'expiry_before_purchase');
assert.equal(invalidBatchErrors.purchasePrice, 'non_negative_price');

// 4. Stock Movement Validation
const insufficientSaleErrors = validateStockMovementInput({
  productId: 'prod_1',
  batchId: 'batch_1',
  movementType: 'sale',
  quantity: 12,
  availableStock: 5,
  date: '2026-11-27',
});
assert.equal(insufficientSaleErrors.quantity, 'insufficient_stock');

const adjustmentMissingReason = validateStockMovementInput({
  productId: 'prod_1',
  batchId: 'batch_1',
  movementType: 'adjustment',
  adjustmentType: 'decrease',
  quantity: 2,
  availableStock: 5,
  date: '2026-11-27',
  reason: '  ',
});
assert.equal(adjustmentMissingReason.reason, 'reason_required');

const overrideMissingReason = validateStockMovementInput({
  productId: 'prod_1',
  batchId: 'batch_1',
  movementType: 'sale',
  quantity: 2,
  availableStock: 5,
  date: '2026-11-27',
  expiredOverrideAuthorized: true,
  reason: '',
});
assert.equal(overrideMissingReason.reason, 'expired_override_reason_required');

console.log('All validation unit tests passed!');
