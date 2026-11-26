import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useTranslation } from '@/src/i18n/LanguageContext';

function FullScreenLoading() {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-[#F7F9F6] flex flex-col items-center justify-center p-6 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-[#315F43]" aria-hidden="true" />
      <p className="mt-3 text-sm font-medium text-[#7C8A80]">{t.auth.loadingSession}</p>
    </div>
  );
}

export function ProtectedRoute() {
  const { firebaseUser, shop, authLoading, shopLoading } = useAuth();
  const location = useLocation();

  if (authLoading || (firebaseUser && shopLoading)) {
    return <FullScreenLoading />;
  }

  if (!firebaseUser) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (!shop) {
    return <Navigate to="/onboarding" replace />;
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { firebaseUser, shop, authLoading, shopLoading } = useAuth();

  if (authLoading || (firebaseUser && shopLoading)) {
    return <FullScreenLoading />;
  }

  if (firebaseUser) {
    return <Navigate to={shop ? '/' : '/onboarding'} replace />;
  }

  return <Outlet />;
}

export function OnboardingRoute() {
  const { firebaseUser, shop, authLoading, shopLoading } = useAuth();

  if (authLoading || (firebaseUser && shopLoading)) {
    return <FullScreenLoading />;
  }

  if (!firebaseUser) {
    return <Navigate to="/login" replace />;
  }

  if (shop) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
