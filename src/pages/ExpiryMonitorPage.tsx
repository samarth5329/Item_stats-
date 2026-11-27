import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CalendarCheck2,
  Eye,
  Package,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import {
  fetchAllShopBatches,
  fetchAllShopProducts,
} from '@/src/services/inventoryService';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';
import { Batch, Product } from '@/src/types';
import {
  DEFAULT_WARNING_DAYS,
  formatShopDisplayDate,
  getShopLocalDateString,
  SHOP_TIMEZONE,
} from '@/src/utils/date';
import { formatINR, formatNumber } from '@/src/utils/format';
import {
  buildExpiryMonitorRows,
  ExpiryMonitorFilterTab,
  filterExpiryMonitorRows,
} from '@/src/utils/inventory';
import { EmptyState } from '@/src/components/common/EmptyState';
import { ExpiryStatusBadge } from '@/src/components/inventory/StatusBadges';

const VALID_TABS: ReadonlySet<ExpiryMonitorFilterTab> = new Set([
  'all',
  'expired',
  'expiring_today',
  'expiring_soon',
  'fresh',
]);

function parseFilterTab(raw: string | null): ExpiryMonitorFilterTab {
  if (raw && VALID_TABS.has(raw as ExpiryMonitorFilterTab)) {
    return raw as ExpiryMonitorFilterTab;
  }
  return 'all';
}

