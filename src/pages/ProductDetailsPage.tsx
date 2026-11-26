import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  Edit3,
  History,
  Layers,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  Truck,
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import {
  BatchHasStockError,
  deleteEmptyBatchSafely,
  deleteProductSafely,
  fetchBatchesForProduct,
  fetchShopProductsPage,
  getProductById,
  ProductHasStockError,
  setProductActiveState,
} from '@/src/services/inventoryService';
import { fetchMovementsForProduct } from '@/src/services/stockMovementService';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';
import { Batch, MovementType, Product, StockMovement } from '@/src/types';
import {
  classifyBatchExpiry,
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_WARNING_DAYS,
  formatShopDisplayDate,
} from '@/src/utils/date';
import { formatINR, formatNumber } from '@/src/utils/format';
import { computeProductInventorySummary } from '@/src/utils/inventory';
import { ConfirmDialog } from '@/src/components/common/ConfirmDialog';
import { EmptyState } from '@/src/components/common/EmptyState';
import { BatchFormModal } from '@/src/components/inventory/BatchFormModal';
import { ProductFormModal } from '@/src/components/inventory/ProductFormModal';
import { ExpiryStatusBadge, StockStatusBadge } from '@/src/components/inventory/StatusBadges';
import { StockMovementHistoryList } from '@/src/components/inventory/StockMovementHistoryList';
import { StockMovementModal } from '@/src/components/inventory/StockMovementModal';

