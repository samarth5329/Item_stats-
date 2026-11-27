import {
  collection,
  doc,
  DocumentData,
  getDocs,
  limit,
  orderBy,
  query,
  QueryDocumentSnapshot,
  runTransaction,
  serverTimestamp,
  startAfter,
  Timestamp,
  where,
} from 'firebase/firestore';
import { getFirebaseServices } from '@/src/config/firebase';
import {
  AdjustmentDirection,
  Batch,
  MovementType,
  Product,
  ReturnDisposition,
  StockMovement,
} from '@/src/types';
import { getShopLocalDateString, isValidDateString, SHOP_TIMEZONE } from '@/src/utils/date';
import { roundQuantity } from '@/src/utils/inventory';
import { handleFirestoreError, OperationType } from './firestoreErrors';

export class InsufficientStockError extends Error {
  public readonly available: number;
  public readonly requested: number;

  constructor(available: number, requested: number) {
    super(`Insufficient stock: requested ${requested}, available ${available}.`);
    this.name = 'InsufficientStockError';
    this.available = available;
    this.requested = requested;
  }
}

export class ExpiredBatchSaleError extends Error {
  public readonly expiryDate: string;

  constructor(expiryDate: string) {
    super(`Cannot sell expired batch (${expiryDate}) without authorized owner override.`);
    this.name = 'ExpiredBatchSaleError';
    this.expiryDate = expiryDate;
  }
}

export class UnauthorizedAdjustmentError extends Error {
  constructor() {
    super('Only an authorized shop owner can perform stock adjustments.');
    this.name = 'UnauthorizedAdjustmentError';
  }
}

export class UnauthorizedExpiredOverrideError extends Error {
  constructor() {
    super('Only an authorized shop owner can authorize selling expired stock.');
    this.name = 'UnauthorizedExpiredOverrideError';
  }
}

export class InvalidBatchSelectionError extends Error {
  constructor(message = 'Invalid or mismatched batch selection.') {
    super(message);
    this.name = 'InvalidBatchSelectionError';
  }
}

export class MovementValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MovementValidationError';
  }
}

function requireDbAndUser() {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase is not configured.');
  }
  const uid = services.auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Authentication required.');
  }
  return {
    db: services.db,
    uid,
    displayName: services.auth.currentUser?.displayName ?? undefined,
  };
}

function requireDb() {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase is not configured.');
  }
  return services.db;
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

export function sanitizeIdempotencyKey(rawKey?: string): string {
  const cleaned = (rawKey ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 96);
  if (cleaned.length >= 4) {
    return cleaned;
  }
  const randomSuffix = Math.random().toString(36).slice(2, 10);
  return `mov_${Date.now()}_${randomSuffix}`;
}

function mapStockMovementDoc(id: string, data: Record<string, unknown>): StockMovement {
  return {
    id,
    shopId: String(data.shopId ?? ''),
    productId: String(data.productId ?? ''),
    productName: String(data.productName ?? ''),
    batchId: typeof data.batchId === 'string' && data.batchId.length > 0 ? data.batchId : undefined,
    batchNumber:
      typeof data.batchNumber === 'string' && data.batchNumber.length > 0
        ? data.batchNumber
        : undefined,
    movementType: String(data.movementType ?? 'sale') as MovementType,
    adjustmentType:
      data.adjustmentType === 'increase' || data.adjustmentType === 'decrease'
        ? data.adjustmentType
        : undefined,
    quantity: Number(data.quantity ?? 0),
    quantityBefore: Number(data.quantityBefore ?? 0),
    quantityAfter: Number(data.quantityAfter ?? 0),
    unit: String(data.unit ?? 'pcs'),
    date: String(data.date ?? ''),
    reason: typeof data.reason === 'string' && data.reason.length > 0 ? data.reason : undefined,
    notes: typeof data.notes === 'string' && data.notes.length > 0 ? data.notes : undefined,
    supplier:
      typeof data.supplier === 'string' && data.supplier.length > 0 ? data.supplier : undefined,
    sellingPricePerUnit:
      typeof data.sellingPricePerUnit === 'number' ? data.sellingPricePerUnit : undefined,
    returnCondition:
      typeof data.returnCondition === 'string' && data.returnCondition.length > 0
        ? data.returnCondition
        : undefined,
    returnDisposition:
      data.returnDisposition === 'restock' ||
      data.returnDisposition === 'damaged_unsellable' ||
      data.returnDisposition === 'quarantine'
        ? data.returnDisposition
        : undefined,
    expiredOverrideAuthorized:
      typeof data.expiredOverrideAuthorized === 'boolean'
        ? data.expiredOverrideAuthorized
        : undefined,
    createdBy: String(data.createdBy ?? ''),
    createdByName:
      typeof data.createdByName === 'string' && data.createdByName.length > 0
        ? data.createdByName
        : undefined,
    createdAt: timestampToIso(data.createdAt),
    idempotencyKey: String(data.idempotencyKey ?? id),
  };
}

