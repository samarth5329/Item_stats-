import React, { useState } from 'react';
import { AlertCircle, Loader2, LogOut, Store } from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { AuthShell } from '@/src/components/auth/AuthShell';
import { createShopAndOwnerMembership } from '@/src/services/authAndShopService';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';

export function OnboardingPage() {
  const { t } = useTranslation();
  const { firebaseUser, userProfile, setOnboardedShop, logout } = useAuth();

  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState(
    userProfile?.displayName || firebaseUser?.displayName || ''
  );
  const [email, setEmail] = useState(userProfile?.email || firebaseUser?.email || '');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || !firebaseUser) return;

    const cleanShopName = shopName.trim();
    const cleanOwnerName = ownerName.trim();
    const cleanEmail = email.trim();

    if (!cleanShopName || !cleanOwnerName || !cleanEmail) {
      setErrorMessage(t.auth.requiredField);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const { shop, member } = await createShopAndOwnerMembership({
        uid: firebaseUser.uid,
        shopName: cleanShopName,
        ownerName: cleanOwnerName,
        email: cleanEmail,
        phone: phone.trim(),
        address: address.trim(),
      });
      setOnboardedShop(shop, member);
    } catch (error) {
      const key = mapFirebaseErrorToKey(error);
      setErrorMessage(t.auth.errors[key]);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell title={t.auth.onboardingTitle} subtitle={t.auth.onboardingSubtitle}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3.5 py-3 text-xs sm:text-sm text-[#B91C1C]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div>
          <label htmlFor="onb-shop-name" className="block text-xs font-semibold text-[#26382D] mb-1.5">
            {t.auth.shopNameLabel}
          </label>
          <input
            id="onb-shop-name"
            type="text"
            required
            maxLength={120}
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
          />
        </div>

        <div>
          <label htmlFor="onb-owner-name" className="block text-xs font-semibold text-[#26382D] mb-1.5">
            {t.auth.fullNameLabel}
          </label>
          <input
            id="onb-owner-name"
            type="text"
            required
            maxLength={100}
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
          />
        </div>

        <div>
          <label htmlFor="onb-email" className="block text-xs font-semibold text-[#26382D] mb-1.5">
            {t.auth.emailLabel}
          </label>
          <input
            id="onb-email"
            type="email"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
          />
        </div>

        <div>
          <label htmlFor="onb-phone" className="block text-xs font-semibold text-[#26382D] mb-1.5">
            {t.auth.phoneOptionalLabel}
          </label>
          <input
            id="onb-phone"
            type="tel"
            maxLength={20}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
          />
        </div>

        <div>
          <label htmlFor="onb-address" className="block text-xs font-semibold text-[#26382D] mb-1.5">
            {t.auth.addressOptionalLabel}
          </label>
          <textarea
            id="onb-address"
            rows={2}
            maxLength={300}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] p-3 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#315F43] px-4 text-sm font-semibold text-white hover:bg-[#274D36] disabled:opacity-60 transition-colors"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>{t.auth.creatingShop}</span>
            </>
          ) : (
            <>
              <Store className="h-4 w-4" aria-hidden="true" />
              <span>{t.auth.createShopButton}</span>
            </>
          )}
        </button>
      </form>

      <div className="mt-5 pt-4 border-t border-[#E4ECE5] flex justify-center">
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C8A80] hover:text-[#26382D]"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.actions.logout}</span>
        </button>
      </div>
    </AuthShell>
  );
}
