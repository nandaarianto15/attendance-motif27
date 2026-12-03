import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

export interface LightboxOverlayInfo {
  badge?: string;
  badgeVariant?: 'red' | 'orange';
  timestamp?: string;
  title: string;
  subtitle?: string;
  locationLine?: string;
}

interface ImageLightboxProps {
  open: boolean;
  src: string;
  alt: string;
  overlay?: LightboxOverlayInfo;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  open,
  src,
  alt,
  overlay,
  onClose,
}) => {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (!open) return;
    setZoom(1);

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    document.addEventListener('keydown', handleEsc, true);
    return () => {
      document.removeEventListener('keydown', handleEsc, true);
    };
  }, [open, onClose]);

  if (!open) return null;

  const zoomIn = () => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))));
  const zoomOut = () => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))));
  const resetZoom = () => setZoom(1);

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex flex-col bg-zinc-950/95 text-white backdrop-blur-sm select-none"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Top Toolbar */}
      <div
        className="flex items-center justify-between gap-2 px-4 py-3 bg-zinc-950/80 border-b border-zinc-800/80"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={zoomOut}
            disabled={zoom <= 1}
            title="Perkecil"
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40 transition-colors"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[48px] text-center text-xs font-mono text-zinc-200">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={zoomIn}
            disabled={zoom >= 3}
            title="Perbesar"
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40 transition-colors"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          {zoom > 1 && (
            <button
              type="button"
              onClick={resetZoom}
              title="Reset Zoom"
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup preview gambar"
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
        >
          <X className="h-4 w-4" />
          <span>Tutup</span>
        </button>
      </div>

      {/* Scrollable Image Viewport */}
      <div
        className="flex-1 overflow-auto flex items-center justify-center p-4"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <img
          src={src}
          alt={alt}
          onMouseDown={(e) => e.stopPropagation()}
          onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2))}
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
          }}
          className="max-h-full max-w-full object-contain rounded-lg shadow-2xl transition-transform duration-150 cursor-zoom-in"
        />
      </div>

      {/* Non-destructive Attendance Info Overlay */}
      {overlay && (
        <div
          className="px-4 py-3 bg-zinc-950/90 border-t-2 border-red-600"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="max-w-3xl mx-auto">
            <div className="flex items-center justify-between gap-2 mb-1">
              {overlay.badge && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${
                    overlay.badgeVariant === 'orange' ? 'bg-orange-500 text-white' : 'bg-red-600 text-white'
                  }`}
                >
                  {overlay.badge}
                </span>
              )}
              {overlay.timestamp && (
                <span className="text-[11px] font-mono text-orange-300">{overlay.timestamp}</span>
              )}
            </div>
            <p className="text-xs font-bold text-white truncate">{overlay.title}</p>
            {overlay.subtitle && <p className="text-[11px] text-zinc-300 truncate">{overlay.subtitle}</p>}
            {overlay.locationLine && (
              <p className="text-[11px] text-zinc-400 truncate mt-0.5">{overlay.locationLine}</p>
            )}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
