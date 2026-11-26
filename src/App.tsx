/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { LanguageProvider } from '@/src/i18n/LanguageContext';
import { AppShell } from '@/src/components/layout/AppShell';
import { DashboardPage } from '@/src/pages/DashboardPage';
import { InventoryPage } from '@/src/pages/InventoryPage';
import { ExpiryMonitorPage } from '@/src/pages/ExpiryMonitorPage';
import { NotificationsPage } from '@/src/pages/NotificationsPage';
import { InsightsPage } from '@/src/pages/InsightsPage';
import { SettingsPage } from '@/src/pages/SettingsPage';
import { NotFoundPage } from '@/src/pages/NotFoundPage';

export default function App() {
  return (
    <LanguageProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/expiry-monitor" element={<ExpiryMonitorPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/insights" element={<InsightsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </LanguageProvider>
  );
}
