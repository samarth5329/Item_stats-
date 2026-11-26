import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarCheck2 } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { EmptyState } from '@/src/components/common/EmptyState';

type ExpiryTab = 'all' | 'expired' | 'expiring_today' | 'expiring_soon' | 'fresh';

export function ExpiryMonitorPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialFilter = (searchParams.get('filter') as ExpiryTab) || 'all';
  const [activeTab, setActiveTab] = useState<ExpiryTab>(initialFilter);
  const [withinDays, setWithinDays] = useState<number>(5);

  const tabs: Array<{ id: ExpiryTab; label: string }> = [
    { id: 'all', label: t.filters.all },
    { id: 'expired', label: t.status.expired },
    { id: 'expiring_today', label: t.status.expiringToday },
    { id: 'expiring_soon', label: t.status.expiringSoon },
    { id: 'fresh', label: t.status.fresh },
  ];

  function handleTabSelect(tab: ExpiryTab) {
    setActiveTab(tab);
    if (tab === 'all') {
      searchParams.delete('filter');
    } else {
      searchParams.set('filter', tab);
    }
    setSearchParams(searchParams, { replace: true });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#26382D]">
          {t.nav.expiryMonitor}
        </h1>
        <p className="mt-1 text-sm text-[#7C8A80]">{t.pages.expiryMonitorSubtitle}</p>
      </div>

      {/* Segmented Filter Tabs & Within-N-Days Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-[#E4ECE5] bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label={t.nav.expiryMonitor}>
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleTabSelect(tab.id)}
                className={`rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap min-h-[40px] ${
                  isSelected
                    ? 'bg-[#315F43] text-white'
                    : 'bg-[#F7F9F6] text-[#26382D] hover:bg-[#EAF3E5]'
                }`}
              >
                {tab.label}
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
            <option value={3}>3 {t.filters.daysUnit}</option>
            <option value={5}>5 {t.filters.daysUnit}</option>
            <option value={7}>7 {t.filters.daysUnit}</option>
            <option value={14}>14 {t.filters.daysUnit}</option>
          </select>
        </div>
      </div>

      {/* Expiry Monitor Table Shell */}
      <div className="rounded-2xl border border-[#E4ECE5] bg-white overflow-hidden">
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
          </table>
        </div>

        <EmptyState
          icon={CalendarCheck2}
          title={t.dashboard.emptyReminders}
          description={t.dashboard.firebasePendingBody}
        />
      </div>
    </div>
  );
}
