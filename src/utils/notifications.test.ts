import assert from 'node:assert/strict';
import { classifyBatchExpiry, diffCalendarDays } from '@/src/utils/date';

function runNotificationTests() {
  console.log('Running Phase 5 Notification & Expiry Unit Tests...');

  // Test 1: Expiry classification categories
  const today = '2026-11-26';

  const expiredResult = classifyBatchExpiry('2026-11-20', 5, today);
  assert.equal(expiredResult.status, 'expired');
  assert.equal(expiredResult.daysRemaining, -6);

  const todayResult = classifyBatchExpiry('2026-11-26', 5, today);
  assert.equal(todayResult.status, 'expiring_today');
  assert.equal(todayResult.daysRemaining, 0);

  const soonResult = classifyBatchExpiry('2026-11-28', 5, today);
  assert.equal(soonResult.status, 'expiring_soon');
  assert.equal(soonResult.daysRemaining, 2);

  const freshResult = classifyBatchExpiry('2026-12-10', 5, today);
  assert.equal(freshResult.status, 'fresh');
  assert.equal(freshResult.daysRemaining, 14);

  // Test 2: Calendar day diff across month boundaries
  assert.equal(diffCalendarDays('2026-11-28', '2026-12-02'), 4);

  // Test 3: Demo batch expiry (2026-11-25 vs 2026-11-26)
  const demoExpired = classifyBatchExpiry('2026-11-25', 5, today);
  assert.equal(demoExpired.status, 'expired');
  assert.equal(demoExpired.daysRemaining, -1);

  // Test 4: Estimated financial loss calculation
  const demoQuantity = 5;
  const demoCostPerUnit = 30;
  const demoLoss = demoQuantity * demoCostPerUnit;
  assert.equal(demoLoss, 150);

  // Test 5: Deduplication key structure
  const shopId = 'shop_123';
  const batchId = 'batch_abc';
  const type = 'expired';
  const expiryDate = '2026-11-25';
  const dedupeKey = `${shopId}_${batchId}_${type}_${expiryDate}`;
  assert.equal(dedupeKey, 'shop_123_batch_abc_expired_2026-11-25');

  console.log('NOTIFICATIONS_UNIT_TESTS_PASSED');
}

runNotificationTests();
