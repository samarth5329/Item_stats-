import { diffCalendarDays, isValidDateString } from './date';

export interface ProductBatchValidationInput {
  name: string;
  quantityReceived: number;
  purchasePrice?: number;
  sellingPrice?: number;
  purchaseDate: string;
  expiryDate: string;
}

export interface ValidationErrors {
  name?: string;
  quantityReceived?: string;
  purchasePrice?: string;
  sellingPrice?: string;
  purchaseDate?: string;
  expiryDate?: string;
}

export function validateProductBatchInput(input: ProductBatchValidationInput): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!input.name.trim()) {
    errors.name = 'required';
  }

  if (!Number.isFinite(input.quantityReceived) || input.quantityReceived <= 0) {
    errors.quantityReceived = 'positive_quantity';
  }

  if (
    input.purchasePrice !== undefined &&
    (!Number.isFinite(input.purchasePrice) || input.purchasePrice < 0)
  ) {
    errors.purchasePrice = 'non_negative_price';
  }

  if (
    input.sellingPrice !== undefined &&
    (!Number.isFinite(input.sellingPrice) || input.sellingPrice < 0)
  ) {
    errors.sellingPrice = 'non_negative_price';
  }

  if (!isValidDateString(input.purchaseDate)) {
    errors.purchaseDate = 'invalid_date';
  }

  if (!isValidDateString(input.expiryDate)) {
    errors.expiryDate = 'invalid_date';
  }

  if (
    isValidDateString(input.purchaseDate) &&
    isValidDateString(input.expiryDate) &&
    diffCalendarDays(input.purchaseDate, input.expiryDate) < 0
  ) {
    errors.expiryDate = 'expiry_before_purchase';
  }

  return errors;
}

export interface ProductValidationInput {
  name: string;
  category: string;
  unit: string;
  barcode?: string;
  brand?: string;
  packageSize?: string;
  imageUrl?: string;
  defaultPurchasePrice?: number;
  defaultSellingPrice?: number;
  minStockThreshold?: number;
}

export type ProductValidationErrorCode =
  | 'required'
  | 'too_long'
  | 'non_negative_price'
  | 'non_negative_threshold'
  | 'invalid_url';

export type ProductValidationErrors = Partial<
  Record<keyof ProductValidationInput, ProductValidationErrorCode>
>;

export function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateProductInput(input: ProductValidationInput): ProductValidationErrors {
  const errors: ProductValidationErrors = {};
  const cleanName = input.name.trim();
  const cleanCategory = input.category.trim();
  const cleanUnit = input.unit.trim();

  if (!cleanName) {
    errors.name = 'required';
  } else if (cleanName.length > 120) {
    errors.name = 'too_long';
  }

  if (!cleanCategory) {
    errors.category = 'required';
  } else if (cleanCategory.length > 60) {
    errors.category = 'too_long';
  }

  if (!cleanUnit) {
    errors.unit = 'required';
  } else if (cleanUnit.length > 24) {
    errors.unit = 'too_long';
  }

  if (input.barcode && input.barcode.trim().length > 64) {
    errors.barcode = 'too_long';
  }

  if (input.brand && input.brand.trim().length > 80) {
    errors.brand = 'too_long';
  }

  if (input.packageSize && input.packageSize.trim().length > 40) {
    errors.packageSize = 'too_long';
  }

  if (input.imageUrl && input.imageUrl.trim().length > 0) {
    const cleanUrl = input.imageUrl.trim();
    if (cleanUrl.length > 500 || !isValidHttpUrl(cleanUrl)) {
      errors.imageUrl = 'invalid_url';
    }
  }

  if (
    input.defaultPurchasePrice !== undefined &&
    (!Number.isFinite(input.defaultPurchasePrice) || input.defaultPurchasePrice < 0)
  ) {
    errors.defaultPurchasePrice = 'non_negative_price';
  }

  if (
    input.defaultSellingPrice !== undefined &&
    (!Number.isFinite(input.defaultSellingPrice) || input.defaultSellingPrice < 0)
  ) {
    errors.defaultSellingPrice = 'non_negative_price';
  }

  if (
    input.minStockThreshold !== undefined &&
    (!Number.isFinite(input.minStockThreshold) || input.minStockThreshold < 0)
  ) {
    errors.minStockThreshold = 'non_negative_threshold';
  }

  return errors;
}

export interface BatchValidationInput {
  productId: string;
  batchNumber?: string;
  quantityReceived: number;
  quantityRemaining?: number;
  purchaseDate: string;
  expiryDate: string;
  purchasePrice?: number;
  supplier?: string;
  notes?: string;
}

export type BatchValidationErrorCode =
  | 'required'
  | 'too_long'
  | 'positive_quantity'
  | 'non_negative_quantity'
  | 'remaining_exceeds_received'
  | 'non_negative_price'
  | 'invalid_date'
  | 'expiry_before_purchase';

export type BatchValidationErrors = Partial<
  Record<keyof BatchValidationInput, BatchValidationErrorCode>
>;

