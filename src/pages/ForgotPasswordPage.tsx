import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Mail } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { AuthShell } from '@/src/components/auth/AuthShell';
import { requestPasswordReset } from '@/src/services/authAndShopService';
import { mapFirebaseErrorToKey } from '@/src/services/firestoreErrors';

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMessage(t.auth.requiredField);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setSent(false);
    try {
      await requestPasswordReset(cleanEmail);
      setSent(true);
    } catch (error) {
      const key = mapFirebaseErrorToKey(error);
      setErrorMessage(t.auth.errors[key]);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell title={t.auth.forgotTitle} subtitle={t.auth.forgotSubtitle}>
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

        {sent && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-[#B7D7BD] bg-[#EAF3E5] px-3.5 py-3 text-xs sm:text-sm text-[#315F43]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.auth.resetSuccessMessage}</span>
          </div>
        )}

        <div>
          <label htmlFor="reset-email" className="block text-xs font-semibold text-[#26382D] mb-1.5">
            {t.auth.emailLabel}
          </label>
          <input
            id="reset-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 w-full rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] px-3.5 text-sm text-[#26382D] focus:bg-white focus:border-[#4C8A5D]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#315F43] px-4 text-sm font-semibold text-white hover:bg-[#274D36] disabled:opacity-60 transition-colors"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Mail className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{t.actions.sendResetEmail}</span>
        </button>
      </form>

      <div className="mt-6 text-center">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#315F43] hover:text-[#4C8A5D]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t.auth.backToLogin}</span>
        </Link>
      </div>
    </AuthShell>
  );
}
