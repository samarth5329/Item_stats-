import { useMemo } from 'react';
import { Leaf } from 'lucide-react';
import { formatNumber } from '@/src/utils/format';
import { Language } from '@/src/types';

interface InventoryStatusChartProps {
  freshUnits: number;
  expiringSoonUnits: number;
  expiredUnits: number;
  language?: Language;
  labels: {
    title: string;
    fresh: string;
    expiringSoon: string;
    expired: string;
    total: string;
    empty: string;
  };
}

export function InventoryStatusChart({
  freshUnits,
  expiringSoonUnits,
  expiredUnits,
  language = 'en',
  labels,
}: InventoryStatusChartProps) {
  const total = freshUnits + expiringSoonUnits + expiredUnits;

  const segments = useMemo(() => {
    if (total <= 0) return [];

    const raw = [
      { key: 'fresh', label: labels.fresh, value: freshUnits, color: '#315F43' },
      { key: 'expiringSoon', label: labels.expiringSoon, value: expiringSoonUnits, color: '#D97706' },
      { key: 'expired', label: labels.expired, value: expiredUnits, color: '#DC2626' },
    ];

    let accumulatedAngle = 0;
    const radius = 64;
    const strokeWidth = 24;
    const circumference = 2 * Math.PI * radius;

    return raw.map((item) => {
      const percentage = total > 0 ? (item.value / total) * 100 : 0;
      const strokeDash = (percentage / 100) * circumference;
      const strokeDashoffset = -(accumulatedAngle / 100) * circumference;
      accumulatedAngle += percentage;

      return {
        ...item,
        percentage: Math.round(percentage * 10) / 10,
        strokeDash: `${strokeDash} ${circumference}`,
        strokeDashoffset,
      };
    });
  }, [total, freshUnits, expiringSoonUnits, expiredUnits, labels]);

  return (
    <div className="rounded-2xl border border-[#E4ECE5] bg-white p-5 flex flex-col justify-between">
      <div className="flex items-center justify-between pb-3 border-b border-[#E4ECE5]">
        <h3 className="font-display text-base font-semibold text-[#26382D]">
          {labels.title}
        </h3>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#EAF3E5] text-[#315F43]">
          {formatNumber(total, language)} {labels.total}
        </span>
      </div>

      {total === 0 ? (
        <div className="py-12 text-center text-sm text-[#7C8A80] flex flex-col items-center">
          <Leaf className="h-8 w-8 text-[#A3B8A8] mb-2" />
          <span>{labels.empty}</span>
        </div>
      ) : (
        <div className="pt-5 flex flex-col sm:flex-row items-center gap-6 justify-around">
          {/* SVG Donut */}
          <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
            <svg
              className="w-full h-full -rotate-90 transform"
              viewBox="0 0 160 160"
              aria-label={labels.title}
            >
              {/* Background ring */}
              <circle
                cx="80"
                cy="80"
                r="64"
                fill="transparent"
                stroke="#E4ECE5"
                strokeWidth="24"
              />
              {/* Data segments */}
              {segments.map((seg) => (
                <circle
                  key={seg.key}
                  cx="80"
                  cy="80"
                  r="64"
                  fill="transparent"
                  stroke={seg.color}
                  strokeWidth="24"
                  strokeDasharray={seg.strokeDash}
                  strokeDashoffset={seg.strokeDashoffset}
                  strokeLinecap="butt"
                  className="transition-all duration-500 ease-out"
                />
              ))}
            </svg>

            {/* Inner Center Content */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="font-display text-2xl font-bold text-[#26382D] tabular-nums">
                {formatNumber(total, language)}
              </span>
              <span className="text-[11px] font-medium text-[#7C8A80]">
                {labels.total}
              </span>
            </div>
          </div>

          {/* Legend and Percentages */}
          <div className="w-full sm:w-auto flex-1 space-y-2.5 max-w-xs">
            {segments.map((seg) => (
              <div
                key={seg.key}
                className="flex items-center justify-between p-2 rounded-xl bg-[#F7F9F6] border border-[#E4ECE5] text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-3 w-3 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="font-medium text-[#26382D] truncate">
                    {seg.label}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-[#26382D] tabular-nums">
                    {formatNumber(seg.value, language)}
                  </span>
                  <span className="text-[11px] text-[#7C8A80] font-semibold tabular-nums w-12 text-right">
                    ({seg.percentage}%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
