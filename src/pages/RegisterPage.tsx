import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Loader2, UserPlus } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { AuthShell } from '@/src/components/auth/AuthShell';
import { loginUserWithGoogle, registerUserWithEmail } from '@/src/services/authAndShopService';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';

export function RegisterPage() {
  const { t, language } = useTranslation();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || googleLoading) return;

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();

    if (!cleanName || !cleanEmail || !password || !confirmPassword) {
      setErrorMessage(t.auth.requiredField);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage(t.auth.invalidEmailFormat);
      return;
    }
    if (password.length < 6) {
      setErrorMessage(t.auth.passwordTooShort);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage(t.auth.passwordsMismatch);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      await registerUserWithEmail({
        email: cleanEmail,
        password,
        displayName: cleanName,
        preferredLanguage: language,
      });
    } catch (error) {
      const key = mapFirebaseErrorToKey(error);
      setErrorMessage(t.auth.errors[key]);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleRegister() {
    if (submitting || googleLoading) return;
    setGoogleLoading(true);
    setErrorMessage(null);
    try {
      await loginUserWithGoogle(language);
    } catch (error) {
      const key = mapFirebaseErrorToKey(error);
      setErrorMessage(t.auth.errors[key]);
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <AuthShell title={t.auth.registerTitle} subtitle={t.auth.registerSubtitle}>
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
          <label htmlFor="reg-name" className="block text-xs font-semibold text-[#26382D] mb-1.5">
            {t.auth.fullNameLabel}
          </label>
          <input
            id="reg-name"
            type="text"
            autoComplete="name"
            required
            maxLength={100}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
          />
        </div>

        <div>
          <label htmlFor="reg-email" className="block text-xs font-semibold text-[#26382D] mb-1.5">
            {t.auth.emailLabel}
          </label>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
          />
        </div>

        <div>
          <label htmlFor="reg-password" className="block text-xs font-semibold text-[#26382D] mb-1.5">
            {t.auth.passwordLabel}
          </label>
          <input
            id="reg-password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
          />
        </div>

        <div>
          <label
            htmlFor="reg-confirm-password"
            className="block text-xs font-semibold text-[#26382D] mb-1.5"
          >
            {t.auth.confirmPasswordLabel}
          </label>
          <input
            id="reg-confirm-password"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || googleLoading}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#315F43] px-4 text-sm font-semibold text-white hover:bg-[#274D36] disabled:opacity-60 transition-colors"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>{t.auth.creatingAccount}</span>
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{t.auth.createAccountButton}</span>
            </>
          )}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-[#E4ECE5]" />
        <span className="text-xs font-medium text-[#7C8A80]">{t.auth.orDivider}</span>
        <div className="h-px flex-1 bg-[#E4ECE5]" />
      </div>

      <button
        type="button"
        onClick={handleGoogleRegister}
        disabled={submitting || googleLoading}
        className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[#E4ECE5] bg-white px-4 text-sm font-semibold text-[#26382D] hover:bg-[#F7F9F6] disabled:opacity-60 transition-colors"
      >
        {googleLoading && <Loader2 className="h-4 w-4 animate-spin text-[#315F43]" aria-hidden="true" />}
        <span>{t.auth.continueWithGoogle}</span>
      </button>

      <p className="mt-6 text-center text-xs sm:text-sm text-[#7C8A80]">
        {t.auth.hasAccountPrompt}{' '}
        <Link to="/login" className="font-semibold text-[#315F43] hover:text-[#4C8A5D]">
          {t.auth.loginLink}
        </Link>
      </p>
    </AuthShell>
  );
}
