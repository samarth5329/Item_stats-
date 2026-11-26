import { useState } from 'react';
import { Bell } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';
import { EmptyState } from '@/src/components/common/EmptyState';

type NotificationFilter = 'all' | 'unread' | 'read';

export function NotificationsPage() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<NotificationFilter>('all');

  const tabs: Array<{ id: NotificationFilter; label: string }> = [
    { id: 'all', label: t.filters.all },
    { id: 'unread', label: t.filters.unread },
    { id: 'read', label: t.filters.read },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#26382D]">
          {t.nav.notifications}
        </h1>
        <p className="mt-1 text-sm text-[#7C8A80]">{t.pages.notificationsSubtitle}</p>
      </div>

      <div className="flex items-center gap-2 rounded-2xl border border-[#E4ECE5] bg-white p-3.5">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-medium transition-colors min-h-[40px] ${
              filter === tab.id
                ? 'bg-[#315F43] text-white'
                : 'bg-[#F7F9F6] text-[#26382D] hover:bg-[#EAF3E5]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-[#E4ECE5] bg-white">
        <EmptyState
          icon={Bell}
          title={t.pages.notificationsEmpty}
          description={t.pages.notificationsEmptySub}
        />
      </div>
    </div>
  );
}
