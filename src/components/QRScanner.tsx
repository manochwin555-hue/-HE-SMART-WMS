import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { AlertTriangle, Camera, Flashlight, RefreshCw, Smartphone, SwitchCamera } from 'lucide-react';
import { useTranslation } from '../i18n/i18nContext';

interface QRScannerProps {
  onScan: (decodedText: string) => void;
  onClose: () => void;
}

type CameraFacing = 'environment' | 'user';

// Exclude multi-lens, ultra-wide, telephoto, macro, and depth lenses on phones & iPads
const EXCLUDED_LENS_PATTERN =
  /ultra[\s-]?wide|ultrawide|telephoto|dual|triple|macro|depth|lidar|infrared|virtual|0\.5x|2x|3x|5x|อัลตร้าไวด์|ระยะไกล|กล้องคู่|สามกล้อง/i;
const REAR_LENS_PATTERN = /back|rear|environment|หลัง/i;
const FRONT_LENS_PATTERN = /front|user|facetime|webcam|หน้า/i;

function pickStandardCameraId(
  devices: Array<{ id: string; label: string }>,
  facing: CameraFacing
): string | null {
  if (!devices.length) return null;

  const standardDevices = devices.filter((d) => !EXCLUDED_LENS_PATTERN.test(d.label || ''));
  const pool = standardDevices.length > 0 ? standardDevices : devices;

  if (facing === 'environment') {
    const exactRear = pool.find((d) => REAR_LENS_PATTERN.test(d.label || ''));
    if (exactRear) return exactRear.id;
    const nonFront = pool.find((d) => !FRONT_LENS_PATTERN.test(d.label || ''));
    return (nonFront || pool[pool.length - 1]).id;
  }

  const exactFront = pool.find((d) => FRONT_LENS_PATTERN.test(d.label || ''));
  if (exactFront) return exactFront.id;
  const nonRear = pool.find((d) => !REAR_LENS_PATTERN.test(d.label || ''));
  return (nonRear || pool[0]).id;
}

