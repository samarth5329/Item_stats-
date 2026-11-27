import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';
import {
  ExpiredBatchSaleError,
  InsufficientStockError,
  InvalidBatchSelectionError,
  MovementValidationError,
  recordMultiBatchFEFOSale,
  recordStockMovement,
  sanitizeIdempotencyKey,
  UnauthorizedAdjustmentError,
  UnauthorizedExpiredOverrideError,
} from '@/src/services/stockMovementService';
import {
  AdjustmentDirection,
  Batch,
  MovementType,
  Product,
  ReturnDisposition,
  StockMovement,
} from '@/src/types';
import {
  classifyBatchExpiry,
  DEFAULT_WARNING_DAYS,
  formatShopDisplayDate,
  getShopLocalDateString,
  SHOP_TIMEZONE,
} from '@/src/utils/date';
import { formatINR, formatNumber } from '@/src/utils/format';
import {
  computeFEFOAllocation,
  getNonExpiredAvailableBatches,
  getRecommendedFEFOBatch,
  roundQuantity,
  sortBatchesFEFO,
} from '@/src/utils/inventory';
import {
  StockMovementValidationErrors,
  validateStockMovementInput,
} from '@/src/utils/validation';
import { ExpiryStatusBadge } from './StatusBadges';

interface StockMovementModalProps {
  open: boolean;
  product: Product;
  batches: Batch[];
  initialMovementType?: MovementType;
  initialBatchId?: string;
  onClose: () => void;
  onCompleted: (movements: StockMovement[]) => void;
}

const MOVEMENT_TYPES_ORDER: MovementType[] = [
  'sale',
  'damaged',
  'expired_removal',
  'supplier_return',
  'customer_return',
  'adjustment',
];

