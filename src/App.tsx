/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { CapacitorAndroidBridge } from '@/src/components/common/CapacitorAndroidBridge';
import { ErrorBoundary } from '@/src/components/common/ErrorBoundary';
import { LanguageProvider } from '@/src/i18n/LanguageContext';
import { AuthProvider } from '@/src/context/AuthContext';
import {
  OnboardingRoute,
  ProtectedRoute,
  PublicOnlyRoute,
} from '@/src/components/auth/RouteGuards';
import { AppShell } from '@/src/components/layout/AppShell';
import { DashboardPage } from '@/src/pages/DashboardPage';
import { InventoryPage } from '@/src/pages/InventoryPage';
import { ProductDetailsPage } from '@/src/pages/ProductDetailsPage';
import { ExpiryMonitorPage } from '@/src/pages/ExpiryMonitorPage';
import { StockHistoryPage } from '@/src/pages/StockHistoryPage';
import { NotificationsPage } from '@/src/pages/NotificationsPage';
import { InsightsPage } from '@/src/pages/InsightsPage';
import { SettingsPage } from '@/src/pages/SettingsPage';
import { LoginPage } from '@/src/pages/LoginPage';
import { RegisterPage } from '@/src/pages/RegisterPage';
import { ForgotPasswordPage } from '@/src/pages/ForgotPasswordPage';
import { OnboardingPage } from '@/src/pages/OnboardingPage';
import { NotFoundPage } from '@/src/pages/NotFoundPage';

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <BrowserRouter>
            <CapacitorAndroidBridge />
            <Routes>
              {/* Public Authentication Routes */}
              <Route element={<PublicOnlyRoute />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              </Route>

              {/* Shop Setup Onboarding Route */}
              <Route element={<OnboardingRoute />}>
                <Route path="/onboarding" element={<OnboardingPage />} />
              </Route>

              {/* Protected Shop Application Routes */}
              <Route element={<ProtectedRoute />}>
                <Route element={<AppShell />}>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/inventory" element={<InventoryPage />} />
                  <Route path="/inventory/:productId" element={<ProductDetailsPage />} />
                  <Route path="/expiry-monitor" element={<ExpiryMonitorPage />} />
                  <Route path="/stock-history" element={<StockHistoryPage />} />
                  <Route path="/notifications" element={<NotificationsPage />} />
                  <Route path="/insights" element={<InsightsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Route>
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