export const QRScanner: React.FC<QRScannerProps> = ({ onScan, onClose }) => {
  const { language } = useTranslation();
  const isEn = language === 'en';

  const [facing, setFacing] = useState<CameraFacing>('environment');
  const [isStarting, setIsStarting] = useState<boolean>(true);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [retryToken, setRetryToken] = useState<number>(0);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const mountedRef = useRef<boolean>(true);
  const transitionLockRef = useRef<Promise<void>>(Promise.resolve());
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  const isEnRef = useRef(isEn);
  isEnRef.current = isEn;

  const stopActiveScanner = useCallback(async () => {
    const active = scannerRef.current;
    scannerRef.current = null;
    setTorchOn(false);
    setTorchSupported(false);

    if (!active) return;

    try {
      if (active.isScanning) {
        await active.stop();
      }
    } catch {
      // Ignore stop errors if camera stream already ended
    }

    try {
      active.clear();
    } catch {
      // Ignore DOM clear errors
    }
  }, []);

  const startScannerWithFacing = useCallback(
    async (targetFacing: CameraFacing) => {
      if (!mountedRef.current) return;

      setIsStarting(true);
      setError('');
      await stopActiveScanner();

      if (!mountedRef.current) return;

      const readerEl = document.getElementById('qr-reader');
      if (!readerEl) {
        setIsStarting(false);
        return;
      }

      const html5QrCode = new Html5Qrcode('qr-reader', { verbose: false });
      scannerRef.current = html5QrCode;

      const scanConfig = {
        fps: 12,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
          const edge = Math.min(340, Math.max(210, Math.floor(minEdge * 0.78)));
          return { width: edge, height: edge };
        },
      };

      const handleDecoded = (decodedText: string) => {
        onScanRef.current(decodedText);
      };
      const ignoreFrameError = () => {};

      const tryStart = async (cameraSource: string | MediaTrackConstraints) => {
        await html5QrCode.start(cameraSource, scanConfig, handleDecoded, ignoreFrameError);
      };

      try {
        try {
          // 1. Prefer OS-native standard 1x lens via exact facingMode (avoids Ultra Wide / Telephoto menus on iOS & iPadOS)
          await tryStart({ facingMode: { exact: targetFacing } });
        } catch {
          try {
            // 2. Soft facingMode fallback for single-camera laptops/tablets
            await tryStart({ facingMode: targetFacing });
          } catch {
            // 3. Enumerated fallback explicitly filtering out Ultra Wide, Telephoto, Dual & Triple lenses
            const devices = await Html5Qrcode.getCameras();
            const chosenId = pickStandardCameraId(devices, targetFacing);
            if (!chosenId) {
              throw new Error(
                isEnRef.current ? 'No standard camera found on this device' : 'ไม่พบกล้องมาตรฐานในอุปกรณ์นี้'
              );
            }
            await tryStart(chosenId);
          }
        }

        if (!mountedRef.current) {
          await stopActiveScanner();
          return;
        }

        // Check flashlight / torch capability on active track
        try {
          const caps = html5QrCode.getRunningTrackCameraCapabilities();
          const torchCap = caps?.torchFeature();
          setTorchSupported(Boolean(torchCap && torchCap.isSupported()));
        } catch {
          setTorchSupported(false);
        }
      } catch (err) {
        await stopActiveScanner();
        if (mountedRef.current) {
          const msg = err instanceof Error ? err.message : String(err || '');
          setError(
            (isEnRef.current ? 'Cannot access camera: ' : 'ไม่สามารถเปิดกล้องได้: ') + msg
          );
        }
      } finally {
        if (mountedRef.current) {
          setIsStarting(false);
        }
      }
    },
    [stopActiveScanner]
  );

  useEffect(() => {
    mountedRef.current = true;
    transitionLockRef.current = transitionLockRef.current.then(() =>
      startScannerWithFacing(facing)
    );

    return () => {
      mountedRef.current = false;
      void stopActiveScanner();
    };
  }, [facing, retryToken, startScannerWithFacing, stopActiveScanner]);

  const handleSelectFacing = (nextFacing: CameraFacing) => {
    if (nextFacing === facing || isStarting) return;
    setFacing(nextFacing);
  };

  const handleToggleTorch = async () => {
    const active = scannerRef.current;
    if (!active || !torchSupported || isStarting) return;
    try {
      const torchCap = active.getRunningTrackCameraCapabilities().torchFeature();
      if (torchCap.isSupported()) {
        const next = !torchOn;
        await torchCap.apply(next);
        setTorchOn(next);
      }
    } catch {
      setTorchSupported(false);
      setTorchOn(false);
    }
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden space-y-2.5 p-2.5 sm:p-3">
      {/* Large Responsive Camera Viewport for Phone & iPad */}
      <div className="relative w-full min-h-[280px] sm:min-h-[340px] md:min-h-[360px] bg-black rounded-xl overflow-hidden border border-slate-300 dark:border-slate-800 flex items-center justify-center">
        <div
          id="qr-reader"
          className="w-full h-full min-h-[280px] sm:min-h-[340px] md:min-h-[360px] [&_video]:w-full [&_video]:h-full [&_video]:min-h-[280px] sm:[&_video]:min-h-[340px] [&_video]:object-cover"
        />

        {isStarting && !error && (
          <div className="absolute inset-0 bg-slate-950/85 flex flex-col items-center justify-center gap-2 text-slate-200 text-xs font-semibold pointer-events-none">
            <Camera className="w-6 h-6 text-sky-400" />
            <span>
              {facing === 'environment'
                ? isEn
                  ? 'Opening standard rear camera (1x)...'
                  : 'กำลังเปิดกล้องหลังเลนส์ปกติ (1x)...'
                : isEn
                ? 'Opening standard front camera...'
                : 'กำลังเปิดกล้องหน้าเลนส์ปกติ...'}
            </span>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 bg-slate-950/95 p-4 flex flex-col items-center justify-center text-center gap-3">
            <div className="flex items-center gap-2 text-rose-400 text-xs sm:text-sm font-bold max-w-sm">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRetryToken((prev) => prev + 1)}
                className="min-h-[44px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{isEn ? 'Retry' : 'ลองเปิดกล้องอีกครั้ง'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-colors whitespace-nowrap"
              >
                {isEn ? 'Close' : 'ปิด'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 1-Click Standard Rear / Front Camera Switcher + Torch Control (Touch >= 44px) */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div
          className="flex-1 min-w-[210px] grid grid-cols-2 gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          role="group"
          aria-label={isEn ? 'Camera lens switcher' : 'สลับกล้องหน้าหลัง'}
        >
          <button
            type="button"
            disabled={isStarting}
            onClick={() => handleSelectFacing('environment')}
            className={`min-h-[44px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              facing === 'environment'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            } ${isStarting ? 'opacity-70 cursor-wait' : ''}`}
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>{isEn ? 'Rear (1x)' : 'กล้องหลัง'}</span>
          </button>

          <button
            type="button"
            disabled={isStarting}
            onClick={() => handleSelectFacing('user')}
            className={`min-h-[44px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              facing === 'user'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            } ${isStarting ? 'opacity-70 cursor-wait' : ''}`}
          >
            <SwitchCamera className="w-4 h-4 shrink-0" />
            <span>{isEn ? 'Front' : 'กล้องหน้า'}</span>
          </button>
        </div>

        {torchSupported && (
          <button
            type="button"
            disabled={isStarting}
            onClick={handleToggleTorch}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 ${
              torchOn
                ? 'bg-amber-500 border-amber-400 text-slate-950'
                : 'bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
            title={isEn ? 'Toggle flashlight' : 'เปิด/ปิดไฟฉาย'}
          >
            <Flashlight className="w-4 h-4 shrink-0" />
            <span>{torchOn ? (isEn ? 'Light On' : 'เปิดไฟฉาย') : isEn ? 'Light' : 'ไฟฉาย'}</span>
          </button>
        )}
      </div>

      {/* Concise Hint Line (No Pills) */}
      <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <Smartphone className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
        <span>
          {isEn
            ? 'Standard 1x lens active · Align QR or Barcode inside the frame'
            : 'ใช้เลนส์ปกติ 1x อัตโนมัติ · วาง QR หรือบาร์โค้ดให้อยู่ในกรอบ'}
        </span>
      </div>
    </div>
  );
};
