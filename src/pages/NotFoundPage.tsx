import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';

export function NotFoundPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E4ECE5] bg-white py-16 px-6 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF3E5] text-[#315F43]">
        <Compass className="h-7 w-7" aria-hidden="true" />
      </div>
      <h1 className="font-display text-xl font-bold text-[#26382D]">
        {t.pages.notFoundTitle}
      </h1>
      <p className="mt-1.5 text-sm text-[#7C8A80] max-w-md">{t.pages.notFoundBody}</p>
      <button
        type="button"
        onClick={() => navigate('/')}
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#315F43] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#274D36] transition-colors"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{t.actions.goToDashboard}</span>
      </button>
    </div>
  );
}
