import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { BottomNav, MobileDrawer } from './MobileNav';

export function AppShell() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { shop, member } = useAuth();
  const { t } = useTranslation();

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
          unreadNotificationCount={0}
          shopName={shop?.name}
          userRoleLabel={roleLabel}
        />
      </aside>

      {/* Mobile Drawer */}
      <MobileDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        unreadNotificationCount={0}
        shopName={shop?.name}
        userRoleLabel={roleLabel}
      />

      {/* Main Column */}
      <div className="flex flex-1 flex-col min-w-0">
        <Header
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          unreadNotificationCount={0}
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
