import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  Clock,
  ExternalLink,
  Inbox,
  Loader2,
  Package,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';
import {
  fetchNotifications,
  generateExpiryNotificationsForShop,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  streamNotifications,
} from '@/src/services/notificationService';
import { fetchAllShopBatches, fetchAllShopProducts } from '@/src/services/inventoryService';
import { NotificationItem, NotificationType } from '@/src/types';
import {
  formatShopDisplayDate,
  formatShopDisplayDateTime,
  SHOP_TIMEZONE,
} from '@/src/utils/date';
import { formatINR, formatNumber } from '@/src/utils/format';
import { EmptyState } from '@/src/components/common/EmptyState';

type NotificationFilter = 'all' | 'unread' | 'expiry' | 'expired' | 'low_stock';

export function NotificationsPage() {
  const { t, language } = useTranslation();
  const { shop } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const shopTimeZone = shop?.settings.timezone || SHOP_TIMEZONE;

  const syncNotifications = useCallback(async () => {
    if (!shop) {
      setLoading(false);
      return;
    }

    setError(null);
    try {
      const [products, batches] = await Promise.all([
        fetchAllShopProducts(shop.id),
        fetchAllShopBatches(shop.id),
      ]);
      await generateExpiryNotificationsForShop(shop.id, shop.settings, products, batches);
      const latest = await fetchNotifications(shop.id);
      setNotifications(latest);
    } catch {
      // stream will provide updates or raise error
    } finally {
      setLoading(false);
    }
  }, [shop]);

  useEffect(() => {
    if (!shop) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const unsubscribe = streamNotifications(
      shop.id,
      (items) => {
        setNotifications(items);
        setLoading(false);
      },
      (err) => {
        const key = mapFirebaseErrorToKey(err);
        setError(t.auth.errors[key] || t.notificationsCenter.loadError);
        setLoading(false);
      }
    );

    void syncNotifications();

    return () => {
      unsubscribe();
    };
  }, [shop, syncNotifications, t.auth.errors, t.notificationsCenter.loadError]);

  const unreadItems = useMemo(
    () => notifications.filter((n) => !n.isRead && !n.isDismissed),
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (n.isDismissed) return false;
      if (filter === 'unread') return !n.isRead;
      if (filter === 'expiry') {
        return ['expiry_5_days', 'expiry_3_days', 'expiry_1_day', 'expiry_today'].includes(n.type);
      }
      if (filter === 'expired') {
        return n.type === 'expired' || n.type === 'expired_stock';
      }
      if (filter === 'low_stock') {
        return n.type === 'low_stock';
      }
      return true;
    });
  }, [notifications, filter]);

  async function handleNotificationClick(item: NotificationItem) {
    if (!item.isRead && shop) {
      setActionError(null);
      try {
        await markNotificationAsRead(shop.id, item.id);
      } catch (err) {
        const key = mapFirebaseErrorToKey(err);
        setActionError(t.auth.errors[key]);
      }
    }
    if (item.productId) {
      navigate(`/inventory/${item.productId}`);
    }
  }

  async function handleMarkAllRead() {
    if (!shop || unreadItems.length === 0 || markingAll) return;
    setMarkingAll(true);
    setActionError(null);
    try {
      await markAllNotificationsAsRead(
        shop.id,
        unreadItems.map((n) => n.id)
      );
    } catch (err) {
      const key = mapFirebaseErrorToKey(err);
      setActionError(t.auth.errors[key]);
    } finally {
      setMarkingAll(false);
    }
  }

  const expiredCount = useMemo(
    () => notifications.filter((n) => !n.isDismissed && (n.type === 'expired' || n.type === 'expired_stock')).length,
    [notifications]
  );
  const expiryCount = useMemo(
    () => notifications.filter((n) => !n.isDismissed && ['expiry_5_days', 'expiry_3_days', 'expiry_1_day', 'expiry_today'].includes(n.type)).length,
    [notifications]
  );
  const lowStockCount = useMemo(
    () => notifications.filter((n) => !n.isDismissed && n.type === 'low_stock').length,
    [notifications]
  );

  const tabs: Array<{ id: NotificationFilter; label: string; count?: number }> = [
    { id: 'all', label: t.notificationsCenter.filterAll, count: notifications.filter((n) => !n.isDismissed).length },
    { id: 'unread', label: t.notificationsCenter.filterUnread, count: unreadItems.length },
    { id: 'expiry', label: t.notificationsCenter.filterExpiry, count: expiryCount },
    { id: 'expired', label: t.notificationsCenter.filterExpired, count: expiredCount },
    { id: 'low_stock', label: t.notificationsCenter.filterLowStock, count: lowStockCount },
  ];

  function getNotificationBadgeStyle(type: NotificationType) {
    switch (type) {
      case 'expired':
      case 'expired_stock':
        return {
          bg: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]',
          icon: ShieldAlert,
        };
      case 'expiry_today':
      case 'expiry_1_day':
        return {
          bg: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
          icon: Clock,
        };
      case 'low_stock':
        return {
          bg: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
          icon: AlertCircle,
        };
      case 'expiry_5_days':
      case 'expiry_3_days':
      default:
        return {
          bg: 'bg-[#EAF3E5] text-[#315F43] border-[#B7D7BD]',
          icon: Bell,
        };
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#26382D]">
            {t.nav.notifications}
          </h1>
          <p className="mt-1 text-sm text-[#7C8A80]">{t.pages.notificationsSubtitle}</p>
        </div>

        {unreadItems.length > 0 && (
          <button
            type="button"
            disabled={markingAll}
            onClick={() => void handleMarkAllRead()}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E4ECE5] bg-white px-4 text-xs sm:text-sm font-semibold text-[#315F43] hover:bg-[#EAF3E5] transition-colors disabled:opacity-60 self-start sm:self-center"
          >
            {markingAll ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{t.notificationsCenter.markAllAsRead}</span>
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 rounded-2xl border border-[#E4ECE5] bg-white p-3.5">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-medium transition-colors min-h-[40px] whitespace-nowrap ${
              filter === tab.id
                ? 'bg-[#315F43] text-white shadow-sm'
                : 'bg-[#F7F9F6] text-[#26382D] hover:bg-[#EAF3E5]'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && tab.count > 0 && (
              <span
                className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  filter === tab.id ? 'bg-white/20 text-white' : 'bg-[#E4ECE5] text-[#26382D]'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-4 py-2.5 text-xs sm:text-sm text-[#B91C1C]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Notifications List / States */}
      <div className="rounded-2xl border border-[#E4ECE5] bg-white overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 px-4">
            <Loader2 className="h-8 w-8 animate-spin text-[#4C8A5D]" aria-hidden="true" />
            <p className="mt-3 text-sm text-[#7C8A80]">{t.notificationsCenter.checking}</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="mx-auto h-8 w-8 text-[#B91C1C]" aria-hidden="true" />
            <p className="text-sm font-semibold text-[#B91C1C]">{error}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void syncNotifications();
              }}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#315F43] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#274D36] transition-colors"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{t.actions.retry}</span>
            </button>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title={t.notificationsCenter.emptyTitle}
            description={t.notificationsCenter.emptyDesc}
          />
        ) : (
          <div className="divide-y divide-[#E4ECE5]">
            {filteredNotifications.map((item) => {
              const badge = getNotificationBadgeStyle(item.type);
              const BadgeIcon = badge.icon;
              return (
                <div
                  key={item.id}
                  onClick={() => void handleNotificationClick(item)}
                  className={`group flex items-start gap-4 p-4 sm:p-5 transition-colors cursor-pointer ${
                    item.isRead ? 'bg-white hover:bg-[#F7F9F6]' : 'bg-[#F7F9F6]/80 hover:bg-[#EAF3E5]/40'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${badge.bg}`}
                  >
                    <BadgeIcon className="h-5 w-5" aria-hidden="true" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <h2 className="font-display text-sm sm:text-base font-semibold text-[#26382D] truncate">
                          {item.title}
                        </h2>
                        {!item.isRead && (
                          <span
                            className="h-2 w-2 rounded-full bg-[#4C8A5D] shrink-0"
                            aria-label={t.notificationsCenter.unreadLabel}
                          />
                        )}
                      </div>
                      <span className="text-[11px] text-[#7C8A80] whitespace-nowrap">
                        {formatShopDisplayDateTime(item.createdAt, language, shopTimeZone)}
                      </span>
                    </div>

                    <p className="mt-1 text-xs sm:text-sm text-[#556358] leading-relaxed">
                      {item.message}
                    </p>

                    {/* Metadata tags for batch, remaining quantity, expiry date, estimated loss */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {item.batchNumber && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#F0F4F1] px-2 py-0.5 text-[11px] font-medium text-[#315F43] border border-[#D3E3D6]">
                          <Package className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {t.notificationsCenter.batchLabel}: {item.batchNumber}
                          </span>
                        </span>
                      )}
                      {item.remainingQuantity !== undefined && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#F7F9F6] px-2 py-0.5 text-[11px] font-medium text-[#556358] border border-[#E4ECE5] tabular-nums">
                          <span>
                            {t.notificationsCenter.stockLabel}:{' '}
                            {formatNumber(item.remainingQuantity, language)} {item.unit || ''}
                          </span>
                        </span>
                      )}
                      {item.expiryDate && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#F7F9F6] px-2 py-0.5 text-[11px] font-medium text-[#556358] border border-[#E4ECE5]">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {t.notificationsCenter.expiresLabel}:{' '}
                            {formatShopDisplayDate(item.expiryDate, language, shopTimeZone)}
                          </span>
                        </span>
                      )}
                      {item.estimatedLoss !== undefined && item.estimatedLoss > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-semibold text-[#B91C1C] border border-[#FCA5A5]">
                          <span>
                            {t.notificationsCenter.estLossLabel}:{' '}
                            {formatINR(item.estimatedLoss, language)}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex items-center gap-3 text-xs font-semibold text-[#4C8A5D]">
                      {item.productId && (
                        <span className="inline-flex items-center gap-1 group-hover:underline">
                          <span>{t.notificationsCenter.viewProductDetails}</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