export interface RecordStockMovementInput {
  shopId: string;
  productId: string;
  batchId?: string;
  movementType: MovementType;
  adjustmentType?: AdjustmentDirection;
  returnDisposition?: ReturnDisposition;
  quantity: number;
  date: string;
  reason?: string;
  notes?: string;
  supplier?: string;
  sellingPricePerUnit?: number;
  returnCondition?: string;
  expiredOverrideAuthorized?: boolean;
  actorName?: string;
  idempotencyKey?: string;
  shopTimezone?: string;
}

function buildMovementDocument(params: {
  movementId: string;
  idempotencyKey: string;
  shopId: string;
  product: Product;
  batch?: Batch | null;
  movementType: MovementType;
  adjustmentType?: AdjustmentDirection;
  returnDisposition?: ReturnDisposition;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
  date: string;
  reason?: string;
  notes?: string;
  supplier?: string;
  sellingPricePerUnit?: number;
  returnCondition?: string;
  expiredOverrideAuthorized?: boolean;
  actorUid: string;
  actorName?: string;
}): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: params.movementId,
    shopId: params.shopId,
    productId: params.product.id,
    productName: params.product.name.slice(0, 120),
    movementType: params.movementType,
    quantity: params.quantity,
    quantityBefore: params.quantityBefore,
    quantityAfter: params.quantityAfter,
    unit: params.product.unit.slice(0, 24),
    date: params.date,
    createdBy: params.actorUid,
    createdAt: serverTimestamp(),
    idempotencyKey: params.idempotencyKey,
  };

  if (params.batch) {
    payload.batchId = params.batch.id;
    const resolvedBatchNum =
      params.batch.batchNumber?.trim() || `B-${params.batch.id.slice(-5).toUpperCase()}`;
    payload.batchNumber = resolvedBatchNum.slice(0, 64);
  }
  if (params.adjustmentType) {
    payload.adjustmentType = params.adjustmentType;
  }
  if (params.returnDisposition) {
    payload.returnDisposition = params.returnDisposition;
  }
  const cleanReason = params.reason?.trim().slice(0, 200);
  if (cleanReason) {
    payload.reason = cleanReason;
  }
  const cleanNotes = params.notes?.trim().slice(0, 300);
  if (cleanNotes) {
    payload.notes = cleanNotes;
  }
  const cleanSupplier = params.supplier?.trim().slice(0, 100);
  if (cleanSupplier) {
    payload.supplier = cleanSupplier;
  }
  if (
    params.sellingPricePerUnit !== undefined &&
    Number.isFinite(params.sellingPricePerUnit) &&
    params.sellingPricePerUnit >= 0
  ) {
    payload.sellingPricePerUnit = roundQuantity(params.sellingPricePerUnit);
  }
  const cleanReturnCond = params.returnCondition?.trim().slice(0, 120);
  if (cleanReturnCond) {
    payload.returnCondition = cleanReturnCond;
  }
  if (params.expiredOverrideAuthorized) {
    payload.expiredOverrideAuthorized = true;
  }
  const cleanActorName = params.actorName?.trim().slice(0, 100);
  if (cleanActorName) {
    payload.createdByName = cleanActorName;
  }

  return payload;
}

/**
 * Executes an atomic stock movement and updates the associated batch inside a single
 * Firestore transaction with idempotency protection.
 */