function createAttemptKey(): string {
  return sanitizeIdempotencyKey(
    `mov_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );
}

export function StockMovementModal({
  open,
  product,
  batches,
  initialMovementType = 'sale',
  initialBatchId,
  onClose,
  onCompleted,
}: StockMovementModalProps) {
  const { firebaseUser, userProfile, shop, member } = useAuth();
  const { t, language } = useTranslation();

  const isOwner = Boolean(
    shop && firebaseUser && (shop.ownerUid === firebaseUser.uid || member?.role === 'owner')
  );
  const warningDays = shop?.settings.warningPeriodDays ?? DEFAULT_WARNING_DAYS;
  const shopTimeZone = shop?.settings.timezone || SHOP_TIMEZONE;
  const todayInShopTz = getShopLocalDateString(new Date(), shopTimeZone);

  const [movementType, setMovementType] = useState<MovementType>(initialMovementType);
  const [batchId, setBatchId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [date, setDate] = useState(todayInShopTz);
  const [sellingPricePerUnit, setSellingPricePerUnit] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [supplier, setSupplier] = useState('');
  const [returnCondition, setReturnCondition] = useState('');
  const [returnDisposition, setReturnDisposition] = useState<ReturnDisposition>('quarantine');
  const [adjustmentType, setAdjustmentType] = useState<AdjustmentDirection>('decrease');
  const [expiredOverrideAuthorized, setExpiredOverrideAuthorized] = useState(false);
  const [useMultiBatchFEFO, setUseMultiBatchFEFO] = useState(false);

  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [errors, setErrors] = useState<StockMovementValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(createAttemptKey);

  const activeBatchesSorted = useMemo(() => {
    return batches
      .filter((b) => b.isActive && b.productId === product.id)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  }, [batches, product.id]);

  const fefoAvailableBatches = useMemo(
    () => sortBatchesFEFO(activeBatchesSorted),
    [activeBatchesSorted]
  );

  const nonExpiredAvailableBatches = useMemo(
    () => getNonExpiredAvailableBatches(activeBatchesSorted, todayInShopTz),
    [activeBatchesSorted, todayInShopTz]
  );

  const recommendedBatch = useMemo(
    () => getRecommendedFEFOBatch(activeBatchesSorted, todayInShopTz),
    [activeBatchesSorted, todayInShopTz]
  );

  const eligibleBatchesForMode = useMemo(() => {
    if (movementType === 'adjustment') {
      return adjustmentType === 'decrease' ? fefoAvailableBatches : activeBatchesSorted;
    }
    if (movementType === 'customer_return') {
      return activeBatchesSorted;
    }
    return fefoAvailableBatches;
  }, [movementType, adjustmentType, fefoAvailableBatches, activeBatchesSorted]);

  function resolveDefaultBatchId(type: MovementType, requestedBatchId?: string): string {
    if (requestedBatchId) {
      const found = activeBatchesSorted.find((b) => b.id === requestedBatchId);
      if (found) {
        if (type === 'customer_return' || type === 'adjustment' || found.quantityRemaining > 0) {
          return found.id;
        }
      }
    }
    if (type === 'sale') {
      return (
        getRecommendedFEFOBatch(activeBatchesSorted, todayInShopTz)?.id ??
        fefoAvailableBatches[0]?.id ??
        ''
      );
    }
    if (type === 'customer_return') {
      return '';
    }
    if (type === 'adjustment') {
      return fefoAvailableBatches[0]?.id ?? activeBatchesSorted[0]?.id ?? '';
    }
    return fefoAvailableBatches[0]?.id ?? '';
  }

  useEffect(() => {
    if (!open) return;
    const safeType =
      initialMovementType === 'adjustment' && !isOwner ? 'sale' : initialMovementType;
    setMovementType(safeType);
    setBatchId(resolveDefaultBatchId(safeType, initialBatchId));
    setQuantity('');
    setDate(getShopLocalDateString(new Date(), shopTimeZone));
    setSellingPricePerUnit(
      product.defaultSellingPrice !== undefined ? String(product.defaultSellingPrice) : ''
    );
    setReason('');
    setNotes('');
    setSupplier(product.supplier ?? '');
    setReturnCondition('');
    setReturnDisposition('quarantine');
    setAdjustmentType('decrease');
    setExpiredOverrideAuthorized(false);
    setUseMultiBatchFEFO(false);
    setStep('form');
    setErrors({});
    setSubmitError(null);
    setIdempotencyKey(createAttemptKey());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMovementType, initialBatchId, product.id]);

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

  const selectedBatch = useMemo(
    () => activeBatchesSorted.find((b) => b.id === batchId) ?? null,
    [activeBatchesSorted, batchId]
  );

  const selectedBatchExpired = Boolean(
    selectedBatch && selectedBatch.expiryDate < todayInShopTz
  );

  const parsedQuantity = quantity.trim() === '' ? NaN : Number(quantity);
  const fefoAllocationPlan = useMemo(() => {
    if (movementType !== 'sale' || !Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
      return { allocations: [], totalAllocated: 0, fulfilled: false, shortfall: 0 };
    }
    return computeFEFOAllocation(activeBatchesSorted, parsedQuantity, todayInShopTz);
  }, [movementType, activeBatchesSorted, parsedQuantity, todayInShopTz]);

  const showMultiBatchFEFOToggle =
    movementType === 'sale' &&
    nonExpiredAvailableBatches.length > 1 &&
    Number.isFinite(parsedQuantity) &&
    parsedQuantity > 0 &&
    (!selectedBatch || parsedQuantity > selectedBatch.quantityRemaining) &&
    fefoAllocationPlan.fulfilled;

  function handleSelectMovementType(nextType: MovementType) {
    if (nextType === 'adjustment' && !isOwner) return;
    setMovementType(nextType);
    setErrors({});
    setSubmitError(null);
    setStep('form');
    setExpiredOverrideAuthorized(false);
    setUseMultiBatchFEFO(false);
    const nextBatchId = resolveDefaultBatchId(nextType);
    setBatchId(nextBatchId);
    const nextBatch = activeBatchesSorted.find((b) => b.id === nextBatchId);
    if (nextType === 'supplier_return') {
      setSupplier(nextBatch?.supplier || product.supplier || '');
    }
    setIdempotencyKey(createAttemptKey());
  }

  function handleSelectBatch(nextBatchId: string) {
    setBatchId(nextBatchId);
    setExpiredOverrideAuthorized(false);
    setUseMultiBatchFEFO(false);
    setErrors((prev) => ({ ...prev, batchId: undefined, quantity: undefined }));
    setSubmitError(null);
    const found = activeBatchesSorted.find((b) => b.id === nextBatchId);
    if (movementType === 'supplier_return' && found?.supplier && !supplier.trim()) {
      setSupplier(found.supplier);
    }
    setIdempotencyKey(createAttemptKey());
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
      case 'insufficient_stock':
        return t.movements.validation.insufficientStock;
      case 'non_negative_price':
        return t.inventory.validation.nonNegativePrice;
      case 'invalid_date':
        return t.inventory.validation.invalidDate;
      case 'batch_required':
        return t.movements.validation.batchRequired;
      case 'reason_required':
        return t.movements.validation.reasonRequired;
      case 'expired_override_reason_required':
        return t.movements.validation.expiredOverrideReasonRequired;
      default:
        return t.inventory.validation.required;
    }
  }

  const remainingAfterPreview = useMemo(() => {
    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) return null;
    const cleanQty = roundQuantity(parsedQuantity);
    if (movementType === 'customer_return') {
      if (returnDisposition !== 'restock') {
        return selectedBatch ? selectedBatch.quantityRemaining : 0;
      }
      return selectedBatch ? roundQuantity(selectedBatch.quantityRemaining + cleanQty) : null;
    }
    if (movementType === 'adjustment' && adjustmentType === 'increase') {
      return selectedBatch ? roundQuantity(selectedBatch.quantityRemaining + cleanQty) : null;
    }
    if (useMultiBatchFEFO && movementType === 'sale') {
      const totalNonExpired = nonExpiredAvailableBatches.reduce(
        (sum, b) => sum + b.quantityRemaining,
        0
      );
      return roundQuantity(Math.max(0, totalNonExpired - cleanQty));
    }
    if (!selectedBatch) return null;
    return roundQuantity(Math.max(0, selectedBatch.quantityRemaining - cleanQty));
  }, [
    parsedQuantity,
    movementType,
    returnDisposition,
    adjustmentType,
    selectedBatch,
    useMultiBatchFEFO,
    nonExpiredAvailableBatches,
  ]);

  function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSubmitError(null);

    if (movementType === 'adjustment' && !isOwner) {
      setSubmitError(t.movements.messages.unauthorizedAdjustment);
      return;
    }

    const parsedPrice =
      sellingPricePerUnit.trim() !== '' ? Number(sellingPricePerUnit) : undefined;

    const isUsingMultiFEFO = movementType === 'sale' && useMultiBatchFEFO;
    const validation = validateStockMovementInput({
      productId: product.id,
      batchId: batchId || undefined,
      movementType,
      adjustmentType: movementType === 'adjustment' ? adjustmentType : undefined,
      returnDisposition: movementType === 'customer_return' ? returnDisposition : undefined,
      quantity: parsedQuantity,
      availableStock: isUsingMultiFEFO ? undefined : selectedBatch?.quantityRemaining,
      date,
      reason,
      notes,
      supplier,
      sellingPricePerUnit: parsedPrice,
      returnCondition,
      expiredOverrideAuthorized:
        movementType === 'sale' && selectedBatchExpired && expiredOverrideAuthorized,
      isMultiBatchFEFO: isUsingMultiFEFO,
    });

    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      return;
    }

    if (isUsingMultiFEFO && !fefoAllocationPlan.fulfilled) {
      setSubmitError(t.movements.fefo.shortfallError);
      return;
    }

    if (movementType === 'sale' && !isUsingMultiFEFO && selectedBatchExpired) {
      if (!isOwner) {
        setSubmitError(t.movements.messages.unauthorizedExpiredOverride);
        return;
      }
      if (!expiredOverrideAuthorized) {
        setSubmitError(t.movements.messages.expiredBlocked);
        return;
      }
    }

    setStep('confirm');
  }

  async function handleConfirmAndCommit() {
    if (!shop || saving) return;
    setSaving(true);
    setSubmitError(null);

    const actorName = userProfile?.displayName || firebaseUser?.displayName || shop.ownerName;
    const parsedPrice =
      sellingPricePerUnit.trim() !== '' ? Number(sellingPricePerUnit) : undefined;

    try {
      if (movementType === 'sale' && useMultiBatchFEFO) {
        const movements = await recordMultiBatchFEFOSale({
          shopId: shop.id,
          productId: product.id,
          allocations: fefoAllocationPlan.allocations.map((item) => ({
            batchId: item.batch.id,
            quantity: item.quantity,
          })),
          date,
          sellingPricePerUnit: parsedPrice,
          notes: notes.trim() || undefined,
          actorName,
          idempotencyKey,
          shopTimezone: shopTimeZone,
        });
        onCompleted(movements);
      } else {
        const movement = await recordStockMovement({
          shopId: shop.id,
          productId: product.id,
          batchId: batchId || undefined,
          movementType,
          adjustmentType: movementType === 'adjustment' ? adjustmentType : undefined,
          returnDisposition: movementType === 'customer_return' ? returnDisposition : undefined,
          quantity: roundQuantity(parsedQuantity),
          date,
          reason: reason.trim() || undefined,
          notes: notes.trim() || undefined,
          supplier: supplier.trim() || undefined,
          sellingPricePerUnit: movementType === 'sale' ? parsedPrice : undefined,
          returnCondition:
            movementType === 'customer_return' ? returnCondition.trim() || undefined : undefined,
          expiredOverrideAuthorized:
            movementType === 'sale' && selectedBatchExpired && expiredOverrideAuthorized,
          actorName,
          idempotencyKey,
          shopTimezone: shopTimeZone,
        });
        onCompleted([movement]);
      }
    } catch (err) {
      if (err instanceof InsufficientStockError) {
        setSubmitError(t.movements.messages.insufficientStock);
      } else if (err instanceof ExpiredBatchSaleError) {
        setSubmitError(t.movements.messages.expiredBlocked);
      } else if (err instanceof UnauthorizedAdjustmentError) {
        setSubmitError(t.movements.messages.unauthorizedAdjustment);
      } else if (err instanceof UnauthorizedExpiredOverrideError) {
        setSubmitError(t.movements.messages.unauthorizedExpiredOverride);
      } else if (err instanceof InvalidBatchSelectionError) {
        setSubmitError(t.movements.messages.invalidBatch);
      } else if (err instanceof MovementValidationError) {
        setSubmitError(err.message);
      } else {
        const key = mapFirebaseErrorToKey(err);
        setSubmitError(t.auth.errors[key]);
      }
      setStep('form');
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  const isReasonRequired =
    movementType === 'adjustment' ||
    movementType === 'damaged' ||
    movementType === 'supplier_return' ||
    (movementType === 'sale' && selectedBatchExpired && expiredOverrideAuthorized);

  const selectedBatchDisplay = selectedBatch
    ? `${selectedBatch.batchNumber || `B-${selectedBatch.id.slice(-5).toUpperCase()}`} (${formatShopDisplayDate(selectedBatch.expiryDate, language)})`
    : t.movements.fields.unknownBatchOption;

  const isBatchRequired =
    movementType !== 'customer_return'
      ? !(movementType === 'sale' && useMultiBatchFEFO)
      : returnDisposition === 'restock';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#26382D]/40 p-3 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-movement-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl border border-[#E4ECE5] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E4ECE5] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF3E5] text-[#315F43]">
              <ArrowRightLeft className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="stock-movement-modal-title"
                className="font-display text-base sm:text-lg font-bold text-[#26382D] truncate"
              >
                {step === 'confirm' ? t.movements.confirmModalTitle : t.movements.modalTitle}
              </h2>
              <p className="text-xs text-[#7C8A80] truncate">{product.name}</p>
            </div>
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

        {step === 'form' ? (
          <form onSubmit={handleReviewSubmit} className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5">
            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3.5 py-3 text-xs sm:text-sm text-[#B91C1C]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Movement Type Selector */}
            <div>
              <span className="block text-xs font-semibold text-[#26382D] mb-2">
                {t.movements.fields.movementType}
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {MOVEMENT_TYPES_ORDER.map((typeOption) => {
                  const locked = typeOption === 'adjustment' && !isOwner;
                  const active = movementType === typeOption;
                  return (
                    <button
                      key={typeOption}
                      type="button"
                      disabled={saving || locked}
                      onClick={() => handleSelectMovementType(typeOption)}
                      className={`flex items-center justify-between gap-1.5 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[#315F43] bg-[#EAF3E5] text-[#315F43]'
                          : locked
                            ? 'border-[#E4ECE5] bg-[#F7F9F6] text-[#9CA3AF] cursor-not-allowed'
                            : 'border-[#E4ECE5] bg-white text-[#26382D] hover:bg-[#F7F9F6]'
                      }`}
                    >
                      <span className="truncate">{t.movements.types[typeOption]}</span>
                      {typeOption === 'adjustment' && (
                        <span className="shrink-0 rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-[#54675A] border border-[#E4ECE5]">
                          {t.movements.messages.ownerOnlyBadge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Adjustment Direction */}
            {movementType === 'adjustment' && (
              <div>
                <span className="block text-xs font-semibold text-[#26382D] mb-2">
                  {t.movements.fields.adjustmentDirection} *
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['decrease', 'increase'] as AdjustmentDirection[]).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setAdjustmentType(dir);
                        setErrors((prev) => ({ ...prev, quantity: undefined }));
                        setIdempotencyKey(createAttemptKey());
                      }}
                      className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                        adjustmentType === dir
                          ? 'border-[#315F43] bg-[#EAF3E5] text-[#315F43]'
                          : 'border-[#E4ECE5] bg-white text-[#26382D] hover:bg-[#F7F9F6]'
                      }`}
                    >
                      {t.movements.adjustmentDirections[dir]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Customer Return Disposition */}
            {movementType === 'customer_return' && (
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#26382D]">
                  {t.movements.fields.returnDisposition} *
                </span>
                <div className="space-y-2">
                  {(['quarantine', 'damaged_unsellable', 'restock'] as ReturnDisposition[]).map(
                    (disp) => {
                      const active = returnDisposition === disp;
                      return (
                        <label
                          key={disp}
                          className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors ${
                            active
                              ? 'border-[#315F43] bg-[#EAF3E5]/50'
                              : 'border-[#E4ECE5] bg-white hover:bg-[#F7F9F6]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="return-disposition"
                            value={disp}
                            checked={active}
                            disabled={saving}
                            onChange={() => {
                              setReturnDisposition(disp);
                              if (disp === 'restock' && !batchId && activeBatchesSorted[0]) {
                                setBatchId(activeBatchesSorted[0].id);
                              }
                              setErrors((prev) => ({ ...prev, batchId: undefined }));
                              setIdempotencyKey(createAttemptKey());
                            }}
                            className="mt-0.5 h-4 w-4 text-[#315F43] focus:ring-[#4C8A5D]"
                          />
                          <div className="text-xs">
                            <div className="font-semibold text-[#26382D]">
                              {t.movements.returnDispositions[disp]}
                            </div>
                            <div className="text-[#7C8A80] mt-0.5">
                              {t.movements.dispositionHints[disp]}
                            </div>
                          </div>
                        </label>
                      );
                    }
                  )}
                </div>
              </div>
            )}

            {/* Batch Selector */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="movement-batch-select"
                  className="block text-xs font-semibold text-[#26382D]"
                >
                  {movementType === 'customer_return' && returnDisposition !== 'restock'
                    ? t.movements.fields.originalBatchOptional
                    : `${t.movements.fields.batch}${isBatchRequired ? ' *' : ''}`}
                </label>
                {movementType === 'sale' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#315F43]">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>{t.movements.fefo.hint}</span>
                  </span>
                )}
              </div>

              {eligibleBatchesForMode.length === 0 && isBatchRequired ? (
                <div className="rounded-xl border border-[#FCD34D] bg-[#FEF3C7]/60 px-3.5 py-3 text-xs text-[#92400E]">
                  {t.movements.messages.noBatchesAvailable}
                </div>
              ) : (
                <>
                  <select
                    id="movement-batch-select"
                    disabled={saving || (movementType === 'sale' && useMultiBatchFEFO)}
                    value={batchId}
                    onChange={(e) => handleSelectBatch(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D] disabled:opacity-60"
                  >
                    {movementType === 'customer_return' && returnDisposition !== 'restock' ? (
                      <option value="">{t.movements.fields.unknownBatchOption}</option>
                    ) : (
                      <option value="">{t.movements.fields.batch}...</option>
                    )}
                    {eligibleBatchesForMode.map((b) => {
                      const bCode = b.batchNumber || `B-${b.id.slice(-5).toUpperCase()}`;
                      const isRec = movementType === 'sale' && recommendedBatch?.id === b.id;
                      const expText = formatShopDisplayDate(b.expiryDate, language);
                      const availText = `${formatNumber(b.quantityRemaining, language)} ${product.unit}`;
                      return (
                        <option key={b.id} value={b.id}>
                          {bCode} · {expText} · {availText}
                          {b.supplier ? ` · ${b.supplier}` : ''}
                          {isRec ? ` (${t.movements.fefo.recommendedBadge})` : ''}
                        </option>
                      );
                    })}
                  </select>

                  {selectedBatch && !(movementType === 'sale' && useMultiBatchFEFO) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 py-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-nums font-bold text-[#26382D]">
                          {selectedBatch.batchNumber || `B-${selectedBatch.id.slice(-5).toUpperCase()}`}
                        </span>
                        <ExpiryStatusBadge
                          status={classifyBatchExpiry(selectedBatch.expiryDate, warningDays, todayInShopTz).status}
                        />
                        {movementType === 'sale' && recommendedBatch?.id === selectedBatch.id && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#EAF3E5] px-2 py-0.5 text-[11px] font-semibold text-[#315F43] border border-[#B7D7BD]">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            <span>{t.movements.fefo.recommendedBadge}</span>
                          </span>
                        )}
                      </div>
                      <div className="text-[#54675A] tabular-nums">
                        {t.table.remainingQty}:{' '}
                        <strong className="text-[#26382D]">
                          {formatNumber(selectedBatch.quantityRemaining, language)} {product.unit}
                        </strong>
                        {selectedBatch.supplier ? ` · ${selectedBatch.supplier}` : ''}
                      </div>
                    </div>
                  )}
                </>
              )}

              {errors.batchId && (
                <p className="text-xs text-[#B91C1C]">{mapValidationError(errors.batchId)}</p>
              )}
            </div>

            {/* Expired Batch Sale Warning & Owner Override */}
            {movementType === 'sale' && !useMultiBatchFEFO && selectedBatchExpired && (
              <div className="rounded-xl border border-[#FCA5A5] bg-[#FEE2E2]/70 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                  <div className="text-xs text-[#7F1D1D]">
                    <div className="font-bold">{t.movements.expiredOverride.warningTitle}</div>
                    <p className="mt-0.5">{t.movements.expiredOverride.warningBody}</p>
                    {!isOwner && (
                      <p className="mt-1 font-semibold">{t.movements.expiredOverride.ownerRequired}</p>
                    )}
                  </div>
                </div>
                {isOwner && (
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#7F1D1D] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={expiredOverrideAuthorized}
                      disabled={saving}
                      onChange={(e) => {
                        setExpiredOverrideAuthorized(e.target.checked);
                        setErrors((prev) => ({ ...prev, reason: undefined }));
                        setIdempotencyKey(createAttemptKey());
                      }}
                      className="h-4 w-4 rounded border-[#FCA5A5] text-[#B91C1C] focus:ring-[#B91C1C]"
                    />
                    <span>{t.movements.expiredOverride.authorizeCheckbox}</span>
                  </label>
                )}
              </div>
            )}

            {/* Quantity & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="movement-quantity"
                  className="block text-xs font-semibold text-[#26382D] mb-1.5"
                >
                  {t.movements.fields.quantity} ({product.unit}) *
                </label>
                <input
                  id="movement-quantity"
                  type="number"
                  min="0.001"
                  step="any"
                  required
                  disabled={saving}
                  value={quantity}
                  onChange={(e) => {
                    setQuantity(e.target.value);
                    setErrors((prev) => ({ ...prev, quantity: undefined }));
                    setIdempotencyKey(createAttemptKey());
                  }}
                  className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm font-mono-nums text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                />
                {errors.quantity && (
                  <p className="mt-1 text-xs text-[#B91C1C]">
                    {mapValidationError(errors.quantity)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="movement-date"
                  className="block text-xs font-semibold text-[#26382D] mb-1.5"
                >
                  {t.movements.fields.date} *
                </label>
                <input
                  id="movement-date"
                  type="date"
                  required
                  disabled={saving}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setErrors((prev) => ({ ...prev, date: undefined }));
                    setIdempotencyKey(createAttemptKey());
                  }}
                  className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm font-mono-nums text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                />
                {errors.date && (
                  <p className="mt-1 text-xs text-[#B91C1C]">{mapValidationError(errors.date)}</p>
                )}
              </div>
            </div>

            {/* Optional Multi-Batch FEFO Allocation Toggle */}
            {(showMultiBatchFEFOToggle || useMultiBatchFEFO) && (
              <div className="rounded-xl border border-[#B7D7BD] bg-[#EAF3E5]/50 p-3.5 space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useMultiBatchFEFO}
                    disabled={saving}
                    onChange={(e) => {
                      setUseMultiBatchFEFO(e.target.checked);
                      setErrors((prev) => ({ ...prev, quantity: undefined, batchId: undefined }));
                      setIdempotencyKey(createAttemptKey());
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-[#4C8A5D] text-[#315F43] focus:ring-[#4C8A5D]"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-[#315F43]">
                      {t.movements.fefo.multiBatchToggle}
                    </div>
                    <div className="text-[#54675A] mt-0.5">{t.movements.fefo.multiBatchHint}</div>
                  </div>
                </label>

                {useMultiBatchFEFO && fefoAllocationPlan.allocations.length > 0 && (
                  <div className="rounded-lg border border-[#C9DBC9] bg-white p-2.5 space-y-1.5 text-xs">
                    <div className="font-semibold text-[#26382D]">
                      {t.movements.fefo.allocationPreviewTitle}
                    </div>
                    {fefoAllocationPlan.allocations.map((item) => (
                      <div
                        key={item.batch.id}
                        className="flex items-center justify-between gap-2 text-[#54675A] tabular-nums"
                      >
                        <span className="font-mono-nums font-medium text-[#26382D]">
                          {item.batch.batchNumber || `B-${item.batch.id.slice(-5).toUpperCase()}`} (
                          {formatShopDisplayDate(item.batch.expiryDate, language)})
                        </span>
                        <span>
                          −{formatNumber(item.quantity, language)} {product.unit} (
                          {formatNumber(item.quantityBefore, language)} →{' '}
                          {formatNumber(item.quantityAfter, language)})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Type-specific fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {movementType === 'sale' && (
                <div>
                  <label
                    htmlFor="movement-selling-price"
                    className="block text-xs font-semibold text-[#26382D] mb-1.5"
                  >
                    {t.movements.fields.sellingPricePerUnit}
                  </label>
                  <input
                    id="movement-selling-price"
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={saving}
                    value={sellingPricePerUnit}
                    onChange={(e) => {
                      setSellingPricePerUnit(e.target.value);
                      setErrors((prev) => ({ ...prev, sellingPricePerUnit: undefined }));
                      setIdempotencyKey(createAttemptKey());
                    }}
                    className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm font-mono-nums text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                  />
                  {errors.sellingPricePerUnit && (
                    <p className="mt-1 text-xs text-[#B91C1C]">
                      {mapValidationError(errors.sellingPricePerUnit)}
                    </p>
                  )}
                </div>
              )}

              {movementType === 'supplier_return' && (
                <div>
                  <label
                    htmlFor="movement-supplier"
                    className="block text-xs font-semibold text-[#26382D] mb-1.5"
                  >
                    {t.movements.fields.supplier}
                  </label>
                  <input
                    id="movement-supplier"
                    type="text"
                    maxLength={100}
                    disabled={saving}
                    value={supplier}
                    onChange={(e) => {
                      setSupplier(e.target.value);
                      setIdempotencyKey(createAttemptKey());
                    }}
                    placeholder={t.movements.fields.supplierPlaceholder}
                    className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                  />
                </div>
              )}

              {movementType === 'customer_return' && (
                <div>
                  <label
                    htmlFor="movement-return-condition"
                    className="block text-xs font-semibold text-[#26382D] mb-1.5"
                  >
                    {t.movements.fields.returnCondition}
                  </label>
                  <input
                    id="movement-return-condition"
                    type="text"
                    maxLength={120}
                    disabled={saving}
                    value={returnCondition}
                    onChange={(e) => {
                      setReturnCondition(e.target.value);
                      setIdempotencyKey(createAttemptKey());
                    }}
                    placeholder={t.movements.fields.returnConditionPlaceholder}
                    className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                  />
                </div>
              )}

              <div
                className={
                  movementType === 'sale' ||
                  movementType === 'supplier_return' ||
                  movementType === 'customer_return'
                    ? ''
                    : 'sm:col-span-2'
                }
              >
                <label
                  htmlFor="movement-reason"
                  className="block text-xs font-semibold text-[#26382D] mb-1.5"
                >
                  {t.movements.fields.reason}
                  {isReasonRequired ? ' *' : ''}
                </label>
                <input
                  id="movement-reason"
                  type="text"
                  maxLength={200}
                  required={isReasonRequired}
                  disabled={saving}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setErrors((prev) => ({ ...prev, reason: undefined }));
                    setIdempotencyKey(createAttemptKey());
                  }}
                  placeholder={t.movements.fields.reasonPlaceholder}
                  className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                />
                {errors.reason && (
                  <p className="mt-1 text-xs text-[#B91C1C]">
                    {mapValidationError(errors.reason)}
                  </p>
                )}
              </div>
            </div>

            {/* Notes */}
            <div>
              <label
                htmlFor="movement-notes"
                className="block text-xs font-semibold text-[#26382D] mb-1.5"
              >
                {t.movements.fields.notes}
              </label>
              <textarea
                id="movement-notes"
                rows={2}
                maxLength={300}
                disabled={saving}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  setIdempotencyKey(createAttemptKey());
                }}
                placeholder={t.movements.fields.notesPlaceholder}
                className="w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] p-3 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
              />
            </div>

            {/* Audit Notice */}
            <div className="rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 py-2.5 text-[11px] text-[#54675A]">
              {t.movements.immutableAuditNotice}
            </div>

            {/* Actions */}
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
                disabled={saving || (eligibleBatchesForMode.length === 0 && isBatchRequired)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#315F43] px-5 text-xs sm:text-sm font-semibold text-white hover:bg-[#274D36] disabled:opacity-60 transition-colors"
              >
                <span>{t.movements.confirmation.reviewButton}</span>
              </button>
            </div>
          </form>
        ) : (
          /* Step 2: Explicit Confirmation Summary */
          <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5">
            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3.5 py-3 text-xs sm:text-sm text-[#B91C1C]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="rounded-2xl border border-[#C9DBC9] bg-[#F7F9F6] p-4 sm:p-5 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3 border-b border-[#E4ECE5] pb-2.5">
                <span className="text-xs font-medium text-[#7C8A80]">
                  {t.movements.confirmation.product}
                </span>
                <span className="font-semibold text-[#26382D] text-right">{product.name}</span>
              </div>

              <div className="flex items-center justify-between gap-3 border-b border-[#E4ECE5] pb-2.5">
                <span className="text-xs font-medium text-[#7C8A80]">
                  {t.movements.confirmation.movementType}
                </span>
                <span className="font-semibold text-[#315F43] text-right">
                  {t.movements.types[movementType]}
                  {movementType === 'adjustment'
                    ? ` (${t.movements.adjustmentDirections[adjustmentType]})`
                    : ''}
                  {movementType === 'sale' && selectedBatchExpired && expiredOverrideAuthorized
                    ? ` · ${t.movements.expiredOverride.badgeLabel}`
                    : ''}
                </span>
              </div>

              {movementType === 'customer_return' && (
                <div className="flex items-center justify-between gap-3 border-b border-[#E4ECE5] pb-2.5">
                  <span className="text-xs font-medium text-[#7C8A80]">
                    {t.movements.confirmation.disposition}
                  </span>
                  <span className="font-medium text-[#26382D] text-right text-xs">
                    {t.movements.returnDispositions[returnDisposition]}
                  </span>
                </div>
              )}

              {!(movementType === 'sale' && useMultiBatchFEFO) ? (
                <>
                  <div className="flex items-center justify-between gap-3 border-b border-[#E4ECE5] pb-2.5">
                    <span className="text-xs font-medium text-[#7C8A80]">
                      {t.movements.confirmation.batch}
                    </span>
                    <span className="font-mono-nums font-medium text-[#26382D] text-right text-xs sm:text-sm">
                      {selectedBatchDisplay}
                    </span>
                  </div>

                  {selectedBatch && (
                    <div className="flex items-center justify-between gap-3 border-b border-[#E4ECE5] pb-2.5">
                      <span className="text-xs font-medium text-[#7C8A80]">
                        {t.movements.confirmation.availableStock}
                      </span>
                      <span className="font-semibold text-[#26382D] tabular-nums">
                        {formatNumber(selectedBatch.quantityRemaining, language)} {product.unit}
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <div className="border-b border-[#E4ECE5] pb-3 space-y-2">
                  <div className="text-xs font-medium text-[#7C8A80]">
                    {t.movements.fefo.allocationPreviewTitle}
                  </div>
                  <div className="space-y-1.5 rounded-xl bg-white p-3 border border-[#E4ECE5]">
                    {fefoAllocationPlan.allocations.map((item) => (
                      <div
                        key={item.batch.id}
                        className="flex items-center justify-between gap-2 text-xs tabular-nums"
                      >
                        <span className="font-mono-nums font-medium text-[#26382D]">
                          {item.batch.batchNumber || `B-${item.batch.id.slice(-5).toUpperCase()}`} (
                          {formatShopDisplayDate(item.batch.expiryDate, language)})
                        </span>
                        <span className="text-[#54675A]">
                          −{formatNumber(item.quantity, language)} {product.unit} (
                          {formatNumber(item.quantityBefore, language)} →{' '}
                          <strong className="text-[#26382D]">
                            {formatNumber(item.quantityAfter, language)}
                          </strong>
                          )
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#315F43]">
                    {t.movements.confirmation.multiBatchNote.replace(
                      '{count}',
                      String(fefoAllocationPlan.allocations.length)
                    )}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 border-b border-[#E4ECE5] pb-2.5">
                <span className="text-xs font-medium text-[#7C8A80]">
                  {t.movements.confirmation.quantity}
                </span>
                <span className="font-display text-base font-bold text-[#26382D] tabular-nums">
                  {formatNumber(roundQuantity(parsedQuantity), language)} {product.unit}
                </span>
              </div>

              {remainingAfterPreview !== null && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-[#7C8A80]">
                    {t.movements.confirmation.remainingAfter}
                  </span>
                  <span className="font-display text-base font-bold text-[#315F43] tabular-nums">
                    {formatNumber(remainingAfterPreview, language)} {product.unit}
                  </span>
                </div>
              )}

              {movementType === 'sale' && sellingPricePerUnit.trim() !== '' && (
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E4ECE5] text-xs">
                  <span className="text-[#7C8A80]">{t.movements.fields.sellingPricePerUnit}</span>
                  <span className="font-mono-nums font-semibold text-[#26382D]">
                    {formatINR(Number(sellingPricePerUnit), language)}
                  </span>
                </div>
              )}

              {reason.trim() && (
                <div className="pt-2 border-t border-[#E4ECE5] text-xs">
                  <span className="text-[#7C8A80]">{t.movements.fields.reason}: </span>
                  <span className="font-medium text-[#26382D]">{reason.trim()}</span>
                </div>
              )}
            </div>

            {movementType === 'sale' && selectedBatchExpired && expiredOverrideAuthorized && (
              <div className="flex items-center gap-2 rounded-xl border border-[#FCD34D] bg-[#FEF3C7]/70 px-3.5 py-2.5 text-xs text-[#92400E]">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.movements.expiredOverride.badgeLabel}</span>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t border-[#E4ECE5]">
              <button
                type="button"
                onClick={() => setStep('form')}
                disabled={saving}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white px-4 text-xs sm:text-sm font-semibold text-[#26382D] hover:bg-[#F7F9F6] disabled:opacity-60"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>{t.movements.confirmation.backToEdit}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleConfirmAndCommit()}
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#315F43] px-5 text-xs sm:text-sm font-semibold text-white hover:bg-[#274D36] disabled:opacity-60 transition-colors"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {saving ? t.actions.saving : t.movements.confirmation.confirmSubmit}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
