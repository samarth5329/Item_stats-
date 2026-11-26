import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { streamNotifications, generateExpiryNotificationsForShop } from '@/src/services/notificationService';
import { fetchAllShopBatches, fetchAllShopProducts } from '@/src/services/inventoryService';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { BottomNav, MobileDrawer } from './MobileNav';

export function AppShell() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const { shop, member } = useAuth();
  const { t } = useTranslation();

  useEffect(() => {
    if (!shop) return;

    // Stream notifications for unread badge count
    const unsubscribe = streamNotifications(
      shop.id,
      (items) => {
        const unread = items.filter((n) => !n.isRead && !n.isDismissed).length;
        setUnreadCount(unread);
      },
      () => {}
    );

    // Periodically generate / sync expiry notifications on app load
    void (async () => {
      try {
        const [products, batches] = await Promise.all([
          fetchAllShopProducts(shop.id),
          fetchAllShopBatches(shop.id),
        ]);
        await generateExpiryNotificationsForShop(shop.id, shop.settings, products, batches);
      } catch {
        // ignore background generation errors
      }
    })();

    return () => {
      unsubscribe();
    };
  }, [shop]);

  const roleLabel =
    member?.role === 'manager'
      ? t.app.managerRole
      : member?.role === 'staff'
      ? t.app.staffRole
      : t.app.ownerRole;

  return (
    <div className="min-h-screen bg-[#F7F9F6] text-[#26382D] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 sticky top-0 h-screen">
        <Sidebar
          unreadNotificationCount={unreadCount}
          shopName={shop?.name}
          userRoleLabel={roleLabel}
        />
      </aside>

      {/* Mobile Drawer */}
      <MobileDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        unreadNotificationCount={unreadCount}
        shopName={shop?.name}
        userRoleLabel={roleLabel}
      />

      {/* Main Column */}
      <div className="flex flex-1 flex-col min-w-0">
        <Header
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          unreadNotificationCount={unreadCount}
        />
        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 md:pb-8 max-w-[1380px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Compact Mobile Bottom Nav */}
      <BottomNav />
    </div>
  );
}