export async function recordStockMovement(
  input: RecordStockMovementInput
): Promise<StockMovement> {
  const { db, uid, displayName } = requireDbAndUser();
  const cleanQuantity = roundQuantity(input.quantity);
  if (!Number.isFinite(cleanQuantity) || cleanQuantity <= 0) {
    throw new MovementValidationError('Quantity must be greater than zero.');
  }
  if (!isValidDateString(input.date)) {
    throw new MovementValidationError('Invalid movement date.');
  }

  const cleanReason = input.reason?.trim() ?? '';
  if (
    (input.movementType === 'adjustment' ||
      input.movementType === 'damaged' ||
      input.movementType === 'supplier_return') &&
    !cleanReason
  ) {
    throw new MovementValidationError('A reason is required for this movement type.');
  }
  if (input.movementType === 'adjustment' && !input.adjustmentType) {
    throw new MovementValidationError('Adjustment direction is required.');
  }
  if (input.movementType === 'customer_return' && !input.returnDisposition) {
    throw new MovementValidationError('Return disposition is required.');
  }

  const requiresBatch =
    input.movementType !== 'customer_return' || input.returnDisposition === 'restock';
  if (requiresBatch && !input.batchId?.trim()) {
    throw new InvalidBatchSelectionError('A valid batch must be selected for this operation.');
  }

  const movementId = sanitizeIdempotencyKey(input.idempotencyKey);
  const movementRef = doc(db, 'shops', input.shopId, 'stockMovements', movementId);
  const memberRef = doc(db, 'shops', input.shopId, 'members', uid);
  const shopRef = doc(db, 'shops', input.shopId);
  const productRef = doc(db, 'shops', input.shopId, 'products', input.productId);
  const batchRef = input.batchId
    ? doc(db, 'shops', input.shopId, 'batches', input.batchId)
    : null;

  const todayInShopTz = getShopLocalDateString(new Date(), input.shopTimezone || SHOP_TIMEZONE);

  try {
    return await runTransaction(db, async (tx) => {
      // 1. Idempotency check FIRST inside transaction
      const existingMovementSnap = await tx.get(movementRef);
      if (existingMovementSnap.exists()) {
        return mapStockMovementDoc(
          existingMovementSnap.id,
          existingMovementSnap.data() as Record<string, unknown>
        );
      }

      // 2. Read membership, shop, product, and optional batch BEFORE any writes
      const [memberSnap, shopSnap, productSnap, batchSnap] = await Promise.all([
        tx.get(memberRef),
        tx.get(shopRef),
        tx.get(productRef),
        batchRef ? tx.get(batchRef) : Promise.resolve(null),
      ]);

      if (!memberSnap.exists() || memberSnap.data()?.active !== true) {
        throw new Error('permission-denied');
      }

      const isOwner = shopSnap.exists() && shopSnap.data()?.ownerUid === uid;
      if (input.movementType === 'adjustment' && !isOwner) {
        throw new UnauthorizedAdjustmentError();
      }

      if (!productSnap.exists()) {
        throw new MovementValidationError('Product does not exist in this shop.');
      }
      const productData = productSnap.data() as Record<string, unknown>;
      if (String(productData.shopId ?? '') !== input.shopId) {
        throw new MovementValidationError('Product belongs to a different shop.');
      }
      const product: Product = {
        id: productSnap.id,
        shopId: String(productData.shopId ?? ''),
        name: String(productData.name ?? ''),
        normalizedName: String(productData.normalizedName ?? ''),
        category: String(productData.category ?? ''),
        unit: String(productData.unit ?? 'pcs'),
        isActive: productData.isActive !== false,
        createdAt: timestampToIso(productData.createdAt),
        updatedAt: timestampToIso(productData.updatedAt),
      };

      let batch: Batch | null = null;
      if (batchRef) {
        if (!batchSnap || !batchSnap.exists()) {
          throw new InvalidBatchSelectionError('Selected batch does not exist in this shop.');
        }
        const bData = batchSnap.data() as Record<string, unknown>;
        if (String(bData.shopId ?? '') !== input.shopId) {
          throw new InvalidBatchSelectionError('Batch belongs to a different shop.');
        }
        if (String(bData.productId ?? '') !== input.productId) {
          throw new InvalidBatchSelectionError('Selected batch does not belong to this product.');
        }
        batch = {
          id: batchSnap.id,
          shopId: String(bData.shopId ?? ''),
          productId: String(bData.productId ?? ''),
          batchNumber:
            typeof bData.batchNumber === 'string' && bData.batchNumber.length > 0
              ? bData.batchNumber
              : undefined,
          quantityReceived: Number(bData.quantityReceived ?? 0),
          quantityRemaining: Number(bData.quantityRemaining ?? 0),
          quantitySold: Number(bData.quantitySold ?? 0),
          quantityExpired: Number(bData.quantityExpired ?? 0),
          quantityDamagedOrRemoved: Number(bData.quantityDamagedOrRemoved ?? 0),
          purchaseDate: String(bData.purchaseDate ?? ''),
          expiryDate: String(bData.expiryDate ?? ''),
          isActive: bData.isActive !== false,
          createdAt: timestampToIso(bData.createdAt),
          updatedAt: timestampToIso(bData.updatedAt),
        };
      }

      // 3. Validate expiry, available stock, and compute before/after quantities
      let quantityBefore = batch ? batch.quantityRemaining : 0;
      let quantityAfter = quantityBefore;
      let shouldUpdateBatch = false;
      const batchUpdatePayload: Record<string, unknown> = {
        lastMovementId: movementId,
        updatedAt: serverTimestamp(),
      };

      const isDeduction =
        input.movementType === 'sale' ||
        input.movementType === 'damaged' ||
        input.movementType === 'expired_removal' ||
        input.movementType === 'supplier_return' ||
        (input.movementType === 'adjustment' && input.adjustmentType === 'decrease');

      const isIncrease =
        (input.movementType === 'adjustment' && input.adjustmentType === 'increase') ||
        (input.movementType === 'customer_return' && input.returnDisposition === 'restock');

      if (isDeduction) {
        if (!batch) {
          throw new InvalidBatchSelectionError();
        }
        if (batch.quantityRemaining <= 0 || cleanQuantity > batch.quantityRemaining) {
          throw new InsufficientStockError(batch.quantityRemaining, cleanQuantity);
        }

        if (input.movementType === 'sale' && batch.expiryDate < todayInShopTz) {
          if (!input.expiredOverrideAuthorized) {
            throw new ExpiredBatchSaleError(batch.expiryDate);
          }
          if (!isOwner) {
            throw new UnauthorizedExpiredOverrideError();
          }
          if (!cleanReason) {
            throw new MovementValidationError('An override reason is required to sell expired stock.');
          }
        }

        quantityBefore = batch.quantityRemaining;
        quantityAfter = roundQuantity(batch.quantityRemaining - cleanQuantity);
        if (quantityAfter < 0) {
          throw new InsufficientStockError(batch.quantityRemaining, cleanQuantity);
        }

        batchUpdatePayload.quantityRemaining = quantityAfter;
        if (input.movementType === 'sale') {
          batchUpdatePayload.quantitySold = roundQuantity(batch.quantitySold + cleanQuantity);
        } else if (input.movementType === 'expired_removal') {
          batchUpdatePayload.quantityExpired = roundQuantity(
            batch.quantityExpired + cleanQuantity
          );
        } else if (
          input.movementType === 'damaged' ||
          input.movementType === 'supplier_return'
        ) {
          batchUpdatePayload.quantityDamagedOrRemoved = roundQuantity(
            batch.quantityDamagedOrRemoved + cleanQuantity
          );
        }
        shouldUpdateBatch = true;
      } else if (isIncrease) {
        if (!batch) {
          throw new InvalidBatchSelectionError();
        }
        quantityBefore = batch.quantityRemaining;
        quantityAfter = roundQuantity(batch.quantityRemaining + cleanQuantity);
        batchUpdatePayload.quantityRemaining = quantityAfter;
        shouldUpdateBatch = true;
      } else {
        // customer_return with 'damaged_unsellable' or 'quarantine':
        // Must NOT enter sellable inventory automatically
        quantityBefore = batch ? batch.quantityRemaining : 0;
        quantityAfter = quantityBefore;
        shouldUpdateBatch = false;
      }

      const actorName = input.actorName || displayName || String(memberSnap.data()?.displayName ?? '');
      const movementPayload = buildMovementDocument({
        movementId,
        idempotencyKey: movementId,
        shopId: input.shopId,
        product,
        batch,
        movementType: input.movementType,
        adjustmentType: input.adjustmentType,
        returnDisposition: input.returnDisposition,
        quantity: cleanQuantity,
        quantityBefore,
        quantityAfter,
        date: input.date,
        reason: input.reason,
        notes: input.notes,
        supplier: input.supplier,
        sellingPricePerUnit: input.sellingPricePerUnit,
        returnCondition: input.returnCondition,
        expiredOverrideAuthorized: input.expiredOverrideAuthorized,
        actorUid: uid,
        actorName,
      });

      tx.set(movementRef, movementPayload);
      if (shouldUpdateBatch && batchRef) {
        tx.update(batchRef, batchUpdatePayload);
      }

      return {
        id: movementId,
        shopId: input.shopId,
        productId: product.id,
        productName: product.name,
        batchId: batch?.id,
        batchNumber:
          batch ? batch.batchNumber || `B-${batch.id.slice(-5).toUpperCase()}` : undefined,
        movementType: input.movementType,
        adjustmentType: input.adjustmentType,
        quantity: cleanQuantity,
        quantityBefore,
        quantityAfter,
        unit: product.unit,
        date: input.date,
        reason: cleanReason || undefined,
        notes: input.notes?.trim() || undefined,
        supplier: input.supplier?.trim() || undefined,
        sellingPricePerUnit: input.sellingPricePerUnit,
        returnCondition: input.returnCondition?.trim() || undefined,
        returnDisposition: input.returnDisposition,
        expiredOverrideAuthorized: input.expiredOverrideAuthorized || undefined,
        createdBy: uid,
        createdByName: actorName || undefined,
        createdAt: new Date().toISOString(),
        idempotencyKey: movementId,
      };
    });
  } catch (error) {
    if (
      error instanceof InsufficientStockError ||
      error instanceof ExpiredBatchSaleError ||
      error instanceof UnauthorizedAdjustmentError ||
      error instanceof UnauthorizedExpiredOverrideError ||
      error instanceof InvalidBatchSelectionError ||
      error instanceof MovementValidationError
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `shops/${input.shopId}/stockMovements/${movementId}`);
  }
}

