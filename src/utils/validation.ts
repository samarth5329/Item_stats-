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

  if (input.purchasePrice !== undefined && (!Number.isFinite(input.purchasePrice) || input.purchasePrice < 0)) {
    errors.purchasePrice = 'non_negative_price';
  }

  if (input.sellingPrice !== undefined && (!Number.isFinite(input.sellingPrice) || input.sellingPrice < 0)) {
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
