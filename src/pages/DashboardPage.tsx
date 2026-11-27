import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarCheck2,
  Coins,
  Database,
  Eye,
  Layers,
  Leaf,
  Package,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';
import { createProductWithOptionalBatch, fetchAllShopBatches, fetchAllShopProducts } from '@/src/services/inventoryService';
import { fetchAllShopStockMovements } from '@/src/services/stockMovementService';
import { generateExpiryNotificationsForShop } from '@/src/services/notificationService';
import { Batch, Product, StockMovement } from '@/src/types';
import {
  classifyBatchExpiry,
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_WARNING_DAYS,
  formatShopDisplayDate,
  getShopGreetingPeriod,
  getShopLocalDateString,
  SHOP_TIMEZONE,
} from '@/src/utils/date';
import { formatINR, formatNumber } from '@/src/utils/format';
import {
  buildExpiryMonitorRows,
  computeDashboardInventoryMetrics,
  computeProductInventorySummary,
  roundQuantity,
} from '@/src/utils/inventory';
import { computePurchaseRecommendations } from '@/src/utils/recommendations';
import { EmptyState } from '@/src/components/common/EmptyState';
import { ShopIllustration } from '@/src/components/common/ShopIllustration';
import { ExpiryStatusBadge, StockStatusBadge } from '@/src/components/inventory/StatusBadges';

