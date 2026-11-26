import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { ExpiryStatus, StockStatus } from '@/src/types';
import { useTranslation } from '@/src/i18n/LanguageContext';

interface ExpiryStatusLabelProps {
  status: ExpiryStatus;
}

export function ExpiryStatusLabel({ status }: ExpiryStatusLabelProps) {
  const { t } = useTranslation();

  switch (status) {
    case 'fresh':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#EAF3E5] px-2.5 py-1 text-xs font-medium text-[#315F43] whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t.status.fresh}</span>
        </span>
      );
    case 'expiring_soon':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-xs font-medium text-[#B45309] whitespace-nowrap">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t.status.expiringSoon}</span>
        </span>
      );
    case 'expiring_today':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FEE2E2] px-2.5 py-1 text-xs font-medium text-[#B91C1C] whitespace-nowrap">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t.status.expiringToday}</span>
        </span>
      );
    case 'expired':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FEE2E2] px-2.5 py-1 text-xs font-medium text-[#B91C1C] whitespace-nowrap">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t.status.expired}</span>
        </span>
      );
  }
}

interface StockStatusLabelProps {
  status: StockStatus;
}

export function StockStatusLabel({ status }: StockStatusLabelProps) {
  const { t } = useTranslation();

  switch (status) {
    case 'in_stock':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#315F43] whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t.status.inStock}</span>
        </span>
      );
    case 'low_stock':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309] whitespace-nowrap">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t.status.lowStock}</span>
        </span>
      );
    case 'out_of_stock':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B91C1C] whitespace-nowrap">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t.status.outOfStock}</span>
        </span>
      );
  }
}
