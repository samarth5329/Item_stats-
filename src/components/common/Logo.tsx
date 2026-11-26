import { Leaf } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';

interface LogoProps {
  compact?: boolean;
}

export function Logo({ compact = false }: LogoProps) {
  const { t } = useTranslation();

  return (
    <div className="flex items-center gap-3 select-none">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4C8A5D] text-white shadow-sm">
        <Leaf className="h-5 w-5" aria-hidden="true" />
      </div>
      {!compact && (
        <div className="min-w-0">
          <div className="font-display text-lg font-bold tracking-tight text-white leading-tight whitespace-nowrap">
            {t.app.name}
          </div>
          <div className="text-[11px] font-medium text-white/75 leading-tight whitespace-nowrap truncate">
            {t.app.tagline}
          </div>
        </div>
      )}
    </div>
  );
}
