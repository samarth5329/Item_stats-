import assert from 'node:assert/strict';
import {
  classifyBatchExpiry,
  diffCalendarDays,
  getShopLocalDateString,
  SHOP_TIMEZONE,
} from './date';
import { buildExpiryMonitorRows, filterExpiryMonitorRows } from './inventory';
import { Batch, Product } from '@/src/types';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod_milk',
    shopId: 'shop_1',
    name: 'Amul Taaza Milk',
    normalizedName: 'amul taaza milk',
    category: 'Dairy & Eggs',
    unit: 'ml',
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
    productId: 'prod_milk',
    batchNumber: 'B1',
    quantityReceived: 10,
    quantityRemaining: 10,
    quantitySold: 0,
    quantityExpired: 0,
    quantityDamagedOrRemoved: 0,
    purchaseDate: '2026-11-26',
    expiryDate: '2026-11-27',
    isActive: true,
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
    ...overrides,
  };
}

// 1. User-reported bug reproduction:
// Today = 2026-11-26 (IST), Amul Taaza Milk expiring 2026-11-27, qty = 10 ml, threshold = 5 days
{
  const todayIst = '2026-11-26';
  const product = makeProduct();
  const batch = makeBatch({ expiryDate: '2026-11-27', quantityRemaining: 10 });

  const allRows = buildExpiryMonitorRows([product], [batch], 5, todayIst);
  assert.equal(allRows.length, 1);
  assert.equal(allRows[0].product.name, 'Amul Taaza Milk');
  assert.equal(allRows[0].batch.quantityRemaining, 10);
  assert.equal(allRows[0].daysRemaining, 1);
  assert.equal(allRows[0].expiryStatus, 'expiring_soon');

  const soonRows = filterExpiryMonitorRows(allRows, 'expiring_soon');
  assert.equal(soonRows.length, 1);
  assert.equal(soonRows[0].batch.id, batch.id);
}

// 2. Full classification coverage: expired, today, tomorrow, 5 days away, 6 days away, zero stock
{
  const todayIst = '2026-11-26';
  const product = makeProduct();
  const batches: Batch[] = [
    makeBatch({ id: 'b_fresh_6d', batchNumber: 'F6', expiryDate: '2026-12-02', quantityRemaining: 20 }),
    makeBatch({ id: 'b_soon_5d', batchNumber: 'S5', expiryDate: '2026-12-01', quantityRemaining: 15 }),
    makeBatch({ id: 'b_soon_1d', batchNumber: 'S1', expiryDate: '2026-11-27', quantityRemaining: 10 }),
    makeBatch({ id: 'b_today', batchNumber: 'T0', expiryDate: '2026-11-26', quantityRemaining: 8 }),
    makeBatch({ id: 'b_expired_1d', batchNumber: 'E1', expiryDate: '2026-11-25', quantityRemaining: 5 }),
    makeBatch({ id: 'b_expired_6d', batchNumber: 'E6', expiryDate: '2026-11-20', quantityRemaining: 3 }),
    makeBatch({ id: 'b_zero_stock', batchNumber: 'Z0', expiryDate: '2026-11-27', quantityRemaining: 0 }),
  ];

  // Threshold = 5 days
  const rows5 = buildExpiryMonitorRows([product], batches, 5, todayIst);

  // Zero remaining stock batch must be excluded
  assert.equal(rows5.length, 6);
  assert.equal(rows5.some((r) => r.batch.id === 'b_zero_stock'), false);

  // Strict urgency sort order: expired (oldest first) -> expiring_today -> expiring_soon -> fresh
  assert.deepEqual(
    rows5.map((r) => r.batch.id),
    ['b_expired_6d', 'b_expired_1d', 'b_today', 'b_soon_1d', 'b_soon_5d', 'b_fresh_6d']
  );

  // Filter tabs check
  assert.deepEqual(
    filterExpiryMonitorRows(rows5, 'all').map((r) => r.batch.id),
    ['b_expired_6d', 'b_expired_1d', 'b_today', 'b_soon_1d', 'b_soon_5d', 'b_fresh_6d']
  );
  assert.deepEqual(
    filterExpiryMonitorRows(rows5, 'expired').map((r) => r.batch.id),
    ['b_expired_6d', 'b_expired_1d']
  );
  assert.deepEqual(
    filterExpiryMonitorRows(rows5, 'expiring_today').map((r) => r.batch.id),
    ['b_today']
  );
  assert.deepEqual(
    filterExpiryMonitorRows(rows5, 'expiring_soon').map((r) => r.batch.id),
    ['b_soon_1d', 'b_soon_5d']
  );
  assert.deepEqual(
    filterExpiryMonitorRows(rows5, 'fresh').map((r) => r.batch.id),
    ['b_fresh_6d']
  );

  // Threshold control check: 7 days pulls 6-day batch into expiring_soon
  const rows7 = buildExpiryMonitorRows([product], batches, 7, todayIst);
  assert.deepEqual(
    filterExpiryMonitorRows(rows7, 'expiring_soon').map((r) => r.batch.id),
    ['b_soon_1d', 'b_soon_5d', 'b_fresh_6d']
  );
  assert.equal(filterExpiryMonitorRows(rows7, 'fresh').length, 0);

  // Threshold control check: 3 days pushes 5-day batch into fresh
  const rows3 = buildExpiryMonitorRows([product], batches, 3, todayIst);
  assert.deepEqual(
    filterExpiryMonitorRows(rows3, 'expiring_soon').map((r) => r.batch.id),
    ['b_soon_1d']
  );
  assert.deepEqual(
    filterExpiryMonitorRows(rows3, 'fresh').map((r) => r.batch.id),
    ['b_soon_5d', 'b_fresh_6d']
  );
}

// 3. Asia/Kolkata (UTC+05:30) timezone boundary checks (avoiding UTC off-by-one shifts)
{
  // 2026-11-26T18:29:59Z is 2026-11-26 23:59:59 IST
  const beforeIstMidnight = new Date('2026-11-26T18:29:59.000Z');
  const istDateBefore = getShopLocalDateString(beforeIstMidnight, SHOP_TIMEZONE);
  assert.equal(istDateBefore, '2026-11-26');

  // 2026-11-26T18:30:00Z is 2026-11-27 00:00:00 IST (already Nov 27 in India while UTC is still Nov 26)
  const atIstMidnight = new Date('2026-11-26T18:30:00.000Z');
  const istDateAtMidnight = getShopLocalDateString(atIstMidnight, SHOP_TIMEZONE);
  assert.equal(istDateAtMidnight, '2026-11-27');

  // Same UTC date (2026-11-26), different IST day boundaries:
  const beforeMidnightClass = classifyBatchExpiry('2026-11-27', 5, istDateBefore);
  assert.equal(beforeMidnightClass.status, 'expiring_soon');
  assert.equal(beforeMidnightClass.daysRemaining, 1);

  const atMidnightClass = classifyBatchExpiry('2026-11-27', 5, istDateAtMidnight);
  assert.equal(atMidnightClass.status, 'expiring_today');
  assert.equal(atMidnightClass.daysRemaining, 0);

  // Late evening in US/Pacific (2026-11-26T04:06:23-08:00 == 2026-11-26T12:06:23Z == 17:36:23 IST)
  const metadataMoment = new Date('2026-11-26T04:06:23-08:00');
  assert.equal(getShopLocalDateString(metadataMoment, SHOP_TIMEZONE), '2026-11-26');
  assert.equal(diffCalendarDays('2026-11-26', '2026-11-27'), 1);
}

console.log('EXPIRY_MONITOR_UNIT_TESTS_PASSED');
