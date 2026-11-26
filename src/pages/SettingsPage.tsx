import { CheckCircle2, Clock, Database, Globe, Package, Store } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_WARNING_DAYS,
  SHOP_TIMEZONE,
} from '@/src/utils/date';
import { firebaseMissingConfigKeys, isFirebaseConfigured } from '@/src/config/firebase';

export function SettingsPage() {
  const { t, language, setLanguage } = useTranslation();

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#26382D]">
          {t.nav.settings}
        </h1>
        <p className="mt-1 text-sm text-[#7C8A80]">{t.pages.settingsSubtitle}</p>
      </div>

      {/* Language Selection (Live & Persistent) */}
      <section className="rounded-2xl border border-[#E4ECE5] bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3 pb-4 border-b border-[#E4ECE5]">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF3E5] text-[#315F43]">
            <Globe className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-[#26382D]">
              {t.settings.languageTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#7C8A80] mt-0.5">
              {t.settings.languageDesc}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
          <button
            type="button"
            onClick={() => setLanguage('en')}
            aria-pressed={language === 'en'}
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-semibold transition-colors min-h-[48px] ${
              language === 'en'
                ? 'border-[#315F43] bg-[#EAF3E5] text-[#315F43]'
                : 'border-[#E4ECE5] bg-white text-[#26382D] hover:bg-[#F7F9F6]'
            }`}
          >
            <span>{t.app.english}</span>
            {language === 'en' && <CheckCircle2 className="h-4 w-4 text-[#315F43]" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={() => setLanguage('kn')}
            aria-pressed={language === 'kn'}
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-semibold transition-colors min-h-[48px] ${
              language === 'kn'
                ? 'border-[#315F43] bg-[#EAF3E5] text-[#315F43]'
                : 'border-[#E4ECE5] bg-white text-[#26382D] hover:bg-[#F7F9F6]'
            }`}
          >
            <span>{t.app.kannada}</span>
            {language === 'kn' && <CheckCircle2 className="h-4 w-4 text-[#315F43]" aria-hidden="true" />}
          </button>
        </div>
      </section>

      {/* Firebase Connection Status */}
      <section className="rounded-2xl border border-[#E4ECE5] bg-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E4ECE5]">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF3E5] text-[#315F43]">
              <Database className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#26382D]">
                {t.settings.firebaseStatusTitle}
              </h2>
              <p className="text-xs sm:text-sm text-[#7C8A80] mt-0.5">
                {t.settings.firebaseStatusDesc}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap self-start sm:self-center ${
              isFirebaseConfigured
                ? 'bg-[#EAF3E5] text-[#315F43]'
                : 'bg-[#FEF3C7] text-[#B45309]'
            }`}
          >
            {isFirebaseConfigured ? t.status.connected : t.status.pendingSetup}
          </span>
        </div>

        {!isFirebaseConfigured && (
          <div className="mt-4 space-y-2 text-xs text-[#54675A]">
            <p className="font-semibold text-[#26382D]">{t.settings.missingConfigLabel}:</p>
            <p className="font-mono-nums text-[#7C8A80]">
              {firebaseMissingConfigKeys.join(' · ')}
            </p>
            <p className="pt-1 text-[#7C8A80]">{t.settings.phase1Note}</p>
          </div>
        )}
      </section>

      {/* Shop Profile & Defaults Preview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="rounded-2xl border border-[#E4ECE5] bg-white p-5">
          <div className="flex items-start gap-3 pb-3 border-b border-[#E4ECE5]">
            <Store className="h-5 w-5 text-[#4C8A5D] mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#26382D]">
                {t.settings.shopProfileTitle}
              </h2>
              <p className="text-xs text-[#7C8A80] mt-0.5">{t.settings.shopProfileDesc}</p>
            </div>
          </div>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[#7C8A80]">{t.settings.shopNameLabel}</dt>
              <dd className="font-medium text-[#26382D]">{t.app.defaultShopName}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#7C8A80]">{t.settings.ownerNameLabel}</dt>
              <dd className="font-medium text-[#26382D]">{t.app.shopOwnerDefault}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#7C8A80]">{t.settings.emailLabel}</dt>
              <dd className="font-medium text-[#7C8A80]">—</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-[#E4ECE5] bg-white p-5">
          <div className="flex items-start gap-3 pb-3 border-b border-[#E4ECE5]">
            <Clock className="h-5 w-5 text-[#4C8A5D] mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#26382D]">
                {t.settings.expiryRulesTitle}
              </h2>
              <p className="text-xs text-[#7C8A80] mt-0.5">{t.settings.expiryRulesDesc}</p>
            </div>
          </div>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[#7C8A80]">{t.settings.warningPeriodLabel}</dt>
              <dd className="font-medium text-[#26382D] tabular-nums">
                {DEFAULT_WARNING_DAYS} {t.filters.daysUnit}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#7C8A80]">{t.settings.reminderTimeLabel}</dt>
              <dd className="font-medium text-[#26382D] tabular-nums">08:00 AM</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#7C8A80]">{t.settings.timezoneLabel}</dt>
              <dd className="font-mono-nums text-xs font-medium text-[#26382D]">{SHOP_TIMEZONE}</dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Inventory Defaults */}
      <section className="rounded-2xl border border-[#E4ECE5] bg-white p-5">
        <div className="flex items-start gap-3 pb-3 border-b border-[#E4ECE5]">
          <Package className="h-5 w-5 text-[#4C8A5D] mt-0.5 shrink-0" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-[#26382D]">
            {t.settings.inventoryPrefsTitle}
          </h2>
        </div>
        <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="flex justify-between gap-4 rounded-xl bg-[#F7F9F6] px-4 py-3">
            <dt className="text-[#7C8A80]">{t.settings.currencyLabel}</dt>
            <dd className="font-semibold text-[#26382D]">INR (₹)</dd>
          </div>
          <div className="flex justify-between gap-4 rounded-xl bg-[#F7F9F6] px-4 py-3">
            <dt className="text-[#7C8A80]">{t.settings.lowStockThresholdLabel}</dt>
            <dd className="font-semibold text-[#26382D] tabular-nums">{DEFAULT_LOW_STOCK_THRESHOLD}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
