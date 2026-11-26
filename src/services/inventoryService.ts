import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseServices } from '@/src/config/firebase';
import { Batch, Product } from '@/src/types';
import { normalizeProductName } from '@/src/utils/format';
import { roundQuantity } from '@/src/utils/inventory';
import { handleFirestoreError, OperationType } from './firestoreErrors';

export class DuplicateBarcodeError extends Error {
  public readonly existingProduct: Product;

  constructor(existingProduct: Product) {
    super(`A product with barcode "${existingProduct.barcode ?? ''}" already exists in this shop.`);
    this.name = 'DuplicateBarcodeError';
    this.existingProduct = existingProduct;
  }
}

export class BatchHasStockError extends Error {
  constructor() {
    super('Cannot delete a batch that still has remaining stock.');
    this.name = 'BatchHasStockError';
  }
}

export class BatchLockedQuantityError extends Error {
  constructor() {
    super('Batch quantity cannot be edited after stock deductions have been recorded.');
    this.name = 'BatchLockedQuantityError';
  }
}

export class ProductHasStockError extends Error {
  constructor() {
    super('Cannot delete a product that still has remaining stock in active batches.');
    this.name = 'ProductHasStockError';
  }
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

function mapProductDoc(id: string, data: Record<string, unknown>): Product {
  return {
    id,
    shopId: String(data.shopId ?? ''),
    name: String(data.name ?? ''),
    normalizedName: String(data.normalizedName ?? ''),
    barcode: typeof data.barcode === 'string' && data.barcode.length > 0 ? data.barcode : undefined,
    brand: typeof data.brand === 'string' && data.brand.length > 0 ? data.brand : undefined,
    category: String(data.category ?? ''),
    unit: String(data.unit ?? 'pcs'),
    packageSize:
      typeof data.packageSize === 'string' && data.packageSize.length > 0
        ? data.packageSize
        : undefined,
    imageUrl: typeof data.imageUrl === 'string' && data.imageUrl.length > 0 ? data.imageUrl : undefined,
    defaultPurchasePrice:
      typeof data.defaultPurchasePrice === 'number' ? data.defaultPurchasePrice : undefined,
    defaultSellingPrice:
      typeof data.defaultSellingPrice === 'number' ? data.defaultSellingPrice : undefined,
    minStockThreshold:
      typeof data.minStockThreshold === 'number' ? data.minStockThreshold : undefined,
    supplier: typeof data.supplier === 'string' && data.supplier.length > 0 ? data.supplier : undefined,
    isActive: data.isActive !== false,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function mapBatchDoc(id: string, data: Record<string, unknown>): Batch {
  return {
    id,
    shopId: String(data.shopId ?? ''),
    productId: String(data.productId ?? ''),
    batchNumber:
      typeof data.batchNumber === 'string' && data.batchNumber.length > 0
        ? data.batchNumber
        : undefined,
    quantityReceived: Number(data.quantityReceived ?? 0),
    quantityRemaining: Number(data.quantityRemaining ?? 0),
    quantitySold: Number(data.quantitySold ?? 0),
    quantityExpired: Number(data.quantityExpired ?? 0),
    quantityDamagedOrRemoved: Number(data.quantityDamagedOrRemoved ?? 0),
    purchaseDate: String(data.purchaseDate ?? ''),
    expiryDate: String(data.expiryDate ?? ''),
    purchasePrice: typeof data.purchasePrice === 'number' ? data.purchasePrice : undefined,
    sellingPrice: typeof data.sellingPrice === 'number' ? data.sellingPrice : undefined,
    supplier: typeof data.supplier === 'string' && data.supplier.length > 0 ? data.supplier : undefined,
    storageLocation:
      typeof data.storageLocation === 'string' && data.storageLocation.length > 0
        ? data.storageLocation
        : undefined,
    notes: typeof data.notes === 'string' && data.notes.length > 0 ? data.notes : undefined,
    isActive: data.isActive !== false,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export interface ProductPayloadInput {
  name: string;
  barcode?: string;
  brand?: string;
  category: string;
  unit: string;
  packageSize?: string;
  imageUrl?: string;
  defaultPurchasePrice?: number;
  defaultSellingPrice?: number;
  minStockThreshold?: number;
  supplier?: string;
  isActive?: boolean;
}

export interface BatchPayloadInput {
  batchNumber?: string;
  quantityReceived: number;
  purchaseDate: string;
  expiryDate: string;
  purchasePrice?: number;
  sellingPrice?: number;
  supplier?: string;
  notes?: string;
}

function buildProductWriteFields(shopId: string, productId: string, input: ProductPayloadInput) {
  const cleanName = input.name.trim().slice(0, 120);
  const cleanNormalized = normalizeProductName(cleanName).slice(0, 120);
  const cleanCategory = input.category.trim().slice(0, 60);
  const cleanUnit = input.unit.trim().slice(0, 24);
  const cleanBarcode = input.barcode?.trim().slice(0, 64) ?? '';
  const cleanBrand = input.brand?.trim().slice(0, 80) ?? '';
  const cleanPackageSize = input.packageSize?.trim().slice(0, 40) ?? '';
  const cleanImageUrl = input.imageUrl?.trim().slice(0, 500) ?? '';
  const cleanSupplier = input.supplier?.trim().slice(0, 100) ?? '';

  const payload: Record<string, unknown> = {
    id: productId,
    shopId,
    name: cleanName,
    normalizedName: cleanNormalized,
    category: cleanCategory,
    unit: cleanUnit,
    isActive: input.isActive !== false,
    barcode: cleanBarcode,
    brand: cleanBrand,
    packageSize: cleanPackageSize,
    imageUrl: cleanImageUrl,
    supplier: cleanSupplier,
  };

  if (input.defaultPurchasePrice !== undefined && Number.isFinite(input.defaultPurchasePrice)) {
    payload.defaultPurchasePrice = Math.max(0, roundQuantity(input.defaultPurchasePrice));
  }
  if (input.defaultSellingPrice !== undefined && Number.isFinite(input.defaultSellingPrice)) {
    payload.defaultSellingPrice = Math.max(0, roundQuantity(input.defaultSellingPrice));
  }
  if (input.minStockThreshold !== undefined && Number.isFinite(input.minStockThreshold)) {
    payload.minStockThreshold = Math.max(0, roundQuantity(input.minStockThreshold));
  }

  return payload;
}

function buildBatchWriteFields(
  shopId: string,
  batchId: string,
  productId: string,
  input: BatchPayloadInput
) {
  const qty = roundQuantity(input.quantityReceived);
  const payload: Record<string, unknown> = {
    id: batchId,
    shopId,
    productId,
    batchNumber: input.batchNumber?.trim().slice(0, 64) ?? '',
    quantityReceived: qty,
    quantityRemaining: qty,
    quantitySold: 0,
    quantityExpired: 0,
    quantityDamagedOrRemoved: 0,
    purchaseDate: input.purchaseDate.trim().slice(0, 10),
    expiryDate: input.expiryDate.trim().slice(0, 10),
    supplier: input.supplier?.trim().slice(0, 100) ?? '',
    notes: input.notes?.trim().slice(0, 300) ?? '',
    isActive: true,
  };

  if (input.purchasePrice !== undefined && Number.isFinite(input.purchasePrice)) {
    payload.purchasePrice = Math.max(0, roundQuantity(input.purchasePrice));
  }
  if (input.sellingPrice !== undefined && Number.isFinite(input.sellingPrice)) {
    payload.sellingPrice = Math.max(0, roundQuantity(input.sellingPrice));
  }

  return payload;
}

export interface ProductPageResult {
  products: Product[];
  nextCursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

export async function fetchShopProductsPage(
  shopId: string,
  pageSize = 50,
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<ProductPageResult> {
  const db = requireDb();
  const path = `shops/${shopId}/products`;
  try {
    const baseRef = collection(db, 'shops', shopId, 'products');
    const q = cursor
      ? query(
          baseRef,
          where('shopId', '==', shopId),
          orderBy('createdAt', 'desc'),
          startAfter(cursor),
          limit(pageSize + 1)
        )
      : query(
          baseRef,
          where('shopId', '==', shopId),
          orderBy('createdAt', 'desc'),
          limit(pageSize + 1)
        );

    const snapshot = await getDocs(q);
    const hasMore = snapshot.docs.length > pageSize;
    const slicedDocs = hasMore ? snapshot.docs.slice(0, pageSize) : snapshot.docs;
    const products = slicedDocs.map((docSnap) =>
      mapProductDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
    const nextCursor = hasMore ? slicedDocs[slicedDocs.length - 1] : null;
    return { products, nextCursor, hasMore };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllShopProducts(shopId: string): Promise<Product[]> {
  const allProducts: Product[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  let hasMore = true;

  while (hasMore) {
    const page = await fetchShopProductsPage(shopId, 100, cursor);
    allProducts.push(...page.products);
    cursor = page.nextCursor;
    hasMore = page.hasMore && cursor !== null;
  }

  return allProducts;
}

export async function fetchAllShopBatches(shopId: string): Promise<Batch[]> {
  const db = requireDb();
  const path = `shops/${shopId}/batches`;
  try {
    const q = query(
      collection(db, 'shops', shopId, 'batches'),
      where('shopId', '==', shopId),
      orderBy('expiryDate', 'asc')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) =>
      mapBatchDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getProductById(shopId: string, productId: string): Promise<Product | null> {
  const db = requireDb();
  const path = `shops/${shopId}/products/${productId}`;
  try {
    const snap = await getDoc(doc(db, 'shops', shopId, 'products', productId));
    if (!snap.exists()) return null;
    return mapProductDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchBatchesForProduct(shopId: string, productId: string): Promise<Batch[]> {
  const db = requireDb();
  const path = `shops/${shopId}/batches`;
  try {
    const q = query(
      collection(db, 'shops', shopId, 'batches'),
      where('shopId', '==', shopId),
      where('productId', '==', productId)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => mapBatchDoc(docSnap.id, docSnap.data() as Record<string, unknown>))
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function findDuplicateBarcodeProduct(
  shopId: string,
  barcode: string,
  excludeProductId?: string
): Promise<Product | null> {
  const cleanBarcode = barcode.trim();
  if (!cleanBarcode) return null;

  const db = requireDb();
  const path = `shops/${shopId}/products`;
  try {
    const q = query(
      collection(db, 'shops', shopId, 'products'),
      where('shopId', '==', shopId),
      where('barcode', '==', cleanBarcode)
    );
    const snapshot = await getDocs(q);
    for (const docSnap of snapshot.docs) {
      if (excludeProductId && docSnap.id === excludeProductId) {
        continue;
      }
      return mapProductDoc(docSnap.id, docSnap.data() as Record<string, unknown>);
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createProductWithOptionalBatch(
  shopId: string,
  productInput: ProductPayloadInput,
  initialBatchInput?: BatchPayloadInput
): Promise<{ product: Product; batch?: Batch }> {
  const db = requireDb();

  const cleanBarcode = productInput.barcode?.trim() ?? '';
  if (cleanBarcode.length > 0) {
    const duplicate = await findDuplicateBarcodeProduct(shopId, cleanBarcode);
    if (duplicate) {
      throw new DuplicateBarcodeError(duplicate);
    }
  }

  const productsCol = collection(db, 'shops', shopId, 'products');
  const productRef = doc(productsCol);
  const productId = productRef.id;
  const productPayload = {
    ...buildProductWriteFields(shopId, productId, productInput),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  let batchRef: ReturnType<typeof doc> | null = null;
  let batchId: string | null = null;
  const wb = writeBatch(db);
  wb.set(productRef, productPayload);

  if (initialBatchInput) {
    const batchesCol = collection(db, 'shops', shopId, 'batches');
    batchRef = doc(batchesCol);
    batchId = batchRef.id;
    const batchPayload = {
      ...buildBatchWriteFields(shopId, batchId, productId, initialBatchInput),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    wb.set(batchRef, batchPayload);
  }

  try {
    await wb.commit();
    const productSnap = await getDoc(productRef);
    const createdProduct = mapProductDoc(
      productId,
      (productSnap.data() ?? {}) as Record<string, unknown>
    );

    let createdBatch: Batch | undefined;
    if (batchRef && batchId) {
      const batchSnap = await getDoc(batchRef);
      createdBatch = mapBatchDoc(batchId, (batchSnap.data() ?? {}) as Record<string, unknown>);
    }

    return { product: createdProduct, batch: createdBatch };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `shops/${shopId}/products/${productId}`);
  }
}

export async function updateShopProduct(
  shopId: string,
  productId: string,
  updates: ProductPayloadInput
): Promise<Product> {
  const db = requireDb();
  const cleanBarcode = updates.barcode?.trim() ?? '';
  if (cleanBarcode.length > 0) {
    const duplicate = await findDuplicateBarcodeProduct(shopId, cleanBarcode, productId);
    if (duplicate) {
      throw new DuplicateBarcodeError(duplicate);
    }
  }

  const productRef = doc(db, 'shops', shopId, 'products', productId);
  const path = `shops/${shopId}/products/${productId}`;
  const cleanName = updates.name.trim().slice(0, 120);

  const updatePayload: Record<string, unknown> = {
    name: cleanName,
    normalizedName: normalizeProductName(cleanName).slice(0, 120),
    category: updates.category.trim().slice(0, 60),
    unit: updates.unit.trim().slice(0, 24),
    barcode: cleanBarcode.slice(0, 64),
    brand: updates.brand?.trim().slice(0, 80) ?? '',
    packageSize: updates.packageSize?.trim().slice(0, 40) ?? '',
    imageUrl: updates.imageUrl?.trim().slice(0, 500) ?? '',
    supplier: updates.supplier?.trim().slice(0, 100) ?? '',
    isActive: updates.isActive !== false,
    updatedAt: serverTimestamp(),
  };

  if (updates.defaultPurchasePrice !== undefined && Number.isFinite(updates.defaultPurchasePrice)) {
    updatePayload.defaultPurchasePrice = Math.max(0, roundQuantity(updates.defaultPurchasePrice));
  } else {
    updatePayload.defaultPurchasePrice = deleteField();
  }
  if (updates.defaultSellingPrice !== undefined && Number.isFinite(updates.defaultSellingPrice)) {
    updatePayload.defaultSellingPrice = Math.max(0, roundQuantity(updates.defaultSellingPrice));
  } else {
    updatePayload.defaultSellingPrice = deleteField();
  }
  if (updates.minStockThreshold !== undefined && Number.isFinite(updates.minStockThreshold)) {
    updatePayload.minStockThreshold = Math.max(0, roundQuantity(updates.minStockThreshold));
  } else {
    updatePayload.minStockThreshold = deleteField();
  }

  try {
    await updateDoc(productRef, updatePayload);
    const snap = await getDoc(productRef);
    return mapProductDoc(snap.id, (snap.data() ?? {}) as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setProductActiveState(
  shopId: string,
  productId: string,
  isActive: boolean
): Promise<Product> {
  const db = requireDb();
  const productRef = doc(db, 'shops', shopId, 'products', productId);
  const path = `shops/${shopId}/products/${productId}`;
  try {
    await updateDoc(productRef, {
      isActive,
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(productRef);
    return mapProductDoc(snap.id, (snap.data() ?? {}) as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProductSafely(shopId: string, productId: string): Promise<void> {
  const db = requireDb();
  const batches = await fetchBatchesForProduct(shopId, productId);
  const hasRemaining = batches.some((b) => b.quantityRemaining > 0);
  if (hasRemaining) {
    throw new ProductHasStockError();
  }

  const wb = writeBatch(db);
  for (const batch of batches) {
    wb.delete(doc(db, 'shops', shopId, 'batches', batch.id));
  }
  wb.delete(doc(db, 'shops', shopId, 'products', productId));

  try {
    await wb.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `shops/${shopId}/products/${productId}`);
  }
}

export async function createIndependentBatch(
  shopId: string,
  productId: string,
  input: BatchPayloadInput
): Promise<Batch> {
  const db = requireDb();
  const batchesCol = collection(db, 'shops', shopId, 'batches');
  const batchRef = doc(batchesCol);
  const batchId = batchRef.id;
  const path = `shops/${shopId}/batches/${batchId}`;

  const payload = {
    ...buildBatchWriteFields(shopId, batchId, productId, input),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const wb = writeBatch(db);
    wb.set(batchRef, payload);
    await wb.commit();
    const snap = await getDoc(batchRef);
    return mapBatchDoc(batchId, (snap.data() ?? {}) as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface BatchUpdateInput {
  batchNumber?: string;
  purchaseDate: string;
  expiryDate: string;
  purchasePrice?: number;
  supplier?: string;
  notes?: string;
  quantityReceived?: number;
}

export async function updateBatchSafely(
  shopId: string,
  batchId: string,
  updates: BatchUpdateInput
): Promise<Batch> {
  const db = requireDb();
  const batchRef = doc(db, 'shops', shopId, 'batches', batchId);
  const path = `shops/${shopId}/batches/${batchId}`;

  let existingSnap;
  try {
    existingSnap = await getDoc(batchRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!existingSnap.exists()) {
    throw new Error('Batch not found.');
  }

  const existing = mapBatchDoc(existingSnap.id, existingSnap.data() as Record<string, unknown>);
  const hasDeductions =
    existing.quantitySold > 0 ||
    existing.quantityExpired > 0 ||
    existing.quantityDamagedOrRemoved > 0;

  const updatePayload: Record<string, unknown> = {
    batchNumber: updates.batchNumber?.trim().slice(0, 64) ?? '',
    purchaseDate: updates.purchaseDate.trim().slice(0, 10),
    expiryDate: updates.expiryDate.trim().slice(0, 10),
    supplier: updates.supplier?.trim().slice(0, 100) ?? '',
    notes: updates.notes?.trim().slice(0, 300) ?? '',
    updatedAt: serverTimestamp(),
  };

  if (updates.purchasePrice !== undefined && Number.isFinite(updates.purchasePrice)) {
    updatePayload.purchasePrice = Math.max(0, roundQuantity(updates.purchasePrice));
  } else {
    updatePayload.purchasePrice = deleteField();
  }

  if (
    updates.quantityReceived !== undefined &&
    roundQuantity(updates.quantityReceived) !== existing.quantityReceived
  ) {
    if (hasDeductions) {
      throw new BatchLockedQuantityError();
    }
    const cleanQty = roundQuantity(updates.quantityReceived);
    updatePayload.quantityReceived = cleanQty;
    updatePayload.quantityRemaining = cleanQty;
  }

  try {
    await updateDoc(batchRef, updatePayload);
    const updatedSnap = await getDoc(batchRef);
    return mapBatchDoc(updatedSnap.id, (updatedSnap.data() ?? {}) as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEmptyBatchSafely(shopId: string, batchId: string): Promise<void> {
  const db = requireDb();
  const batchRef = doc(db, 'shops', shopId, 'batches', batchId);
  const path = `shops/${shopId}/batches/${batchId}`;

  let snap;
  try {
    snap = await getDoc(batchRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) return;
  const data = snap.data() as Record<string, unknown>;
  if (Number(data.quantityRemaining ?? 0) > 0) {
    throw new BatchHasStockError();
  }

  try {
    await deleteDoc(batchRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