export interface MultiBatchFEFOAllocationEntry {
  batchId: string;
  quantity: number;
}

export interface RecordMultiBatchFEFOSaleInput {
  shopId: string;
  productId: string;
  allocations: MultiBatchFEFOAllocationEntry[];
  date: string;
  sellingPricePerUnit?: number;
  notes?: string;
  actorName?: string;
  idempotencyKey?: string;
  shopTimezone?: string;
}

/**
 * Atomically executes an explicit multi-batch FEFO sale allocation inside a single Firestore transaction.
 * Either every allocated batch & movement succeeds together, or all changes roll back.
 */
export async function recordMultiBatchFEFOSale(
  input: RecordMultiBatchFEFOSaleInput
): Promise<StockMovement[]> {
  const { db, uid, displayName } = requireDbAndUser();

  if (!isValidDateString(input.date)) {
    throw new MovementValidationError('Invalid movement date.');
  }
  if (input.allocations.length === 0) {
    throw new MovementValidationError('At least one batch allocation is required.');
  }

  const baseKey = sanitizeIdempotencyKey(input.idempotencyKey);
  const memberRef = doc(db, 'shops', input.shopId, 'members', uid);
  const productRef = doc(db, 'shops', input.shopId, 'products', input.productId);
  const todayInShopTz = getShopLocalDateString(new Date(), input.shopTimezone || SHOP_TIMEZONE);

  try {
    return await runTransaction(db, async (tx) => {
      const movementRefs = input.allocations.map((_, idx) =>
        doc(db, 'shops', input.shopId, 'stockMovements', `${baseKey}_b${idx}`)
      );
      const batchRefs = input.allocations.map((alloc) =>
        doc(db, 'shops', input.shopId, 'batches', alloc.batchId)
      );

      // Read everything upfront before any writes
      const [memberSnap, productSnap, existingMovementSnaps, batchSnaps] = await Promise.all([
        tx.get(memberRef),
        tx.get(productRef),
        Promise.all(movementRefs.map((ref) => tx.get(ref))),
        Promise.all(batchRefs.map((ref) => tx.get(ref))),
      ]);

      // Idempotency: if already committed, return stored movements cleanly
      if (existingMovementSnaps.every((s) => s.exists())) {
        return existingMovementSnaps.map((s) =>
          mapStockMovementDoc(s.id, s.data() as Record<string, unknown>)
        );
      }

      if (!memberSnap.exists() || memberSnap.data()?.active !== true) {
        throw new Error('permission-denied');
      }
      if (!productSnap.exists()) {
        throw new MovementValidationError('Product does not exist in this shop.');
      }

      const productData = productSnap.data() as Record<string, unknown>;
      if (String(productData.shopId ?? '') !== input.shopId) {
        throw new MovementValidationError('Product belongs to a different shop.');
      }
      const product: Product = {
        id: productSnap.id,
        shopId: String(productData.shopId ?? ''),
        name: String(productData.name ?? ''),
        normalizedName: String(productData.normalizedName ?? ''),
        category: String(productData.category ?? ''),
        unit: String(productData.unit ?? 'pcs'),
        isActive: productData.isActive !== false,
        createdAt: timestampToIso(productData.createdAt),
        updatedAt: timestampToIso(productData.updatedAt),
      };

      const actorName = input.actorName || displayName || String(memberSnap.data()?.displayName ?? '');
      const createdMovements: StockMovement[] = [];
      const seenBatchIds = new Set<string>();

      // Validate all batches first before mutating
      const validatedEntries: Array<{
        movementId: string;
        movementRef: ReturnType<typeof doc>;
        batchRef: ReturnType<typeof doc>;
        batch: Batch;
        qty: number;
        qtyBefore: number;
        qtyAfter: number;
      }> = [];

      for (let i = 0; i < input.allocations.length; i += 1) {
        const alloc = input.allocations[i];
        const qty = roundQuantity(alloc.quantity);
        if (!Number.isFinite(qty) || qty <= 0) {
          throw new MovementValidationError('Allocation quantity must be greater than zero.');
        }
        if (seenBatchIds.has(alloc.batchId)) {
          throw new InvalidBatchSelectionError('Duplicate batch in FEFO allocation.');
        }
        seenBatchIds.add(alloc.batchId);

        const batchSnap = batchSnaps[i];
        if (!batchSnap.exists()) {
          throw new InvalidBatchSelectionError('Allocated batch does not exist.');
        }
        const bData = batchSnap.data() as Record<string, unknown>;
        if (
          String(bData.shopId ?? '') !== input.shopId ||
          String(bData.productId ?? '') !== input.productId
        ) {
          throw new InvalidBatchSelectionError('Allocated batch does not match product or shop.');
        }

        const batch: Batch = {
          id: batchSnap.id,
          shopId: String(bData.shopId ?? ''),
          productId: String(bData.productId ?? ''),
          batchNumber:
            typeof bData.batchNumber === 'string' && bData.batchNumber.length > 0
              ? bData.batchNumber
              : undefined,
          quantityReceived: Number(bData.quantityReceived ?? 0),
          quantityRemaining: Number(bData.quantityRemaining ?? 0),
          quantitySold: Number(bData.quantitySold ?? 0),
          quantityExpired: Number(bData.quantityExpired ?? 0),
          quantityDamagedOrRemoved: Number(bData.quantityDamagedOrRemoved ?? 0),
          purchaseDate: String(bData.purchaseDate ?? ''),
          expiryDate: String(bData.expiryDate ?? ''),
          isActive: bData.isActive !== false,
          createdAt: timestampToIso(bData.createdAt),
          updatedAt: timestampToIso(bData.updatedAt),
        };

        if (batch.expiryDate < todayInShopTz) {
          throw new ExpiredBatchSaleError(batch.expiryDate);
        }
        if (qty > batch.quantityRemaining) {
          throw new InsufficientStockError(batch.quantityRemaining, qty);
        }

        const qtyAfter = roundQuantity(batch.quantityRemaining - qty);
        validatedEntries.push({
          movementId: movementRefs[i].id,
          movementRef: movementRefs[i],
          batchRef: batchRefs[i],
          batch,
          qty,
          qtyBefore: batch.quantityRemaining,
          qtyAfter,
        });
      }

      // Commit all batch updates + movement writes together atomically
      for (const entry of validatedEntries) {
        const movementPayload = buildMovementDocument({
          movementId: entry.movementId,
          idempotencyKey: entry.movementId,
          shopId: input.shopId,
          product,
          batch: entry.batch,
          movementType: 'sale',
          quantity: entry.qty,
          quantityBefore: entry.qtyBefore,
          quantityAfter: entry.qtyAfter,
          date: input.date,
          notes: input.notes,
          sellingPricePerUnit: input.sellingPricePerUnit,
          actorUid: uid,
          actorName,
        });

        tx.set(entry.movementRef, movementPayload);
        tx.update(entry.batchRef, {
          quantityRemaining: entry.qtyAfter,
          quantitySold: roundQuantity(entry.batch.quantitySold + entry.qty),
          lastMovementId: entry.movementId,
          updatedAt: serverTimestamp(),
        });

        createdMovements.push({
          id: entry.movementId,
          shopId: input.shopId,
          productId: product.id,
          productName: product.name,
          batchId: entry.batch.id,
          batchNumber:
            entry.batch.batchNumber || `B-${entry.batch.id.slice(-5).toUpperCase()}`,
          movementType: 'sale',
          quantity: entry.qty,
          quantityBefore: entry.qtyBefore,
          quantityAfter: entry.qtyAfter,
          unit: product.unit,
          date: input.date,
          notes: input.notes?.trim() || undefined,
          sellingPricePerUnit: input.sellingPricePerUnit,
          createdBy: uid,
          createdByName: actorName || undefined,
          createdAt: new Date().toISOString(),
          idempotencyKey: entry.movementId,
        });
      }

      return createdMovements;
    });
  } catch (error) {
    if (
      error instanceof InsufficientStockError ||
      error instanceof ExpiredBatchSaleError ||
      error instanceof InvalidBatchSelectionError ||
      error instanceof MovementValidationError
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `shops/${input.shopId}/stockMovements/${baseKey}`);
  }
}

