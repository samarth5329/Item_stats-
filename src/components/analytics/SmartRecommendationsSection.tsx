import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Coins,
  HelpCircle,
  History,
  Info,
  Layers,
  Package,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';
import {
  Language,
  RecommendationCategory,
  RecommendationConfidence,
  RecommendationEngineResult,
  SmartPurchaseRecommendation,
} from '@/src/types';
import { formatShopDisplayDate } from '@/src/utils/date';
import { formatINR, formatNumber } from '@/src/utils/format';
import { EmptyState } from '@/src/components/common/EmptyState';
import { ProductThumbnail } from '@/src/components/common/ProductThumbnail';

interface SmartRecommendationsSectionProps {
  result: RecommendationEngineResult;
  language: Language;
  onAddProduct: () => void;
}

type CategoryFilter = RecommendationCategory | 'all';

const FILTER_ORDER: CategoryFilter[] = [
  'all',
  'purchase_cautiously',
  'restock_suggested',
  'at_risk',
  'overstocked',
  'insufficient_data',
];

function getCategoryVisuals(category: RecommendationCategory) {
  switch (category) {
    case 'purchase_cautiously':
      return {
        icon: TrendingDown,
        cardBorder: 'border-[#FCA5A5]',
        badgeBg: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]',
        calloutBg: 'bg-[#FEF2F2] border-[#FECACA]',
        calloutText: 'text-[#991B1B]',
      };
    case 'restock_suggested':
      return {
        icon: ShoppingBag,
        cardBorder: 'border-[#B7D7BD]',
        badgeBg: 'bg-[#EAF3E5] text-[#2D6A4F] border-[#B7D7BD]',
        calloutBg: 'bg-[#EAF3E5]/70 border-[#B7D7BD]',
        calloutText: 'text-[#264E36]',
      };
    case 'at_risk':
      return {
        icon: Clock,
        cardBorder: 'border-[#FDE68A]',
        badgeBg: 'bg-[#FEF3C7] text-[#B45309] border-[#FCD34D]',
        calloutBg: 'bg-[#FFFBEB] border-[#FDE68A]',
        calloutText: 'text-[#92400E]',
      };
    case 'overstocked':
      return {
        icon: CheckCircle2,
        cardBorder: 'border-[#E4ECE5]',
        badgeBg: 'bg-[#F0F4F1] text-[#315F43] border-[#D5E3D8]',
        calloutBg: 'bg-[#F7F9F6] border-[#E4ECE5]',
        calloutText: 'text-[#315F43]',
      };
    case 'insufficient_data':
    default:
      return {
        icon: HelpCircle,
        cardBorder: 'border-[#E4ECE5]',
        badgeBg: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]',
        calloutBg: 'bg-[#F9FAFB] border-[#E5E7EB]',
        calloutText: 'text-[#4B5563]',
      };
  }
}

function getConfidenceBadgeClass(confidence: RecommendationConfidence): string {
  switch (confidence) {
    case 'high':
      return 'bg-[#EAF3E5] text-[#2D6A4F] border-[#B7D7BD]';
    case 'moderate':
      return 'bg-[#EEF6FF] text-[#1D4ED8] border-[#BFDBFE]';
    case 'limited':
      return 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]';
    case 'insufficient':
    default:
      return 'bg-[#F3F4F6] text-[#6B7280] border-[#E5E7EB]';
  }
}

