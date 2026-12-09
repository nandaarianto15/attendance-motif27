import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

interface EventCountdownProps {
  eventDate: string;
  startTime?: string | null;
  endTime?: string | null;
  status: string;
  /** @deprecated Tidak dipakai lagi: ≥1 hari → hari saja, <1 hari → otomatis jam:menit:detik */
  showSeconds?: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function parseLocalDateTime(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.slice(0, 5).split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0);
}

export const EventCountdown: React.FC<EventCountdownProps> = ({
  eventDate,
  startTime,
  endTime,
  status,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  const startPart = startTime && startTime.length >= 5 ? startTime.slice(0, 5) : '08:00';
  const endPart = endTime && endTime.length >= 5 ? endTime.slice(0, 5) : '17:00';
  const startMs = parseLocalDateTime(eventDate, startPart).getTime();
  const endMs = parseLocalDateTime(eventDate, endPart).getTime();

  const isOngoing = status === 'ongoing' || (nowMs >= startMs && nowMs <= endMs);
  const diffMs = startMs - nowMs;
  const isMoreThanADay = diffMs >= DAY_MS;

  // Tick tiap detik saat < 1 hari (agar HH:MM:SS berjalan),
  // tiap menit saat masih harian (hemat render)
  useEffect(() => {
    const timer = setInterval(
      () => setNowMs(Date.now()),
      isMoreThanADay ? 60_000 : 1_000,
    );
    return () => clearInterval(timer);
  }, [isMoreThanADay]);

  if (status === 'completed') {
    return (
      <span className="inline-flex items-center rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
        Selesai
      </span>
    );
  }

  if (status === 'cancelled') {
    return (
      <span className="inline-flex items-center rounded-lg bg-zinc-100 border border-zinc-200 px-2 py-0.5 text-[11px] font-semibold text-zinc-500">
        Dibatalkan
      </span>
    );
  }

  if (isOngoing) {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-orange-500 px-2 py-0.5 text-[11px] font-bold text-white shadow-xs">
        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
        Berlangsung
      </span>
    );
  }

  if (diffMs <= 0) {
    return (
      <span className="inline-flex items-center rounded-lg bg-zinc-100 border border-zinc-200 px-2 py-0.5 text-[11px] font-semibold text-zinc-600">
        Selesai
      </span>
    );
  }

  // Masih ≥ 1 hari → tampilkan hari saja (tanpa jam:menit:detik)
  if (isMoreThanADay) {
    const days = Math.floor(diffMs / DAY_MS);
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-orange-50 border border-orange-200 px-2 py-0.5 text-[11px] font-semibold text-orange-700">
        <Clock className="h-3 w-3" />
        {days} hari lagi
      </span>
    );
  }

  // < 1 hari → jam:menit:detik
  const totalSeconds = Math.floor(diffMs / 1000);
  const hh = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const mm = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSeconds % 60).padStart(2, '0');

  return (
    <span className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2 py-0.5 text-[11px] font-mono font-bold text-white shadow-xs">
      <Clock className="h-3 w-3" />
      {hh}:{mm}:{ss} lagi
    </span>
  );
};