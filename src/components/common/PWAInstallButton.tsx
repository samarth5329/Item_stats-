import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Download, Share2, X } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function PWAInstallButton() {
  const { language } = useTranslation();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(() => Capacitor.isNativePlatform());
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      setIsInstalled(true);
      return;
    }

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
  };

  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop install button
  if (deferredPrompt) {
    return (
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#C9DBC9] bg-[#EAF3E5] px-3.5 text-xs sm:text-sm font-semibold text-[#315F43] hover:bg-[#DCEBD4] transition-colors whitespace-nowrap shrink-0 shadow-sm"
        title={language === 'kn' ? 'ಆಪ್ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ' : 'Install App'}
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">
          {language === 'kn' ? 'ಆಪ್ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ' : 'Install App'}
        </span>
      </button>
    );
  }

  // iOS Safari instruction button
  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E4ECE5] bg-white px-3 text-xs sm:text-sm font-semibold text-[#26382D] hover:bg-[#F7F9F6] transition-colors whitespace-nowrap shrink-0 shadow-sm"
        >
          <Share2 className="h-4 w-4 text-[#4C8A5D] shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">
            {language === 'kn' ? 'iOS ನಲ್ಲಿ ಸ್ಥಾಪಿಸಿ' : 'Install App'}
          </span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#26382D]/50 p-4 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#26382D]">
                  {language === 'kn' ? 'ಹೋಮ್ ಸ್ಕ್ರೀನ್‌ಗೆ ಸೇರಿಸಿ' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg p-1.5 text-[#7C8A80] hover:bg-[#F7F9F6]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <ol className="list-decimal list-inside space-y-2 text-xs sm:text-sm text-[#54675A] leading-relaxed">
                <li>
                  Tap the <strong className="text-[#26382D]">Share</strong> button{' '}
                  <Share2 className="inline h-3.5 w-3.5 text-[#4C8A5D]" /> in your Safari browser toolbar.
                </li>
                <li>
                  Scroll down and tap <strong className="text-[#26382D]">Add to Home Screen</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-10 rounded-xl bg-[#315F43] text-sm font-semibold text-white hover:bg-[#274D36] transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
