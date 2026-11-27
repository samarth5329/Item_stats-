import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import { ProductInsight } from '@/src/types';

interface ProductInsightsCardsProps {
  insights: ProductInsight[];
  labels: {
    title: string;
    subtitle: string;
    viewProduct: string;
    viewExpiryMonitor: string;
    noInsights: string;
  };
}

export function ProductInsightsCards({
  insights,
  labels,
}: ProductInsightsCardsProps) {
  const navigate = useNavigate();

  function getInsightStyles(type: ProductInsight['type']) {
    switch (type) {
      case 'high_loss':
        return {
          icon: TrendingDown,
          bg: 'bg-[#FEF2F2] border-[#FCA5A5]',
          iconColor: 'text-[#DC2626]',
          badgeBg: 'bg-[#FEE2E2] text-[#B91C1C]',
        };
      case 'high_waste':
        return {
          icon: AlertCircle,
          bg: 'bg-[#FFFBEB] border-[#FDE68A]',
          iconColor: 'text-[#D97706]',
          badgeBg: 'bg-[#FEF3C7] text-[#92400E]',
        };
      case 'expiry_risk':
        return {
          icon: Clock,
          bg: 'bg-[#FEF3C7]/40 border-[#FDE68A]',
          iconColor: 'text-[#B45309]',
          badgeBg: 'bg-[#FEF3C7] text-[#92400E]',
        };
      case 'category_loss':
        return {
          icon: Layers,
          bg: 'bg-[#F7F9F6] border-[#E4ECE5]',
          iconColor: 'text-[#315F43]',
          badgeBg: 'bg-[#EAF3E5] text-[#315F43]',
        };
      case 'positive':
      default:
        return {
          icon: CheckCircle2,
          bg: 'bg-[#EAF3E5]/60 border-[#B7D7BD]',
          iconColor: 'text-[#2D6A4F]',
          badgeBg: 'bg-[#EAF3E5] text-[#2D6A4F]',
        };
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-[#315F43]" />
        <h3 className="font-display text-base font-semibold text-[#26382D]">
          {labels.title}
        </h3>
      </div>
      <p className="text-xs text-[#7C8A80] -mt-1">{labels.subtitle}</p>

      {insights.length === 0 ? (
        <div className="p-6 rounded-2xl border border-[#E4ECE5] bg-white text-center text-xs text-[#7C8A80]">
          {labels.noInsights}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {insights.map((item) => {
            const style = getInsightStyles(item.type);
            const IconComponent = style.icon;
            const destination = item.productId
              ? `/inventory/${item.productId}`
              : item.targetRoute;

            return (
              <div
                key={item.id}
                onClick={() => {
                  if (destination) {
                    navigate(destination);
                  }
                }}
                role={destination ? 'button' : undefined}
                tabIndex={destination ? 0 : undefined}
                onKeyDown={(e) => {
                  if (destination && e.key === 'Enter') {
                    navigate(destination);
                  }
                }}
                className={`p-4 rounded-2xl border ${style.bg} transition-all flex flex-col justify-between ${
                  destination ? 'cursor-pointer hover:shadow-xs group' : ''
                }`}
              >
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <IconComponent className={`h-4 w-4 shrink-0 ${style.iconColor}`} />
                    <h4 className="font-semibold text-xs sm:text-sm text-[#26382D] truncate">
                      {item.title}
                    </h4>
                  </div>
                  <p className="text-xs text-[#556358] leading-relaxed">
                    {item.message}
                  </p>
                </div>

                {destination && (
                  <div className="mt-3 pt-2.5 border-t border-[#E4ECE5]/60 flex items-center justify-between text-[11px] font-semibold text-[#315F43] group-hover:text-[#274D36]">
                    <span>{item.productId ? labels.viewProduct : labels.viewExpiryMonitor}</span>
                    <ArrowRight className="h-3 w-3 transform group-hover:translate-x-0.5 transition-transform" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
