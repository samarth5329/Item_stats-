import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error);
    return {
      hasError: true,
      message: raw,
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let isKannada = false;
      try {
        isKannada =
          typeof window !== 'undefined' &&
          window.localStorage.getItem('foodwise_language') === 'kn';
      } catch {
        isKannada = false;
      }

      return (
        <div className="min-h-screen bg-[#F7F9F6] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#E4ECE5] bg-white p-6 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#FEE2E2] text-[#B91C1C]">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="font-display text-lg font-bold text-[#26382D]">
              {isKannada ? 'ಏನೋ ತಪ್ಪಾಗಿದೆ' : 'Something went wrong'}
            </h1>
            <p className="mt-2 text-sm text-[#7C8A80]">
              {isKannada
                ? 'ಈ ಪುಟವನ್ನು ಲೋಡ್ ಮಾಡುವಾಗ ಅನಿರೀಕ್ಷಿತ ದೋಷ ಕಂಡುಬಂದಿದೆ. ದಯವಿಟ್ಟು ಪುಟವನ್ನು ಮರುಲೋಡ್ ಮಾಡಿ.'
                : 'We ran into an unexpected problem loading this view. Please reload the page to try again.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#315F43] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#274D36] transition-colors"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{isKannada ? 'ಪುಟ ಮರುಲೋಡ್ ಮಾಡಿ' : 'Reload Page'}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
