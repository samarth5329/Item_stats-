import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarCheck2,
  Coins,
  Database,
  Layers,
  Leaf,
  Package,
  Plus,
  ScanBarcode,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { getShopGreetingPeriod } from '@/src/utils/date';
import { formatNumber } from '@/src/utils/format';
import { isFirebaseConfigured } from '@/src/config/firebase';
import { EmptyState } from '@/src/components/common/EmptyState';
import { ShopIllustration } from '@/src/components/common/ShopIllustration';

export function DashboardPage() {
  const { t, language } = useTranslation();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('earliest_expiry');

  const greetingPeriod = getShopGreetingPeriod();
  const greetingText = t.greetings[greetingPeriod];

  // Phase 1 has no connected Firestore data yet — never fabricate numbers.
  const summary = {
    products: 0,
    totalStock: 0,
    freshStock: 0,
    expiringSoon: 0,
    expiredStock: 0,
    hasCostData: false,
  };

  return (
    <div className="space-y-6">
      {/* Hero Greeting & Primary Actions */}
      <section className="relative overflow-hidden rounded-2xl border border-[#E4ECE5] bg-white px-5 py-6 sm:px-7 sm:py-7">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-6">
          <div className="space-y-5 max-w-3xl">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#26382D] text-balance">
                {greetingText}, {t.app.shopOwnerDefault}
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

      {/* Honest Firebase Setup Notice (shown until Firebase is configured) */}
      {!isFirebaseConfigured && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#D8E5DA] bg-[#EAF3E5]/65 px-4 py-3.5">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-[#315F43]" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-[#26382D]">
                {t.dashboard.firebasePendingTitle}
              </p>
              <p className="text-xs text-[#54675A] mt-0.5 leading-relaxed">
                {t.dashboard.firebasePendingBody}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="shrink-0 self-start sm:self-center rounded-lg border border-[#4C8A5D]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#315F43] hover:bg-[#F7F9F6] transition-colors whitespace-nowrap"
          >
            {t.actions.goToSettings}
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
                {formatNumber(summary.products, language)}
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
                {formatNumber(summary.totalStock, language)}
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
                {formatNumber(summary.freshStock, language)}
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
                {formatNumber(summary.expiringSoon, language)}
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
                {formatNumber(summary.expiredStock, language)}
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
                —
              </div>
              <div className="text-[11px] text-[#7C8A80] mt-0.5 truncate">
                {summary.hasCostData ? t.summary.estimatedLossSub : t.summary.noCostData}
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Middle 3-Column Row: Expiry Reminders, Inventory Overview, Smart Recommendation */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Expiry Reminders */}
        <div className="lg:col-span-5 rounded-2xl border border-[#E4ECE5] bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E4ECE5]">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="h-4 w-4 text-[#4C8A5D] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-sm sm:text-base font-semibold text-[#26382D] truncate">
                {t.dashboard.expiryRemindersTitle}
              </h2>
              <span className="text-xs text-[#7C8A80] whitespace-nowrap">
                ({t.dashboard.nextNDays})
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
          <div className="flex-1 flex items-center justify-center">
            <EmptyState
              compact
              icon={CalendarCheck2}
              title={t.dashboard.emptyReminders}
            />
          </div>
        </div>

        {/* Inventory Overview Donut */}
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
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-xl font-bold text-[#26382D] tabular-nums">
                  {formatNumber(summary.totalStock, language)}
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
                  {formatNumber(summary.freshStock, language)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 text-[#26382D]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" aria-hidden="true" />
                  <span>{t.status.expiringSoon}</span>
                </span>
                <span className="font-semibold text-[#26382D] tabular-nums">
                  {formatNumber(summary.expiringSoon, language)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 text-[#26382D]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" aria-hidden="true" />
                  <span>{t.status.expired}</span>
                </span>
                <span className="font-semibold text-[#26382D] tabular-nums">
                  {formatNumber(summary.expiredStock, language)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Smart Recommendation */}
        <div className="lg:col-span-3 rounded-2xl border border-[#E4ECE5] bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E4ECE5]">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-4 w-4 text-[#D97706] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-sm sm:text-base font-semibold text-[#26382D] truncate">
                {t.dashboard.smartRecommendationTitle}
              </h2>
            </div>
          </div>
          <div className="flex-1 flex items-center justify-center">
            <EmptyState
              compact
              icon={Sparkles}
              title={t.dashboard.emptyRecommendations}
              action={
                <button
                  type="button"
                  onClick={() => navigate('/insights')}
                  className="text-xs font-semibold text-[#315F43] hover:text-[#4C8A5D]"
                >
                  {t.actions.viewAll} →
                </button>
              }
            />
          </div>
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

        {/* Desktop Table Header Preview + Empty State */}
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
          </table>
        </div>

        <EmptyState
          icon={Package}
          title={t.dashboard.emptyInventory}
          description={t.dashboard.emptyInventorySub}
          action={
            <button
              type="button"
              onClick={() => navigate('/inventory')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#315F43] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#274D36] transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t.actions.addProduct}</span>
            </button>
          }
        />
      </section>
    </div>
  );
}
