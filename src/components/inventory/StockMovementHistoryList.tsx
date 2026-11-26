import { useMemo, useState } from 'react';
import {
  AlertCircle,
  History,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { Batch, MovementType, Product, StockMovement } from '@/src/types';
import { formatShopDisplayDate, formatShopDisplayDateTime } from '@/src/utils/date';
import { formatINR, formatNumber } from '@/src/utils/format';
import { EmptyState } from '@/src/components/common/EmptyState';

interface StockMovementHistoryListProps {
  movements: StockMovement[];
  products?: Product[];
  batches?: Batch[];
  lockedProductId?: string;
  loading: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  error: string | null;
  sortDirection?: 'desc' | 'asc';
  onSortDirectionChange?: (dir: 'desc' | 'asc') => void;
  onRetry: () => void;
  onLoadMore?: () => void;
}

const MOVEMENT_BADGE_STYLES: Record<MovementType, string> = {
  sale: 'bg-[#EAF3E5] text-[#315F43] border-[#B7D7BD]',
  damaged: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]',
  expired_removal: 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]',
  supplier_return: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]',
  customer_return: 'bg-[#E0F2FE] text-[#075985] border-[#BAE6FD]',
  adjustment: 'bg-[#F3E8FF] text-[#6B21A8] border-[#D8B4FE]',
};

