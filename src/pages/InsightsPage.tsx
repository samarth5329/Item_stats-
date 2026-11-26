import { BarChart3, Sparkles } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { EmptyState } from '@/src/components/common/EmptyState';

export function InsightsPage() {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#26382D]">
          {t.nav.insights}
        </h1>
        <p className="mt-1 text-sm text-[#7C8A80]">{t.pages.insightsSubtitle}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-[#E4ECE5] bg-white p-5">
          <h2 className="font-display text-base font-semibold text-[#26382D] pb-3 border-b border-[#E4ECE5]">
            {t.dashboard.inventoryOverviewTitle}
          </h2>
          <EmptyState
            icon={BarChart3}
            title={t.pages.insightsEmpty}
            description={t.pages.insightsEmptySub}
          />
        </div>

        <div className="rounded-2xl border border-[#E4ECE5] bg-white p-5">
          <h2 className="font-display text-base font-semibold text-[#26382D] pb-3 border-b border-[#E4ECE5]">
            {t.dashboard.smartRecommendationTitle}
          </h2>
          <EmptyState
            icon={Sparkles}
            title={t.dashboard.emptyRecommendations}
            description={t.pages.insightsEmptySub}
          />
        </div>
      </div>
    </div>
  );
}
