import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  Clock,
  Coins,
  Layers,
  Package,
  Percent,
  Printer,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { fetchAllShopBatches, fetchAllShopProducts } from '@/src/services/inventoryService';
import { fetchAllShopStockMovements } from '@/src/services/stockMovementService';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';
import { Batch, Product, StockMovement, TimeFilter } from '@/src/types';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_WARNING_DAYS,
  formatShopDisplayDate,
  getShopLocalDateString,
  SHOP_TIMEZONE,
} from '@/src/utils/date';
import { formatINR, formatNumber } from '@/src/utils/format';
import { computeAnalytics } from '@/src/utils/analytics';
import { computePurchaseRecommendations } from '@/src/utils/recommendations';
import { InventoryStatusChart } from '@/src/components/analytics/InventoryStatusChart';
import { WastageTrendChart } from '@/src/components/analytics/WastageTrendChart';
import { ProductLossChart } from '@/src/components/analytics/ProductLossChart';
import {
  CategoryLossChart,
  MovementBreakdownChart,
  WastageReasonsCards,
} from '@/src/components/analytics/CategoryAndMovementCharts';
import { ProductInsightsCards } from '@/src/components/analytics/ProductInsightsCards';
import { SmartRecommendationsSection } from '@/src/components/analytics/SmartRecommendationsSection';
import { EmptyState } from '@/src/components/common/EmptyState';

const FILTER_OPTIONS: Array<{
  id: TimeFilter;
  labelKey: keyof typeof import('@/src/i18n/en').en.analytics.filters;
}> = [
  { id: '7d', labelKey: '7d' },
  { id: '30d', labelKey: '30d' },
  { id: '90d', labelKey: '90d' },
  { id: 'this_month', labelKey: 'this_month' },
  { id: 'this_year', labelKey: 'this_year' },
  { id: 'all', labelKey: 'all' },
];

type InsightsTab = 'analytics' | 'recommendations';

