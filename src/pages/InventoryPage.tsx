import { useState } from 'react';
import { Package, Plus, ScanBarcode, Search } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { EmptyState } from '@/src/components/common/EmptyState';

export function InventoryPage() {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [expiryFilter, setExpiryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('earliest_expiry');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#26382D]">
            {t.nav.inventory}
          </h1>
          <p className="mt-1 text-sm text-[#7C8A80]">{t.pages.inventorySubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled
            title={t.dashboard.firebasePendingTitle}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#C9DBC9] bg-white px-4 text-xs sm:text-sm font-semibold text-[#315F43] opacity-75 cursor-not-allowed whitespace-nowrap"
          >
            <ScanBarcode className="h-4 w-4" aria-hidden="true" />
            <span>{t.actions.addProduct}</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-2xl border border-[#E4ECE5] bg-white p-4">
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
              aria-label={t.status.inStock}
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              className="h-10 flex-1 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs sm:text-sm font-medium text-[#26382D]"
            >
              <option value="all">{t.filters.all}</option>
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
            </select>
          </div>
        </div>
      </div>

      {/* Inventory Table Shell */}
      <div className="rounded-2xl border border-[#E4ECE5] bg-white overflow-hidden">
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
          description={t.dashboard.firebasePendingBody}
          action={
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#EAF3E5] px-3 py-1.5 text-xs font-medium text-[#315F43]">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.status.pendingSetup}</span>
            </span>
          }
        />
      </div>
    </div>
  );
}
