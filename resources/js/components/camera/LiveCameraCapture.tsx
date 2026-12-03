import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, VideoOff } from 'lucide-react';

interface LiveCameraCaptureProps {
  onCapture: (file: File, previewUrl: string) => void;
  previewUrl: string | null;
}

export const LiveCameraCapture: React.FC<LiveCameraCaptureProps> = ({ onCapture, previewUrl }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Perangkat atau browser Anda tidak mendukung akses kamera langsung.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch {
      setError('Izin kamera ditolak atau kamera tidak tersedia. Aktifkan izin kamera pada browser.');
    }
  };

  useEffect(() => {
    if (!previewUrl) {
      startCamera();
    }
    return () => stopCamera();
  }, []);

  const takeSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' });
        const url = URL.createObjectURL(blob);
        stopCamera();
        onCapture(file, url);
      },
      'image/jpeg',
      0.9
    );
  };

  const retake = () => {
    startCamera();
  };

  return (
    <div className="space-y-2">
      <div className="relative rounded-xl border border-zinc-200 bg-zinc-950 overflow-hidden aspect-video flex items-center justify-center">
        {previewUrl ? (
          <img src={previewUrl} alt="Hasil Kamera" className="w-full h-full object-cover" />
        ) : error ? (
          <div className="p-6 text-center text-zinc-300 space-y-2">
            <VideoOff className="h-8 w-8 mx-auto text-red-400" />
            <p className="text-xs">{error}</p>
            <button
              type="button"
              onClick={startCamera}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Coba Buka Kamera Lagi
            </button>
          </div>
        ) : (
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
        )}
      </div>

      <div className="flex items-center justify-between">
        <span className="text-[11px] text-zinc-500">
          Wajib menggunakan kamera langsung perangkat (upload galeri dinonaktifkan).
        </span>
        {previewUrl ? (
          <button
            type="button"
            onClick={retake}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Foto Ulang
          </button>
        ) : (
          <button
            type="button"
            disabled={!cameraActive}
            onClick={takeSnapshot}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-40"
          >
            <Camera className="h-3.5 w-3.5" /> Ambil Foto
          </button>
        )}
      </div>
    </div>
  );
};
