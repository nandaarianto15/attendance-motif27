import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Camera,
  Check,
  Clock,
  Crosshair,
  Loader2,
  MapPin,
  RefreshCw,
  SwitchCamera,
  VideoOff,
  X,
} from 'lucide-react';

type FacingMode = 'environment' | 'user';

interface FullscreenCameraOverlayProps {
  open: boolean;
  mode: 'CHECK-IN' | 'CHECK-OUT';
  eventName: string;
  locationLabel: string;
  personnelName: string;
  gps: { lat: number; lng: number } | null;
  gpsLoading: boolean;
  gpsError?: string | null;
  onRefreshGps: () => void;
  onUsePhoto: (file: File, previewUrl: string) => void;
  onCancel: () => void;
}

export const FullscreenCameraOverlay: React.FC<FullscreenCameraOverlayProps> = ({
  open,
  mode,
  eventName,
  locationLabel,
  personnelName,
  gps,
  gpsLoading,
  gpsError,
  onRefreshGps,
  onUsePhoto,
  onCancel,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<FacingMode>('environment');
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedAt, setCapturedAt] = useState<Date | null>(null);
  const [now, setNow] = useState(() => new Date());

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(
    async (targetFacing: FacingMode) => {
      stopCamera();
      setCameraError(null);
      setCameraLoading(true);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraLoading(false);
        setCameraError(
          'Perangkat atau browser Anda tidak mendukung akses kamera langsung. Pastikan mengakses melalui HTTPS atau localhost.'
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { exact: targetFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: targetFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraActive(true);
      } catch (err: any) {
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError('Izin kamera ditolak. Aktifkan izin kamera pada browser Anda lalu coba lagi.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError('Kamera tidak ditemukan pada perangkat ini.');
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setCameraError('Kamera sedang dipakai oleh aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.');
        } else {
          setCameraError('Gagal mengakses kamera perangkat. Periksa izin browser.');
        }
      } finally {
        setCameraLoading(false);
      }
    },
    [stopCamera]
  );

  // Live clock
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [open]);

  // Open / close lifecycle
  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    setFacingMode('environment');
    setCapturedFile(null);
    setCapturedUrl(null);
    setCapturedAt(null);
    startCamera('environment');

    const handlePageHide = () => stopCamera();
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      stopCamera();
    };
  }, [open, startCamera, stopCamera]);

  // ESC closes only the camera overlay
  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        stopCamera();
        if (capturedUrl) URL.revokeObjectURL(capturedUrl);
        onCancel();
      }
    };
    document.addEventListener('keydown', handleEsc, true);
    return () => document.removeEventListener('keydown', handleEsc, true);
  }, [open, capturedUrl, onCancel, stopCamera]);

  if (!open) return null;

  const handleSwitchCamera = () => {
    const next: FacingMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    startCamera(next);
  };

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    // Draw raw un-mirrored frame so saved photo orientation is always normal
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `absensi-${Date.now()}.jpg`, { type: 'image/jpeg' });
        const url = URL.createObjectURL(blob);
        stopCamera();
        setCapturedFile(file);
        setCapturedUrl(url);
        setCapturedAt(new Date());
      },
      'image/jpeg',
      0.92
    );
  };

  const handleRetake = () => {
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedFile(null);
    setCapturedUrl(null);
    setCapturedAt(null);
    startCamera(facingMode);
  };

  const handleConfirmUse = () => {
    if (!capturedFile || !capturedUrl) return;
    stopCamera();
    onUsePhoto(capturedFile, capturedUrl);
  };

  const handleCancelClick = () => {
    stopCamera();
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedFile(null);
    setCapturedUrl(null);
    onCancel();
  };

  const displayDate = (capturedAt || now).toLocaleDateString('id-ID', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const displayTime = (capturedAt || now).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return createPortal(
    <div className="fixed inset-0 z-[70] flex flex-col bg-zinc-950 text-white select-none overflow-hidden">
      {/* Top Bar */}
      <header className="relative z-20 flex items-center justify-between gap-2 px-3 sm:px-5 py-3 bg-zinc-950/90 border-b border-zinc-800/80 backdrop-blur-md">
        <button
          type="button"
          onClick={handleCancelClick}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 px-3 py-2 text-xs font-semibold text-white transition-colors"
        >
          <X className="h-4 w-4" />
          <span>Batal</span>
        </button>

        <div className="flex items-center gap-2">
          <span
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold tracking-wide ${
              mode === 'CHECK-IN' ? 'bg-red-600 text-white' : 'bg-orange-500 text-white'
            }`}
          >
            {mode}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-1 text-xs font-mono text-orange-300">
            <Clock className="h-3.5 w-3.5" />
            {displayDate} {displayTime}
          </span>
        </div>

        {!capturedUrl ? (
          <button
            type="button"
            onClick={handleSwitchCamera}
            disabled={cameraLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 px-3 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50"
          >
            <SwitchCamera className="h-4 w-4 text-orange-400" />
            <span>{facingMode === 'user' ? 'Depan' : 'Belakang'}</span>
          </button>
        ) : (
          <div className="w-20" />
        )}
      </header>

      {/* Camera / Preview Viewport */}
      <div className="relative flex-1 flex items-center justify-center bg-black overflow-hidden">
        {capturedUrl ? (
          <img src={capturedUrl} alt="Preview Foto Absensi" className="h-full w-full object-contain bg-black" />
        ) : cameraError ? (
          <div className="max-w-md mx-auto p-6 text-center space-y-4">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-red-600/20 border border-red-500/30 flex items-center justify-center text-red-400">
              <VideoOff className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Kamera Tidak Dapat Diakses</h2>
              <p className="text-xs text-zinc-300 mt-1.5 leading-relaxed">{cameraError}</p>
            </div>
            <button
              type="button"
              onClick={() => startCamera(facingMode)}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2.5 text-xs font-semibold text-white"
            >
              <RefreshCw className="h-4 w-4" /> Coba Buka Kamera Lagi
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
            />
            {cameraLoading && (
              <div className="absolute inset-0 bg-zinc-950/80 flex flex-col items-center justify-center gap-2.5">
                <Loader2 className="h-8 w-8 animate-spin text-red-500" />
                <p className="text-xs text-zinc-300">
                  Menyiapkan kamera {facingMode === 'user' ? 'depan' : 'belakang'}...
                </p>
              </div>
            )}
          </>
        )}

        {/* Live GPS, Event, Location & Time Overlay */}
        <div className="absolute top-3 left-3 right-3 z-10 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto rounded-xl bg-zinc-950/80 border border-zinc-800/90 backdrop-blur-md px-3 py-2 max-w-md">
            <p className="text-[11px] font-bold text-white truncate">
              {personnelName} | {eventName || 'Event Roadshow'}
            </p>
            <p className="text-[10px] text-zinc-300 flex items-center gap-1 mt-0.5 truncate">
              <MapPin className="h-3 w-3 text-red-400 shrink-0" />
              <span className="truncate">{locationLabel || '-'}</span>
            </p>
            <p className="text-[10px] text-orange-300 font-mono mt-0.5">
              {displayDate} • {displayTime}
              {!capturedUrl && facingMode === 'user' && (
                <span className="ml-2 text-zinc-400 font-sans">(Preview Mirror)</span>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={onRefreshGps}
            disabled={gpsLoading}
            className={`pointer-events-auto self-start inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium backdrop-blur-md transition-colors ${
              gps
                ? 'bg-emerald-950/85 border-emerald-500/40 text-emerald-300'
                : gpsError
                ? 'bg-red-950/85 border-red-500/40 text-red-300'
                : 'bg-zinc-950/80 border-zinc-700 text-zinc-300'
            }`}
          >
            {gpsLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : gpsError ? (
              <AlertTriangle className="h-3.5 w-3.5" />
            ) : (
              <Crosshair className="h-3.5 w-3.5" />
            )}
            <span>
              {gpsLoading
                ? 'Mencari GPS...'
                : gps
                ? `GPS: ${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}`
                : gpsError || 'Ambil GPS'}
            </span>
          </button>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <footer className="relative z-20 bg-zinc-950/95 border-t border-zinc-800 px-4 py-4">
        {!capturedUrl ? (
          <div className="max-w-xl mx-auto flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={handleCapture}
              disabled={!cameraActive || cameraLoading}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-red-600 hover:bg-red-700 active:scale-95 px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-red-600/30 transition-all disabled:opacity-40"
            >
              <Camera className="h-5 w-5" />
              <span>Ambil Foto</span>
            </button>
          </div>
        ) : (
          <div className="max-w-xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={handleRetake}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-5 py-2.5 text-xs font-semibold text-white transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              Ambil Ulang
            </button>
            <span className="text-[11px] text-zinc-400">Pastikan foto jelas sebelum digunakan</span>
            <button
              type="button"
              onClick={handleConfirmUse}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-6 py-2.5 text-xs font-bold text-white shadow-lg shadow-emerald-600/20 transition-colors"
            >
              <Check className="h-4 w-4" />
              Gunakan Foto
            </button>
          </div>
        )}
      </footer>
    </div>,
    document.body
  );
};