export function InsightsPage() {
  const { t, language } = useTranslation();
  const { shop } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab: InsightsTab =
    searchParams.get('tab') === 'recommendations' ? 'recommendations' : 'analytics';
  const [activeTab, setActiveTab] = useState<InsightsTab>(initialTab);

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab === 'recommendations') {
      setActiveTab('recommendations');
    } else if (paramTab === 'analytics') {
      setActiveTab('analytics');
    }
  }, [searchParams]);

  function handleSelectTab(tab: InsightsTab) {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  }

  const [products, setProducts] = useState<Product[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeFilter, setActiveFilter] = useState<TimeFilter>('30d');

  const loadAnalyticsData = useCallback(async () => {
    if (!shop) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [fetchedProducts, fetchedBatches, fetchedMovements] = await Promise.all([
        fetchAllShopProducts(shop.id),
        fetchAllShopBatches(shop.id),
        fetchAllShopStockMovements(shop.id),
      ]);

      setProducts(fetchedProducts);
      setBatches(fetchedBatches);
      setMovements(fetchedMovements);
    } catch (err) {
      const key = mapFirebaseErrorToKey(err);
      setError(t.auth.errors[key] || t.auth.errors.genericError);
    } finally {
      setLoading(false);
    }
  }, [shop, t.auth.errors]);

  useEffect(() => {
    void loadAnalyticsData();
  }, [loadAnalyticsData]);

  const warningDays = shop?.settings.warningPeriodDays ?? DEFAULT_WARNING_DAYS;
  const defaultLowStockThreshold = shop?.settings.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;
  const todayStr = useMemo(
    () => getShopLocalDateString(new Date(), shop?.settings.timezone || SHOP_TIMEZONE),
    [shop?.settings.timezone]
  );

  const analytics = useMemo(() => {
    return computeAnalytics(
      products,
      batches,
      movements,
      activeFilter,
      warningDays,
      language,
      todayStr
    );
  }, [products, batches, movements, activeFilter, warningDays, language, todayStr]);

  const recommendationsResult = useMemo(() => {
    return computePurchaseRecommendations(products, batches, movements, {
      warningPeriodDays: warningDays,
      defaultLowStockThreshold,
      language,
      todayStr,
    });
  }, [products, batches, movements, warningDays, defaultLowStockThreshold, language, todayStr]);

  const actionableRecommendationsCount =
    recommendationsResult.countsByCategory.purchase_cautiously +
    recommendationsResult.countsByCategory.restock_suggested +
    recommendationsResult.countsByCategory.at_risk;

  const hasAnyProducts = products.length > 0;

  function handlePrintReport() {
    window.print();
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Page Header with Title, Print, and Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#26382D]">
            {activeTab === 'recommendations'
              ? t.recommendations.pageTitle
              : t.analytics.pageTitle}
          </h1>
          <p className="mt-1 text-sm text-[#7C8A80]">
            {activeTab === 'recommendations'
              ? t.recommendations.pageSubtitle
              : t.analytics.pageSubtitle}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {!Capacitor.isNativePlatform() && (
            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-semibold text-[#556358] hover:bg-[#F7F9F6] transition-colors"
              title={t.analytics.printReportTooltip}
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t.analytics.printReport}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadAnalyticsData()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-semibold text-[#315F43] hover:bg-[#EAF3E5] transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{t.actions.refresh}</span>
          </button>
        </div>
      </div>

      {/* Primary Section Switcher: Phase 6 Analytics vs Phase 7 Smart Purchasing */}
      <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl border border-[#E4ECE5] bg-white">
        <button
          type="button"
          onClick={() => handleSelectTab('analytics')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
            activeTab === 'analytics'
              ? 'bg-[#315F43] text-white shadow-xs'
              : 'text-[#556358] hover:bg-[#F7F9F6] hover:text-[#26382D]'
          }`}
        >
          <BarChart3 className="h-4 w-4" aria-hidden="true" />
          <span>{t.recommendations.tabAnalytics}</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectTab('recommendations')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
            activeTab === 'recommendations'
              ? 'bg-[#315F43] text-white shadow-xs'
              : 'text-[#556358] hover:bg-[#F7F9F6] hover:text-[#26382D]'
          }`}
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>{t.recommendations.tabRecommendations}</span>
          {actionableRecommendationsCount > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                activeTab === 'recommendations'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#FEF3C7] text-[#B45309]'
              }`}
            >
              {formatNumber(actionableRecommendationsCount, language)}
            </span>
          )}
        </button>
      </div>

      {/* Loading & Error States */}
      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="h-28 rounded-2xl bg-white border border-[#E4ECE5] animate-pulse p-4" />
            ))}
          </div>
          <div className="h-64 rounded-2xl bg-white border border-[#E4ECE5] animate-pulse" />
        </div>
      ) : error ? (
        <div className="p-8 rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] text-center space-y-3">
          <AlertCircle className="mx-auto h-8 w-8 text-[#B91C1C]" aria-hidden="true" />
          <p className="font-semibold text-sm text-[#B91C1C]">{error}</p>
          <button
            type="button"
            onClick={() => void loadAnalyticsData()}
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#315F43] px-4 text-xs font-semibold text-white hover:bg-[#274D36]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.actions.retry}</span>
          </button>
        </div>
      ) : activeTab === 'recommendations' ? (
        <SmartRecommendationsSection
          result={recommendationsResult}
          language={language}
          onAddProduct={() => navigate('/inventory?action=add')}
        />
      ) : !hasAnyProducts ? (
        <EmptyState
          icon={BarChart3}
          title={t.analytics.emptyState.title}
          description={t.analytics.emptyState.description}
          action={
            <button
              type="button"
              onClick={() => navigate('/inventory?action=add')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#315F43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#274D36]"
            >
              <Package className="h-4 w-4" aria-hidden="true" />
              <span>{t.actions.addProduct}</span>
            </button>
          }
        />
      ) : (
        <>
          {/* Time Filter Selector & Date Range Badge */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-2 rounded-2xl border border-[#E4ECE5] bg-white">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
              {FILTER_OPTIONS.map((opt) => {
                const isSelected = activeFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setActiveFilter(opt.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap min-h-[36px] ${
                      isSelected
                        ? 'bg-[#315F43] text-white shadow-xs'
                        : 'text-[#556358] hover:bg-[#F7F9F6] hover:text-[#26382D]'
                    }`}
                  >
                    {t.analytics.filters[opt.labelKey]}
                  </button>
                );
              })}
            </div>

            {/* Date Range Badge */}
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#F7F9F6] border border-[#E4ECE5] text-xs font-medium text-[#556358] self-start sm:self-auto shrink-0">
              <Calendar className="h-3.5 w-3.5 text-[#315F43]" aria-hidden="true" />
              <span>
                {analytics.dateRange.startDate
                  ? `${formatShopDisplayDate(analytics.dateRange.startDate, language)} – ${formatShopDisplayDate(
                      analytics.dateRange.endDate,
                      language
                    )}`
                  : t.analytics.allTimeUpTo.replace(
                      '{date}',
                      formatShopDisplayDate(analytics.dateRange.endDate, language)
                    )}
              </span>
            </div>
          </div>

          {/* Section 1: 8 Comprehensive Analytics Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            {/* 1. Total Products */}
            <div className="p-4 rounded-2xl border border-[#E4ECE5] bg-white flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#7C8A80] truncate">
                  {t.analytics.summary.totalProducts}
                </span>
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F0F4F1] text-[#315F43]">
                  <Package className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="font-display text-2xl font-bold text-[#26382D] tabular-nums">
                  {formatNumber(analytics.summary.totalProducts, language)}
                </div>
                <div className="text-[11px] text-[#7C8A80] mt-0.5">
                  {t.analytics.summary.activeCatalog}
                </div>
              </div>
            </div>

            {/* 2. Total Current Inventory */}
            <div className="p-4 rounded-2xl border border-[#E4ECE5] bg-white flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#7C8A80] truncate">
                  {t.analytics.summary.totalInventory}
                </span>
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EAF3E5] text-[#315F43]">
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="font-display text-2xl font-bold text-[#26382D] tabular-nums">
                  {formatNumber(analytics.summary.totalInventoryQuantity, language)}
                </div>
                <div className="text-[11px] text-[#7C8A80] mt-0.5">
                  {t.analytics.summary.activeUnits}
                </div>
              </div>
            </div>

            {/* 3. Active Batches */}
            <div className="p-4 rounded-2xl border border-[#E4ECE5] bg-white flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#7C8A80] truncate">
                  {t.analytics.summary.activeBatches}
                </span>
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F0F4F1] text-[#315F43]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="font-display text-2xl font-bold text-[#26382D] tabular-nums">
                  {formatNumber(analytics.summary.activeBatchCount, language)}
                </div>
                <div className="text-[11px] text-[#7C8A80] mt-0.5">
                  {t.analytics.summary.trackedBatches}
                </div>
              </div>
            </div>

            {/* 4. Expired Stock in Inventory */}
            <div
              onClick={() => navigate('/expiry-monitor?filter=expired')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter') navigate('/expiry-monitor?filter=expired');
              }}
              className={`p-4 rounded-2xl border cursor-pointer transition-colors flex flex-col justify-between ${
                analytics.summary.expiredStockUnits > 0
                  ? 'bg-[#FEF2F2]/60 border-[#FCA5A5] hover:bg-[#FEF2F2]'
                  : 'bg-white border-[#E4ECE5] hover:bg-[#F7F9F6]'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#B91C1C] truncate">
                  {t.analytics.summary.expiredStock}
                </span>
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#B91C1C]">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="font-display text-2xl font-bold text-[#B91C1C] tabular-nums">
                  {formatNumber(analytics.summary.expiredStockUnits, language)}
                </div>
                <div className="text-[11px] text-[#B91C1C] mt-0.5 flex items-center gap-1 font-medium">
                  <span>{t.analytics.summary.reviewNow}</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </div>
              </div>
            </div>

            {/* 5. Stock Expiring Soon */}
            <div
              onClick={() => navigate('/expiry-monitor?filter=expiring_soon')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter') navigate('/expiry-monitor?filter=expiring_soon');
              }}
              className={`p-4 rounded-2xl border cursor-pointer transition-colors flex flex-col justify-between ${
                analytics.summary.expiringSoonUnits > 0
                  ? 'bg-[#FFFBEB]/60 border-[#FDE68A] hover:bg-[#FFFBEB]'
                  : 'bg-white border-[#E4ECE5] hover:bg-[#F7F9F6]'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#B45309] truncate">
                  {t.analytics.summary.expiringSoon}
                </span>
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#B45309]">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="font-display text-2xl font-bold text-[#B45309] tabular-nums">
                  {formatNumber(analytics.summary.expiringSoonUnits, language)}
                </div>
                <div className="text-[11px] text-[#B45309] mt-0.5 flex items-center gap-1 font-medium">
                  <span>
                    {t.analytics.summary.withinDays.replace(
                      '{days}',
                      formatNumber(warningDays, language)
                    )}
                  </span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </div>
              </div>
            </div>

            {/* 6. Total Recorded Wastage */}
            <div className="p-4 rounded-2xl border border-[#E4ECE5] bg-white flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#7C8A80] truncate">
                  {t.analytics.summary.totalWastage}
                </span>
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#B91C1C]">
                  <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="font-display text-2xl font-bold text-[#26382D] tabular-nums">
                  {formatNumber(analytics.summary.totalRecordedWastageUnits, language)}
                </div>
                <div className="text-[11px] text-[#7C8A80] mt-0.5">
                  {t.analytics.summary.unitsRemoved}
                </div>
              </div>
            </div>

            {/* 7. Estimated Financial Loss */}
            <div className="p-4 rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2]/40 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#B91C1C] truncate">
                  {t.analytics.summary.estimatedLoss}
                </span>
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#B91C1C]">
                  <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="font-display text-2xl font-bold text-[#B91C1C] tabular-nums">
                  {formatINR(analytics.summary.totalEstimatedLossInr, language)}
                </div>
                <div className="text-[11px] text-[#7C8A80] mt-0.5 truncate" title={t.analytics.summary.lossHelp}>
                  {t.analytics.summary.recordedLoss}
                </div>
              </div>
            </div>

            {/* 8. Wastage Percentage */}
            <div className="p-4 rounded-2xl border border-[#E4ECE5] bg-white flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#7C8A80] truncate">
                  {t.analytics.summary.wastageRate}
                </span>
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F0F4F1] text-[#315F43]">
                  <Percent className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="font-display text-2xl font-bold text-[#26382D] tabular-nums">
                  {analytics.summary.wastagePercentage}%
                </div>
                <div className="text-[11px] text-[#7C8A80] mt-0.5">
                  {t.analytics.summary.ofHandledStock}
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Grounded Plain-Language Insights */}
          <section>
            <ProductInsightsCards
              insights={analytics.insights}
              labels={{
                title: t.analytics.insights.title,
                subtitle: t.analytics.insights.subtitle,
                viewProduct: t.analytics.insights.viewProduct,
                viewExpiryMonitor: t.analytics.insights.viewExpiryMonitor,
                noInsights: t.analytics.insights.noInsights,
              }}
            />
          </section>

          {/* Section 3: Visual Analytics Charts Row */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <InventoryStatusChart
              freshUnits={
                analytics.summary.totalInventoryQuantity -
                analytics.summary.expiredStockUnits -
                analytics.summary.expiringSoonUnits
              }
              expiringSoonUnits={analytics.summary.expiringSoonUnits}
              expiredUnits={analytics.summary.expiredStockUnits}
              language={language}
              labels={{
                title: t.analytics.charts.inventoryStatusTitle,
                fresh: t.analytics.charts.freshLabel,
                expiringSoon: t.analytics.charts.expiringSoonLabel,
                expired: t.analytics.charts.expiredLabel,
                total: t.analytics.charts.totalInventoryLabel,
                empty: t.analytics.charts.emptyChart,
              }}
            />

            <WastageTrendChart
              buckets={analytics.timelineBuckets}
              language={language}
              labels={{
                title: t.analytics.charts.wastageTrendTitle,
                viewUnits: t.analytics.charts.viewUnits,
                viewLoss: t.analytics.charts.viewLoss,
                hoverHint: t.analytics.charts.hoverHint,
                empty: t.analytics.charts.emptyChart,
                units: t.analytics.charts.unitsLabel,
                wastedLabel: t.analytics.charts.wastedLabel,
                lossLabel: t.analytics.charts.lossLabel,
              }}
            />
          </section>

          {/* Section 4: Wastage Reasons Breakdown Cards */}
          <section>
            <WastageReasonsCards
              reasons={analytics.wastageReasons}
              language={language}
              labels={{
                title: t.analytics.reasons.title,
                units: t.analytics.charts.unitsLabel,
              }}
            />
          </section>

          {/* Section 5: Top Products by Loss and Category Loss Analysis */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <ProductLossChart
              items={analytics.topProductLosses}
              language={language}
              labels={{
                title: t.analytics.charts.topProductsLossTitle,
                subtitle: t.analytics.charts.topProductsLossSubtitle,
                empty: t.analytics.charts.emptyChart,
                viewProduct: t.analytics.insights.viewProduct,
                lossLabel: t.analytics.charts.lossLabel,
                wastedLabel: t.analytics.charts.wastedLabel,
                expiredOnShelf: t.analytics.charts.expiredOnShelf,
              }}
            />

            <CategoryLossChart
              categories={analytics.categoryLosses}
              language={language}
              labels={{
                title: t.analytics.charts.categoryLossTitle,
                empty: t.analytics.charts.emptyChart,
                units: t.analytics.charts.unitsLabel,
              }}
            />
          </section>

          {/* Section 6: Stock Movement Distribution */}
          <section>
            <MovementBreakdownChart
              movements={analytics.movementBreakdown}
              language={language}
              labels={{
                title: t.analytics.charts.movementBreakdownTitle,
                empty: t.analytics.charts.emptyChart,
                events: t.analytics.charts.eventsLabel,
                totalUnitsMoved: t.analytics.charts.totalUnitsMoved,
              }}
            />
          </section>
        </>
      )}
    </div>
  );
}