export function SmartRecommendationsSection({
  result,
  language,
  onAddProduct,
}: SmartRecommendationsSectionProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');

  const filteredRecommendations = useMemo(() => {
    if (selectedCategory === 'all') {
      return result.recommendations;
    }
    return result.recommendations.filter(
      (rec) => rec.recommendationCategory === selectedCategory
    );
  }, [result.recommendations, selectedCategory]);

  if (result.recommendations.length === 0) {
    return (
      <div className="space-y-4">
        {result.excludedDemoCount > 0 && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-4 py-3 text-xs text-[#556358]">
            <Info className="h-4 w-4 shrink-0 text-[#315F43] mt-0.5" aria-hidden="true" />
            <span>
              {t.recommendations.demoExcludedNotice.replace(
                '{count}',
                formatNumber(result.excludedDemoCount, language)
              )}
            </span>
          </div>
        )}
        <EmptyState
          icon={Sparkles}
          title={t.recommendations.emptyTitle}
          description={t.recommendations.emptyDesc}
          action={
            <button
              type="button"
              onClick={onAddProduct}
              className="inline-flex items-center gap-2 rounded-xl bg-[#315F43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#274D36]"
            >
              <Package className="h-4 w-4" aria-hidden="true" />
              <span>{t.actions.addProduct}</span>
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Transparent Methodology Banner */}
      <div className="rounded-2xl border border-[#D5E3D8] bg-[#F7F9F6] p-4 sm:p-5 flex flex-col gap-2.5">
        <div className="flex items-start gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAF3E5] text-[#315F43]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-sm sm:text-base font-semibold text-[#26382D]">
              {t.recommendations.methodologyTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#556358] leading-relaxed">
              {t.recommendations.methodologyBody}
            </p>
          </div>
        </div>

        {result.excludedDemoCount > 0 && (
          <div className="flex items-center gap-2 pt-2 border-t border-[#E4ECE5] text-xs text-[#556358]">
            <Info className="h-3.5 w-3.5 shrink-0 text-[#315F43]" aria-hidden="true" />
            <span>
              {t.recommendations.demoExcludedNotice.replace(
                '{count}',
                formatNumber(result.excludedDemoCount, language)
              )}
            </span>
          </div>
        )}
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none p-1.5 rounded-2xl border border-[#E4ECE5] bg-white">
        {FILTER_ORDER.map((cat) => {
          const count = result.countsByCategory[cat] ?? 0;
          const isSelected = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap min-h-[36px] ${
                isSelected
                  ? 'bg-[#315F43] text-white shadow-xs'
                  : 'text-[#556358] hover:bg-[#F7F9F6] hover:text-[#26382D]'
              }`}
            >
              <span>{t.recommendations.filters[cat]}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-[#F0F4F1] text-[#315F43]'
                }`}
              >
                {formatNumber(count, language)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Recommendation Cards Grid */}
      {filteredRecommendations.length === 0 ? (
        <EmptyState
          compact
          icon={Sparkles}
          title={t.recommendations.emptyFilterTitle}
          description={t.recommendations.emptyFilterDesc}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredRecommendations.map((rec) => (
            <RecommendationCard
              key={rec.id}
              rec={rec}
              language={language}
              onViewProduct={() => navigate(`/inventory/${rec.productId}`)}
              onViewExpiry={() => {
                if (rec.expiredUnits > 0) {
                  navigate('/expiry-monitor?filter=expired');
                } else if (rec.expiringSoonUnits > 0) {
                  navigate('/expiry-monitor?filter=expiring_soon');
                } else {
                  navigate('/expiry-monitor');
                }
              }}
              onViewHistory={() => navigate('/stock-history')}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface RecommendationCardProps {
  rec: SmartPurchaseRecommendation;
  language: Language;
  onViewProduct: () => void;
  onViewExpiry: () => void;
  onViewHistory: () => void;
}

function RecommendationCard({
  rec,
  language,
  onViewProduct,
  onViewExpiry,
  onViewHistory,
}: RecommendationCardProps) {
  const { t } = useTranslation();
  const visuals = getCategoryVisuals(rec.recommendationCategory);
  const CategoryIcon = visuals.icon;

  return (
    <article
      className={`rounded-2xl border ${visuals.cardBorder} bg-white p-5 flex flex-col justify-between gap-4`}
    >
      {/* Top Row: Thumbnail, Name, Badges */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ProductThumbnail
              imageUrl={rec.imageUrl}
              alt={rec.productName}
              size="md"
            />
            <div className="min-w-0">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#26382D] truncate">
                {rec.productName}
              </h3>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#7C8A80]">
                <span>{rec.category}</span>
                {rec.supplier && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[160px]">{rec.supplier}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[11px] font-semibold ${visuals.badgeBg}`}
            >
              <CategoryIcon className="h-3 w-3" aria-hidden="true" />
              <span>{t.recommendations.filters[rec.recommendationCategory]}</span>
            </span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-semibold ${getConfidenceBadgeClass(
                rec.confidence
              )}`}
            >
              {t.recommendations.confidence[rec.confidence]}
            </span>
          </div>
        </div>

        {/* Action Title + Plain-Language Explanation */}
        <div className="space-y-1.5">
          <div className="font-semibold text-sm text-[#26382D]">{rec.actionTitle}</div>
          <p className="text-xs sm:text-[13px] text-[#556358] leading-relaxed">
            {rec.explanation}
          </p>
        </div>

        {/* Suggested Quantity / Quantity Note Callout */}
        <div className={`rounded-xl border px-3.5 py-2.5 ${visuals.calloutBg}`}>
          <div className="flex items-center justify-between gap-3">
            <span className={`text-xs font-medium leading-snug ${visuals.calloutText}`}>
              {rec.quantityNote}
            </span>
            {rec.suggestedPurchaseQty !== null && (
              <div className="shrink-0 text-right">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#556358]">
                  {t.recommendations.stats.suggestedQty}
                </span>
                <span className={`font-display text-base font-bold tabular-nums ${visuals.calloutText}`}>
                  ~{formatNumber(rec.suggestedPurchaseQty, language)} {rec.unit}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Supporting Historical Evidence Grid */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E4ECE5]">
          <div className="rounded-xl bg-[#F7F9F6] px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium text-[#7C8A80]">
              <Layers className="h-3 w-3" aria-hidden="true" />
              <span className="truncate">{t.recommendations.stats.sellableStock}</span>
            </div>
            <div className="font-display text-xs sm:text-sm font-bold text-[#26382D] mt-0.5 tabular-nums">
              {formatNumber(rec.sellableStock, language)} {rec.unit}
            </div>
          </div>

          <div className="rounded-xl bg-[#F7F9F6] px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium text-[#7C8A80]">
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span className="truncate">{t.recommendations.stats.completedBatches}</span>
            </div>
            <div className="font-display text-xs sm:text-sm font-bold text-[#26382D] mt-0.5 tabular-nums">
              {formatNumber(rec.completedBatchesCount, language)}{' '}
              <span className="text-[10px] font-normal text-[#7C8A80]">
                ({t.recommendations.stats.batchesOf.replace(
                  '{total}',
                  formatNumber(rec.totalBatchesCount, language)
                )})
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[#F7F9F6] px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium text-[#7C8A80]">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              <span className="truncate">{t.recommendations.stats.wastageRate}</span>
            </div>
            <div
              className={`font-display text-xs sm:text-sm font-bold mt-0.5 tabular-nums ${
                rec.wastageRatePercent >= 15 ? 'text-[#B91C1C]' : 'text-[#26382D]'
              }`}
            >
              {rec.wastageRatePercent}%
            </div>
          </div>

          <div className="rounded-xl bg-[#F7F9F6] px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium text-[#7C8A80]">
              <Coins className="h-3 w-3" aria-hidden="true" />
              <span className="truncate">{t.recommendations.stats.financialLoss}</span>
            </div>
            <div
              className={`font-display text-xs sm:text-sm font-bold mt-0.5 tabular-nums ${
                rec.estimatedFinancialLossInr > 0 ? 'text-[#B91C1C]' : 'text-[#26382D]'
              }`}
            >
              {formatINR(rec.estimatedFinancialLossInr, language)}
            </div>
          </div>
        </div>

        {/* Earliest Expiry + Navigation Actions (no auto-ordering) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E4ECE5]">
          <div className="text-[11px] text-[#7C8A80]">
            <span>{t.recommendations.stats.earliestExpiry}: </span>
            <span className="font-semibold text-[#26382D]">
              {rec.earliestExpiryDate
                ? formatShopDisplayDate(rec.earliestExpiryDate, language)
                : t.recommendations.stats.noExpiry}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onViewProduct}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#315F43] px-2.5 text-[11px] font-semibold text-white hover:bg-[#274D36] transition-colors"
            >
              <span>{t.recommendations.actions.viewProduct}</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onViewExpiry}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E4ECE5] bg-white px-2.5 text-[11px] font-semibold text-[#556358] hover:bg-[#F7F9F6] transition-colors"
            >
              <ShieldAlert className="h-3 w-3 text-[#B45309]" aria-hidden="true" />
              <span>{t.recommendations.actions.viewExpiry}</span>
            </button>

            <button
              type="button"
              onClick={onViewHistory}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E4ECE5] bg-white px-2.5 text-[11px] font-semibold text-[#556358] hover:bg-[#F7F9F6] transition-colors"
            >
              <History className="h-3 w-3 text-[#315F43]" aria-hidden="true" />
              <span>{t.recommendations.actions.viewHistory}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
