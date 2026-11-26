import React from 'react';
import { Globe, Leaf } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  const { language, setLanguage, t } = useTranslation();

  return (
    <div className="min-h-screen bg-[#F7F9F6] text-[#26382D] flex flex-col justify-between p-4 sm:p-6 lg:p-8">
      {/* Top Bar: Brand + Language Toggle */}
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#315F43] text-white">
            <Leaf className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="font-display text-base font-bold text-[#26382D] leading-tight">
              {t.app.name}
            </div>
            <div className="text-[11px] font-medium text-[#7C8A80] leading-tight">
              {t.app.tagline}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setLanguage(language === 'en' ? 'kn' : 'en')}
          aria-label={t.app.languageLabel}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs font-semibold text-[#26382D] hover:bg-[#EAF3E5] transition-colors"
        >
          <Globe className="h-3.5 w-3.5 text-[#4C8A5D]" aria-hidden="true" />
          <span>{language === 'en' ? t.app.kannada : t.app.english}</span>
        </button>
      </div>

      {/* Main Centered Card */}
      <main className="mx-auto my-8 w-full max-w-md rounded-2xl border border-[#E4ECE5] bg-white p-6 sm:p-8 shadow-sm">
        <div className="mb-6">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#26382D] text-balance">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-[#7C8A80] leading-relaxed">{subtitle}</p>
        </div>
        {children}
      </main>

      {/* Quiet Footer */}
      <footer className="mx-auto w-full max-w-md text-center text-xs text-[#7C8A80]">
        {t.app.reduceWasteTitle}
      </footer>
    </div>
  );
}
