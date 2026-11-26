import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  History,
  Layers,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import {
  deleteProductSafely,
  fetchAllShopBatches,
  fetchShopProductsPage,
  ProductHasStockError,
} from '@/src/services/inventoryService';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';
import { Batch, Product } from '@/src/types';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_WARNING_DAYS,
  formatShopDisplayDate,
} from '@/src/utils/date';
import { formatNumber } from '@/src/utils/format';
import { computeProductInventorySummary } from '@/src/utils/inventory';
import { ConfirmDialog } from '@/src/components/common/ConfirmDialog';
import { EmptyState } from '@/src/components/common/EmptyState';
import { BatchFormModal } from '@/src/components/inventory/BatchFormModal';
import { ProductFormModal } from '@/src/components/inventory/ProductFormModal';
import { ExpiryStatusBadge, StockStatusBadge } from '@/src/components/inventory/StatusBadges';

const SERVER_PAGE_SIZE = 50;
const CLIENT_PAGE_SIZE = 12;

export function InventoryPage() {
  const { shop } = useAuth();
  const { t, language } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState<Product[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [nextCursor, setNextCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreServer, setHasMoreServer] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [expiryFilter, setExpiryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('earliest_expiry');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  // Modals
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchTargetProductId, setBatchTargetProductId] = useState<string | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadInventory = useCallback(async () => {
    if (!shop) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);

    try {
      const [pageResult, allBatches] = await Promise.all([
        fetchShopProductsPage(shop.id, SERVER_PAGE_SIZE, null),
        fetchAllShopBatches(shop.id),
      ]);

      setProducts(pageResult.products);
      setNextCursor(pageResult.nextCursor);
      setHasMoreServer(pageResult.hasMore);
      setBatches(allBatches);
      setCurrentPage(1);
    } catch (err) {
      const key = mapFirebaseErrorToKey(err);
      setLoadError(t.auth.errors[key]);
    } finally {
      setLoading(false);
    }
  }, [shop, t.auth.errors]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  // Support deep link `/inventory?action=add` from Dashboard
  useEffect(() => {
    const action = searchParams.get('action');
    if (action === 'add') {
      setEditingProduct(null);
      setProductModalOpen(true);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('action');
      setSearchParams(nextParams, { replace: true });
    } else if (action === 'add-batch') {
      setBatchTargetProductId(undefined);
      setBatchModalOpen(true);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('action');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  async function handleLoadMoreProducts() {
    if (!shop || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const pageResult = await fetchShopProductsPage(shop.id, SERVER_PAGE_SIZE, nextCursor);
      setProducts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const uniqueNew = pageResult.products.filter((p) => !existingIds.has(p.id));
        return [...prev, ...uniqueNew];
      });
      setNextCursor(pageResult.nextCursor);
      setHasMoreServer(pageResult.hasMore);
    } catch (err) {
      const key = mapFirebaseErrorToKey(err);
      setBannerError(t.auth.errors[key]);
    } finally {
      setLoadingMore(false);
    }
  }

  const warningDays = shop?.settings.warningPeriodDays ?? DEFAULT_WARNING_DAYS;
  const defaultThreshold = shop?.settings.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;

  const summaries = useMemo(() => {
    return products.map((product) =>
      computeProductInventorySummary(product, batches, warningDays, defaultThreshold)
    );
  }, [products, batches, warningDays, defaultThreshold]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(shop?.settings.categories ?? []);
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [shop?.settings.categories, products]);

  const filteredAndSorted = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();

    const filtered = summaries.filter((item) => {
      if (!includeArchived && !item.product.isActive) return false;

      if (needle) {
        const matchesName = item.product.name.toLowerCase().includes(needle);
        const matchesBarcode = item.product.barcode?.toLowerCase().includes(needle) ?? false;
        const matchesBrand = item.product.brand?.toLowerCase().includes(needle) ?? false;
        if (!matchesName && !matchesBarcode && !matchesBrand) return false;
      }

      if (categoryFilter !== 'all' && item.product.category !== categoryFilter) {
        return false;
      }

      if (expiryFilter !== 'all') {
        if (item.earliestExpiryStatus !== expiryFilter) return false;
      }

      if (stockFilter !== 'all' && item.stockStatus !== stockFilter) {
        return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      if (sortOrder === 'name_asc') {
        return a.product.name.localeCompare(b.product.name);
      }
      if (sortOrder === 'stock_high') {
        return b.totalStock - a.totalStock;
      }
      if (sortOrder === 'newest') {
        return b.product.createdAt.localeCompare(a.product.createdAt);
      }
      // earliest_expiry
      if (!a.earliestExpiryDate && !b.earliestExpiryDate) {
        return a.product.name.localeCompare(b.product.name);
      }
      if (!a.earliestExpiryDate) return 1;
      if (!b.earliestExpiryDate) return -1;
      return a.earliestExpiryDate.localeCompare(b.earliestExpiryDate);
    });
  }, [
    summaries,
    includeArchived,
    searchQuery,
    categoryFilter,
    expiryFilter,
    stockFilter,
    sortOrder,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / CLIENT_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * CLIENT_PAGE_SIZE;
    return filteredAndSorted.slice(start, start + CLIENT_PAGE_SIZE);
  }, [filteredAndSorted, safePage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, categoryFilter, expiryFilter, stockFilter, sortOrder, includeArchived]);

  function resetFilters() {
    setSearchQuery('');
    setCategoryFilter('all');
    setExpiryFilter('all');
    setStockFilter('all');
    setSortOrder('earliest_expiry');
    setIncludeArchived(false);
  }

  function renderDaysBadgeText(days: number | null) {
    if (days === null) return '';
    if (days === 0) return `(${t.inventory.todayLabel})`;
    if (days > 0) return `(${formatNumber(days, language)} ${t.inventory.daysLeft})`;
    return `(${formatNumber(Math.abs(days), language)} ${t.inventory.expiredDaysAgo})`;
  }

  async function handleConfirmDeleteProduct() {
    if (!shop || !deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      await deleteProductSafely(shop.id, deleteTarget.id);
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setBatches((prev) => prev.filter((b) => b.productId !== deleteTarget.id));
      setBannerSuccess(t.inventory.productDeletedSuccess);
      setDeleteTarget(null);
    } catch (err) {
      if (err instanceof ProductHasStockError) {
        setDeleteError(t.inventory.cannotDeleteProductWithStock);
      } else {
        const key = mapFirebaseErrorToKey(err);
        setDeleteError(t.auth.errors[key]);
      }
    } finally {
      setDeleting(false);
    }
  }

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    categoryFilter !== 'all' ||
    expiryFilter !== 'all' ||
    stockFilter !== 'all' ||
    includeArchived;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#26382D]">{t.nav.inventory}</h1>
          <p className="mt-1 text-sm text-[#7C8A80]">{t.pages.inventorySubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/stock-history')}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E4ECE5] bg-white px-3.5 text-xs sm:text-sm font-semibold text-[#26382D] hover:bg-[#F7F9F6] transition-colors whitespace-nowrap"
          >
            <History className="h-4 w-4 text-[#4C8A5D]" aria-hidden="true" />
            <span>{t.movements.viewHistoryButton}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadInventory()}
            disabled={loading}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E4ECE5] bg-white px-3.5 text-xs sm:text-sm font-semibold text-[#26382D] hover:bg-[#F7F9F6] disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{t.actions.refresh}</span>
          </button>

          <button
            type="button"
            disabled={products.length === 0}
            onClick={() => {
              setBatchTargetProductId(undefined);
              setBatchModalOpen(true);
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#C9DBC9] bg-[#EAF3E5] px-4 text-xs sm:text-sm font-semibold text-[#315F43] hover:bg-[#DCEBD4] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span>{t.actions.addBatch}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setProductModalOpen(true);
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#315F43] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#274D36] transition-colors whitespace-nowrap"
          >
            <ScanBarcode className="h-4 w-4" aria-hidden="true" />
            <span>{t.actions.addProduct}</span>
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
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

      {/* Filter Toolbar */}
      <div className="rounded-2xl border border-[#E4ECE5] bg-white p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7C8A80]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.filters.searchPlaceholder}
              aria-label={t.filters.searchPlaceholder}
              className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] pl-9 pr-3 text-sm text-[#26382D] placeholder:text-[#7C8A80] focus:bg-white focus:border-[#4C8A5D]"
            />
          </div>

          <select
            aria-label={t.filters.allCategories}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-10 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs sm:text-sm font-medium text-[#26382D]"
          >
            <option value="all">{t.filters.allCategories}</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label={t.filters.allStatuses}
            value={expiryFilter}
            onChange={(e) => setExpiryFilter(e.target.value)}
            className="h-10 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs sm:text-sm font-medium text-[#26382D]"
          >
            <option value="all">{t.filters.allStatuses}</option>
            <option value="fresh">{t.status.fresh}</option>
            <option value="expiring_soon">{t.status.expiringSoon}</option>
            <option value="expiring_today">{t.status.expiringToday}</option>
            <option value="expired">{t.status.expired}</option>
          </select>

          <div className="flex gap-2">
            <select
              aria-label={t.filters.allStockStatuses}
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              className="h-10 flex-1 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs sm:text-sm font-medium text-[#26382D]"
            >
              <option value="all">{t.filters.allStockStatuses}</option>
              <option value="in_stock">{t.status.inStock}</option>
              <option value="low_stock">{t.status.lowStock}</option>
              <option value="out_of_stock">{t.status.outOfStock}</option>
            </select>

            <select
              aria-label={t.filters.sortEarliestExpiry}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="h-10 flex-1 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs sm:text-sm font-medium text-[#26382D]"
            >
              <option value="earliest_expiry">{t.filters.sortEarliestExpiry}</option>
              <option value="name_asc">{t.filters.sortNameAsc}</option>
              <option value="stock_high">{t.filters.sortStockHigh}</option>
              <option value="newest">{t.filters.sortNewest}</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#7C8A80]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="h-4 w-4 rounded border-[#C9DBC9] text-[#315F43] focus:ring-[#4C8A5D]"
            />
            <span>{t.inventory.includeArchivedToggle}</span>
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="font-semibold text-[#315F43] hover:text-[#4C8A5D]"
            >
              {t.filters.clearFilters}
            </button>
          )}
        </div>
      </div>

      {/* Inventory Content */}
      <div className="rounded-2xl border border-[#E4ECE5] bg-white overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="h-14 animate-pulse rounded-xl bg-[#F7F9F6]"
              />
            ))}
          </div>
        ) : loadError ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="mx-auto h-7 w-7 text-[#B91C1C]" aria-hidden="true" />
            <p className="font-display text-base font-bold text-[#26382D]">
              {t.inventory.loadErrorTitle}
            </p>
            <p className="text-xs sm:text-sm text-[#B91C1C]">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadInventory()}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#315F43] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#274D36]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{t.actions.retry}</span>
            </button>
          </div>
        ) : products.length === 0 ? (
          <EmptyState
            icon={Package}
            title={t.dashboard.emptyInventory}
            description={t.dashboard.emptyInventorySub}
            action={
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setProductModalOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-[#315F43] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#274D36] transition-colors"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t.actions.addProduct}</span>
              </button>
            }
          />
        ) : filteredAndSorted.length === 0 ? (
          <EmptyState
            icon={Search}
            title={t.inventory.emptyFilteredTitle}
            description={t.inventory.emptyFilteredDesc}
            action={
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-2 rounded-xl border border-[#C9DBC9] bg-white px-4 py-2 text-xs font-semibold text-[#315F43] hover:bg-[#EAF3E5]"
              >
                <span>{t.filters.clearFilters}</span>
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
                    <th className="py-3 px-5">{t.table.product}</th>
                    <th className="py-3 px-4">{t.table.category}</th>
                    <th className="py-3 px-4">{t.table.totalStock}</th>
                    <th className="py-3 px-4">{t.table.earliestExpiry}</th>
                    <th className="py-3 px-4">{t.table.status}</th>
                    <th className="py-3 px-5 text-right">{t.table.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4ECE5] text-sm">
                  {paginatedItems.map((item) => {
                    const batchLabel =
                      item.activeBatchCount === 1
                        ? t.inventory.batchesCountSingle
                        : t.inventory.batchesCountPlural;

                    return (
                      <tr
                        key={item.product.id}
                        className="hover:bg-[#F7F9F6]/70 transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3 min-w-0">
                            {item.product.imageUrl ? (
                              <img
                                src={item.product.imageUrl}
                                alt={item.product.name}
                                className="h-10 w-10 shrink-0 rounded-lg border border-[#E4ECE5] object-cover bg-[#F7F9F6]"
                              />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EAF3E5] text-[#315F43]">
                                <Package className="h-5 w-5" aria-hidden="true" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => navigate(`/inventory/${item.product.id}`)}
                                className="font-semibold text-[#26382D] hover:text-[#315F43] text-left truncate block max-w-[240px]"
                              >
                                {item.product.name}
                              </button>
                              <div className="text-[11px] text-[#7C8A80] font-mono-nums truncate max-w-[240px]">
                                {[item.product.brand, item.product.barcode]
                                  .filter(Boolean)
                                  .join(' · ') || item.product.unit}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center rounded-lg bg-[#F7F9F6] border border-[#E4ECE5] px-2.5 py-1 text-xs font-medium text-[#26382D] whitespace-nowrap">
                            {item.product.category}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 tabular-nums">
                          <div className="font-semibold text-[#26382D]">
                            {formatNumber(item.totalStock, language)} {item.product.unit}
                          </div>
                          <div className="text-[11px] text-[#7C8A80]">
                            ({formatNumber(item.activeBatchCount, language)} {batchLabel})
                          </div>
                        </td>

                        <td className="py-3.5 px-4 tabular-nums">
                          {item.earliestExpiryDate ? (
                            <div>
                              <div className="text-xs font-semibold text-[#26382D]">
                                {formatShopDisplayDate(item.earliestExpiryDate, language)}
                              </div>
                              <div className="text-[11px] text-[#7C8A80]">
                                {renderDaysBadgeText(item.earliestDaysRemaining)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-[#7C8A80]">
                              {t.inventory.noExpiryRecorded}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1.5">
                            <StockStatusBadge
                              status={item.stockStatus}
                              archived={!item.product.isActive}
                            />
                            {item.earliestExpiryStatus && (
                              <ExpiryStatusBadge status={item.earliestExpiryStatus} />
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => navigate(`/inventory/${item.product.id}`)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E4ECE5] bg-white px-2.5 text-xs font-semibold text-[#26382D] hover:bg-[#F7F9F6]"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#4C8A5D]" aria-hidden="true" />
                              <span>{t.actions.view}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setBatchTargetProductId(item.product.id);
                                setBatchModalOpen(true);
                              }}
                              title={t.actions.addBatch}
                              aria-label={`${t.actions.addBatch}: ${item.product.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C9DBC9] bg-[#EAF3E5] text-[#315F43] hover:bg-[#DCEBD4]"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setEditingProduct(item.product);
                                setProductModalOpen(true);
                              }}
                              aria-label={`${t.actions.edit}: ${item.product.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4ECE5] bg-white text-[#26382D] hover:bg-[#F7F9F6]"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                if (item.totalStock > 0) {
                                  setBannerError(t.inventory.cannotDeleteProductWithStock);
                                } else {
                                  setDeleteTarget(item.product);
                                }
                              }}
                              title={
                                item.totalStock > 0
                                  ? t.inventory.cannotDeleteProductWithStock
                                  : t.actions.delete
                              }
                              aria-label={`${t.actions.delete}: ${item.product.name}`}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${
                                item.totalStock > 0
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

            {/* Mobile Card List (zero horizontal overflow) */}
            <div className="md:hidden divide-y divide-[#E4ECE5]">
              {paginatedItems.map((item) => {
                const batchLabel =
                  item.activeBatchCount === 1
                    ? t.inventory.batchesCountSingle
                    : t.inventory.batchesCountPlural;

                return (
                  <div key={item.product.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {item.product.imageUrl ? (
                          <img
                            src={item.product.imageUrl}
                            alt={item.product.name}
                            className="h-11 w-11 shrink-0 rounded-lg border border-[#E4ECE5] object-cover"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#EAF3E5] text-[#315F43]">
                            <Package className="h-5 w-5" aria-hidden="true" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => navigate(`/inventory/${item.product.id}`)}
                            className="font-semibold text-sm text-[#26382D] text-left break-words"
                          >
                            {item.product.name}
                          </button>
                          <div className="text-xs text-[#7C8A80] mt-0.5">
                            {item.product.category}
                            {item.product.barcode ? ` · ${item.product.barcode}` : ''}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <StockStatusBadge
                        status={item.stockStatus}
                        archived={!item.product.isActive}
                      />
                      {item.earliestExpiryStatus && (
                        <ExpiryStatusBadge status={item.earliestExpiryStatus} />
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#F7F9F6] p-3 text-xs">
                      <div>
                        <div className="text-[#7C8A80]">{t.table.totalStock}</div>
                        <div className="mt-0.5 font-semibold text-[#26382D] tabular-nums">
                          {formatNumber(item.totalStock, language)} {item.product.unit}
                        </div>
                        <div className="text-[11px] text-[#7C8A80]">
                          ({formatNumber(item.activeBatchCount, language)} {batchLabel})
                        </div>
                      </div>
                      <div>
                        <div className="text-[#7C8A80]">{t.table.earliestExpiry}</div>
                        <div className="mt-0.5 font-semibold text-[#26382D] tabular-nums">
                          {item.earliestExpiryDate
                            ? formatShopDisplayDate(item.earliestExpiryDate, language)
                            : t.inventory.noExpiryRecorded}
                        </div>
                        {item.earliestDaysRemaining !== null && (
                          <div className="text-[11px] text-[#7C8A80]">
                            {renderDaysBadgeText(item.earliestDaysRemaining)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/inventory/${item.product.id}`)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-semibold text-[#26382D]"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#4C8A5D]" aria-hidden="true" />
                        <span>{t.actions.view}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBatchTargetProductId(item.product.id);
                          setBatchModalOpen(true);
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#EAF3E5] px-3 text-xs font-semibold text-[#315F43]"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.actions.addBatch}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct(item.product);
                          setProductModalOpen(true);
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-semibold text-[#26382D]"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.actions.edit}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination & Incremental Server Load Footer */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#E4ECE5] px-5 py-3.5 text-xs text-[#7C8A80]">
              <div className="tabular-nums">
                {t.inventory.paginationShowing}{' '}
                <strong className="text-[#26382D]">
                  {formatNumber((safePage - 1) * CLIENT_PAGE_SIZE + 1, language)}–
                  {formatNumber(
                    Math.min(safePage * CLIENT_PAGE_SIZE, filteredAndSorted.length),
                    language
                  )}
                </strong>{' '}
                / {formatNumber(filteredAndSorted.length, language)}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {hasMoreServer && (
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => void handleLoadMoreProducts()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#C9DBC9] bg-[#EAF3E5] px-3 text-xs font-semibold text-[#315F43] hover:bg-[#DCEBD4] disabled:opacity-60"
                  >
                    {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    <span>{t.actions.loadMore}</span>
                  </button>
                )}

                {totalPages > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E4ECE5] bg-white px-2.5 font-semibold text-[#26382D] hover:bg-[#F7F9F6] disabled:opacity-50"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.inventory.prevPage}</span>
                    </button>
                    <span className="px-2 tabular-nums font-medium text-[#26382D]">
                      {t.inventory.paginationPage} {formatNumber(safePage, language)} /{' '}
                      {formatNumber(totalPages, language)}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E4ECE5] bg-white px-2.5 font-semibold text-[#26382D] hover:bg-[#F7F9F6] disabled:opacity-50"
                    >
                      <span>{t.inventory.nextPage}</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      <ProductFormModal
        open={productModalOpen}
        editingProduct={editingProduct}
        existingProducts={products}
        onClose={() => {
          setProductModalOpen(false);
          setEditingProduct(null);
        }}
        onSaved={({ product: savedProduct, batch: createdBatch, isEdit }) => {
          setProducts((prev) => {
            if (isEdit) {
              return prev.map((p) => (p.id === savedProduct.id ? savedProduct : p));
            }
            return [savedProduct, ...prev];
          });
          if (createdBatch) {
            setBatches((prev) =>
              [...prev, createdBatch].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
            );
          }
          setProductModalOpen(false);
          setEditingProduct(null);
          setBannerSuccess(
            isEdit ? t.inventory.productUpdatedSuccess : t.inventory.productCreatedSuccess
          );
        }}
        onSwitchToAddBatch={(existingProduct) => {
          setProductModalOpen(false);
          setEditingProduct(null);
          setBatchTargetProductId(existingProduct.id);
          setBatchModalOpen(true);
        }}
      />

      {/* Add Batch Modal */}
      <BatchFormModal
        open={batchModalOpen}
        products={products}
        initialProductId={batchTargetProductId}
        onClose={() => {
          setBatchModalOpen(false);
          setBatchTargetProductId(undefined);
        }}
        onSaved={(createdBatch) => {
          setBatches((prev) =>
            [...prev, createdBatch].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
          );
          setBatchModalOpen(false);
          setBatchTargetProductId(undefined);
          setBannerSuccess(t.inventory.batchCreatedSuccess);
        }}
      />

      {/* Delete Product Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t.inventory.deleteProductTitle}
        description={t.inventory.deleteProductConfirm.replace('{name}', deleteTarget?.name ?? '')}
        confirmLabel={t.actions.delete}
        tone="danger"
        loading={deleting}
        error={deleteError}
        onConfirm={() => void handleConfirmDeleteProduct()}
        onCancel={() => {
          if (!deleting) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      />
    </div>
  );
}
