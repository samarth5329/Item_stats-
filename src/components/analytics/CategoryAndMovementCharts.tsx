import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  FolderOpen,
  PieChart,
  ShieldAlert,
} from 'lucide-react';
import { CategoryLossItem, MovementTypeSummary, WastageReasonItem } from '@/src/types';
import { formatINR, formatNumber } from '@/src/utils/format';
import { Language } from '@/src/types';

interface CategoryLossChartProps {
  categories: CategoryLossItem[];
  language?: Language;
  labels: {
    title: string;
    empty: string;
    units: string;
  };
}

export function CategoryLossChart({
  categories,
  language = 'en',
  labels,
}: CategoryLossChartProps) {
  const maxLoss = categories.length > 0 ? Math.max(...categories.map((c) => c.estimatedLoss), 1) : 1;

  return (
    <div className="rounded-2xl border border-[#E4ECE5] bg-white p-5 flex flex-col justify-between">
      <div className="pb-3 border-b border-[#E4ECE5] flex items-center justify-between">
        <h3 className="font-display text-base font-semibold text-[#26382D] flex items-center gap-2">
          <FolderOpen className="h-4 w-4 text-[#315F43]" />
          <span>{labels.title}</span>
        </h3>
      </div>

      {categories.length === 0 || categories.every((c) => c.estimatedLoss === 0) ? (
        <div className="py-12 text-center text-sm text-[#7C8A80] flex flex-col items-center">
          <FolderOpen className="h-8 w-8 text-[#A3B8A8] mb-2" />
          <span>{labels.empty}</span>
        </div>
      ) : (
        <div className="pt-4 space-y-3.5">
          {categories.map((cat) => {
            const width = maxLoss > 0 ? Math.max((cat.estimatedLoss / maxLoss) * 100, 6) : 6;
            return (
              <div key={cat.category} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-[#26382D] truncate font-semibold">{cat.category}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[#B91C1C] font-bold tabular-nums">
                      {formatINR(cat.estimatedLoss, language)}
                    </span>
                    <span className="text-[11px] text-[#7C8A80] font-semibold w-11 text-right">
                      ({cat.percentageOfLoss}%)
                    </span>
                  </div>
                </div>
                <div className="w-full bg-[#F0F4F1] h-2 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#315F43] rounded-full transition-all duration-500"
                    style={{ width: `${width}%` }}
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

interface MovementBreakdownChartProps {
  movements: MovementTypeSummary[];
  language?: Language;
  labels: {
    title: string;
    empty: string;
    events: string;
    totalUnitsMoved: string;
  };
}

export function MovementBreakdownChart({
  movements,
  language = 'en',
  labels,
}: MovementBreakdownChartProps) {
  const totalUnits = movements.reduce((sum, m) => sum + m.quantity, 0);

  return (
    <div className="rounded-2xl border border-[#E4ECE5] bg-white p-5 flex flex-col justify-between">
      <div className="pb-3 border-b border-[#E4ECE5] flex items-center justify-between gap-2">
        <h3 className="font-display text-base font-semibold text-[#26382D] flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#315F43]" />
          <span>{labels.title}</span>
        </h3>
        <span className="text-xs text-[#7C8A80] font-medium">
          {formatNumber(totalUnits, language)} {labels.totalUnitsMoved}
        </span>
      </div>

      {totalUnits === 0 ? (
        <div className="py-12 text-center text-sm text-[#7C8A80] flex flex-col items-center">
          <Activity className="h-8 w-8 text-[#A3B8A8] mb-2" />
          <span>{labels.empty}</span>
        </div>
      ) : (
        <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {movements.map((item) => (
            <div
              key={item.movementType}
              className="p-3 rounded-xl bg-[#F7F9F6] border border-[#E4ECE5] flex items-center justify-between"
            >
              <div>
                <span className="text-xs font-semibold text-[#26382D] block">
                  {item.label}
                </span>
                <span className="text-[11px] text-[#7C8A80]">
                  {formatNumber(item.count, language)} {labels.events}
                </span>
              </div>
              <div className="text-right">
                <span className="font-display text-sm font-bold text-[#26382D] tabular-nums">
                  {formatNumber(item.quantity, language)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface WastageReasonsCardsProps {
  reasons: WastageReasonItem[];
  language?: Language;
  labels: {
    title: string;
    units: string;
  };
}

export function WastageReasonsCards({
  reasons,
  language = 'en',
  labels,
}: WastageReasonsCardsProps) {
  return (
    <div className="space-y-3">
      <h3 className="font-display text-base font-semibold text-[#26382D]">
        {labels.title}
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {reasons.map((r) => (
          <div
            key={r.reasonKey}
            className="p-4 rounded-xl border border-[#E4ECE5] bg-white flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#556358]">{r.label}</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#FEE2E2] text-[#B91C1C]">
                {r.percentageOfWastage}%
              </span>
            </div>
            <div>
              <div className="font-display text-lg font-bold text-[#26382D] tabular-nums">
                {formatINR(r.estimatedLoss, language)}
              </div>
              <div className="text-xs text-[#7C8A80] mt-0.5">
                {formatNumber(r.quantity, language)} {labels.units}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
