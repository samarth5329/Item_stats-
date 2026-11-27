import { useNavigate } from 'react-router-dom';
import { ChevronRight, DollarSign, Package } from 'lucide-react';
import { ProductLossItem } from '@/src/types';
import { formatINR, formatNumber } from '@/src/utils/format';
import { Language } from '@/src/types';

interface ProductLossChartProps {
  items: ProductLossItem[];
  language?: Language;
  labels: {
    title: string;
    subtitle: string;
    empty: string;
    viewProduct: string;
    lossLabel: string;
    wastedLabel: string;
    expiredOnShelf: string;
  };
}

export function ProductLossChart({
  items,
  language = 'en',
  labels,
}: ProductLossChartProps) {
  const navigate = useNavigate();
  const maxLoss = items.length > 0 ? Math.max(...items.map((i) => i.estimatedLoss), 1) : 1;

  return (
    <div className="rounded-2xl border border-[#E4ECE5] bg-white p-5 flex flex-col justify-between">
      <div className="pb-3 border-b border-[#E4ECE5] flex items-center justify-between">
        <div>
          <h3 className="font-display text-base font-semibold text-[#26382D]">
            {labels.title}
          </h3>
          <p className="text-xs text-[#7C8A80] mt-0.5">{labels.subtitle}</p>
        </div>
      </div>

      {items.length === 0 || items.every((i) => i.estimatedLoss === 0 && i.quantityWasted === 0 && (i.expiredOnShelfUnits ?? 0) === 0) ? (
        <div className="py-12 text-center text-sm text-[#7C8A80] flex flex-col items-center">
          <Package className="h-8 w-8 text-[#A3B8A8] mb-2" />
          <span>{labels.empty}</span>
        </div>
      ) : (
        <div className="pt-4 divide-y divide-[#E4ECE5]">
          {items.slice(0, 5).map((item, index) => {
            const barWidthPercent = maxLoss > 0 ? Math.max((item.estimatedLoss / maxLoss) * 100, 6) : 6;
            const expiredShelf = item.expiredOnShelfUnits ?? 0;
            const totalAffected = item.quantityWasted + expiredShelf;
            return (
              <div
                key={item.productId}
                onClick={() => navigate(`/inventory/${item.productId}`)}
                className="py-3 group cursor-pointer hover:bg-[#F7F9F6] rounded-xl px-2 transition-colors"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') navigate(`/inventory/${item.productId}`);
                }}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F0F4F1] text-[10px] font-bold text-[#315F43]">
                      {index + 1}
                    </span>
                    <h4 className="font-semibold text-xs sm:text-sm text-[#26382D] truncate group-hover:text-[#315F43]">
                      {item.productName}
                    </h4>
                    <span className="hidden sm:inline-block text-[10px] px-2 py-0.5 rounded-md bg-[#F7F9F6] border border-[#E4ECE5] text-[#556358]">
                      {item.category}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <span className="font-display text-xs sm:text-sm font-bold text-[#B91C1C] tabular-nums">
                        {formatINR(item.estimatedLoss, language)}
                      </span>
                      <span className="block text-[10px] text-[#7C8A80]">
                        {formatNumber(totalAffected, language)} {item.unit}
                        {expiredShelf > 0 && item.quantityWasted === 0 ? ` (${labels.expiredOnShelf})` : ''}
                      </span>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[#A3B8A8] group-hover:text-[#315F43] transition-colors" />
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-[#F0F4F1] h-2 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#B91C1C] rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${barWidthPercent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