export function StockMovementHistoryList({
  movements,
  products = [],
  batches = [],
  lockedProductId,
  loading,
  loadingMore = false,
  hasMore = false,
  error,
  sortDirection = 'desc',
  onSortDirectionChange,
  onRetry,
  onLoadMore,
}: StockMovementHistoryListProps) {
  const { t, language } = useTranslation();

  const [typeFilter, setTypeFilter] = useState<'all' | MovementType>('all');
  const [productFilter, setProductFilter] = useState<string>(lockedProductId ?? 'all');
  const [batchFilter, setBatchFilter] = useState<string>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [localSort, setLocalSort] = useState<'desc' | 'asc'>('desc');

  const effectiveSort = onSortDirectionChange ? sortDirection : localSort;

  const productOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      map.set(p.id, p.name);
    }
    for (const m of movements) {
      if (!map.has(m.productId)) {
        map.set(m.productId, m.productName);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, movements]);

  const batchOptions = useMemo(() => {
    const activeProd = lockedProductId ?? (productFilter !== 'all' ? productFilter : null);
    const map = new Map<string, string>();
    for (const b of batches) {
      if (activeProd && b.productId !== activeProd) continue;
      const label = b.batchNumber || `B-${b.id.slice(-5).toUpperCase()}`;
      map.set(b.id, `${label} (${formatShopDisplayDate(b.expiryDate, language)})`);
    }
    for (const m of movements) {
      if (!m.batchId) continue;
      if (activeProd && m.productId !== activeProd) continue;
      if (!map.has(m.batchId)) {
        map.set(m.batchId, m.batchNumber || `B-${m.batchId.slice(-5).toUpperCase()}`);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [batches, movements, lockedProductId, productFilter, language]);

  const filteredMovements = useMemo(() => {
    const filtered = movements.filter((item) => {
      if (typeFilter !== 'all' && item.movementType !== typeFilter) return false;
      if (!lockedProductId && productFilter !== 'all' && item.productId !== productFilter) {
        return false;
      }
      if (batchFilter !== 'all' && item.batchId !== batchFilter) return false;
      if (fromDate && item.date < fromDate) return false;
      if (toDate && item.date > toDate) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      const cmp = a.createdAt.localeCompare(b.createdAt);
      return effectiveSort === 'asc' ? cmp : -cmp;
    });
  }, [
    movements,
    typeFilter,
    lockedProductId,
    productFilter,
    batchFilter,
    fromDate,
    toDate,
    effectiveSort,
  ]);

  const hasActiveFilters =
    typeFilter !== 'all' ||
    (!lockedProductId && productFilter !== 'all') ||
    batchFilter !== 'all' ||
    Boolean(fromDate) ||
    Boolean(toDate);

  function clearFilters() {
    setTypeFilter('all');
    if (!lockedProductId) setProductFilter('all');
    setBatchFilter('all');
    setFromDate('');
    setToDate('');
  }

  function renderSignedQuantity(m: StockMovement) {
    const delta = m.quantityAfter - m.quantityBefore;
    const prefix = delta > 0 ? '+' : delta < 0 ? '−' : '';
    const colorClass =
      delta > 0
        ? 'text-[#315F43]'
        : delta < 0
          ? 'text-[#B91C1C]'
          : 'text-[#54675A]';
    return (
      <span className={`font-semibold tabular-nums ${colorClass}`}>
        {prefix}
        {formatNumber(m.quantity, language)} {m.unit}
      </span>
    );
  }

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="rounded-2xl border border-[#E4ECE5] bg-white p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select
            aria-label={t.movements.history.allMovementTypes}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | MovementType)}
            className="h-10 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-medium text-[#26382D]"
          >
            <option value="all">{t.movements.history.allMovementTypes}</option>
            <option value="sale">{t.movements.types.sale}</option>
            <option value="damaged">{t.movements.types.damaged}</option>
            <option value="expired_removal">{t.movements.types.expired_removal}</option>
            <option value="supplier_return">{t.movements.types.supplier_return}</option>
            <option value="customer_return">{t.movements.types.customer_return}</option>
            <option value="adjustment">{t.movements.types.adjustment}</option>
          </select>

          {!lockedProductId && (
            <select
              aria-label={t.movements.history.allProducts}
              value={productFilter}
              onChange={(e) => {
                setProductFilter(e.target.value);
                setBatchFilter('all');
              }}
              className="h-10 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-medium text-[#26382D]"
            >
              <option value="all">{t.movements.history.allProducts}</option>
              {productOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label={t.movements.history.allBatches}
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="h-10 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-medium text-[#26382D]"
          >
            <option value="all">{t.movements.history.allBatches}</option>
            {batchOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label={t.movements.history.fromDate}
            title={t.movements.history.fromDate}
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-10 rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3 text-xs font-mono-nums text-[#26382D]"
          />

          <input
            type="date"
            aria-label={t.movements.history.toDate}
            title={t.movements.history.toDate}
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="h-10 rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3 text-xs font-mono-nums text-[#26382D]"
          />

          <select
            aria-label={t.movements.history.sortNewest}
            value={effectiveSort}
            onChange={(e) => {
              const dir = e.target.value as 'desc' | 'asc';
              if (onSortDirectionChange) {
                onSortDirectionChange(dir);
              } else {
                setLocalSort(dir);
              }
            }}
            className="h-10 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-medium text-[#26382D]"
          >
            <option value="desc">{t.movements.history.sortNewest}</option>
            <option value="asc">{t.movements.history.sortOldest}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7C8A80]">
          <span>{t.movements.immutableAuditNotice}</span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="font-semibold text-[#315F43] hover:text-[#4C8A5D]"
            >
              {t.filters.clearFilters}
            </button>
          )}
        </div>
      </div>

      {/* Results Container */}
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
            <p className="text-xs sm:text-sm text-[#B91C1C]">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#315F43] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#274D36]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{t.actions.retry}</span>
            </button>
          </div>
        ) : movements.length === 0 ? (
          <EmptyState
            icon={History}
            title={t.movements.history.emptyTitle}
            description={t.movements.history.emptyDesc}
          />
        ) : filteredMovements.length === 0 ? (
          <EmptyState
            icon={History}
            title={t.movements.history.emptyTitle}
            description={t.movements.history.emptyFilteredDesc}
            action={
              <button
                type="button"
                onClick={clearFilters}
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
                    <th className="py-3 px-5">{t.movements.history.columns.dateTime}</th>
                    <th className="py-3 px-4">{t.movements.history.columns.productBatch}</th>
                    <th className="py-3 px-4">{t.movements.history.columns.type}</th>
                    <th className="py-3 px-4">{t.movements.history.columns.quantity}</th>
                    <th className="py-3 px-4">{t.movements.history.columns.stockChange}</th>
                    <th className="py-3 px-4">{t.movements.history.columns.reasonNotes}</th>
                    <th className="py-3 px-5">{t.movements.history.columns.performedBy}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4ECE5] text-sm">
                  {filteredMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-[#F7F9F6]/60 transition-colors">
                      <td className="py-3.5 px-5 text-xs text-[#26382D] tabular-nums whitespace-nowrap">
                        <div className="font-semibold">
                          {formatShopDisplayDate(m.date, language)}
                        </div>
                        <div className="text-[11px] text-[#7C8A80]">
                          {formatShopDisplayDateTime(new Date(m.createdAt), language)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#26382D]">{m.productName}</div>
                        <div className="text-[11px] font-mono-nums text-[#7C8A80]">
                          {m.batchNumber || (m.batchId ? `B-${m.batchId.slice(-5).toUpperCase()}` : t.movements.history.noBatchLinked)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${MOVEMENT_BADGE_STYLES[m.movementType]}`}
                          >
                            {t.movements.types[m.movementType]}
                          </span>
                          {m.expiredOverrideAuthorized && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#FCA5A5] bg-[#FEE2E2] px-1.5 py-0.5 text-[10px] font-semibold text-[#B91C1C]">
                              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                              <span>{t.movements.expiredOverride.badgeLabel}</span>
                            </span>
                          )}
                        </div>
                        {m.returnDisposition && (
                          <div className="mt-1 text-[11px] text-[#54675A]">
                            {t.movements.returnDispositions[m.returnDisposition]}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">{renderSignedQuantity(m)}</td>

                      <td className="py-3.5 px-4 text-xs font-mono-nums text-[#26382D] whitespace-nowrap">
                        {formatNumber(m.quantityBefore, language)} →{' '}
                        <strong>{formatNumber(m.quantityAfter, language)}</strong> {m.unit}
                      </td>

                      <td className="py-3.5 px-4 text-xs text-[#54675A] max-w-[260px]">
                        {m.reason && <div className="font-medium text-[#26382D]">{m.reason}</div>}
                        {m.notes && <div className="text-[#7C8A80]">{m.notes}</div>}
                        {m.supplier && (
                          <div className="text-[11px] text-[#7C8A80]">
                            {t.table.supplier}: {m.supplier}
                          </div>
                        )}
                        {m.sellingPricePerUnit !== undefined && (
                          <div className="text-[11px] font-mono-nums text-[#315F43]">
                            {formatINR(m.sellingPricePerUnit, language)} / {m.unit}
                          </div>
                        )}
                        {m.returnCondition && (
                          <div className="text-[11px] text-[#7C8A80]">{m.returnCondition}</div>
                        )}
                        {!m.reason &&
                          !m.notes &&
                          !m.supplier &&
                          m.sellingPricePerUnit === undefined &&
                          !m.returnCondition && <span>—</span>}
                      </td>

                      <td className="py-3.5 px-5 text-xs text-[#26382D]">
                        {m.createdByName || m.createdBy.slice(0, 8)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#E4ECE5]">
              {filteredMovements.map((m) => (
                <div key={m.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[#26382D] break-words">
                        {m.productName}
                      </div>
                      <div className="text-xs font-mono-nums text-[#7C8A80]">
                        {m.batchNumber || (m.batchId ? `B-${m.batchId.slice(-5).toUpperCase()}` : t.movements.history.noBatchLinked)}
                      </div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${MOVEMENT_BADGE_STYLES[m.movementType]}`}
                    >
                      {t.movements.types[m.movementType]}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F7F9F6] p-3 text-xs">
                    <div>
                      <div className="text-[#7C8A80]">{t.movements.history.columns.quantity}</div>
                      <div className="mt-0.5">{renderSignedQuantity(m)}</div>
                    </div>
                    <div>
                      <div className="text-[#7C8A80]">{t.movements.history.beforeAfterLabel}</div>
                      <div className="mt-0.5 font-mono-nums font-semibold text-[#26382D]">
                        {formatNumber(m.quantityBefore, language)} →{' '}
                        {formatNumber(m.quantityAfter, language)} {m.unit}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#7C8A80]">{t.movements.history.columns.dateTime}</div>
                      <div className="mt-0.5 text-[#26382D]">
                        {formatShopDisplayDate(m.date, language)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#7C8A80]">{t.movements.history.recordedByLabel}</div>
                      <div className="mt-0.5 text-[#26382D] truncate">
                        {m.createdByName || m.createdBy.slice(0, 8)}
                      </div>
                    </div>
                  </div>

                  {(m.reason || m.notes || m.returnDisposition) && (
                    <div className="text-xs text-[#54675A] space-y-0.5">
                      {m.returnDisposition && (
                        <div className="font-medium text-[#075985]">
                          {t.movements.returnDispositions[m.returnDisposition]}
                        </div>
                      )}
                      {m.reason && <div className="font-medium text-[#26382D]">{m.reason}</div>}
                      {m.notes && <div>{m.notes}</div>}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {hasMore && onLoadMore && (
              <div className="border-t border-[#E4ECE5] px-5 py-3.5 text-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={onLoadMore}
                  className="inline-flex h-9 items-center gap-2 rounded-xl border border-[#C9DBC9] bg-[#EAF3E5] px-4 text-xs font-semibold text-[#315F43] hover:bg-[#DCEBD4] disabled:opacity-60"
                >
                  {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  <span>{t.movements.history.loadMore}</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
