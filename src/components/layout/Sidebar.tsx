import { NavLink } from 'react-router-dom';
import { Leaf, Store } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { Logo } from '@/src/components/common/Logo';
import { NAV_ITEMS } from './navItems';

interface SidebarProps {
  unreadNotificationCount?: number;
  shopName?: string;
  userRoleLabel?: string;
  onNavigate?: () => void;
}

export function Sidebar({
  unreadNotificationCount = 0,
  shopName,
  userRoleLabel,
  onNavigate,
}: SidebarProps) {
  const { t } = useTranslation();

  return (
    <div className="flex h-full w-full flex-col bg-[#315F43] text-white select-none">
      {/* Brand Header */}
      <div className="px-5 pt-6 pb-5">
        <Logo />
      </div>

      {/* Navigation Links */}
      <nav aria-label="Main navigation" className="flex-1 space-y-1.5 px-3 py-2 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const label = t.nav[item.id];
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              onClick={onNavigate}
              className={({ isActive }) =>
                `group flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 min-h-[44px] ${
                  isActive
                    ? 'bg-[#EAF3E5] text-[#315F43] shadow-sm'
                    : 'text-white/85 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-[#315F43]' : 'text-white/75 group-hover:text-white'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  {item.id === 'notifications' && unreadNotificationCount > 0 && (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#DC2626] px-1.5 text-[11px] font-semibold text-white tabular-nums">
                      {unreadNotificationCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Shop Card & Purpose Card */}
      <div className="space-y-3 p-4">
        <div className="flex items-center gap-3 rounded-xl bg-white/10 px-3.5 py-3 border border-white/10">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15 text-[#EAF3E5]">
            <Store className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">
              {shopName || t.app.defaultShopName}
            </p>
            <p className="text-[11px] text-white/70 truncate">
              {userRoleLabel || t.app.ownerRole}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#274D36] px-4 py-4 text-center border border-white/10">
          <div className="mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-[#4C8A5D]/40 text-[#EAF3E5]">
            <Leaf className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="text-xs font-semibold text-white leading-snug">
            {t.app.reduceWasteTitle}
          </p>
          <p className="mt-1 text-[11px] text-white/75 leading-relaxed">
            {t.app.reduceWasteBody}
          </p>
        </div>
      </div>
    </div>
  );
}
