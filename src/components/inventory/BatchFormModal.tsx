import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Layers, Loader2, X } from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import {
  BatchLockedQuantityError,
  createIndependentBatch,
  updateBatchSafely,
} from '@/src/services/inventoryService';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';
import { Batch, Product } from '@/src/types';
import { getShopLocalDateString } from '@/src/utils/date';
import { BatchValidationErrors, validateBatchInput } from '@/src/utils/validation';

interface BatchFormModalProps {
  open: boolean;
  products: Product[];
  initialProductId?: string;
  editingBatch?: Batch | null;
  lockProductSelection?: boolean;
  onClose: () => void;
  onSaved: (batch: Batch, isEdit: boolean) => void;
}

export function BatchFormModal({
  open,
  products,
  initialProductId,
  editingBatch = null,
  lockProductSelection = false,
  onClose,
  onSaved,
}: BatchFormModalProps) {
  const { shop } = useAuth();
  const { t } = useTranslation();

  const isEdit = Boolean(editingBatch);
  const activeProducts = useMemo(
    () => products.filter((p) => p.isActive || p.id === (editingBatch?.productId ?? initialProductId)),
    [products, editingBatch?.productId, initialProductId]
  );

  const [productId, setProductId] = useState('');
  const [quantityReceived, setQuantityReceived] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(getShopLocalDateString());
  const [expiryDate, setExpiryDate] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [supplier, setSupplier] = useState('');
  const [notes, setNotes] = useState('');

  const [errors, setErrors] = useState<BatchValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const hasDeductions = Boolean(
    editingBatch &&
      (editingBatch.quantitySold > 0 ||
        editingBatch.quantityExpired > 0 ||
        editingBatch.quantityDamagedOrRemoved > 0)
  );

  useEffect(() => {
    if (!open) return;

    setErrors({});
    setSubmitError(null);

    if (editingBatch) {
      setProductId(editingBatch.productId);
      setQuantityReceived(String(editingBatch.quantityReceived));
      setPurchaseDate(editingBatch.purchaseDate);
      setExpiryDate(editingBatch.expiryDate);
      setBatchNumber(editingBatch.batchNumber ?? '');
      setPurchasePrice(
        editingBatch.purchasePrice !== undefined ? String(editingBatch.purchasePrice) : ''
      );
      setSupplier(editingBatch.supplier ?? '');
      setNotes(editingBatch.notes ?? '');
    } else {
      const targetId = initialProductId || activeProducts[0]?.id || '';
      const targetProduct = products.find((p) => p.id === targetId);
      setProductId(targetId);
      setQuantityReceived('');
      setPurchaseDate(getShopLocalDateString());
      setExpiryDate('');
      setBatchNumber('');
      setPurchasePrice(
        targetProduct?.defaultPurchasePrice !== undefined
          ? String(targetProduct.defaultPurchasePrice)
          : ''
      );
      setSupplier(targetProduct?.supplier ?? '');
      setNotes('');
    }
  }, [open, editingBatch, initialProductId, activeProducts, products]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, onClose]);

  function handleSelectProduct(nextId: string) {
    setProductId(nextId);
    const chosen = products.find((p) => p.id === nextId);
    if (chosen) {
      if (purchasePrice.trim() === '' && chosen.defaultPurchasePrice !== undefined) {
        setPurchasePrice(String(chosen.defaultPurchasePrice));
      }
      if (supplier.trim() === '' && chosen.supplier) {
        setSupplier(chosen.supplier);
      }
    }
  }

  function mapValidationError(code?: string): string | undefined {
    if (!code) return undefined;
    switch (code) {
      case 'required':
        return t.inventory.validation.required;
      case 'too_long':
        return t.inventory.validation.tooLong;
      case 'positive_quantity':
        return t.inventory.validation.positiveQuantity;
      case 'non_negative_quantity':
        return t.inventory.validation.nonNegativeQuantity;
      case 'remaining_exceeds_received':
        return t.inventory.validation.remainingExceedsReceived;
      case 'non_negative_price':
        return t.inventory.validation.nonNegativePrice;
      case 'invalid_date':
        return t.inventory.validation.invalidDate;
      case 'expiry_before_purchase':
        return t.inventory.validation.expiryBeforePurchase;
      default:
        return t.inventory.validation.required;
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!shop || saving) return;

    setSubmitError(null);
    const parsedQty = quantityReceived.trim() === '' ? NaN : Number(quantityReceived);
    const parsedCost = purchasePrice.trim() !== '' ? Number(purchasePrice) : undefined;

    const validation = validateBatchInput({
      productId,
      batchNumber,
      quantityReceived: parsedQty,
      purchaseDate,
      expiryDate,
      purchasePrice: parsedCost,
      supplier,
      notes,
    });

    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      return;
    }

    setSaving(true);
    try {
      if (isEdit && editingBatch) {
        const updated = await updateBatchSafely(shop.id, editingBatch.id, {
          batchNumber,
          purchaseDate,
          expiryDate,
          purchasePrice: parsedCost,
          supplier,
          notes,
          quantityReceived: hasDeductions ? undefined : parsedQty,
        });
        onSaved(updated, true);
      } else {
        const chosenProduct = products.find((p) => p.id === productId);
        const created = await createIndependentBatch(shop.id, productId, {
          batchNumber,
          quantityReceived: parsedQty,
          purchaseDate,
          expiryDate,
          purchasePrice: parsedCost,
          sellingPrice: chosenProduct?.defaultSellingPrice,
          supplier,
          notes,
        });
        onSaved(created, false);
      }
    } catch (error) {
      if (error instanceof BatchLockedQuantityError) {
        setSubmitError(t.inventory.batchQuantityLockedHint);
      } else {
        const key = mapFirebaseErrorToKey(error);
        setSubmitError(t.auth.errors[key]);
      }
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  const selectedProduct = products.find((p) => p.id === productId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#26382D]/40 p-3 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-2xl border border-[#E4ECE5] bg-white shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b border-[#E4ECE5] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF3E5] text-[#315F43]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2
              id="batch-modal-title"
              className="font-display text-base sm:text-lg font-bold text-[#26382D]"
            >
              {isEdit ? t.inventory.editBatchTitle : t.inventory.addBatchTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t.actions.close}
            className="rounded-lg p-1.5 text-[#7C8A80] hover:bg-[#F7F9F6] hover:text-[#26382D] disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-4">
          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3.5 py-3 text-xs sm:text-sm text-[#B91C1C]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Product Selector */}
          <div>
            <label
              htmlFor="batch-product-select"
              className="block text-xs font-semibold text-[#26382D] mb-1.5"
            >
              {t.inventory.selectProductLabel} *
            </label>
            <select
              id="batch-product-select"
              required
              disabled={saving || isEdit || lockProductSelection}
              value={productId}
              onChange={(e) => handleSelectProduct(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D] disabled:opacity-70"
            >
              <option value="">{t.inventory.selectProductPlaceholder}</option>
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.unit})
                </option>
              ))}
            </select>
            {errors.productId && (
              <p className="mt-1 text-xs text-[#B91C1C]">{mapValidationError(errors.productId)}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Quantity Received */}
            <div>
              <label
                htmlFor="batch-qty-received"
                className="block text-xs font-semibold text-[#26382D] mb-1.5"
              >
                {t.inventory.quantityReceivedLabel}
                {selectedProduct ? ` (${selectedProduct.unit})` : ''} *
              </label>
              <input
                id="batch-qty-received"
                type="number"
                min="0.001"
                step="any"
                required
                disabled={saving || hasDeductions}
                value={quantityReceived}
                onChange={(e) => setQuantityReceived(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm font-mono-nums text-[#26382D] focus:bg-white focus:border-[#4C8A5D] disabled:opacity-60"
              />
              {hasDeductions && (
                <p className="mt-1 text-[11px] text-[#B45309]">
                  {t.inventory.batchQuantityLockedHint}
                </p>
              )}
              {errors.quantityReceived && (
                <p className="mt-1 text-xs text-[#B91C1C]">
                  {mapValidationError(errors.quantityReceived)}
                </p>
              )}
            </div>

            {/* Batch Number */}
            <div>
              <label
                htmlFor="batch-number"
                className="block text-xs font-semibold text-[#26382D] mb-1.5"
              >
                {t.inventory.batchNumberLabel}
              </label>
              <input
                id="batch-number"
                type="text"
                maxLength={64}
                disabled={saving}
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                placeholder={t.inventory.batchNumberPlaceholder}
                className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm font-mono-nums text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
              />
              {errors.batchNumber && (
                <p className="mt-1 text-xs text-[#B91C1C]">
                  {mapValidationError(errors.batchNumber)}
                </p>
              )}
            </div>

            {/* Purchase Date */}
            <div>
              <label
                htmlFor="batch-purchase-date"
                className="block text-xs font-semibold text-[#26382D] mb-1.5"
              >
                {t.inventory.purchaseDateLabel} *
              </label>
              <input
                id="batch-purchase-date"
                type="date"
                required
                disabled={saving}
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm font-mono-nums text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
              />
              {errors.purchaseDate && (
                <p className="mt-1 text-xs text-[#B91C1C]">
                  {mapValidationError(errors.purchaseDate)}
                </p>
              )}
            </div>

            {/* Expiry Date */}
            <div>
              <label
                htmlFor="batch-expiry-date"
                className="block text-xs font-semibold text-[#26382D] mb-1.5"
              >
                {t.inventory.expiryDateLabel} *
              </label>
              <input
                id="batch-expiry-date"
                type="date"
                required
                disabled={saving}
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm font-mono-nums text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
              />
              {errors.expiryDate && (
                <p className="mt-1 text-xs text-[#B91C1C]">
                  {mapValidationError(errors.expiryDate)}
                </p>
              )}
            </div>

            {/* Purchase Cost per Unit */}
            <div>
              <label
                htmlFor="batch-purchase-cost"
                className="block text-xs font-semibold text-[#26382D] mb-1.5"
              >
                {t.inventory.purchaseCostPerUnitLabel}
              </label>
              <input
                id="batch-purchase-cost"
                type="number"
                min="0"
                step="0.01"
                disabled={saving}
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm font-mono-nums text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
              />
              {errors.purchasePrice && (
                <p className="mt-1 text-xs text-[#B91C1C]">
                  {mapValidationError(errors.purchasePrice)}
                </p>
              )}
            </div>

            {/* Supplier */}
            <div>
              <label
                htmlFor="batch-supplier"
                className="block text-xs font-semibold text-[#26382D] mb-1.5"
              >
                {t.inventory.supplierLabel}
              </label>
              <input
                id="batch-supplier"
                type="text"
                maxLength={100}
                disabled={saving}
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder={t.inventory.supplierPlaceholder}
                className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="batch-notes"
              className="block text-xs font-semibold text-[#26382D] mb-1.5"
            >
              {t.inventory.notesLabel}
            </label>
            <textarea
              id="batch-notes"
              rows={2}
              maxLength={300}
              disabled={saving}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.inventory.notesPlaceholder}
              className="w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] p-3 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t border-[#E4ECE5]">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-[#E4ECE5] bg-white px-4 text-xs sm:text-sm font-semibold text-[#26382D] hover:bg-[#F7F9F6] disabled:opacity-60"
            >
              {t.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#315F43] px-5 text-xs sm:text-sm font-semibold text-white hover:bg-[#274D36] disabled:opacity-60 transition-colors"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {saving
                  ? t.actions.saving
                  : isEdit
                    ? t.actions.saveChanges
                    : t.inventory.saveBatchButton}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
