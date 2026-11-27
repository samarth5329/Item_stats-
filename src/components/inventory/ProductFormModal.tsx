import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  PackagePlus,
  Plus,
  ScanBarcode,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import {
  createProductWithOptionalBatch,
  DuplicateBarcodeError,
  findDuplicateBarcodeProduct,
  updateShopProduct,
} from '@/src/services/inventoryService';
import { lookupProductByBarcode } from '@/src/services/barcodeLookupService';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';
import { Batch, Product } from '@/src/types';
import {
  AutoFillFieldKey,
  isValidBarcodeInput,
  mergeAutoFillWithDraft,
  normalizeBarcodeInput,
} from '@/src/utils/barcodeLookup';
import { DEFAULT_LOW_STOCK_THRESHOLD, getShopLocalDateString } from '@/src/utils/date';
import {
  BatchValidationErrors,
  ProductValidationErrors,
  validateBatchInput,
  validateProductInput,
} from '@/src/utils/validation';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface ProductFormModalProps {
  open: boolean;
  editingProduct: Product | null;
  existingProducts: Product[];
  onClose: () => void;
  onSaved: (result: { product: Product; batch?: Batch; isEdit: boolean }) => void;
  onSwitchToAddBatch?: (product: Product) => void;
}

const FALLBACK_CATEGORIES = [
  'Dairy & Eggs',
  'Bakery',
  'Beverages',
  'Snacks & Biscuits',
  'Grains & Staples',
  'Fruits & Vegetables',
  'Packaged Food',
  'Personal Care',
];

const FALLBACK_UNITS = ['pcs', 'kg', 'g', 'L', 'ml', 'pack', 'box', 'bottle'];