export function validateBatchInput(input: BatchValidationInput): BatchValidationErrors {
  const errors: BatchValidationErrors = {};

  if (!input.productId.trim()) {
    errors.productId = 'required';
  }

  if (!Number.isFinite(input.quantityReceived) || input.quantityReceived <= 0) {
    errors.quantityReceived = 'positive_quantity';
  }

  if (input.quantityRemaining !== undefined) {
    if (!Number.isFinite(input.quantityRemaining) || input.quantityRemaining < 0) {
      errors.quantityRemaining = 'non_negative_quantity';
    } else if (
      Number.isFinite(input.quantityReceived) &&
      input.quantityRemaining > input.quantityReceived
    ) {
      errors.quantityRemaining = 'remaining_exceeds_received';
    }
  }

  if (
    input.purchasePrice !== undefined &&
    (!Number.isFinite(input.purchasePrice) || input.purchasePrice < 0)
  ) {
    errors.purchasePrice = 'non_negative_price';
  }

  if (!isValidDateString(input.purchaseDate)) {
    errors.purchaseDate = 'invalid_date';
  }

  if (!isValidDateString(input.expiryDate)) {
    errors.expiryDate = 'invalid_date';
  }

  if (
    isValidDateString(input.purchaseDate) &&
    isValidDateString(input.expiryDate) &&
    diffCalendarDays(input.purchaseDate, input.expiryDate) < 0
  ) {
    errors.expiryDate = 'expiry_before_purchase';
  }

  if (input.batchNumber && input.batchNumber.trim().length > 64) {
    errors.batchNumber = 'too_long';
  }

  if (input.supplier && input.supplier.trim().length > 100) {
    errors.supplier = 'too_long';
  }

  if (input.notes && input.notes.trim().length > 300) {
    errors.notes = 'too_long';
  }

  return errors;
}

export type StockMovementValidationErrorCode =
  | 'required'
  | 'too_long'
  | 'positive_quantity'
  | 'insufficient_stock'
  | 'non_negative_price'
  | 'invalid_date'
  | 'batch_required'
  | 'reason_required'
  | 'expired_override_reason_required';

export interface StockMovementValidationInput {
  productId: string;
  batchId?: string;
  movementType: 'sale' | 'damaged' | 'expired_removal' | 'supplier_return' | 'customer_return' | 'adjustment';
  adjustmentType?: 'increase' | 'decrease';
  returnDisposition?: 'restock' | 'damaged_unsellable' | 'quarantine';
  quantity: number;
  availableStock?: number;
  date: string;
  reason?: string;
  notes?: string;
  supplier?: string;
  sellingPricePerUnit?: number;
  returnCondition?: string;
  expiredOverrideAuthorized?: boolean;
  isMultiBatchFEFO?: boolean;
}

export type StockMovementValidationErrors = Partial<
  Record<
    | 'productId'
    | 'batchId'
    | 'quantity'
    | 'date'
    | 'reason'
    | 'notes'
    | 'supplier'
    | 'sellingPricePerUnit'
    | 'returnCondition'
    | 'returnDisposition'
    | 'adjustmentType',
    StockMovementValidationErrorCode
  >
>;

export function validateStockMovementInput(
  input: StockMovementValidationInput
): StockMovementValidationErrors {
  const errors: StockMovementValidationErrors = {};

  if (!input.productId.trim()) {
    errors.productId = 'required';
  }

  const requiresBatch =
    input.movementType !== 'customer_return'
      ? !input.isMultiBatchFEFO
      : input.returnDisposition === 'restock';

  if (requiresBatch && (!input.batchId || !input.batchId.trim())) {
    errors.batchId = 'batch_required';
  }

  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    errors.quantity = 'positive_quantity';
  } else {
    const isDeduction =
      input.movementType === 'sale' ||
      input.movementType === 'damaged' ||
      input.movementType === 'expired_removal' ||
      input.movementType === 'supplier_return' ||
      (input.movementType === 'adjustment' && input.adjustmentType === 'decrease');

    if (
      isDeduction &&
      input.availableStock !== undefined &&
      Number.isFinite(input.availableStock) &&
      input.quantity > input.availableStock
    ) {
      errors.quantity = 'insufficient_stock';
    }
  }

  if (!isValidDateString(input.date)) {
    errors.date = 'invalid_date';
  }

  if (input.movementType === 'customer_return' && !input.returnDisposition) {
    errors.returnDisposition = 'required';
  }

  if (input.movementType === 'adjustment' && !input.adjustmentType) {
    errors.adjustmentType = 'required';
  }

  const cleanReason = input.reason?.trim() ?? '';
  if (
    (input.movementType === 'adjustment' ||
      input.movementType === 'damaged' ||
      input.movementType === 'supplier_return') &&
    !cleanReason
  ) {
    errors.reason = 'reason_required';
  } else if (
    input.movementType === 'sale' &&
    input.expiredOverrideAuthorized &&
    !cleanReason
  ) {
    errors.reason = 'expired_override_reason_required';
  } else if (cleanReason.length > 200) {
    errors.reason = 'too_long';
  }

  if (input.notes && input.notes.trim().length > 300) {
    errors.notes = 'too_long';
  }

  if (input.supplier && input.supplier.trim().length > 100) {
    errors.supplier = 'too_long';
  }

  if (input.returnCondition && input.returnCondition.trim().length > 120) {
    errors.returnCondition = 'too_long';
  }

  if (
    input.sellingPricePerUnit !== undefined &&
    (!Number.isFinite(input.sellingPricePerUnit) || input.sellingPricePerUnit < 0)
  ) {
    errors.sellingPricePerUnit = 'non_negative_price';
  }

  return errors;
}