export function ProductDetailsPage() {
  const { productId } = useParams<{ productId: string }>();
  const { firebaseUser, shop, member } = useAuth();
  const { t, language } = useTranslation();
  const navigate = useNavigate();

  const isOwner = Boolean(
    shop && firebaseUser && (shop.ownerUid === firebaseUser.uid || member?.role === 'owner')
  );

  const [product, setProduct] = useState<Product | null>(null);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [movementsLoading, setMovementsLoading] = useState(true);
  const [movementsError, setMovementsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<Batch | null>(null);
  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [movementInitialType, setMovementInitialType] = useState<MovementType>('sale');
  const [movementInitialBatchId, setMovementInitialBatchId] = useState<string | undefined>(undefined);

  const [confirmState, setConfirmState] = useState<
    | { type: 'delete_product' }
    | { type: 'archive_product' }
    | { type: 'delete_batch'; batch: Batch }
    | null
  >(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const loadMovements = useCallback(async () => {
    if (!shop || !productId) {
      setMovementsLoading(false);
      return;
    }

    setMovementsLoading(true);
    setMovementsError(null);
    try {
      const productMovements = await fetchMovementsForProduct(shop.id, productId);
      setMovements(productMovements);
    } catch (err) {
      const key = mapFirebaseErrorToKey(err);
      setMovementsError(t.auth.errors[key]);
    } finally {
      setMovementsLoading(false);
    }
  }, [shop, productId, t.auth.errors]);

  const loadDetails = useCallback(async () => {
    if (!shop || !productId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [foundProduct, productBatches, productsPage] = await Promise.all([
        getProductById(shop.id, productId),
        fetchBatchesForProduct(shop.id, productId),
        fetchShopProductsPage(shop.id, 100),
      ]);

      setProduct(foundProduct);
      setBatches(productBatches);
      setAllProducts(productsPage.products);
    } catch (err) {
      const key = mapFirebaseErrorToKey(err);
      setError(t.auth.errors[key]);
    } finally {
      setLoading(false);
    }
  }, [shop, productId, t.auth.errors]);

  useEffect(() => {
    void loadDetails();
    void loadMovements();
  }, [loadDetails, loadMovements]);

  const warningDays = shop?.settings.warningPeriodDays ?? DEFAULT_WARNING_DAYS;
  const defaultThreshold = shop?.settings.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;

  const summary = useMemo(() => {
    if (!product) return null;
    return computeProductInventorySummary(product, batches, warningDays, defaultThreshold);
  }, [product, batches, warningDays, defaultThreshold]);

  function renderDaysRemainingText(daysRemaining: number) {
    if (daysRemaining === 0) return t.inventory.todayLabel;
    if (daysRemaining > 0) {
      return `${formatNumber(daysRemaining, language)} ${t.inventory.daysLeft}`;
    }
    return `${formatNumber(Math.abs(daysRemaining), language)} ${t.inventory.expiredDaysAgo}`;
  }

  async function handleConfirmAction() {
    if (!shop || !product || !confirmState || confirmLoading) return;
    setConfirmLoading(true);
    setConfirmError(null);

    try {
      if (confirmState.type === 'delete_product') {
        await deleteProductSafely(shop.id, product.id);
        setConfirmState(null);
        navigate('/inventory', { replace: true });
      } else if (confirmState.type === 'archive_product') {
        const updated = await setProductActiveState(shop.id, product.id, !product.isActive);
        setProduct(updated);
        setBannerSuccess(
          updated.isActive ? t.inventory.productActivatedSuccess : t.inventory.productArchivedSuccess
        );
        setConfirmState(null);
      } else if (confirmState.type === 'delete_batch') {
        await deleteEmptyBatchSafely(shop.id, confirmState.batch.id);
        setBatches((prev) => prev.filter((b) => b.id !== confirmState.batch.id));
        setBannerSuccess(t.inventory.batchDeletedSuccess);
        setConfirmState(null);
      }
    } catch (err) {
      if (err instanceof BatchHasStockError) {
        setConfirmError(t.inventory.cannotDeleteBatchWithStock);
      } else if (err instanceof ProductHasStockError) {
        setConfirmError(t.inventory.cannotDeleteProductWithStock);
      } else {
        const key = mapFirebaseErrorToKey(err);
        setConfirmError(t.auth.errors[key]);
      }
    } finally {
      setConfirmLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-6 w-40 animate-pulse rounded-lg bg-[#E4ECE5]" />
        <div className="h-44 animate-pulse rounded-2xl border border-[#E4ECE5] bg-white" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="h-24 animate-pulse rounded-xl border border-[#E4ECE5] bg-white" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-2xl border border-[#E4ECE5] bg-white" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Link
          to="/inventory"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#315F43] hover:text-[#4C8A5D]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t.inventory.backToInventory}</span>
        </Link>

        <div className="rounded-2xl border border-[#FCA5A5] bg-[#FEE2E2] p-6 text-center space-y-3">
          <AlertCircle className="mx-auto h-7 w-7 text-[#B91C1C]" aria-hidden="true" />
          <p className="font-display text-base font-bold text-[#26382D]">
            {t.inventory.loadErrorTitle}
          </p>
          <p className="text-xs sm:text-sm text-[#B91C1C]">{error}</p>
          <button
            type="button"
            onClick={() => void loadDetails()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#315F43] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#274D36]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{t.actions.retry}</span>
          </button>
        </div>
      </div>
    );
  }

  if (!product || !summary) {
    return (
      <div className="space-y-4">
        <Link
          to="/inventory"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#315F43] hover:text-[#4C8A5D]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t.inventory.backToInventory}</span>
        </Link>
        <div className="rounded-2xl border border-[#E4ECE5] bg-white">
          <EmptyState
            icon={Package}
            title={t.inventory.productNotFound}
            description={t.inventory.productNotFoundDesc}
          />
        </div>
      </div>
    );
  }

  const effectiveThreshold = product.minStockThreshold ?? defaultThreshold;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/inventory"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#315F43] hover:text-[#4C8A5D]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t.inventory.backToInventory}</span>
        </Link>

        <button
          type="button"
          onClick={() => {
            void loadDetails();
            void loadMovements();
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-semibold text-[#26382D] hover:bg-[#F7F9F6]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.actions.refresh}</span>
        </button>
      </div>

      {bannerSuccess && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#B7D7BD] bg-[#EAF3E5] px-4 py-3 text-xs sm:text-sm text-[#315F43]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{bannerSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerSuccess(null)}
            className="text-xs font-semibold underline"
          >
            {t.actions.close}
          </button>
        </div>
      )}

      {bannerError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-4 py-3 text-xs sm:text-sm text-[#B91C1C]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{bannerError}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            className="text-xs font-semibold underline"
          >
            {t.actions.close}
          </button>
        </div>
      )}

      {/* Product Profile Header Card */}
      <section className="rounded-2xl border border-[#E4ECE5] bg-white p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="flex items-start gap-4 min-w-0">
            {product.imageUrl ? (
              <img
                src={product.imageUrl}
                alt={product.name}
                className="h-16 w-16 sm:h-20 sm:w-20 shrink-0 rounded-xl border border-[#E4ECE5] object-cover bg-[#F7F9F6]"
              />
            ) : (
              <div className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-xl bg-[#EAF3E5] text-[#315F43]">
                <Package className="h-8 w-8" aria-hidden="true" />
              </div>
            )}

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#26382D] break-words">
                  {product.name}
                </h1>
                <StockStatusBadge
                  status={summary.stockStatus}
                  archived={!product.isActive}
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#54675A]">
                <span className="font-medium text-[#315F43]">{product.category}</span>
                {product.brand && <span>{product.brand}</span>}
                {product.packageSize && <span>{product.packageSize}</span>}
                {product.barcode && (
                  <span className="font-mono-nums text-[#7C8A80]">
                    {t.inventory.barcodeLabel.split(' ')[0]}: {product.barcode}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#7C8A80]">
                {product.defaultPurchasePrice !== undefined && (
                  <span>
                    {t.inventory.defaultPurchasePriceLabel.split('₹')[0]}:{' '}
                    <strong className="font-mono-nums text-[#26382D]">
                      {formatINR(product.defaultPurchasePrice, language)}
                    </strong>
                  </span>
                )}
                {product.defaultSellingPrice !== undefined && (
                  <span>
                    {t.inventory.defaultSellingPriceLabel.split('₹')[0]}:{' '}
                    <strong className="font-mono-nums text-[#26382D]">
                      {formatINR(product.defaultSellingPrice, language)}
                    </strong>
                  </span>
                )}
                <span>
                  {t.inventory.minStockThresholdLabel}:{' '}
                  <strong className="font-mono-nums text-[#26382D]">
                    {formatNumber(effectiveThreshold, language)} {product.unit}
                  </strong>
                </span>
                <span>
                  {t.inventory.createdDateLabel}:{' '}
                  <strong className="text-[#26382D]">
                    {formatShopDisplayDate(new Date(product.createdAt), language)}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingBatch(null);
                setBatchModalOpen(true);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#315F43] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#274D36] transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t.actions.addBatch}</span>
            </button>

            <button
              type="button"
              onClick={() => setProductModalOpen(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#C9DBC9] bg-white px-3.5 text-xs sm:text-sm font-semibold text-[#26382D] hover:bg-[#F7F9F6] transition-colors whitespace-nowrap"
            >
              <Edit3 className="h-4 w-4 text-[#4C8A5D]" aria-hidden="true" />
              <span>{t.actions.edit}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setConfirmError(null);
                setConfirmState({ type: 'archive_product' });
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white px-3.5 text-xs sm:text-sm font-semibold text-[#54675A] hover:bg-[#F7F9F6] transition-colors whitespace-nowrap"
            >
              {product.isActive ? (
                <>
                  <Archive className="h-4 w-4" aria-hidden="true" />
                  <span>{t.actions.archive}</span>
                </>
              ) : (
                <>
                  <ArchiveRestore className="h-4 w-4 text-[#315F43]" aria-hidden="true" />
                  <span>{t.actions.activate}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setConfirmError(null);
                if (summary.totalStock > 0) {
                  setBannerError(t.inventory.cannotDeleteProductWithStock);
                } else {
                  setConfirmState({ type: 'delete_product' });
                }
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2]/50 px-3.5 text-xs sm:text-sm font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors whitespace-nowrap"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>{t.actions.delete}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Dynamic Stock Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-[#E4ECE5] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#7C8A80]">
            <Package className="h-4 w-4 text-[#4C8A5D]" aria-hidden="true" />
            <span>{t.table.totalStock}</span>
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-[#26382D] tabular-nums">
            {formatNumber(summary.totalStock, language)}{' '}
            <span className="text-sm font-medium text-[#7C8A80]">{product.unit}</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E4ECE5] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#7C8A80]">
            <Layers className="h-4 w-4 text-[#4C8A5D]" aria-hidden="true" />
            <span>{t.inventory.activeBatchesTitle}</span>
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-[#26382D] tabular-nums">
            {formatNumber(summary.activeBatchCount, language)}
          </div>
        </div>

        <div className="rounded-xl border border-[#E4ECE5] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#7C8A80]">
            <CalendarClock className="h-4 w-4 text-[#4C8A5D]" aria-hidden="true" />
            <span>{t.table.earliestExpiry}</span>
          </div>
          <div className="mt-2 font-display text-base sm:text-lg font-bold text-[#26382D]">
            {summary.earliestExpiryDate
              ? formatShopDisplayDate(summary.earliestExpiryDate, language)
              : t.inventory.noExpiryRecorded}
          </div>
        </div>

        <div className="rounded-xl border border-[#E4ECE5] bg-white p-4">
          <div className="text-xs font-medium text-[#7C8A80]">{t.table.status}</div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <StockStatusBadge status={summary.stockStatus} archived={!product.isActive} />
            {summary.earliestExpiryStatus && (
              <ExpiryStatusBadge status={summary.earliestExpiryStatus} />
            )}
          </div>
        </div>
      </section>

      {/* Stock Movement Operations Toolbar */}
      <section className="rounded-2xl border border-[#E4ECE5] bg-white p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm sm:text-base font-semibold text-[#26382D]">
            {t.movements.stockOperationsTitle}
          </h2>
          <a
            href="#product-movement-history"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#315F43] hover:text-[#4C8A5D]"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.movements.viewHistoryButton}</span>
          </a>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={summary.totalStock <= 0}
            onClick={() => {
              setMovementInitialType('sale');
              setMovementInitialBatchId(undefined);
              setMovementModalOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#315F43] px-3.5 text-xs font-semibold text-white hover:bg-[#274D36] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.movements.actions.sale}</span>
          </button>

          <button
            type="button"
            disabled={summary.totalStock <= 0}
            onClick={() => {
              setMovementInitialType('damaged');
              setMovementInitialBatchId(undefined);
              setMovementModalOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2]/40 px-3.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.movements.actions.damaged}</span>
          </button>

          <button
            type="button"
            disabled={summary.totalStock <= 0}
            onClick={() => {
              setMovementInitialType('expired_removal');
              setMovementInitialBatchId(undefined);
              setMovementModalOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#FCA5A5] bg-white px-3.5 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2]/40 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.movements.actions.expired_removal}</span>
          </button>

          <button
            type="button"
            disabled={summary.totalStock <= 0}
            onClick={() => {
              setMovementInitialType('supplier_return');
              setMovementInitialBatchId(undefined);
              setMovementModalOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#FCD34D] bg-[#FEF3C7]/40 px-3.5 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Truck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.movements.actions.supplier_return}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMovementInitialType('customer_return');
              setMovementInitialBatchId(undefined);
              setMovementModalOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#BAE6FD] bg-[#E0F2FE]/50 px-3.5 text-xs font-semibold text-[#075985] hover:bg-[#E0F2FE] transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.movements.actions.customer_return}</span>
          </button>

          {isOwner && (
            <button
              type="button"
              disabled={summary.batches.length === 0}
              onClick={() => {
                setMovementInitialType('adjustment');
                setMovementInitialBatchId(undefined);
                setMovementModalOpen(true);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D8B4FE] bg-[#F3E8FF]/60 px-3.5 text-xs font-semibold text-[#6B21A8] hover:bg-[#F3E8FF] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.movements.actions.adjustment}</span>
            </button>
          )}
        </div>
      </section>

      {/* Independent Batches Section */}
      <section className="rounded-2xl border border-[#E4ECE5] bg-white overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E4ECE5] px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#26382D]">
              {t.inventory.activeBatchesTitle}
            </h2>
            <p className="text-xs text-[#7C8A80] mt-0.5">{t.inventory.batchesSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingBatch(null);
              setBatchModalOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#EAF3E5] px-3.5 text-xs font-semibold text-[#315F43] hover:bg-[#DCEBD4] transition-colors self-start sm:self-center whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.actions.addBatch}</span>
          </button>
        </div>

        {summary.batches.length === 0 ? (
          <EmptyState
            icon={Layers}
            title={t.inventory.emptyBatchesTitle}
            description={t.inventory.emptyBatchesDesc}
            action={
              <button
                type="button"
                onClick={() => {
                  setEditingBatch(null);
                  setBatchModalOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-[#315F43] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#274D36]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t.actions.addBatch}</span>
              </button>
            }
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4ECE5] bg-[#F7F9F6] text-xs font-semibold text-[#7C8A80]">
                    <th className="py-3 px-5">{t.table.batchNumber}</th>
                    <th className="py-3 px-4">{t.table.remainingQty}</th>
                    <th className="py-3 px-4">{t.table.purchaseDate}</th>
                    <th className="py-3 px-4">{t.table.expiryDate}</th>
                    <th className="py-3 px-4">{t.table.purchaseCost}</th>
                    <th className="py-3 px-4">{t.table.supplier}</th>
                    <th className="py-3 px-4">{t.table.status}</th>
                    <th className="py-3 px-5 text-right">{t.table.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4ECE5] text-sm">
                  {summary.batches.map((batch) => {
                    const expiryInfo = classifyBatchExpiry(batch.expiryDate, warningDays);
                    return (
                      <tr key={batch.id} className="hover:bg-[#F7F9F6]/60 transition-colors">
                        <td className="py-3.5 px-5 font-mono-nums font-medium text-[#26382D]">
                          {batch.batchNumber || `B-${batch.id.slice(-5).toUpperCase()}`}
                        </td>
                        <td className="py-3.5 px-4 tabular-nums">
                          <div className="font-semibold text-[#26382D]">
                            {formatNumber(batch.quantityRemaining, language)} {product.unit}
                          </div>
                          <div className="text-[11px] text-[#7C8A80]">
                            {t.table.receivedQty}: {formatNumber(batch.quantityReceived, language)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#54675A] tabular-nums">
                          {formatShopDisplayDate(batch.purchaseDate, language)}
                        </td>
                        <td className="py-3.5 px-4 tabular-nums">
                          <div className="text-xs font-semibold text-[#26382D]">
                            {formatShopDisplayDate(batch.expiryDate, language)}
                          </div>
                          <div className="text-[11px] text-[#7C8A80]">
                            {renderDaysRemainingText(expiryInfo.daysRemaining)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono-nums text-xs text-[#26382D]">
                          {batch.purchasePrice !== undefined
                            ? formatINR(batch.purchasePrice, language)
                            : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#54675A]">
                          {batch.supplier || '—'}
                        </td>
                        <td className="py-3.5 px-4">
                          <ExpiryStatusBadge status={expiryInfo.status} />
                        </td>
                        <td className="py-3.5 px-5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setMovementInitialType(
                                  expiryInfo.status === 'expired' ? 'expired_removal' : 'sale'
                                );
                                setMovementInitialBatchId(batch.id);
                                setMovementModalOpen(true);
                              }}
                              title={t.movements.recordMovementButton}
                              aria-label={`${t.movements.recordMovementButton} ${batch.batchNumber ?? batch.id}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C9DBC9] bg-[#EAF3E5] text-[#315F43] hover:bg-[#DCEBD4]"
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBatch(batch);
                                setBatchModalOpen(true);
                              }}
                              aria-label={`${t.actions.edit} ${batch.batchNumber ?? batch.id}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4ECE5] bg-white text-[#26382D] hover:bg-[#F7F9F6]"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmError(null);
                                if (batch.quantityRemaining > 0) {
                                  setBannerError(t.inventory.cannotDeleteBatchWithStock);
                                } else {
                                  setConfirmState({ type: 'delete_batch', batch });
                                }
                              }}
                              title={
                                batch.quantityRemaining > 0
                                  ? t.inventory.cannotDeleteBatchWithStock
                                  : t.actions.delete
                              }
                              aria-label={`${t.actions.delete} ${batch.batchNumber ?? batch.id}`}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                                batch.quantityRemaining > 0
                                  ? 'border-[#E4ECE5] bg-[#F7F9F6] text-[#9CA3AF] cursor-not-allowed'
                                  : 'border-[#FCA5A5] bg-[#FEE2E2]/50 text-[#B91C1C] hover:bg-[#FEE2E2]'
                              }`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#E4ECE5]">
              {summary.batches.map((batch) => {
                const expiryInfo = classifyBatchExpiry(batch.expiryDate, warningDays);
                return (
                  <div key={batch.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono-nums text-sm font-bold text-[#26382D]">
                          {batch.batchNumber || `B-${batch.id.slice(-5).toUpperCase()}`}
                        </div>
                        <div className="text-xs text-[#7C8A80]">
                          {t.table.purchaseDate}:{' '}
                          {formatShopDisplayDate(batch.purchaseDate, language)}
                        </div>
                      </div>
                      <ExpiryStatusBadge status={expiryInfo.status} />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#F7F9F6] p-3 text-xs">
                      <div>
                        <div className="text-[#7C8A80]">{t.table.remainingQty}</div>
                        <div className="mt-0.5 font-semibold text-[#26382D] tabular-nums">
                          {formatNumber(batch.quantityRemaining, language)} /{' '}
                          {formatNumber(batch.quantityReceived, language)} {product.unit}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#7C8A80]">{t.table.expiryDate}</div>
                        <div className="mt-0.5 font-semibold text-[#26382D] tabular-nums">
                          {formatShopDisplayDate(batch.expiryDate, language)}
                        </div>
                        <div className="text-[11px] text-[#7C8A80]">
                          {renderDaysRemainingText(expiryInfo.daysRemaining)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#7C8A80]">{t.table.purchaseCost}</div>
                        <div className="mt-0.5 font-mono-nums font-semibold text-[#26382D]">
                          {batch.purchasePrice !== undefined
                            ? formatINR(batch.purchasePrice, language)
                            : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#7C8A80]">{t.table.supplier}</div>
                        <div className="mt-0.5 font-medium text-[#26382D] truncate">
                          {batch.supplier || '—'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setMovementInitialType(
                            expiryInfo.status === 'expired' ? 'expired_removal' : 'sale'
                          );
                          setMovementInitialBatchId(batch.id);
                          setMovementModalOpen(true);
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#EAF3E5] px-3 text-xs font-semibold text-[#315F43]"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.movements.recordMovementButton}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingBatch(batch);
                          setBatchModalOpen(true);
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-semibold text-[#26382D]"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.actions.edit}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setConfirmError(null);
                          if (batch.quantityRemaining > 0) {
                            setBannerError(t.inventory.cannotDeleteBatchWithStock);
                          } else {
                            setConfirmState({ type: 'delete_batch', batch });
                          }
                        }}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                          batch.quantityRemaining > 0
                            ? 'border-[#E4ECE5] bg-[#F7F9F6] text-[#9CA3AF]'
                            : 'border-[#FCA5A5] bg-[#FEE2E2]/50 text-[#B91C1C]'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.actions.delete}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Product Stock Movement History */}
      <section id="product-movement-history" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#26382D]">
              {t.movements.history.title}
            </h2>
            <p className="text-xs text-[#7C8A80] mt-0.5">{t.movements.history.subtitle}</p>
          </div>
          <Link
            to="/stock-history"
            className="text-xs font-semibold text-[#315F43] hover:text-[#4C8A5D]"
          >
            {t.actions.viewAll} →
          </Link>
        </div>

        <StockMovementHistoryList
          movements={movements}
          products={[product]}
          batches={summary.batches}
          lockedProductId={product.id}
          loading={movementsLoading}
          error={movementsError}
          onRetry={() => void loadMovements()}
        />
      </section>

      {/* Modals */}
      <StockMovementModal
        open={movementModalOpen}
        product={product}
        batches={summary.batches}
        initialMovementType={movementInitialType}
        initialBatchId={movementInitialBatchId}
        onClose={() => {
          setMovementModalOpen(false);
          setMovementInitialBatchId(undefined);
        }}
        onCompleted={(recordedMovements) => {
          setMovementModalOpen(false);
          setMovementInitialBatchId(undefined);
          setBannerError(null);
          if (recordedMovements.length > 1) {
            setBannerSuccess(
              t.movements.messages.multiBatchRecordedSuccess.replace(
                '{count}',
                String(recordedMovements.length)
              )
            );
          } else {
            setBannerSuccess(t.movements.messages.recordedSuccess);
          }
          void loadDetails();
          void loadMovements();
        }}
      />

      <ProductFormModal
        open={productModalOpen}
        editingProduct={product}
        existingProducts={allProducts}
        onClose={() => setProductModalOpen(false)}
        onSaved={({ product: savedProduct }) => {
          setProduct(savedProduct);
          setProductModalOpen(false);
          setBannerSuccess(t.inventory.productUpdatedSuccess);
        }}
      />

      <BatchFormModal
        open={batchModalOpen}
        products={allProducts.length > 0 ? allProducts : [product]}
        initialProductId={product.id}
        editingBatch={editingBatch}
        lockProductSelection
        onClose={() => {
          setBatchModalOpen(false);
          setEditingBatch(null);
        }}
        onSaved={(savedBatch, isEdit) => {
          setBatches((prev) => {
            if (isEdit) {
              return prev.map((b) => (b.id === savedBatch.id ? savedBatch : b));
            }
            return [...prev, savedBatch].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
          });
          setBatchModalOpen(false);
          setEditingBatch(null);
          setBannerSuccess(
            isEdit ? t.inventory.batchUpdatedSuccess : t.inventory.batchCreatedSuccess
          );
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={
          confirmState?.type === 'delete_product'
            ? t.inventory.deleteProductTitle
            : confirmState?.type === 'archive_product'
              ? t.inventory.archiveProductTitle
              : t.inventory.deleteBatchTitle
        }
        description={
          confirmState?.type === 'delete_product'
            ? t.inventory.deleteProductConfirm.replace('{name}', product.name)
            : confirmState?.type === 'archive_product'
              ? t.inventory.archiveProductConfirm.replace('{name}', product.name)
              : t.inventory.deleteBatchConfirm
        }
        confirmLabel={
          confirmState?.type === 'archive_product'
            ? product.isActive
              ? t.actions.archive
              : t.actions.activate
            : t.actions.delete
        }
        tone={confirmState?.type === 'archive_product' ? 'warning' : 'danger'}
        loading={confirmLoading}
        error={confirmError}
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => {
          if (!confirmLoading) {
            setConfirmState(null);
            setConfirmError(null);
          }
        }}
      />
    </div>
  );
}