export interface StockMovementPageResult {
  movements: StockMovement[];
  nextCursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

export async function fetchStockMovementsPage(
  shopId: string,
  pageSize = 30,
  cursor?: QueryDocumentSnapshot<DocumentData> | null,
  sortDirection: 'desc' | 'asc' = 'desc'
): Promise<StockMovementPageResult> {
  const db = requireDb();
  const path = `shops/${shopId}/stockMovements`;
  try {
    const baseRef = collection(db, 'shops', shopId, 'stockMovements');
    const q = cursor
      ? query(
          baseRef,
          where('shopId', '==', shopId),
          orderBy('createdAt', sortDirection),
          startAfter(cursor),
          limit(pageSize + 1)
        )
      : query(
          baseRef,
          where('shopId', '==', shopId),
          orderBy('createdAt', sortDirection),
          limit(pageSize + 1)
        );

    const snapshot = await getDocs(q);
    const hasMore = snapshot.docs.length > pageSize;
    const slicedDocs = hasMore ? snapshot.docs.slice(0, pageSize) : snapshot.docs;
    const movements = slicedDocs.map((docSnap) =>
      mapStockMovementDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
    const nextCursor = hasMore ? slicedDocs[slicedDocs.length - 1] : null;
    return { movements, nextCursor, hasMore };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMovementsForProduct(
  shopId: string,
  productId: string
): Promise<StockMovement[]> {
  const db = requireDb();
  const path = `shops/${shopId}/stockMovements`;
  try {
    const q = query(
      collection(db, 'shops', shopId, 'stockMovements'),
      where('shopId', '==', shopId),
      where('productId', '==', productId)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) =>
        mapStockMovementDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

/**
 * Fetches all stock movements for the shop for Analytics & Insights calculations.
 */
export async function fetchAllShopStockMovements(
  shopId: string
): Promise<StockMovement[]> {
  const db = requireDb();
  const path = `shops/${shopId}/stockMovements`;
  try {
    const q = query(
      collection(db, 'shops', shopId, 'stockMovements'),
      where('shopId', '==', shopId)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) =>
        mapStockMovementDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}
