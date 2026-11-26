import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Loader2, LogIn } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { AuthShell } from '@/src/components/auth/AuthShell';
import { loginUserWithEmail, loginUserWithGoogle } from '@/src/services/authAndShopService';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';

export function LoginPage() {
  const { t, language } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || googleLoading) return;

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMessage(t.auth.requiredField);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      await loginUserWithEmail(cleanEmail, password);
    } catch (error) {
      const key = mapFirebaseErrorToKey(error);
      setErrorMessage(t.auth.errors[key]);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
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
    <AuthShell title={t.auth.loginTitle} subtitle={t.auth.loginSubtitle}>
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
          <label htmlFor="login-email" className="block text-xs font-semibold text-[#26382D] mb-1.5">
            {t.auth.emailLabel}
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="login-password" className="block text-xs font-semibold text-[#26382D]">
              {t.auth.passwordLabel}
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-[#315F43] hover:text-[#4C8A5D]"
            >
              {t.auth.forgotPasswordLink}
            </Link>
          </div>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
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
              <span>{t.auth.signingIn}</span>
            </>
          ) : (
            <>
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>{t.auth.signInButton}</span>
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
        onClick={handleGoogleLogin}
        disabled={submitting || googleLoading}
        className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[#E4ECE5] bg-white px-4 text-sm font-semibold text-[#26382D] hover:bg-[#F7F9F6] disabled:opacity-60 transition-colors"
      >
        {googleLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-[#315F43]" aria-hidden="true" />
        ) : (
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
        )}
        <span>{t.auth.continueWithGoogle}</span>
      </button>

      <p className="mt-6 text-center text-xs sm:text-sm text-[#7C8A80]">
        {t.auth.noAccountPrompt}{' '}
        <Link to="/register" className="font-semibold text-[#315F43] hover:text-[#4C8A5D]">
          {t.auth.registerLink}
        </Link>
      </p>
    </AuthShell>
  );
}