export function DashboardPage() {
  const { t, language } = useTranslation();
  const { userProfile, shop, connectionState } = useAuth();
  const navigate = useNavigate();

  const [products, setProducts] = useState<Product[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loadingInventory, setLoadingInventory] = useState(true);
  const [inventoryError, setInventoryError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('earliest_expiry');

  const loadDashboardInventory = useCallback(async () => {
    if (!shop) {
      setLoadingInventory(false);
      return;
    }

    setLoadingInventory(true);
    setInventoryError(null);
    try {
      let [allProducts, allBatches, allMovements] = await Promise.all([
        fetchAllShopProducts(shop.id),
        fetchAllShopBatches(shop.id),
        fetchAllShopStockMovements(shop.id),
      ]);

      const hasDemo = allProducts.some((p) => p.name === 'Amul Taaza Milk (Demo)');
      if (!hasDemo) {
        try {
          await createProductWithOptionalBatch(
            shop.id,
            {
              name: 'Amul Taaza Milk (Demo)',
              category: 'Dairy',
              unit: 'pkt',
              defaultPurchasePrice: 30,
              defaultSellingPrice: 35,
              supplier: 'Demo Supplier',
            },
            {
              batchNumber: 'DEMO-EXPIRED-001',
              quantityReceived: 5,
              purchaseDate: '2026-11-20',
              expiryDate: '2026-11-25',
              purchasePrice: 30,
              sellingPrice: 35,
              supplier: 'Demo Supplier',
              notes: 'College project presentation demo batch (expired yesterday)',
            }
          );
          [allProducts, allBatches] = await Promise.all([
            fetchAllShopProducts(shop.id),
            fetchAllShopBatches(shop.id),
          ]);
        } catch {
          // ignore seeding collision or permission error
        }
      }

      setProducts(allProducts);
      setBatches(allBatches);
      setMovements(allMovements);

      // Ensure expiry notifications are synced for the shop
      void generateExpiryNotificationsForShop(shop.id, shop.settings, allProducts, allBatches);
    } catch (err) {
      const key = mapFirebaseErrorToKey(err);
      setInventoryError(t.auth.errors[key]);
    } finally {
      setLoadingInventory(false);
    }
  }, [shop, t.auth.errors]);

  useEffect(() => {
    void loadDashboardInventory();
  }, [loadDashboardInventory]);

  const shopTimeZone = shop?.settings.timezone || SHOP_TIMEZONE;
  const todayStr = getShopLocalDateString(new Date(), shopTimeZone);
  const greetingPeriod = getShopGreetingPeriod(new Date(), shopTimeZone);
  const greetingText = t.greetings[greetingPeriod];
  const ownerGreetingName =
    userProfile?.displayName || shop?.ownerName || t.app.shopOwnerDefault;

  const warningDays = shop?.settings.warningPeriodDays ?? DEFAULT_WARNING_DAYS;
  const defaultThreshold = shop?.settings.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;

  const metrics = useMemo(
    () => computeDashboardInventoryMetrics(products, batches, warningDays, todayStr),
    [products, batches, warningDays, todayStr]
  );

  const urgentReminderRows = useMemo(() => {
    return buildExpiryMonitorRows(products, batches, warningDays, todayStr)
      .filter((row) => row.expiryStatus !== 'fresh')
      .slice(0, 4);
  }, [products, batches, warningDays, todayStr]);

  const estimatedLoss = useMemo(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));
    let totalLoss = 0;
    let hasCostData = false;

    for (const batch of batches) {
      if (!batch.isActive || batch.quantityRemaining <= 0) continue;
      const { status } = classifyBatchExpiry(batch.expiryDate, warningDays, todayStr);
      if (status === 'expired') {
        const product = productMap.get(batch.productId);
        const cost = batch.purchasePrice ?? product?.defaultPurchasePrice ?? 0;
        if (cost > 0) {
          totalLoss += batch.quantityRemaining * cost;
          hasCostData = true;
        }
      }
    }
    return {
      totalLoss: roundQuantity(totalLoss),
      hasCostData,
    };
  }, [products, batches, warningDays, todayStr]);

  const recommendationsResult = useMemo(
    () =>
      computePurchaseRecommendations(products, batches, movements, {
        warningPeriodDays: warningDays,
        defaultLowStockThreshold: defaultThreshold,
        language,
        todayStr,
      }),
    [products, batches, movements, warningDays, defaultThreshold, language, todayStr]
  );

  const topDashboardRecommendations = useMemo(() => {
    const actionable = recommendationsResult.recommendations.filter(
      (r) =>
        r.recommendationCategory === 'purchase_cautiously' ||
        r.recommendationCategory === 'restock_suggested' ||
        r.recommendationCategory === 'at_risk'
    );
    const source =
      actionable.length > 0 ? actionable : recommendationsResult.recommendations;
    return source.slice(0, 3);
  }, [recommendationsResult.recommendations]);

  const productSummaries = useMemo(
    () =>
      products
        .filter((p) => p.isActive)
        .map((product) =>
          computeProductInventorySummary(product, batches, warningDays, defaultThreshold, todayStr)
        ),
    [products, batches, warningDays, defaultThreshold, todayStr]
  );

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(shop?.settings.categories ?? []);
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [shop?.settings.categories, products]);

  const previewRows = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    const filtered = productSummaries.filter((item) => {
      if (needle) {
        const matchesName = item.product.name.toLowerCase().includes(needle);
        const matchesBarcode = item.product.barcode?.toLowerCase().includes(needle) ?? false;
        const matchesBrand = item.product.brand?.toLowerCase().includes(needle) ?? false;
        if (!matchesName && !matchesBarcode && !matchesBrand) return false;
      }
      if (categoryFilter !== 'all' && item.product.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && item.earliestExpiryStatus !== statusFilter) return false;
      return true;
    });

    return filtered
      .sort((a, b) => {
        if (sortOrder === 'name_asc') return a.product.name.localeCompare(b.product.name);
        if (sortOrder === 'stock_high') return b.totalStock - a.totalStock;
        if (!a.earliestExpiryDate && !b.earliestExpiryDate) {
          return a.product.name.localeCompare(b.product.name);
        }
        if (!a.earliestExpiryDate) return 1;
        if (!b.earliestExpiryDate) return -1;
        return a.earliestExpiryDate.localeCompare(b.earliestExpiryDate);
      })
      .slice(0, 8);
  }, [productSummaries, searchQuery, categoryFilter, statusFilter, sortOrder]);

  // SVG Donut math (radius = 46 => circumference ≈ 289.03)
  const donutCircumference = 2 * Math.PI * 46;
  const freshLen =
    metrics.totalStock > 0 ? (metrics.freshStock / metrics.totalStock) * donutCircumference : 0;
  const expiringLen =
    metrics.totalStock > 0
      ? (metrics.expiringSoonStock / metrics.totalStock) * donutCircumference
      : 0;
  const expiredLen =
    metrics.totalStock > 0 ? (metrics.expiredStock / metrics.totalStock) * donutCircumference : 0;

  return (
    <div className="space-y-6">
      {/* Hero Greeting & Primary Actions */}
      <section className="relative overflow-hidden rounded-2xl border border-[#E4ECE5] bg-white px-5 py-6 sm:px-7 sm:py-7">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-6">
          <div className="space-y-5 max-w-3xl">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#26382D] text-balance">
                {greetingText}, {ownerGreetingName}
              </h1>
              <p className="mt-1.5 text-sm sm:text-base text-[#7C8A80]">
                {t.greetings.subtitle}
              </p>
            </div>

            {/* Two Primary Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-2xl">
              <button
                type="button"
                onClick={() => navigate('/inventory?action=add')}
                className="group flex items-center justify-between gap-4 rounded-xl bg-[#315F43] px-4 py-3.5 text-left text-white shadow-sm hover:bg-[#274D36] transition-colors min-h-[68px]"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15">
                    <ScanBarcode className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-sm sm:text-base font-semibold truncate">
                      {t.actions.addProduct}
                    </div>
                    <div className="text-xs text-white/80 truncate">
                      {t.actions.addProductSub}
                    </div>
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-white/80 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={() => navigate('/expiry-monitor')}
                className="group flex items-center justify-between gap-4 rounded-xl border border-[#C9DBC9] bg-[#F7F9F6] px-4 py-3.5 text-left text-[#26382D] hover:bg-[#EAF3E5] transition-colors min-h-[68px]"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white border border-[#E4ECE5] text-[#315F43]">
                    <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-sm sm:text-base font-semibold truncate">
                      {t.actions.checkExpiry}
                    </div>
                    <div className="text-xs text-[#7C8A80] truncate">
                      {t.actions.checkExpirySub}
                    </div>
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-[#4C8A5D] transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          <div className="hidden xl:flex shrink-0 items-end justify-end">
            <ShopIllustration />
          </div>
        </div>
      </section>

      {/* Real Firebase Connection Notice (only rendered if unconfigured or offline) */}
      {(connectionState === 'unconfigured' || connectionState === 'offline') && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#FCD34D] bg-[#FEF3C7]/70 px-4 py-3.5">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-[#26382D]">
                {connectionState === 'offline'
                  ? t.dashboard.firebaseOfflineTitle
                  : t.dashboard.firebasePendingTitle}
              </p>
              <p className="text-xs text-[#54675A] mt-0.5 leading-relaxed">
                {connectionState === 'offline'
                  ? t.dashboard.firebaseOfflineBody
                  : t.dashboard.firebasePendingBody}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="shrink-0 self-start sm:self-center rounded-lg border border-[#B45309]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#B45309] hover:bg-[#F7F9F6] transition-colors whitespace-nowrap"
          >
            {t.actions.goToSettings}
          </button>
        </div>
      )}

      {inventoryError && connectionState === 'connected' && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-4 py-3 text-xs sm:text-sm text-[#B91C1C]"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{inventoryError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboardInventory()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#FCA5A5] bg-white px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] self-start sm:self-auto"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.actions.retry}</span>
          </button>
        </div>
      )}

      {/* 6 Summary KPI Cards */}
      <section aria-label="Inventory summary metrics">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <button
            type="button"
            onClick={() => navigate('/inventory')}
            className="flex flex-col justify-between rounded-xl border border-[#E4ECE5] bg-white p-4 text-left hover:border-[#4C8A5D]/50 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF3E5] text-[#4C8A5D]">
                <Package className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="text-xs font-medium text-[#7C8A80] truncate">{t.summary.products}</span>
            </div>
            <div className="mt-3">
              <div className="font-display text-2xl font-bold text-[#26382D] tabular-nums">
                {formatNumber(metrics.uniqueProductCount, language)}
              </div>
              <div className="text-[11px] text-[#7C8A80] mt-0.5 truncate">{t.summary.productsSub}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/inventory')}
            className="flex flex-col justify-between rounded-xl border border-[#E4ECE5] bg-white p-4 text-left hover:border-[#4C8A5D]/50 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF3E5] text-[#4C8A5D]">
                <Layers className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="text-xs font-medium text-[#7C8A80] truncate">{t.summary.totalStock}</span>
            </div>
            <div className="mt-3">
              <div className="font-display text-2xl font-bold text-[#26382D] tabular-nums">
                {formatNumber(metrics.totalStock, language)}
              </div>
              <div className="text-[11px] text-[#7C8A80] mt-0.5 truncate">{t.summary.totalStockSub}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/expiry-monitor?filter=fresh')}
            className="flex flex-col justify-between rounded-xl border border-[#E4ECE5] bg-white p-4 text-left hover:border-[#4C8A5D]/50 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF3E5] text-[#315F43]">
                <Leaf className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="text-xs font-medium text-[#7C8A80] truncate">{t.summary.freshStock}</span>
            </div>
            <div className="mt-3">
              <div className="font-display text-2xl font-bold text-[#26382D] tabular-nums">
                {formatNumber(metrics.freshStock, language)}
              </div>
              <div className="text-[11px] font-medium text-[#315F43] mt-0.5 tabular-nums">
                {t.status.fresh}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/expiry-monitor?filter=expiring_soon')}
            className="flex flex-col justify-between rounded-xl border border-[#E4ECE5] bg-white p-4 text-left hover:border-[#D97706]/50 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#B45309]">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="text-xs font-medium text-[#7C8A80] truncate">{t.summary.expiringSoon}</span>
            </div>
            <div className="mt-3">
              <div className="font-display text-2xl font-bold text-[#26382D] tabular-nums">
                {formatNumber(metrics.expiringSoonStock, language)}
              </div>
              <div className="text-[11px] font-medium text-[#B45309] mt-0.5">
                {t.status.expiringSoon}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/expiry-monitor?filter=expired')}
            className="flex flex-col justify-between rounded-xl border border-[#E4ECE5] bg-white p-4 text-left hover:border-[#DC2626]/50 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#B91C1C]">
                <XCircle className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="text-xs font-medium text-[#7C8A80] truncate">{t.summary.expiredStock}</span>
            </div>
            <div className="mt-3">
              <div className="font-display text-2xl font-bold text-[#26382D] tabular-nums">
                {formatNumber(metrics.expiredStock, language)}
              </div>
              <div className="text-[11px] font-medium text-[#B91C1C] mt-0.5">
                {t.status.expired}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/insights')}
            className="flex flex-col justify-between rounded-xl border border-[#E4ECE5] bg-white p-4 text-left hover:border-[#4C8A5D]/50 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF3E5] text-[#4C8A5D]">
                <Coins className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="text-xs font-medium text-[#7C8A80] truncate">{t.summary.estimatedLoss}</span>
            </div>
            <div className="mt-3">
              <div className="font-display text-2xl font-bold text-[#26382D] tabular-nums">
                {estimatedLoss.hasCostData ? formatINR(estimatedLoss.totalLoss, language) : '—'}
              </div>
              <div className="text-[11px] text-[#7C8A80] mt-0.5 truncate">
                {estimatedLoss.hasCostData
                  ? t.summary.expiredUnitsSub.replace(
                      '{count}',
                      formatNumber(metrics.expiredStock, language)
                    )
                  : t.summary.noCostData}
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Middle 3-Column Row: Expiry Reminders, Inventory Overview, Smart Recommendation */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Expiry Reminders (Live Expired & Near-Expiry Batches) */}
        <div className="lg:col-span-5 rounded-2xl border border-[#E4ECE5] bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E4ECE5]">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="h-4 w-4 text-[#4C8A5D] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-sm sm:text-base font-semibold text-[#26382D] truncate">
                {t.dashboard.expiryRemindersTitle}
              </h2>
              <span className="text-xs text-[#7C8A80] whitespace-nowrap">
                ({t.dashboard.nextNDaysCount.replace('{days}', formatNumber(warningDays, language))})
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/expiry-monitor')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#315F43] hover:text-[#4C8A5D] whitespace-nowrap shrink-0"
            >
              <span>{t.actions.viewAll}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          {urgentReminderRows.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <EmptyState
                compact
                icon={CalendarCheck2}
                title={t.dashboard.emptyReminders}
              />
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between gap-2.5 pt-3">
              <div className="space-y-2">
                {urgentReminderRows.map((row) => {
                  const batchCode =
                    row.batch.batchNumber || `B-${row.batch.id.slice(-5).toUpperCase()}`;
                  return (
                    <button
                      key={row.batch.id}
                      type="button"
                      onClick={() => navigate(`/inventory/${row.product.id}`)}
                      className="w-full text-left rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] hover:bg-[#EAF3E5]/50 px-3 py-2.5 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-xs sm:text-sm text-[#26382D] truncate">
                          {row.product.name}
                        </div>
                        <div className="text-[11px] text-[#7C8A80] tabular-nums truncate mt-0.5">
                          <span className="font-mono-nums">{batchCode}</span> ·{' '}
                          {formatNumber(row.batch.quantityRemaining, language)} {row.product.unit} ·{' '}
                          {formatShopDisplayDate(row.batch.expiryDate, language, shopTimeZone)}
                        </div>
                      </div>
                      <ExpiryStatusBadge status={row.expiryStatus} />
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => navigate('/expiry-monitor')}
                className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white py-2 text-xs font-semibold text-[#315F43] hover:bg-[#F7F9F6] transition-colors"
              >
                <span>{t.actions.checkExpiry}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Inventory Overview Donut (Live Batch Aggregation) */}
        <div className="lg:col-span-4 rounded-2xl border border-[#E4ECE5] bg-white p-5 flex flex-col">
          <div className="pb-3 border-b border-[#E4ECE5]">
            <h2 className="font-display text-sm sm:text-base font-semibold text-[#26382D]">
              {t.dashboard.inventoryOverviewTitle}
            </h2>
          </div>
          <div className="flex-1 flex flex-col sm:flex-row items-center justify-center gap-6 py-4">
            <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="#EAF3E5"
                  strokeWidth="14"
                />
                {freshLen > 0 && (
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    stroke="#315F43"
                    strokeWidth="14"
                    strokeDasharray={`${freshLen} ${donutCircumference}`}
                    strokeDashoffset={0}
                  />
                )}
                {expiringLen > 0 && (
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    stroke="#D97706"
                    strokeWidth="14"
                    strokeDasharray={`${expiringLen} ${donutCircumference}`}
                    strokeDashoffset={-freshLen}
                  />
                )}
                {expiredLen > 0 && (
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    stroke="#DC2626"
                    strokeWidth="14"
                    strokeDasharray={`${expiredLen} ${donutCircumference}`}
                    strokeDashoffset={-(freshLen + expiringLen)}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-xl font-bold text-[#26382D] tabular-nums">
                  {formatNumber(metrics.totalStock, language)}
                </span>
                <span className="text-[11px] text-[#7C8A80]">{t.dashboard.totalStockLabel}</span>
              </div>
            </div>

            <div className="space-y-2.5 text-xs w-full sm:w-auto">
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 text-[#26382D]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#315F43]" aria-hidden="true" />
                  <span>{t.status.fresh}</span>
                </span>
                <span className="font-semibold text-[#26382D] tabular-nums">
                  {formatNumber(metrics.freshStock, language)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 text-[#26382D]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" aria-hidden="true" />
                  <span>{t.status.expiringSoon}</span>
                </span>
                <span className="font-semibold text-[#26382D] tabular-nums">
                  {formatNumber(metrics.expiringSoonStock, language)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 text-[#26382D]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" aria-hidden="true" />
                  <span>{t.status.expired}</span>
                </span>
                <span className="font-semibold text-[#26382D] tabular-nums">
                  {formatNumber(metrics.expiredStock, language)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Smart Recommendation (Phase 7) */}
        <div className="lg:col-span-3 rounded-2xl border border-[#E4ECE5] bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E4ECE5]">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-4 w-4 text-[#D97706] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-sm sm:text-base font-semibold text-[#26382D] truncate">
                {t.dashboard.smartRecommendationTitle}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/insights?tab=recommendations')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#315F43] hover:text-[#4C8A5D] whitespace-nowrap shrink-0"
            >
              <span>{t.actions.viewAll}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {topDashboardRecommendations.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <EmptyState
                compact
                icon={Sparkles}
                title={t.dashboard.emptyRecommendations}
                action={
                  <button
                    type="button"
                    onClick={() => navigate('/insights?tab=recommendations')}
                    className="text-xs font-semibold text-[#315F43] hover:text-[#4C8A5D]"
                  >
                    {t.actions.viewAll} →
                  </button>
                }
              />
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between gap-2.5 pt-3">
              <div className="space-y-2">
                {topDashboardRecommendations.map((rec) => {
                  const badgeTone =
                    rec.recommendationCategory === 'purchase_cautiously'
                      ? 'bg-[#FEE2E2] text-[#B91C1C]'
                      : rec.recommendationCategory === 'restock_suggested'
                      ? 'bg-[#EAF3E5] text-[#2D6A4F]'
                      : rec.recommendationCategory === 'at_risk'
                      ? 'bg-[#FEF3C7] text-[#B45309]'
                      : 'bg-[#F0F4F1] text-[#315F43]';

                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => navigate(`/inventory/${rec.productId}`)}
                      className="w-full text-left rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] hover:bg-[#EAF3E5]/50 p-2.5 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-semibold text-xs text-[#26382D] truncate">
                          {rec.productName}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${badgeTone}`}>
                          {t.recommendations.filters[rec.recommendationCategory]}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#556358] line-clamp-2 leading-snug">
                        {rec.actionTitle}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => navigate('/insights?tab=recommendations')}
                className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white py-2 text-xs font-semibold text-[#315F43] hover:bg-[#F7F9F6] transition-colors"
              >
                <span>{t.recommendations.tabRecommendations}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Bottom Inventory Table / Responsive List */}
      <section className="rounded-2xl border border-[#E4ECE5] bg-white overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#E4ECE5] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Package className="h-5 w-5 text-[#315F43]" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[#26382D]">
              {t.dashboard.inventorySectionTitle}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px] sm:w-64">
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
                className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] pl-9 pr-3 text-xs sm:text-sm text-[#26382D] placeholder:text-[#7C8A80] focus:bg-white focus:border-[#4C8A5D]"
              />
            </div>

            <select
              aria-label={t.filters.allCategories}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-medium text-[#26382D]"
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
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-medium text-[#26382D]"
            >
              <option value="all">{t.filters.allStatuses}</option>
              <option value="fresh">{t.status.fresh}</option>
              <option value="expiring_soon">{t.status.expiringSoon}</option>
              <option value="expiring_today">{t.status.expiringToday}</option>
              <option value="expired">{t.status.expired}</option>
            </select>

            <select
              aria-label={t.filters.sortEarliestExpiry}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="h-10 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-medium text-[#26382D]"
            >
              <option value="earliest_expiry">{t.filters.sortEarliestExpiry}</option>
              <option value="name_asc">{t.filters.sortNameAsc}</option>
              <option value="stock_high">{t.filters.sortStockHigh}</option>
            </select>

            <button
              type="button"
              onClick={() => navigate('/inventory?action=add')}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#315F43] px-3.5 text-xs font-semibold text-white hover:bg-[#274D36] transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t.actions.addProduct}</span>
            </button>
          </div>
        </div>

        {loadingInventory ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-12 animate-pulse rounded-xl bg-[#F7F9F6]" />
            ))}
          </div>
        ) : productSummaries.length === 0 ? (
          <EmptyState
            icon={Package}
            title={t.dashboard.emptyInventory}
            description={t.dashboard.emptyInventorySub}
            action={
              <button
                type="button"
                onClick={() => navigate('/inventory?action=add')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#315F43] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#274D36] transition-colors"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t.actions.addProduct}</span>
              </button>
            }
          />
        ) : previewRows.length === 0 ? (
          <EmptyState
            icon={Search}
            title={t.inventory.emptyFilteredTitle}
            description={t.inventory.emptyFilteredDesc}
          />
        ) : (
          <>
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
                  {previewRows.map((item) => {
                    const batchLabel =
                      item.activeBatchCount === 1
                        ? t.inventory.batchesCountSingle
                        : t.inventory.batchesCountPlural;

                    return (
                      <tr key={item.product.id} className="hover:bg-[#F7F9F6]/60 transition-colors">
                        <td className="py-3 px-5">
                          <button
                            type="button"
                            onClick={() => navigate(`/inventory/${item.product.id}`)}
                            className="font-semibold text-[#26382D] hover:text-[#315F43] text-left"
                          >
                            {item.product.name}
                          </button>
                          {item.product.barcode && (
                            <div className="text-[11px] font-mono-nums text-[#7C8A80]">
                              {item.product.barcode}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-[#26382D]">
                          {item.product.category}
                        </td>
                        <td className="py-3 px-4 tabular-nums">
                          <div className="font-semibold text-[#26382D]">
                            {formatNumber(item.totalStock, language)} {item.product.unit}
                          </div>
                          <div className="text-[11px] text-[#7C8A80]">
                            ({formatNumber(item.activeBatchCount, language)} {batchLabel})
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#26382D] tabular-nums">
                          {item.earliestExpiryDate
                            ? formatShopDisplayDate(item.earliestExpiryDate, language)
                            : t.inventory.noExpiryRecorded}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1.5">
                            <StockStatusBadge status={item.stockStatus} />
                            {item.earliestExpiryStatus && (
                              <ExpiryStatusBadge status={item.earliestExpiryStatus} />
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => navigate(`/inventory/${item.product.id}`)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E4ECE5] bg-white px-2.5 text-xs font-semibold text-[#26382D] hover:bg-[#F7F9F6]"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#4C8A5D]" aria-hidden="true" />
                            <span>{t.actions.view}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-[#E4ECE5]">
              {previewRows.map((item) => (
                <div key={item.product.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => navigate(`/inventory/${item.product.id}`)}
                      className="font-semibold text-sm text-[#26382D] truncate block text-left"
                    >
                      {item.product.name}
                    </button>
                    <div className="text-xs text-[#7C8A80] mt-0.5 tabular-nums">
                      {formatNumber(item.totalStock, language)} {item.product.unit} ·{' '}
                      {item.earliestExpiryDate
                        ? formatShopDisplayDate(item.earliestExpiryDate, language)
                        : t.inventory.noExpiryRecorded}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.earliestExpiryStatus && (
                      <ExpiryStatusBadge status={item.earliestExpiryStatus} />
                    )}
                    <button
                      type="button"
                      onClick={() => navigate(`/inventory/${item.product.id}`)}
                      aria-label={`${t.actions.view} ${item.product.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4ECE5] bg-white text-[#26382D]"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-[#E4ECE5] px-5 py-3 text-right">
              <button
                type="button"
                onClick={() => navigate('/inventory')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#315F43] hover:text-[#4C8A5D]"
              >
                <span>{t.actions.viewAll}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