export function ProductFormModal({
  open,
  editingProduct,
  existingProducts,
  onClose,
  onSaved,
  onSwitchToAddBatch,
}: ProductFormModalProps) {
  const { shop } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const isEdit = Boolean(editingProduct);

  const categoryOptions = useMemo(() => {
    const base = shop?.settings.categories?.length ? shop.settings.categories : FALLBACK_CATEGORIES;
    if (editingProduct?.category && !base.includes(editingProduct.category)) {
      return [editingProduct.category, ...base];
    }
    return base;
  }, [shop?.settings.categories, editingProduct?.category]);

  const unitOptions = useMemo(() => {
    const base = shop?.settings.units?.length ? shop.settings.units : FALLBACK_UNITS;
    if (editingProduct?.unit && !base.includes(editingProduct.unit)) {
      return [editingProduct.unit, ...base];
    }
    return base;
  }, [shop?.settings.units, editingProduct?.unit]);

  // Product fields
  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('');
  const [unit, setUnit] = useState('pcs');
  const [packageSize, setPackageSize] = useState('');
  const [defaultPurchasePrice, setDefaultPurchasePrice] = useState('');
  const [defaultSellingPrice, setDefaultSellingPrice] = useState('');
  const [minStockThreshold, setMinStockThreshold] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [supplier, setSupplier] = useState('');

  // Optional initial batch fields (Create mode only)
  const [includeInitialBatch, setIncludeInitialBatch] = useState(true);
  const [quantityReceived, setQuantityReceived] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(getShopLocalDateString());
  const [expiryDate, setExpiryDate] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [batchPurchaseCost, setBatchPurchaseCost] = useState('');
  const [batchSupplier, setBatchSupplier] = useState('');

  // UI state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [duplicateProduct, setDuplicateProduct] = useState<Product | null>(null);
  const [lookupStatus, setLookupStatus] = useState<
    'idle' | 'loading' | 'found' | 'not_found' | 'error' | 'invalid'
  >('idle');
  const [productErrors, setProductErrors] = useState<ProductValidationErrors>({});
  const [batchErrors, setBatchErrors] = useState<BatchValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dirtyFieldsRef = useRef<Set<AutoFillFieldKey>>(new Set());
  const lookupRequestIdRef = useRef(0);
  const openRef = useRef(open);
  openRef.current = open;

  const latestDraftRef = useRef({
    name,
    brand,
    category,
    packageSize,
    unit,
    imageUrl,
  });
  latestDraftRef.current = {
    name,
    brand,
    category,
    packageSize,
    unit,
    imageUrl,
  };

  useEffect(() => {
    if (!open) return;

    dirtyFieldsRef.current.clear();
    lookupRequestIdRef.current += 1;
    setLookupStatus('idle');
    setProductErrors({});
    setBatchErrors({});
    setSubmitError(null);
    setDuplicateProduct(null);
    setScannerOpen(false);

    if (editingProduct) {
      setName(editingProduct.name);
      setBarcode(editingProduct.barcode ?? '');
      setBrand(editingProduct.brand ?? '');
      setCategory(editingProduct.category || categoryOptions[0] || '');
      setUnit(editingProduct.unit || unitOptions[0] || 'pcs');
      setPackageSize(editingProduct.packageSize ?? '');
      setDefaultPurchasePrice(
        editingProduct.defaultPurchasePrice !== undefined
          ? String(editingProduct.defaultPurchasePrice)
          : ''
      );
      setDefaultSellingPrice(
        editingProduct.defaultSellingPrice !== undefined
          ? String(editingProduct.defaultSellingPrice)
          : ''
      );
      setMinStockThreshold(
        editingProduct.minStockThreshold !== undefined
          ? String(editingProduct.minStockThreshold)
          : ''
      );
      setImageUrl(editingProduct.imageUrl ?? '');
      setSupplier(editingProduct.supplier ?? '');
      setIncludeInitialBatch(false);
    } else {
      setName('');
      setBarcode('');
      setBrand('');
      setCategory(categoryOptions[0] ?? 'Dairy & Eggs');
      setUnit(unitOptions[0] ?? 'pcs');
      setPackageSize('');
      setDefaultPurchasePrice('');
      setDefaultSellingPrice('');
      setMinStockThreshold('');
      setImageUrl('');
      setSupplier('');
      setIncludeInitialBatch(true);
      setQuantityReceived('');
      setPurchaseDate(getShopLocalDateString());
      setExpiryDate('');
      setBatchNumber('');
      setBatchPurchaseCost('');
      setBatchSupplier('');
    }
  }, [open, editingProduct, categoryOptions, unitOptions]);

  useEffect(() => {
    if (!open || scannerOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, scannerOpen, saving, onClose]);

  const checkBarcodeDuplicate = useCallback(
    async (candidate: string) => {
      const clean = candidate.trim();
      if (!clean) {
        setDuplicateProduct(null);
        return null;
      }

      const localMatch = existingProducts.find(
        (p) => p.barcode?.trim() === clean && p.id !== editingProduct?.id
      );
      if (localMatch) {
        setDuplicateProduct(localMatch);
        return localMatch;
      }

      if (shop?.id) {
        try {
          const remoteMatch = await findDuplicateBarcodeProduct(
            shop.id,
            clean,
            editingProduct?.id
          );
          setDuplicateProduct(remoteMatch);
          return remoteMatch;
        } catch {
          // Fallback smoothly; create/update enforces again before saving
        }
      }
      setDuplicateProduct(null);
      return null;
    },
    [existingProducts, editingProduct?.id, shop?.id]
  );

  const runBarcodeLookup = useCallback(
    async (candidateBarcode: string) => {
      const cleanBarcode = normalizeBarcodeInput(candidateBarcode);
      if (!isValidBarcodeInput(cleanBarcode)) {
        setLookupStatus('invalid');
        return;
      }

      const requestId = ++lookupRequestIdRef.current;
      setLookupStatus('loading');

      const matchedDuplicate = await checkBarcodeDuplicate(cleanBarcode);
      if (!openRef.current || requestId !== lookupRequestIdRef.current) return;

      if (matchedDuplicate) {
        setLookupStatus('idle');
        return;
      }

      const result = await lookupProductByBarcode(
        cleanBarcode,
        categoryOptions,
        unitOptions
      );
      if (!openRef.current || requestId !== lookupRequestIdRef.current) return;

      if (result.status === 'invalid_barcode') {
        setLookupStatus('invalid');
        return;
      }

      if (result.status === 'error') {
        setLookupStatus('error');
        return;
      }

      if (result.status === 'not_found') {
        setLookupStatus('not_found');
        return;
      }

      const { nextValues, appliedFields } = mergeAutoFillWithDraft(
        latestDraftRef.current,
        result.data,
        dirtyFieldsRef.current,
        { fillEmptyOnly: isEdit }
      );

      if (appliedFields.includes('name')) setName(nextValues.name);
      if (appliedFields.includes('brand')) setBrand(nextValues.brand);
      if (appliedFields.includes('category')) setCategory(nextValues.category);
      if (appliedFields.includes('packageSize')) setPackageSize(nextValues.packageSize);
      if (appliedFields.includes('unit')) setUnit(nextValues.unit);
      if (appliedFields.includes('imageUrl')) setImageUrl(nextValues.imageUrl);

      if (appliedFields.length > 0) {
        setProductErrors((prev) => {
          const updated = { ...prev };
          for (const field of appliedFields) {
            delete updated[field];
          }
          return updated;
        });
      }

      setLookupStatus('found');
    },
    [categoryOptions, unitOptions, checkBarcodeDuplicate, isEdit]
  );

  const handleBarcodeDetected = useCallback(
    (detected: string) => {
      const clean = normalizeBarcodeInput(detected);
      setBarcode(clean);
      setScannerOpen(false);
      void runBarcodeLookup(clean);
    },
    [runBarcodeLookup]
  );

  const handleScannerClose = useCallback(() => {
    setScannerOpen(false);
  }, []);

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
      case 'non_negative_threshold':
        return t.inventory.validation.nonNegativeThreshold;
      case 'invalid_date':
        return t.inventory.validation.invalidDate;
      case 'expiry_before_purchase':
        return t.inventory.validation.expiryBeforePurchase;
      case 'invalid_url':
        return t.inventory.validation.invalidUrl;
      default:
        return t.inventory.validation.required;
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!shop || saving) return;

    setSubmitError(null);

    const parsedPurchasePrice =
      defaultPurchasePrice.trim() !== '' ? Number(defaultPurchasePrice) : undefined;
    const parsedSellingPrice =
      defaultSellingPrice.trim() !== '' ? Number(defaultSellingPrice) : undefined;
    const parsedThreshold =
      minStockThreshold.trim() !== '' ? Number(minStockThreshold) : undefined;

    const pValidation = validateProductInput({
      name,
      category,
      unit,
      barcode,
      brand,
      packageSize,
      imageUrl,
      defaultPurchasePrice: parsedPurchasePrice,
      defaultSellingPrice: parsedSellingPrice,
      minStockThreshold: parsedThreshold,
    });

    let bValidation: BatchValidationErrors = {};
    const parsedBatchQty = Number(quantityReceived);
    const parsedBatchCost =
      batchPurchaseCost.trim() !== ''
        ? Number(batchPurchaseCost)
        : parsedPurchasePrice;

    if (!isEdit && includeInitialBatch) {
      bValidation = validateBatchInput({
        productId: 'pending-new-product',
        batchNumber,
        quantityReceived: quantityReceived.trim() === '' ? NaN : parsedBatchQty,
        purchaseDate,
        expiryDate,
        purchasePrice: parsedBatchCost,
        supplier: batchSupplier || supplier,
      });
    }

    setProductErrors(pValidation);
    setBatchErrors(bValidation);

    if (Object.keys(pValidation).length > 0 || Object.keys(bValidation).length > 0) {
      return;
    }

    setSaving(true);
    try {
      const matched = await checkBarcodeDuplicate(barcode);
      if (matched) {
        setSaving(false);
        return;
      }

      const productPayload = {
        name,
        barcode,
        brand,
        category,
        unit,
        packageSize,
        imageUrl,
        defaultPurchasePrice: parsedPurchasePrice,
        defaultSellingPrice: parsedSellingPrice,
        minStockThreshold: parsedThreshold,
        supplier,
        isActive: editingProduct ? editingProduct.isActive : true,
      };

      if (isEdit && editingProduct) {
        const updated = await updateShopProduct(shop.id, editingProduct.id, productPayload);
        onSaved({ product: updated, isEdit: true });
      } else {
        const initialBatchPayload = includeInitialBatch
          ? {
              batchNumber,
              quantityReceived: parsedBatchQty,
              purchaseDate,
              expiryDate,
              purchasePrice: parsedBatchCost,
              sellingPrice: parsedSellingPrice,
              supplier: batchSupplier.trim() || supplier.trim(),
            }
          : undefined;

        const created = await createProductWithOptionalBatch(
          shop.id,
          productPayload,
          initialBatchPayload
        );
        onSaved({ product: created.product, batch: created.batch, isEdit: false });
      }
    } catch (error) {
      if (error instanceof DuplicateBarcodeError) {
        setDuplicateProduct(error.existingProduct);
      } else {
        const key = mapFirebaseErrorToKey(error);
        setSubmitError(t.auth.errors[key]);
      }
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  const shopDefaultThreshold = shop?.settings.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#26382D]/40 p-3 sm:p-4 backdrop-blur-[1px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-modal-title"
      >
        <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl border border-[#E4ECE5] bg-white shadow-xl">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[#E4ECE5] px-5 py-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF3E5] text-[#315F43]">
                <PackagePlus className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2
                id="product-modal-title"
                className="font-display text-base sm:text-lg font-bold text-[#26382D]"
              >
                {isEdit ? t.inventory.editProductTitle : t.inventory.addProductTitle}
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

          {/* Scrollable Body */}
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5">
            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3.5 py-3 text-xs sm:text-sm text-[#B91C1C]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            {duplicateProduct && (
              <div
                role="alert"
                className="rounded-xl border border-[#FCD34D] bg-[#FEF3C7]/80 p-4 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                  <div className="text-xs sm:text-sm text-[#26382D]">
                    <p className="font-semibold text-[#92400E]">
                      {t.inventory.duplicateBarcodeTitle}
                    </p>
                    <p className="mt-1 text-[#54675A] leading-relaxed">
                      {t.inventory.duplicateBarcodeBody.replace('{name}', duplicateProduct.name)}
                    </p>
                  </div>
                </div>
                {(onSwitchToAddBatch && !isEdit) || duplicateProduct ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {onSwitchToAddBatch && !isEdit && (
                      <button
                        type="button"
                        onClick={() => onSwitchToAddBatch(duplicateProduct)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#315F43] px-3.5 text-xs font-semibold text-white hover:bg-[#274D36] transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {t.inventory.addBatchToExistingButton.replace(
                            '{name}',
                            duplicateProduct.name
                          )}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = duplicateProduct.id;
                        onClose();
                        navigate(`/inventory/${targetId}`);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#C9DBC9] bg-white px-3.5 text-xs font-semibold text-[#315F43] hover:bg-[#F7F9F6] transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.inventory.viewExistingProductButton}</span>
                    </button>
                  </div>
                ) : null}
              </div>
            )}

            {/* Barcode Row + Scan & Lookup Triggers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="product-barcode"
                  className="block text-xs font-semibold text-[#26382D] mb-1.5"
                >
                  {t.inventory.barcodeLabel}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="product-barcode"
                    type="text"
                    maxLength={64}
                    disabled={saving}
                    value={barcode}
                    onChange={(e) => {
                      setBarcode(e.target.value);
                      lookupRequestIdRef.current += 1;
                      if (lookupStatus !== 'idle') setLookupStatus('idle');
                      if (duplicateProduct) setDuplicateProduct(null);
                    }}
                    onBlur={(e) => void checkBarcodeDuplicate(e.target.value)}
                    placeholder={t.inventory.barcodePlaceholder}
                    className="h-10 flex-1 rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm font-mono-nums text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={saving || lookupStatus === 'loading' || barcode.trim().length === 0}
                      onClick={() => void runBarcodeLookup(barcode)}
                      className="inline-flex h-10 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white px-3.5 text-xs sm:text-sm font-semibold text-[#26382D] hover:bg-[#F7F9F6] disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      {lookupStatus === 'loading' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[#315F43]" aria-hidden="true" />
                      ) : (
                        <Search className="h-4 w-4 text-[#4C8A5D]" aria-hidden="true" />
                      )}
                      <span>{t.inventory.lookupProductButton}</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setScannerOpen(true)}
                      className="inline-flex h-10 flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl border border-[#C9DBC9] bg-[#EAF3E5] px-4 text-xs sm:text-sm font-semibold text-[#315F43] hover:bg-[#DCEBD4] transition-colors whitespace-nowrap"
                    >
                      <ScanBarcode className="h-4 w-4" aria-hidden="true" />
                      <span>{t.inventory.scanBarcodeButton}</span>
                    </button>
                  </div>
                </div>
                {lookupStatus !== 'idle' && !duplicateProduct && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`mt-2 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                      lookupStatus === 'loading'
                        ? 'border border-[#C9DBC9] bg-[#EAF3E5]/70 text-[#315F43]'
                        : lookupStatus === 'found'
                          ? 'border border-[#BBF7D0] bg-[#DCFCE7]/70 text-[#166534]'
                          : lookupStatus === 'not_found'
                            ? 'border border-[#E4ECE5] bg-[#F7F9F6] text-[#54675A]'
                            : 'border border-[#FCD34D] bg-[#FEF3C7]/70 text-[#92400E]'
                    }`}
                  >
                    {lookupStatus === 'loading' ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                    ) : lookupStatus === 'found' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {lookupStatus === 'loading'
                        ? t.inventory.lookupLoading
                        : lookupStatus === 'found'
                          ? t.inventory.lookupFound
                          : lookupStatus === 'not_found'
                            ? t.inventory.lookupNotFound
                            : lookupStatus === 'invalid'
                              ? t.inventory.lookupInvalidBarcode
                              : t.inventory.lookupError}
                    </span>
                  </div>
                )}
                {productErrors.barcode && (
                  <p className="mt-1 text-xs text-[#B91C1C]">
                    {mapValidationError(productErrors.barcode)}
                  </p>
                )}
              </div>

              {/* Product Name */}
              <div className="sm:col-span-2">
                <label
                  htmlFor="product-name"
                  className="block text-xs font-semibold text-[#26382D] mb-1.5"
                >
                  {t.inventory.productNameLabel} *
                </label>
                <input
                  id="product-name"
                  type="text"
                  required
                  maxLength={120}
                  disabled={saving}
                  value={name}
                  onChange={(e) => {
                    dirtyFieldsRef.current.add('name');
                    setName(e.target.value);
                  }}
                  placeholder={t.inventory.productNamePlaceholder}
                  className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                />
                {productErrors.name && (
                  <p className="mt-1 text-xs text-[#B91C1C]">
                    {mapValidationError(productErrors.name)}
                  </p>
                )}
              </div>

              {/* Category */}
              <div>
                <label
                  htmlFor="product-category"
                  className="block text-xs font-semibold text-[#26382D] mb-1.5"
                >
                  {t.inventory.categoryLabel} *
                </label>
                <select
                  id="product-category"
                  disabled={saving}
                  value={category}
                  onChange={(e) => {
                    dirtyFieldsRef.current.add('category');
                    setCategory(e.target.value);
                  }}
                  className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                >
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {productErrors.category && (
                  <p className="mt-1 text-xs text-[#B91C1C]">
                    {mapValidationError(productErrors.category)}
                  </p>
                )}
              </div>

              {/* Unit */}
              <div>
                <label
                  htmlFor="product-unit"
                  className="block text-xs font-semibold text-[#26382D] mb-1.5"
                >
                  {t.inventory.unitLabel} *
                </label>
                <select
                  id="product-unit"
                  disabled={saving}
                  value={unit}
                  onChange={(e) => {
                    dirtyFieldsRef.current.add('unit');
                    setUnit(e.target.value);
                  }}
                  className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                >
                  {unitOptions.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                {productErrors.unit && (
                  <p className="mt-1 text-xs text-[#B91C1C]">
                    {mapValidationError(productErrors.unit)}
                  </p>
                )}
              </div>

              {/* Brand */}
              <div>
                <label
                  htmlFor="product-brand"
                  className="block text-xs font-semibold text-[#26382D] mb-1.5"
                >
                  {t.inventory.brandLabel}
                </label>
                <input
                  id="product-brand"
                  type="text"
                  maxLength={80}
                  disabled={saving}
                  value={brand}
                  onChange={(e) => {
                    dirtyFieldsRef.current.add('brand');
                    setBrand(e.target.value);
                  }}
                  placeholder={t.inventory.brandPlaceholder}
                  className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                />
              </div>

              {/* Package Size */}
              <div>
                <label
                  htmlFor="product-package-size"
                  className="block text-xs font-semibold text-[#26382D] mb-1.5"
                >
                  {t.inventory.packageSizeLabel}
                </label>
                <input
                  id="product-package-size"
                  type="text"
                  maxLength={40}
                  disabled={saving}
                  value={packageSize}
                  onChange={(e) => {
                    dirtyFieldsRef.current.add('packageSize');
                    setPackageSize(e.target.value);
                  }}
                  placeholder={t.inventory.packageSizePlaceholder}
                  className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                />
              </div>

              {/* Default Purchase Price */}
              <div>
                <label
                  htmlFor="product-purchase-price"
                  className="block text-xs font-semibold text-[#26382D] mb-1.5"
                >
                  {t.inventory.defaultPurchasePriceLabel}
                </label>
                <input
                  id="product-purchase-price"
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={saving}
                  value={defaultPurchasePrice}
                  onChange={(e) => setDefaultPurchasePrice(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm font-mono-nums text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                />
                {productErrors.defaultPurchasePrice && (
                  <p className="mt-1 text-xs text-[#B91C1C]">
                    {mapValidationError(productErrors.defaultPurchasePrice)}
                  </p>
                )}
              </div>

              {/* Default Selling Price */}
              <div>
                <label
                  htmlFor="product-selling-price"
                  className="block text-xs font-semibold text-[#26382D] mb-1.5"
                >
                  {t.inventory.defaultSellingPriceLabel}
                </label>
                <input
                  id="product-selling-price"
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={saving}
                  value={defaultSellingPrice}
                  onChange={(e) => setDefaultSellingPrice(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm font-mono-nums text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                />
                {productErrors.defaultSellingPrice && (
                  <p className="mt-1 text-xs text-[#B91C1C]">
                    {mapValidationError(productErrors.defaultSellingPrice)}
                  </p>
                )}
              </div>

              {/* Min Stock Threshold */}
              <div>
                <label
                  htmlFor="product-min-threshold"
                  className="block text-xs font-semibold text-[#26382D] mb-1.5"
                >
                  {t.inventory.minStockThresholdLabel}
                </label>
                <input
                  id="product-min-threshold"
                  type="number"
                  min="0"
                  step="1"
                  disabled={saving}
                  value={minStockThreshold}
                  onChange={(e) => setMinStockThreshold(e.target.value)}
                  placeholder={`${shopDefaultThreshold}`}
                  className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm font-mono-nums text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                />
                <p className="mt-1 text-[11px] text-[#7C8A80]">
                  {t.inventory.minThresholdFallbackHint} ({shopDefaultThreshold})
                </p>
                {productErrors.minStockThreshold && (
                  <p className="mt-1 text-xs text-[#B91C1C]">
                    {mapValidationError(productErrors.minStockThreshold)}
                  </p>
                )}
              </div>

              {/* Image URL */}
              <div>
                <label
                  htmlFor="product-image-url"
                  className="block text-xs font-semibold text-[#26382D] mb-1.5"
                >
                  {t.inventory.imageUrlLabel}
                </label>
                <input
                  id="product-image-url"
                  type="url"
                  maxLength={500}
                  disabled={saving}
                  value={imageUrl}
                  onChange={(e) => {
                    dirtyFieldsRef.current.add('imageUrl');
                    setImageUrl(e.target.value);
                  }}
                  placeholder={t.inventory.imageUrlPlaceholder}
                  className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
                />
                {productErrors.imageUrl && (
                  <p className="mt-1 text-xs text-[#B91C1C]">
                    {mapValidationError(productErrors.imageUrl)}
                  </p>
                )}
              </div>
            </div>

            {/* Optional Initial Batch Section on Add Product */}
            {!isEdit && (
              <div className="rounded-xl border border-[#E4ECE5] bg-[#F7F9F6]/70 p-4 space-y-4">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeInitialBatch}
                    disabled={saving}
                    onChange={(e) => setIncludeInitialBatch(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-[#C9DBC9] text-[#315F43] focus:ring-[#4C8A5D]"
                  />
                  <div>
                    <div className="text-xs sm:text-sm font-semibold text-[#26382D]">
                      {t.inventory.includeInitialBatch}
                    </div>
                    <p className="text-[11px] text-[#7C8A80] mt-0.5">
                      {t.inventory.initialBatchHint}
                    </p>
                  </div>
                </label>

                {includeInitialBatch && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#E4ECE5]">
                    <div>
                      <label
                        htmlFor="initial-batch-qty"
                        className="block text-xs font-semibold text-[#26382D] mb-1.5"
                      >
                        {t.inventory.quantityReceivedLabel} *
                      </label>
                      <input
                        id="initial-batch-qty"
                        type="number"
                        min="0.001"
                        step="any"
                        required={includeInitialBatch}
                        disabled={saving}
                        value={quantityReceived}
                        onChange={(e) => setQuantityReceived(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-white px-3.5 text-sm font-mono-nums text-[#26382D] focus:border-[#4C8A5D]"
                      />
                      {batchErrors.quantityReceived && (
                        <p className="mt-1 text-xs text-[#B91C1C]">
                          {mapValidationError(batchErrors.quantityReceived)}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="initial-batch-number"
                        className="block text-xs font-semibold text-[#26382D] mb-1.5"
                      >
                        {t.inventory.batchNumberLabel}
                      </label>
                      <input
                        id="initial-batch-number"
                        type="text"
                        maxLength={64}
                        disabled={saving}
                        value={batchNumber}
                        onChange={(e) => setBatchNumber(e.target.value)}
                        placeholder={t.inventory.batchNumberPlaceholder}
                        className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-white px-3.5 text-sm font-mono-nums text-[#26382D] focus:border-[#4C8A5D]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="initial-batch-purchase-date"
                        className="block text-xs font-semibold text-[#26382D] mb-1.5"
                      >
                        {t.inventory.purchaseDateLabel} *
                      </label>
                      <input
                        id="initial-batch-purchase-date"
                        type="date"
                        required={includeInitialBatch}
                        disabled={saving}
                        value={purchaseDate}
                        onChange={(e) => setPurchaseDate(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-white px-3.5 text-sm font-mono-nums text-[#26382D] focus:border-[#4C8A5D]"
                      />
                      {batchErrors.purchaseDate && (
                        <p className="mt-1 text-xs text-[#B91C1C]">
                          {mapValidationError(batchErrors.purchaseDate)}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="initial-batch-expiry-date"
                        className="block text-xs font-semibold text-[#26382D] mb-1.5"
                      >
                        {t.inventory.expiryDateLabel} *
                      </label>
                      <input
                        id="initial-batch-expiry-date"
                        type="date"
                        required={includeInitialBatch}
                        disabled={saving}
                        value={expiryDate}
                        onChange={(e) => setExpiryDate(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-white px-3.5 text-sm font-mono-nums text-[#26382D] focus:border-[#4C8A5D]"
                      />
                      {batchErrors.expiryDate && (
                        <p className="mt-1 text-xs text-[#B91C1C]">
                          {mapValidationError(batchErrors.expiryDate)}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="initial-batch-cost"
                        className="block text-xs font-semibold text-[#26382D] mb-1.5"
                      >
                        {t.inventory.purchaseCostPerUnitLabel}
                      </label>
                      <input
                        id="initial-batch-cost"
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={saving}
                        value={batchPurchaseCost}
                        onChange={(e) => setBatchPurchaseCost(e.target.value)}
                        placeholder={defaultPurchasePrice || '0'}
                        className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-white px-3.5 text-sm font-mono-nums text-[#26382D] focus:border-[#4C8A5D]"
                      />
                      {batchErrors.purchasePrice && (
                        <p className="mt-1 text-xs text-[#B91C1C]">
                          {mapValidationError(batchErrors.purchasePrice)}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="initial-batch-supplier"
                        className="block text-xs font-semibold text-[#26382D] mb-1.5"
                      >
                        {t.inventory.supplierLabel}
                      </label>
                      <input
                        id="initial-batch-supplier"
                        type="text"
                        maxLength={100}
                        disabled={saving}
                        value={batchSupplier}
                        onChange={(e) => setBatchSupplier(e.target.value)}
                        placeholder={t.inventory.supplierPlaceholder}
                        className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-white px-3.5 text-sm text-[#26382D] focus:border-[#4C8A5D]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Footer */}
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
                disabled={saving || Boolean(duplicateProduct)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#315F43] px-5 text-xs sm:text-sm font-semibold text-white hover:bg-[#274D36] disabled:opacity-60 transition-colors"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>
                  {saving
                    ? t.actions.saving
                    : isEdit
                      ? t.actions.saveChanges
                      : t.inventory.createProductButton}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        initialBarcode={barcode}
        onDetected={handleBarcodeDetected}
        onClose={handleScannerClose}
      />
    </>
  );
}
