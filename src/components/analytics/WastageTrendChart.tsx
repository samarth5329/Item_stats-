import { useState } from 'react';
import { BarChart3, TrendingDown } from 'lucide-react';
import { TimelineBucket } from '@/src/types';
import { formatINR, formatNumber } from '@/src/utils/format';
import { Language } from '@/src/types';

interface WastageTrendChartProps {
  buckets: TimelineBucket[];
  language?: Language;
  labels: {
    title: string;
    viewUnits: string;
    viewLoss: string;
    hoverHint: string;
    empty: string;
    units: string;
    wastedLabel: string;
    lossLabel: string;
  };
}

export function WastageTrendChart({
  buckets,
  language = 'en',
  labels,
}: WastageTrendChartProps) {
  const [metric, setMetric] = useState<'units' | 'loss'>('loss');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totalWasted = buckets.reduce((sum, b) => sum + b.wastedUnits, 0);
  const totalLoss = buckets.reduce((sum, b) => sum + b.estimatedLoss, 0);

  const values = buckets.map((b) => (metric === 'units' ? b.wastedUnits : b.estimatedLoss));
  const maxVal = Math.max(...values, 1);

  return (
    <div className="rounded-2xl border border-[#E4ECE5] bg-white p-5 flex flex-col justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E4ECE5]">
        <div>
          <h3 className="font-display text-base font-semibold text-[#26382D] flex items-center gap-2">
            <TrendingDown className="h-4 w-4 text-[#B91C1C]" />
            <span>{labels.title}</span>
          </h3>
          <p className="text-xs text-[#7C8A80] mt-0.5">
            {metric === 'loss'
              ? `${labels.lossLabel}: ${formatINR(totalLoss, language)}`
              : `${labels.wastedLabel}: ${formatNumber(totalWasted, language)} ${labels.units}`}
          </p>
        </div>

        {/* Metric Selector Toggle */}
        <div className="inline-flex rounded-xl bg-[#F7F9F6] p-1 border border-[#E4ECE5] self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMetric('loss')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
              metric === 'loss'
                ? 'bg-[#315F43] text-white shadow-xs'
                : 'text-[#556358] hover:text-[#26382D]'
            }`}
          >
            {labels.viewLoss}
          </button>
          <button
            type="button"
            onClick={() => setMetric('units')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
              metric === 'units'
                ? 'bg-[#315F43] text-white shadow-xs'
                : 'text-[#556358] hover:text-[#26382D]'
            }`}
          >
            {labels.viewUnits}
          </button>
        </div>
      </div>

      {buckets.length === 0 || totalWasted === 0 ? (
        <div className="py-14 text-center text-sm text-[#7C8A80] flex flex-col items-center">
          <BarChart3 className="h-8 w-8 text-[#A3B8A8] mb-2" />
          <span>{labels.empty}</span>
        </div>
      ) : (
        <div className="pt-6">
          {/* Active Hover / Info Banner */}
          <div className="h-8 mb-2 flex items-center justify-between text-xs font-medium px-2 bg-[#F7F9F6] rounded-lg">
            {hoveredIdx !== null ? (
              <>
                <span className="font-semibold text-[#26382D]">
                  {buckets[hoveredIdx].label}
                </span>
                <span className="text-[#B91C1C] font-bold">
                  {metric === 'loss'
                    ? formatINR(buckets[hoveredIdx].estimatedLoss, language)
                    : `${formatNumber(buckets[hoveredIdx].wastedUnits, language)} ${labels.units}`}
                </span>
              </>
            ) : (
              <span className="text-[#7C8A80] text-[11px]">
                {labels.hoverHint}
              </span>
            )}
          </div>

          {/* SVG / Bar Columns Container */}
          <div className="relative h-44 flex items-end gap-2 sm:gap-4 pt-6 pb-6 overflow-x-auto">
            {buckets.map((bucket, idx) => {
              const val = metric === 'units' ? bucket.wastedUnits : bucket.estimatedLoss;
              const heightPercent = maxVal > 0 ? Math.max((val / maxVal) * 100, 4) : 4;
              const isHovered = hoveredIdx === idx;

              return (
                <div
                  key={bucket.periodKey}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx(idx)}
                  className="flex-1 min-w-[32px] sm:min-w-[44px] flex flex-col items-center h-full justify-end cursor-pointer group"
                >
                  {/* Bar */}
                  <div className="w-full relative flex items-end justify-center h-32">
                    <div
                      style={{ height: `${val > 0 ? heightPercent : 4}%` }}
                      className={`w-full max-w-[28px] rounded-t-md transition-all duration-300 ${
                        val > 0
                          ? isHovered
                            ? 'bg-[#B91C1C]'
                            : 'bg-[#E57373] group-hover:bg-[#DC2626]'
                          : 'bg-[#E4ECE5]'
                      }`}
                    />
                  </div>

                  {/* Period Label */}
                  <span
                    className={`mt-2 text-[10px] font-semibold whitespace-nowrap truncate w-full text-center ${
                      isHovered ? 'text-[#26382D] font-bold' : 'text-[#7C8A80]'
                    }`}
                  >
                    {bucket.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
