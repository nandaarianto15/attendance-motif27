import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

interface EventCountdownProps {
  eventDate: string;
  startTime?: string | null;
  endTime?: string | null;
  status: string;
  showSeconds?: boolean;
}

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
  showSeconds = false,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), showSeconds ? 1000 : 60000);
    return () => clearInterval(timer);
  }, [showSeconds]);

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

  const startPart = startTime && startTime.length >= 5 ? startTime.slice(0, 5) : '08:00';
  const endPart = endTime && endTime.length >= 5 ? endTime.slice(0, 5) : '17:00';
  const startMs = parseLocalDateTime(eventDate, startPart).getTime();
  const endMs = parseLocalDateTime(eventDate, endPart).getTime();

  if (status === 'ongoing' || (nowMs >= startMs && nowMs <= endMs)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-orange-500 px-2 py-0.5 text-[11px] font-bold text-white shadow-xs">
        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
        Berlangsung
      </span>
    );
  }

  const diffMs = startMs - nowMs;

  if (diffMs <= 0) {
    return (
      <span className="inline-flex items-center rounded-lg bg-zinc-100 border border-zinc-200 px-2 py-0.5 text-[11px] font-semibold text-zinc-600">
        Selesai
      </span>
    );
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const hoursTotal = Math.floor(totalSeconds / 3600);

  const days = Math.floor(hoursTotal / 24);

  if (hoursTotal >= 24 && !showSeconds) {
    const remHours = hoursTotal % 24;
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-orange-50 border border-orange-200 px-2 py-0.5 text-[11px] font-semibold text-orange-700">
        <Clock className="h-3 w-3" />
        {days} hari {remHours} jam lagi
      </span>
    );
  }

  const hh = String(showSeconds ? hoursTotal % 24 : hoursTotal).padStart(2, '0');
  const mm = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSeconds % 60).padStart(2, '0');

  return (
    <span className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2 py-0.5 text-[11px] font-mono font-bold text-white shadow-xs">
      <Clock className="h-3 w-3" />
      {showSeconds && days > 0 ? `${days} hari ` : ''}
      {hh}:{mm}{showSeconds ? `:${ss}` : ''}
      {showSeconds && days > 0 ? ' lagi' : ''}
    </span>
  );
};
