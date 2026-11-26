import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, Keyboard, Loader2, ScanBarcode, X } from 'lucide-react';
import { useTranslation } from '@/src/i18n/LanguageContext';

interface BarcodeDetectionResult {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect: (source: ImageBitmapSource) => Promise<BarcodeDetectionResult[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
}

interface BarcodeScannerModalProps {
  open: boolean;
  initialBarcode?: string;
  onDetected: (barcode: string) => void;
  onClose: () => void;
}

type ScannerState =
  | 'starting'
  | 'scanning'
  | 'permission_denied'
  | 'no_camera'
  | 'unsupported';

export function BarcodeScannerModal({
  open,
  initialBarcode = '',
  onDetected,
  onClose,
}: BarcodeScannerModalProps) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [scannerState, setScannerState] = useState<ScannerState>('starting');
  const [manualBarcode, setManualBarcode] = useState(initialBarcode);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    setManualBarcode(initialBarcode);

    let active = true;

    async function startScanner() {
      setScannerState('starting');

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (active) setScannerState('unsupported');
        return;
      }

      const globalWin = window as unknown as {
        BarcodeDetector?: BarcodeDetectorConstructor;
      };

      if (!globalWin.BarcodeDetector) {
        if (active) setScannerState('unsupported');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const detector = new globalWin.BarcodeDetector({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
        });

        if (active) setScannerState('scanning');

        let lastScanTime = 0;
        const tick = async (timestamp: number) => {
          if (!active) return;

          if (
            timestamp - lastScanTime >= 220 &&
            videoRef.current &&
            videoRef.current.readyState >= 2
          ) {
            lastScanTime = timestamp;
            try {
              const results = await detector.detect(videoRef.current);
              const detectedCode = results.find((r) => r.rawValue && r.rawValue.trim().length > 0)
                ?.rawValue?.trim();
              if (detectedCode) {
                stopCamera();
                onDetected(detectedCode);
                return;
              }
            } catch {
              // Continue scanning frames cleanly
            }
          }

          if (active) {
            rafRef.current = requestAnimationFrame((ts) => {
              void tick(ts);
            });
          }
        };

        rafRef.current = requestAnimationFrame((ts) => {
          void tick(ts);
        });
      } catch (err) {
        if (!active) return;
        const name =
          typeof err === 'object' && err !== null && 'name' in err
            ? String((err as { name?: unknown }).name)
            : '';

        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setScannerState('permission_denied');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setScannerState('no_camera');
        } else {
          setScannerState('unsupported');
        }
      }
    }

    void startScanner();

    return () => {
      active = false;
      stopCamera();
    };
  }, [open, initialBarcode, onDetected, stopCamera]);

  useEffect(() => {
    if (!open) return;
    function handleEscape(ev: KeyboardEvent) {
      if (ev.key === 'Escape') {
        stopCamera();
        onClose();
      }
    }
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [open, onClose, stopCamera]);

  if (!open) return null;

  function handleManualApply(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = manualBarcode.trim().slice(0, 64);
    if (!cleaned) return;
    stopCamera();
    onDetected(cleaned);
  }

  const fallbackMessage =
    scannerState === 'permission_denied'
      ? t.inventory.scannerPermissionDenied
      : scannerState === 'no_camera'
        ? t.inventory.scannerNoCamera
        : scannerState === 'unsupported'
          ? t.inventory.scannerUnsupported
          : null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#26382D]/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-scanner-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E4ECE5] bg-white p-5 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#E4ECE5]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF3E5] text-[#315F43]">
              <ScanBarcode className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2
              id="barcode-scanner-title"
              className="font-display text-base sm:text-lg font-bold text-[#26382D]"
            >
              {t.inventory.scannerTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label={t.actions.close}
            className="rounded-lg p-1.5 text-[#7C8A80] hover:bg-[#F7F9F6] hover:text-[#26382D]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {fallbackMessage ? (
            <div className="flex items-start gap-3 rounded-xl border border-[#FCD34D] bg-[#FEF3C7]/70 px-4 py-3 text-xs sm:text-sm text-[#26382D]">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" aria-hidden="true" />
              <p className="leading-relaxed">{fallbackMessage}</p>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-xl border border-[#E4ECE5] bg-[#16211A] aspect-[4/3]">
              <video
                ref={videoRef}
                playsInline
                muted
                className="h-full w-full object-cover"
              />
              {scannerState === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#16211A]/85 text-white">
                  <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                  <span className="text-xs font-medium">{t.inventory.scannerStarting}</span>
                </div>
              )}
              {scannerState === 'scanning' && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
                  <div className="h-32 w-full max-w-[260px] rounded-xl border-2 border-[#7ED094] shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                  <span className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-black/65 px-3 py-1 text-xs font-medium text-white">
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.inventory.scannerInstruction}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Always provide manual entry fallback inside scanner modal */}
          <form onSubmit={handleManualApply} className="rounded-xl border border-[#E4ECE5] bg-[#F7F9F6] p-4 space-y-3">
            <label
              htmlFor="manual-scanner-barcode"
              className="flex items-center gap-2 text-xs font-semibold text-[#26382D]"
            >
              <Keyboard className="h-4 w-4 text-[#4C8A5D]" aria-hidden="true" />
              <span>{t.inventory.scannerManualFallbackTitle}</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="manual-scanner-barcode"
                type="text"
                maxLength={64}
                value={manualBarcode}
                onChange={(e) => setManualBarcode(e.target.value)}
                placeholder={t.inventory.barcodePlaceholder}
                className="h-10 flex-1 rounded-xl border border-[#E4ECE5] bg-white px-3.5 text-sm font-mono-nums text-[#26382D] placeholder:text-[#7C8A80] focus:border-[#4C8A5D]"
              />
              <button
                type="submit"
                disabled={!manualBarcode.trim()}
                className="inline-flex h-10 items-center justify-center rounded-xl bg-[#315F43] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#274D36] disabled:opacity-50 whitespace-nowrap"
              >
                {t.inventory.applyBarcodeButton}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
