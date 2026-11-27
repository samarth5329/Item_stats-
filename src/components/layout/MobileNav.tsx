import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { X } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { Sidebar } from './Sidebar';
import { NAV_ITEMS } from './navItems';

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  unreadNotificationCount?: number;
  shopName?: string;
  userRoleLabel?: string;
}

export function MobileDrawer({
  open,
  onClose,
  unreadNotificationCount = 0,
  shopName,
  userRoleLabel,
}: MobileDrawerProps) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={t.app.openMenu}
    >
      <div
        className="fixed inset-0 bg-[#26382D]/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative flex w-72 max-w-[85vw] flex-1 flex-col bg-[#315F43] shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label={t.app.closeMenu}
          className="absolute top-4 right-4 z-10 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <Sidebar
          unreadNotificationCount={unreadNotificationCount}
          shopName={shopName}
          userRoleLabel={userRoleLabel}
          onNavigate={onClose}
        />
      </div>
    </div>
  );
}

export function BottomNav() {
  const { t } = useTranslation();
  const primaryIds = new Set(['dashboard', 'inventory', 'expiryMonitor', 'settings']);
  const primaryMobileItems = NAV_ITEMS.filter((item) => primaryIds.has(item.id));

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed bottom-0 inset-x-0 z-20 flex min-h-16 items-center justify-around border-t border-[#E4ECE5] bg-white px-2 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {primaryMobileItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 rounded-lg px-2 py-1.5 min-w-[64px] min-h-[44px] text-[11px] font-medium transition-colors ${
                isActive ? 'text-[#315F43] bg-[#EAF3E5]' : 'text-[#7C8A80] hover:text-[#26382D]'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[72px]">{t.nav[item.id]}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