export function ExpiryMonitorPage() {
  const { shop } = useAuth();
  const { t, language } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState<Product[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ExpiryMonitorFilterTab>(() =>
    parseFilterTab(searchParams.get('filter'))
  );
  const [withinDays, setWithinDays] = useState<number>(
    () => shop?.settings.warningPeriodDays ?? DEFAULT_WARNING_DAYS
  );

  useEffect(() => {
    if (shop?.settings.warningPeriodDays) {
      setWithinDays(shop.settings.warningPeriodDays);
    }
  }, [shop?.settings.warningPeriodDays]);

  useEffect(() => {
    const paramTab = parseFilterTab(searchParams.get('filter'));
    setActiveTab((prev) => (prev === paramTab ? prev : paramTab));
  }, [searchParams]);

  const loadExpiryData = useCallback(async () => {
    if (!shop) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [allProducts, allBatches] = await Promise.all([
        fetchAllShopProducts(shop.id),
        fetchAllShopBatches(shop.id),
      ]);
      setProducts(allProducts);
      setBatches(allBatches);
    } catch (err) {
      const key = mapFirebaseErrorToKey(err);
      setError(t.auth.errors[key]);
    } finally {
      setLoading(false);
    }
  }, [shop, t.auth.errors]);

  useEffect(() => {
    void loadExpiryData();
  }, [loadExpiryData]);

  const shopTimeZone = shop?.settings.timezone || SHOP_TIMEZONE;
  const todayInShopTz = getShopLocalDateString(new Date(), shopTimeZone);

  const allRows = useMemo(
    () => buildExpiryMonitorRows(products, batches, withinDays, todayInShopTz),
    [products, batches, withinDays, todayInShopTz]
  );

  const filteredRows = useMemo(
    () => filterExpiryMonitorRows(allRows, activeTab),
    [allRows, activeTab]
  );

  const counts = useMemo(() => {
    let expired = 0;
    let expiringToday = 0;
    let expiringSoon = 0;
    let fresh = 0;
    for (const row of allRows) {
      if (row.expiryStatus === 'expired') expired += 1;
      else if (row.expiryStatus === 'expiring_today') expiringToday += 1;
      else if (row.expiryStatus === 'expiring_soon') expiringSoon += 1;
      else fresh += 1;
    }
    return {
      all: allRows.length,
      expired,
      expiring_today: expiringToday,
      expiring_soon: expiringSoon,
      fresh,
    };
  }, [allRows]);

  const dayOptions = useMemo(() => {
    const base = [3, 5, 7, 14];
    if (!base.includes(withinDays)) {
      return [...base, withinDays].sort((a, b) => a - b);
    }
    return base;
  }, [withinDays]);

  const tabs: Array<{ id: ExpiryMonitorFilterTab; label: string; count: number }> = [
    { id: 'all', label: t.filters.all, count: counts.all },
    { id: 'expired', label: t.status.expired, count: counts.expired },
    { id: 'expiring_today', label: t.status.expiringToday, count: counts.expiring_today },
    { id: 'expiring_soon', label: t.status.expiringSoon, count: counts.expiring_soon },
    { id: 'fresh', label: t.status.fresh, count: counts.fresh },
  ];

  function handleTabSelect(tab: ExpiryMonitorFilterTab) {
    setActiveTab(tab);
    const nextParams = new URLSearchParams(searchParams);
    if (tab === 'all') {
      nextParams.delete('filter');
    } else {
      nextParams.set('filter', tab);
    }
    setSearchParams(nextParams, { replace: true });
  }

  function formatDaysRemainingLabel(daysRemaining: number): string {
    if (daysRemaining === 0) {
      return t.inventory.todayLabel;
    }
    if (daysRemaining > 0) {
      const unitLabel = daysRemaining === 1 ? t.inventory.dayLeft : t.inventory.daysLeft;
      return `${formatNumber(daysRemaining, language)} ${unitLabel}`;
    }
    const overdueDays = Math.abs(daysRemaining);
    const unitLabel = overdueDays === 1 ? t.inventory.expiredDayAgo : t.inventory.expiredDaysAgo;
    return `${formatNumber(overdueDays, language)} ${unitLabel}`;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#26382D]">
            {t.nav.expiryMonitor}
          </h1>
          <p className="mt-1 text-sm text-[#7C8A80]">{t.pages.expiryMonitorSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => void loadExpiryData()}
          disabled={loading}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E4ECE5] bg-white px-3.5 text-xs sm:text-sm font-semibold text-[#26382D] hover:bg-[#F7F9F6] disabled:opacity-60 transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{t.actions.refresh}</span>
        </button>
      </div>

      {/* Segmented Filter Tabs & Within-N-Days Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-[#E4ECE5] bg-white p-3.5">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label={t.nav.expiryMonitor}
        >
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleTabSelect(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap min-h-[40px] ${
                  isSelected
                    ? 'bg-[#315F43] text-white'
                    : 'bg-[#F7F9F6] text-[#26382D] hover:bg-[#EAF3E5]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-[#54675A] border border-[#E4ECE5]'
                  }`}
                >
                  {formatNumber(tab.count, language)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="within-days-select" className="text-xs font-medium text-[#7C8A80]">
            {t.filters.withinDays}:
          </label>
          <select
            id="within-days-select"
            value={withinDays}
            onChange={(e) => setWithinDays(Number(e.target.value))}
            className="h-10 rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3 text-xs sm:text-sm font-medium text-[#26382D]"
          >
            {dayOptions.map((days) => (
              <option key={days} value={days}>
                {days} {t.filters.daysUnit}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Expiry Monitor Content */}
      <div className="rounded-2xl border border-[#E4ECE5] bg-white overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-14 animate-pulse rounded-xl bg-[#F7F9F6]" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="mx-auto h-7 w-7 text-[#B91C1C]" aria-hidden="true" />
            <p className="font-display text-base font-bold text-[#26382D]">
              {t.inventory.loadErrorTitle}
            </p>
            <p className="text-xs sm:text-sm text-[#B91C1C]">{error}</p>
            <button
              type="button"
              onClick={() => void loadExpiryData()}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#315F43] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#274D36]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{t.actions.retry}</span>
            </button>
          </div>
        ) : allRows.length === 0 ? (
          <EmptyState
            icon={CalendarCheck2}
            title={t.dashboard.emptyReminders}
            description={t.dashboard.emptyInventorySub}
            action={
              <button
                type="button"
                onClick={() => navigate('/inventory')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#315F43] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#274D36] transition-colors"
              >
                <Package className="h-4 w-4" aria-hidden="true" />
                <span>{t.inventory.goToInventory}</span>
              </button>
            }
          />
        ) : filteredRows.length === 0 ? (
          <EmptyState
            icon={CalendarCheck2}
            title={t.inventory.expiryEmptyTabTitle}
            description={t.inventory.expiryEmptyTabDesc}
            action={
              <button
                type="button"
                onClick={() => handleTabSelect('all')}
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
                    <th className="py-3 px-4">{t.table.remainingQty}</th>
                    <th className="py-3 px-4">{t.table.expiryDate}</th>
                    <th className="py-3 px-4">{t.table.daysRemaining}</th>
                    <th className="py-3 px-4">{t.table.status}</th>
                    <th className="py-3 px-4">{t.table.purchaseCost}</th>
                    <th className="py-3 px-5 text-right">{t.table.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4ECE5] text-sm">
                  {filteredRows.map((row) => {
                    const batchLabel =
                      row.batch.batchNumber || `B-${row.batch.id.slice(-5).toUpperCase()}`;

                    return (
                      <tr key={row.batch.id} className="hover:bg-[#F7F9F6]/70 transition-colors">
                        <td className="py-3.5 px-5">
                          <button
                            type="button"
                            onClick={() => navigate(`/inventory/${row.product.id}`)}
                            className="font-semibold text-[#26382D] hover:text-[#315F43] text-left block"
                          >
                            {row.product.name}
                          </button>
                          <div className="mt-0.5 text-[11px] text-[#7C8A80] font-mono-nums">
                            {t.table.batchNumber}: {batchLabel} · {row.product.category}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-semibold text-[#26382D] tabular-nums">
                          {formatNumber(row.batch.quantityRemaining, language)} {row.product.unit}
                        </td>

                        <td className="py-3.5 px-4 text-xs font-medium text-[#26382D] tabular-nums">
                          {formatShopDisplayDate(row.batch.expiryDate, language)}
                        </td>

                        <td className="py-3.5 px-4 text-xs font-semibold text-[#26382D] tabular-nums">
                          {formatDaysRemainingLabel(row.daysRemaining)}
                        </td>

                        <td className="py-3.5 px-4">
                          <ExpiryStatusBadge status={row.expiryStatus} />
                        </td>

                        <td className="py-3.5 px-4 font-mono-nums text-xs text-[#26382D]">
                          {row.batch.purchasePrice !== undefined
                            ? formatINR(row.batch.purchasePrice, language)
                            : '—'}
                        </td>

                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => navigate(`/inventory/${row.product.id}`)}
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

            {/* Mobile Card Layout */}
            <div className="md:hidden divide-y divide-[#E4ECE5]">
              {filteredRows.map((row) => {
                const batchLabel =
                  row.batch.batchNumber || `B-${row.batch.id.slice(-5).toUpperCase()}`;

                return (
                  <div key={row.batch.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => navigate(`/inventory/${row.product.id}`)}
                          className="font-semibold text-sm text-[#26382D] text-left break-words"
                        >
                          {row.product.name}
                        </button>
                        <div className="mt-0.5 text-xs text-[#7C8A80] font-mono-nums">
                          {t.table.batchNumber}: {batchLabel}
                        </div>
                      </div>
                      <ExpiryStatusBadge status={row.expiryStatus} />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#F7F9F6] p-3 text-xs">
                      <div>
                        <div className="text-[#7C8A80]">{t.table.remainingQty}</div>
                        <div className="mt-0.5 font-semibold text-[#26382D] tabular-nums">
                          {formatNumber(row.batch.quantityRemaining, language)} {row.product.unit}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#7C8A80]">{t.table.expiryDate}</div>
                        <div className="mt-0.5 font-semibold text-[#26382D] tabular-nums">
                          {formatShopDisplayDate(row.batch.expiryDate, language)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#7C8A80]">{t.table.daysRemaining}</div>
                        <div className="mt-0.5 font-semibold text-[#26382D] tabular-nums">
                          {formatDaysRemainingLabel(row.daysRemaining)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#7C8A80]">{t.table.purchaseCost}</div>
                        <div className="mt-0.5 font-mono-nums font-semibold text-[#26382D]">
                          {row.batch.purchasePrice !== undefined
                            ? formatINR(row.batch.purchasePrice, language)
                            : '—'}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => navigate(`/inventory/${row.product.id}`)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-semibold text-[#26382D]"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#4C8A5D]" aria-hidden="true" />
                        <span>{t.actions.view}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
