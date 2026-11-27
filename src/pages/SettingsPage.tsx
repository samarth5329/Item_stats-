import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  Database,
  Globe,
  KeyRound,
  Loader2,
  LogOut,
  Package,
  Save,
  Store,
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_WARNING_DAYS,
  SHOP_TIMEZONE,
} from '@/src/utils/date';
import {
  firebaseConfigSource,
  firebaseMissingConfigKeys,
  firebaseProjectId,
} from '@/src/config/firebase';
import { requestPasswordReset, updateShopProfileDoc, updateShopSettingsDoc } from '@/src/services/authAndShopService';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';

export function SettingsPage() {
  const { t, language } = useTranslation();
  const {
    firebaseUser,
    shop,
    member,
    userProfile,
    connectionState,
    setLanguageWithSync,
    setUpdatedShop,
    logout,
  } = useAuth();

  const [shopName, setShopName] = useState(shop?.name ?? '');
  const [ownerName, setOwnerName] = useState(shop?.ownerName ?? '');
  const [email, setEmail] = useState(shop?.email ?? '');
  const [phone, setPhone] = useState(shop?.phone ?? '');
  const [address, setAddress] = useState(shop?.address ?? '');

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [prefsSuccess, setPrefsSuccess] = useState<string | null>(null);

  const [resetSending, setResetSending] = useState(false);
  const [resetStatus, setResetStatus] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  useEffect(() => {
    if (shop) {
      setShopName(shop.name);
      setOwnerName(shop.ownerName);
      setEmail(shop.email);
      setPhone(shop.phone ?? '');
      setAddress(shop.address ?? '');
    }
  }, [shop]);

  const isOwner = Boolean(
    shop && firebaseUser && (shop.ownerUid === firebaseUser.uid || member?.role === 'owner')
  );

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!shop || savingProfile || !isOwner) return;

    const cleanName = shopName.trim();
    const cleanOwner = ownerName.trim();
    const cleanEmail = email.trim();

    if (!cleanName || !cleanOwner || !cleanEmail) {
      setProfileError(t.auth.requiredField);
      setProfileSuccess(null);
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    setProfileSuccess(null);

    try {
      const updated = await updateShopProfileDoc({
        shopId: shop.id,
        name: cleanName,
        ownerName: cleanOwner,
        email: cleanEmail,
        phone: phone.trim(),
        address: address.trim(),
      });
      setUpdatedShop(updated);
      setProfileSuccess(t.settings.profileSavedSuccess);
    } catch (error) {
      const key = mapFirebaseErrorToKey(error);
      setProfileError(t.auth.errors[key]);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordReset() {
    const targetEmail = userProfile?.email || shop?.email;
    if (!targetEmail || resetSending) return;
    setResetSending(true);
    setResetStatus(null);
    setResetError(null);
    try {
      await requestPasswordReset(targetEmail);
      setResetStatus(t.settings.resetEmailSent);
    } catch (error) {
      const key = mapFirebaseErrorToKey(error);
      setResetError(t.auth.errors[key]);
    } finally {
      setResetSending(false);
    }
  }

  const connectionBadge = (() => {
    switch (connectionState) {
      case 'connected':
        return {
          text: t.status.connected,
          classes: 'bg-[#EAF3E5] text-[#315F43]',
        };
      case 'checking':
        return {
          text: t.status.checking,
          classes: 'bg-[#F7F9F6] text-[#7C8A80]',
        };
      case 'offline':
        return {
          text: t.status.offline,
          classes: 'bg-[#FEE2E2] text-[#B91C1C]',
        };
      case 'unconfigured':
      default:
        return {
          text: t.status.pendingSetup,
          classes: 'bg-[#FEF3C7] text-[#B45309]',
        };
    }
  })();

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#26382D]">
          {t.nav.settings}
        </h1>
        <p className="mt-1 text-sm text-[#7C8A80]">{t.pages.settingsSubtitle}</p>
      </div>

      {/* Editable Shop Profile */}
      <section className="rounded-2xl border border-[#E4ECE5] bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3 pb-4 border-b border-[#E4ECE5]">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF3E5] text-[#315F43]">
            <Store className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-[#26382D]">
              {t.settings.shopProfileTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#7C8A80] mt-0.5">
              {t.settings.shopProfileDesc}
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
          {profileError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3.5 py-3 text-xs sm:text-sm text-[#B91C1C]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{profileError}</span>
            </div>
          )}

          {profileSuccess && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-[#B7D7BD] bg-[#EAF3E5] px-3.5 py-3 text-xs sm:text-sm text-[#315F43]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{profileSuccess}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-shop-name" className="block text-xs font-semibold text-[#26382D] mb-1.5">
                {t.settings.shopNameLabel}
              </label>
              <input
                id="settings-shop-name"
                type="text"
                required
                maxLength={120}
                disabled={!isOwner || savingProfile}
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D] disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="settings-owner-name" className="block text-xs font-semibold text-[#26382D] mb-1.5">
                {t.settings.ownerNameLabel}
              </label>
              <input
                id="settings-owner-name"
                type="text"
                required
                maxLength={100}
                disabled={!isOwner || savingProfile}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D] disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="settings-email" className="block text-xs font-semibold text-[#26382D] mb-1.5">
                {t.settings.emailLabel}
              </label>
              <input
                id="settings-email"
                type="email"
                required
                maxLength={254}
                disabled={!isOwner || savingProfile}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D] disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="settings-phone" className="block text-xs font-semibold text-[#26382D] mb-1.5">
                {t.settings.phoneLabel}
              </label>
              <input
                id="settings-phone"
                type="tel"
                maxLength={20}
                disabled={!isOwner || savingProfile}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D] disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label htmlFor="settings-address" className="block text-xs font-semibold text-[#26382D] mb-1.5">
              {t.settings.addressLabel}
            </label>
            <textarea
              id="settings-address"
              rows={2}
              maxLength={300}
              disabled={!isOwner || savingProfile}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] p-3 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D] disabled:opacity-60"
            />
          </div>

          {isOwner ? (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#315F43] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#274D36] disabled:opacity-60 transition-colors"
              >
                {savingProfile ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>{t.actions.saving}</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" aria-hidden="true" />
                    <span>{t.actions.saveChanges}</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <p className="text-xs text-[#7C8A80]">{t.settings.ownerOnlySettingsHint}</p>
          )}
        </form>
      </section>

      {/* Language Selection (Live & Synced to Firestore) */}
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
            onClick={() => void setLanguageWithSync('en')}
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
            onClick={() => void setLanguageWithSync('kn')}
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

      {/* Real Firebase Connection Status */}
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
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap self-start sm:self-center ${connectionBadge.classes}`}
          >
            {connectionBadge.text}
          </span>
        </div>

        <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
          <div className="flex justify-between gap-4 rounded-xl bg-[#F7F9F6] px-4 py-3">
            <dt className="text-[#7C8A80]">{t.settings.firebaseProjectLabel}</dt>
            <dd className="font-mono-nums font-medium text-[#26382D] truncate">
              {firebaseProjectId || '—'}
            </dd>
          </div>
          <div className="flex justify-between gap-4 rounded-xl bg-[#F7F9F6] px-4 py-3">
            <dt className="text-[#7C8A80]">{t.settings.firebaseConfigSourceLabel}</dt>
            <dd className="font-mono-nums font-medium text-[#26382D]">{firebaseConfigSource}</dd>
          </div>
        </dl>

        {firebaseMissingConfigKeys.length > 0 && (
          <div className="mt-3 text-xs text-[#B45309]">
            {t.settings.missingConfigLabel}: {firebaseMissingConfigKeys.join(' · ')}
          </div>
        )}
      </section>

      {/* Expiry Rules & Inventory Defaults */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
                {shop?.settings.warningPeriodDays ?? DEFAULT_WARNING_DAYS} {t.filters.daysUnit}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#7C8A80]">{t.settings.reminderTimeLabel}</dt>
              <dd className="font-medium text-[#26382D] tabular-nums">
                {shop?.settings.dailyReminderTime ?? '08:00'} AM
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#7C8A80]">{t.settings.timezoneLabel}</dt>
              <dd className="font-mono-nums text-xs font-medium text-[#26382D]">
                {shop?.settings.timezone ?? SHOP_TIMEZONE}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-[#E4ECE5] bg-white p-5">
          <div className="flex items-start gap-3 pb-3 border-b border-[#E4ECE5]">
            <Package className="h-5 w-5 text-[#4C8A5D] mt-0.5 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[#26382D]">
              {t.settings.inventoryPrefsTitle}
            </h2>
          </div>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[#7C8A80]">{t.settings.currencyLabel}</dt>
              <dd className="font-semibold text-[#26382D]">INR (₹)</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#7C8A80]">{t.settings.lowStockThresholdLabel}</dt>
              <dd className="font-semibold text-[#26382D] tabular-nums">
                {shop?.settings.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Notification Preferences */}
      <section className="rounded-2xl border border-[#E4ECE5] bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3 pb-4 border-b border-[#E4ECE5]">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF3E5] text-[#315F43]">
            <Bell className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-[#26382D]">
              {t.settings.notificationPrefsTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#7C8A80] mt-0.5">
              {t.settings.notificationPrefsDesc}
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {prefsError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3.5 py-3 text-xs sm:text-sm text-[#B91C1C]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{prefsError}</span>
            </div>
          )}

          {prefsSuccess && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-[#B7D7BD] bg-[#EAF3E5] px-3.5 py-3 text-xs sm:text-sm text-[#315F43]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{prefsSuccess}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-4 rounded-xl bg-[#F7F9F6] p-4">
            <label htmlFor="pref-in-app-notifications" className="cursor-pointer">
              <p className="text-sm font-semibold text-[#26382D]">{t.settings.enableInAppTitle}</p>
              <p className="text-xs text-[#7C8A80]">{t.settings.enableInAppDesc}</p>
            </label>
            <input
              id="pref-in-app-notifications"
              type="checkbox"
              disabled={!isOwner || savingPrefs}
              checked={shop?.settings.enableInAppNotifications ?? true}
              onChange={async (e) => {
                if (!shop || !isOwner || savingPrefs) return;
                setSavingPrefs(true);
                setPrefsError(null);
                setPrefsSuccess(null);
                try {
                  const updated = await updateShopSettingsDoc(shop.id, {
                    enableInAppNotifications: e.target.checked,
                  });
                  setUpdatedShop(updated);
                  setPrefsSuccess(t.settings.prefsSavedSuccess);
                } catch (err) {
                  const key = mapFirebaseErrorToKey(err);
                  setPrefsError(t.auth.errors[key]);
                } finally {
                  setSavingPrefs(false);
                }
              }}
              className="h-5 w-5 rounded border-[#E4ECE5] text-[#315F43] focus:ring-[#4C8A5D] disabled:opacity-60"
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl bg-[#F7F9F6] p-4">
            <label htmlFor="pref-push-notifications" className="cursor-pointer">
              <p className="text-sm font-semibold text-[#26382D]">{t.settings.enablePushTitle}</p>
              <p className="text-xs text-[#7C8A80]">{t.settings.enablePushDesc}</p>
            </label>
            <input
              id="pref-push-notifications"
              type="checkbox"
              disabled={!isOwner || savingPrefs}
              checked={shop?.settings.enablePushNotifications ?? false}
              onChange={async (e) => {
                if (!shop || !isOwner || savingPrefs) return;
                const checked = e.target.checked;
                setPrefsError(null);
                setPrefsSuccess(null);

                if (checked) {
                  if (typeof window === 'undefined' || !('Notification' in window)) {
                    setPrefsError(t.settings.pushUnsupportedBrowser);
                    return;
                  }
                  try {
                    const perm = await Notification.requestPermission();
                    if (perm !== 'granted') {
                      setPrefsError(t.settings.pushPermissionDenied);
                      return;
                    }
                  } catch {
                    setPrefsError(t.settings.pushUnsupportedBrowser);
                    return;
                  }
                }

                setSavingPrefs(true);
                try {
                  const updated = await updateShopSettingsDoc(shop.id, {
                    enablePushNotifications: checked,
                  });
                  setUpdatedShop(updated);
                  setPrefsSuccess(t.settings.prefsSavedSuccess);
                } catch (err) {
                  const key = mapFirebaseErrorToKey(err);
                  setPrefsError(t.auth.errors[key]);
                } finally {
                  setSavingPrefs(false);
                }
              }}
              className="h-5 w-5 rounded border-[#E4ECE5] text-[#315F43] focus:ring-[#4C8A5D] disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="warning-period-days" className="block text-xs font-semibold text-[#26382D] mb-1.5">
                {t.settings.warningThresholdLabel}
              </label>
              <select
                id="warning-period-days"
                disabled={!isOwner || savingPrefs}
                value={shop?.settings.warningPeriodDays ?? DEFAULT_WARNING_DAYS}
                onChange={async (e) => {
                  if (!shop || !isOwner || savingPrefs) return;
                  const val = Number(e.target.value);
                  setSavingPrefs(true);
                  setPrefsError(null);
                  setPrefsSuccess(null);
                  try {
                    const updated = await updateShopSettingsDoc(shop.id, {
                      warningPeriodDays: val,
                    });
                    setUpdatedShop(updated);
                    setPrefsSuccess(t.settings.prefsSavedSuccess);
                  } catch (err) {
                    const key = mapFirebaseErrorToKey(err);
                    setPrefsError(t.auth.errors[key]);
                  } finally {
                    setSavingPrefs(false);
                  }
                }}
                className="h-10 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D] disabled:opacity-60"
              >
                <option value={1}>
                  {t.settings.warningDayOptionSingular.replace('{days}', '1')}
                </option>
                <option value={3}>
                  {t.settings.warningDayOptionPlural.replace('{days}', '3')}
                </option>
                <option value={5}>
                  {t.settings.warningDayOptionRecommended.replace('{days}', '5')}
                </option>
                <option value={7}>
                  {t.settings.warningDayOptionPlural.replace('{days}', '7')}
                </option>
                <option value={14}>
                  {t.settings.warningDayOptionPlural.replace('{days}', '14')}
                </option>
                <option value={30}>
                  {t.settings.warningDayOptionPlural.replace('{days}', '30')}
                </option>
              </select>
            </div>
          </div>

          {!isOwner && (
            <p className="text-xs text-[#7C8A80]">{t.settings.ownerOnlySettingsHint}</p>
          )}
        </div>
      </section>

      {/* Account & Security */}
      <section className="rounded-2xl border border-[#E4ECE5] bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3 pb-4 border-b border-[#E4ECE5]">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF3E5] text-[#315F43]">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-[#26382D]">
              {t.settings.accountTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#7C8A80] mt-0.5">
              {t.settings.accountDesc}
            </p>
          </div>
        </div>

        {resetStatus && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl border border-[#B7D7BD] bg-[#EAF3E5] px-3.5 py-2.5 text-xs sm:text-sm text-[#315F43]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{resetStatus}</span>
          </div>
        )}
        {resetError && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3.5 py-2.5 text-xs sm:text-sm text-[#B91C1C]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{resetError}</span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={resetSending || !userProfile?.email}
            onClick={() => void handlePasswordReset()}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E4ECE5] bg-white px-4 text-xs sm:text-sm font-semibold text-[#26382D] hover:bg-[#F7F9F6] disabled:opacity-60 transition-colors"
          >
            {resetSending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{t.actions.sendResetEmail}</span>
          </button>

          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2]/50 px-4 text-xs sm:text-sm font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{t.actions.logout}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
