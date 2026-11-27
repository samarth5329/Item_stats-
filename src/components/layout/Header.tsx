import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, Calendar, Check, ChevronDown, Globe, LogOut, Menu, Settings, User } from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { formatShopDisplayDate, SHOP_TIMEZONE } from '@/src/utils/date';
import { PWAInstallButton } from '@/src/components/common/PWAInstallButton';
import { NAV_ITEMS } from './navItems';

interface HeaderProps {
  onOpenMobileMenu: () => void;
  unreadNotificationCount?: number;
}

export function Header({ onOpenMobileMenu, unreadNotificationCount = 0 }: HeaderProps) {
  const { language, t } = useTranslation();
  const { userProfile, shop, setLanguageWithSync, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const currentNavItem = NAV_ITEMS.find((item) =>
    item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path)
  );
  const pageTitle = currentNavItem ? t.nav[currentNavItem.id] : t.app.name;
  const formattedToday = formatShopDisplayDate(
    new Date(),
    language,
    shop?.settings.timezone || SHOP_TIMEZONE
  );
  const displayName = userProfile?.displayName || shop?.ownerName || t.app.shopOwnerDefault;

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setLangMenuOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    if (langMenuOpen || profileMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [langMenuOpen, profileMenuOpen]);

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#E4ECE5] bg-white px-4 sm:px-6 lg:px-8">
      {/* Left: Mobile Menu Button + Current Page */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t.app.openMenu}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4ECE5] text-[#26382D] hover:bg-[#F7F9F6] lg:hidden shrink-0"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <h2 className="font-display text-sm sm:text-base font-semibold text-[#26382D] truncate">
            {pageTitle}
          </h2>
        </div>
      </div>

      {/* Right: PWA Install, Shop Date, Language Selector, Notification Bell, Profile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <PWAInstallButton />

        <div className="hidden md:flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#7C8A80]">
          <Calendar className="h-4 w-4 text-[#4C8A5D] shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap tabular-nums">{formattedToday}</span>
        </div>

        {/* Language Switcher Dropdown */}
        <div className="relative" ref={langMenuRef}>
          <button
            type="button"
            onClick={() => setLangMenuOpen((prev) => !prev)}
            aria-expanded={langMenuOpen}
            aria-haspopup="listbox"
            aria-label={t.app.languageLabel}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs sm:text-sm font-medium text-[#26382D] hover:bg-[#F7F9F6] transition-colors whitespace-nowrap"
          >
            <Globe className="h-4 w-4 text-[#4C8A5D] shrink-0" aria-hidden="true" />
            <span>{language === 'kn' ? t.app.kannada : t.app.english}</span>
            <ChevronDown className="h-3.5 w-3.5 text-[#7C8A80]" aria-hidden="true" />
          </button>

          {langMenuOpen && (
            <div
              role="listbox"
              aria-label={t.app.languageLabel}
              className="absolute right-0 mt-2 w-40 rounded-xl border border-[#E4ECE5] bg-white p-1.5 shadow-lg z-30"
            >
              <button
                type="button"
                role="option"
                aria-selected={language === 'en'}
                onClick={() => {
                  void setLanguageWithSync('en');
                  setLangMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${
                  language === 'en'
                    ? 'bg-[#EAF3E5] font-semibold text-[#315F43]'
                    : 'text-[#26382D] hover:bg-[#F7F9F6]'
                }`}
              >
                <span>{t.app.english}</span>
                {language === 'en' && <Check className="h-4 w-4 text-[#315F43]" aria-hidden="true" />}
              </button>
              <button
                type="button"
                role="option"
                aria-selected={language === 'kn'}
                onClick={() => {
                  void setLanguageWithSync('kn');
                  setLangMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${
                  language === 'kn'
                    ? 'bg-[#EAF3E5] font-semibold text-[#315F43]'
                    : 'text-[#26382D] hover:bg-[#F7F9F6]'
                }`}
              >
                <span>{t.app.kannada}</span>
                {language === 'kn' && <Check className="h-4 w-4 text-[#315F43]" aria-hidden="true" />}
              </button>
            </div>
          )}
        </div>

        {/* Notification Bell */}
        <button
          type="button"
          onClick={() => navigate('/notifications')}
          aria-label={t.nav.notifications}
          className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4ECE5] bg-white text-[#26382D] hover:bg-[#F7F9F6] transition-colors shrink-0"
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {unreadNotificationCount > 0 && (
            <span className="absolute -top-1 -right-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white tabular-nums">
              {unreadNotificationCount}
            </span>
          )}
        </button>

        {/* User Profile Dropdown */}
        <div className="relative" ref={profileMenuRef}>
          <button
            type="button"
            onClick={() => setProfileMenuOpen((prev) => !prev)}
            aria-expanded={profileMenuOpen}
            aria-label={displayName}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E4ECE5] bg-white px-2.5 text-sm font-medium text-[#26382D] hover:bg-[#F7F9F6] transition-colors shrink-0"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EAF3E5] text-[#315F43]">
              <User className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="hidden sm:inline text-xs font-medium text-[#26382D] whitespace-nowrap max-w-[120px] truncate">
              {displayName}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-[#7C8A80] hidden sm:inline" aria-hidden="true" />
          </button>

          {profileMenuOpen && (
            <div className="absolute right-0 mt-2 w-48 rounded-xl border border-[#E4ECE5] bg-white p-1.5 shadow-lg z-30">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  navigate('/settings');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-medium text-[#26382D] hover:bg-[#F7F9F6] transition-colors"
              >
                <Settings className="h-4 w-4 text-[#4C8A5D]" aria-hidden="true" />
                <span>{t.nav.settings}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  void logout();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-medium text-[#B91C1C] hover:bg-[#FEE2E2]/60 transition-colors"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{t.actions.logout}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
