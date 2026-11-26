import { useCallback, useEffect, useState } from 'react';
import { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { History, RefreshCw } from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';
import {
  fetchAllShopBatches,
  fetchAllShopProducts,
} from '@/src/services/inventoryService';
import { fetchStockMovementsPage } from '@/src/services/stockMovementService';
import { Batch, Product, StockMovement } from '@/src/types';
import { StockMovementHistoryList } from '@/src/components/inventory/StockMovementHistoryList';

const PAGE_SIZE = 30;

export function StockHistoryPage() {
  const { shop } = useAuth();
  const { t } = useTranslation();

  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [nextCursor, setNextCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [sortDirection, setSortDirection] = useState<'desc' | 'asc'>('desc');

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!shop) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [pageResult, allProducts, allBatches] = await Promise.all([
        fetchStockMovementsPage(shop.id, PAGE_SIZE, null, sortDirection),
        fetchAllShopProducts(shop.id),
        fetchAllShopBatches(shop.id),
      ]);
      setMovements(pageResult.movements);
      setNextCursor(pageResult.nextCursor);
      setHasMore(pageResult.hasMore);
      setProducts(allProducts);
      setBatches(allBatches);
    } catch (err) {
      const key = mapFirebaseErrorToKey(err);
      setError(t.auth.errors[key]);
    } finally {
      setLoading(false);
    }
  }, [shop, sortDirection, t.auth.errors]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  async function handleLoadMore() {
    if (!shop || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const pageResult = await fetchStockMovementsPage(
        shop.id,
        PAGE_SIZE,
        nextCursor,
        sortDirection
      );
      setMovements((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const extra = pageResult.movements.filter((m) => !seen.has(m.id));
        return [...prev, ...extra];
      });
      setNextCursor(pageResult.nextCursor);
      setHasMore(pageResult.hasMore);
    } catch (err) {
      const key = mapFirebaseErrorToKey(err);
      setError(t.auth.errors[key]);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF3E5] text-[#315F43]">
            <History className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[#26382D]">
              {t.movements.history.title}
            </h1>
            <p className="mt-1 text-sm text-[#7C8A80]">{t.pages.stockHistorySubtitle}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadHistory()}
          disabled={loading}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E4ECE5] bg-white px-3.5 text-xs sm:text-sm font-semibold text-[#26382D] hover:bg-[#F7F9F6] disabled:opacity-60 transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{t.actions.refresh}</span>
        </button>
      </div>

      <StockMovementHistoryList
        movements={movements}
        products={products}
        batches={batches}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={hasMore}
        error={error}
        sortDirection={sortDirection}
        onSortDirectionChange={setSortDirection}
        onRetry={() => void loadHistory()}
        onLoadMore={() => void handleLoadMore()}
      />
    </div>
  );
}
