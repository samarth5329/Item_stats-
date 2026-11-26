import { ExpiryStatus, StockStatus } from '@/src/types';
import { useTranslation } from '@/src/i18n/LanguageContext';

export function ExpiryStatusBadge({ status }: { status: ExpiryStatus }) {
  const { t } = useTranslation();

  switch (status) {
    case 'expired':
      return (
        <span className="inline-flex items-center rounded-lg bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] whitespace-nowrap">
          {t.status.expired}
        </span>
      );
    case 'expiring_today':
      return (
        <span className="inline-flex items-center rounded-lg bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] whitespace-nowrap">
          {t.status.expiringToday}
        </span>
      );
    case 'expiring_soon':
      return (
        <span className="inline-flex items-center rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#B45309] whitespace-nowrap">
          {t.status.expiringSoon}
        </span>
      );
    case 'fresh':
    default:
      return (
        <span className="inline-flex items-center rounded-lg bg-[#EAF3E5] px-2.5 py-1 text-[11px] font-semibold text-[#315F43] whitespace-nowrap">
          {t.status.fresh}
        </span>
      );
  }
}

export function StockStatusBadge({
  status,
  archived = false,
}: {
  status: StockStatus;
  archived?: boolean;
}) {
  const { t } = useTranslation();

  if (archived) {
    return (
      <span className="inline-flex items-center rounded-lg bg-[#F3F4F6] px-2.5 py-1 text-[11px] font-semibold text-[#4B5563] whitespace-nowrap">
        {t.status.archived}
      </span>
    );
  }

  switch (status) {
    case 'out_of_stock':
      return (
        <span className="inline-flex items-center rounded-lg bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] whitespace-nowrap">
          {t.status.outOfStock}
        </span>
      );
    case 'low_stock':
      return (
        <span className="inline-flex items-center rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#B45309] whitespace-nowrap">
          {t.status.lowStock}
        </span>
      );
    case 'in_stock':
    default:
      return (
        <span className="inline-flex items-center rounded-lg bg-[#EAF3E5] px-2.5 py-1 text-[11px] font-semibold text-[#315F43] whitespace-nowrap">
          {t.status.inStock}
        </span>
      );
  }
}
