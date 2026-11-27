import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useTranslation } from '@/src/i18n/LanguageContext';

const EXIT_TOAST_WINDOW_MS = 2000;

export function CapacitorAndroidBridge() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [showExitHint, setShowExitHint] = useState(false);

  const lastBackPressRef = useRef<number>(0);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const locationPathRef = useRef(location.pathname);
  locationPathRef.current = location.pathname;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    // Configure native status bar and dismiss splash screen cleanly
    void (async () => {
      try {
        await StatusBar.setOverlaysWebView({ overlay: false });
        await StatusBar.setBackgroundColor({ color: '#315F43' });
        await StatusBar.setStyle({ style: Style.Dark });
      } catch {
        // Ignore on unsupported devices
      }
      try {
        await SplashScreen.hide();
      } catch {
        // Ignore if already hidden
      }
    })();

    const listenerPromise = CapApp.addListener('backButton', ({ canGoBack }) => {
      // 1. Close any open modal or drawer first
      const openDialog = document.querySelector('[role="dialog"]');
      if (openDialog) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return;
      }

      const currentPath = locationPathRef.current;
      const historyIdx =
        typeof window.history.state?.idx === 'number' ? window.history.state.idx : 0;

      // 2. Navigate back inside FoodWise router history when possible
      if (historyIdx > 0 || canGoBack) {
        navigate(-1);
        return;
      }

      // 3. Return to Dashboard if stranded on a sub-route without history
      const exitRootPaths = new Set(['/', '/login', '/register', '/onboarding']);
      if (!exitRootPaths.has(currentPath)) {
        navigate('/', { replace: true });
        return;
      }

      // 4. Double-press back on root screen to prevent accidental exits
      const now = Date.now();
      if (now - lastBackPressRef.current <= EXIT_TOAST_WINDOW_MS) {
        if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
        setShowExitHint(false);
        void CapApp.exitApp();
      } else {
        lastBackPressRef.current = now;
        setShowExitHint(true);
        if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
        exitTimerRef.current = setTimeout(() => {
          setShowExitHint(false);
        }, EXIT_TOAST_WINDOW_MS);
      }
    });

    return () => {
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [navigate]);

  if (!showExitHint) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#26382D] px-4 py-2 text-xs font-medium text-white shadow-lg whitespace-nowrap"
    >
      {t.app.pressBackAgainToExit}
    </div>
  );
}
