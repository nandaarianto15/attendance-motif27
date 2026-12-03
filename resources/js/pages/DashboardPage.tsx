import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarDays,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Filter,
  Loader2,
  MapPin,
  TrendingUp,
} from 'lucide-react';
import api from '@/lib/api';
import { RoadshowEvent } from '@/types';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import {
  MetricKey,
  MultiLinePerformanceChart,
  PerformancePoint,
} from '@/components/charts/MultiLinePerformanceChart';

interface DashboardResponse {
  stats: {
    total_events: number;
    upcoming_events: number;
    completed_events: number;
    incomplete_events: number;
    total_attendances: number;
    completed_attendances: number;
    total_reports: number;
    report_completion_rate: number;
  };
  upcoming_events: RoadshowEvent[];
  performance: PerformancePoint[];
  performance_meta?: {
    period: 'daily' | 'weekly' | 'monthly' | 'custom';
    granularity: string;
    date_from: string;
    date_to: string;
    has_data: boolean;
  };
  recent_activities: {
    id: string;
    kind: string;
    title: string;
    subtitle: string;
    timestamp: string;
    status: string;
  }[];
  calendar_events: RoadshowEvent[];
}

type PeriodFilter = 'daily' | 'weekly' | 'monthly' | 'custom';

const METRICS: { key: MetricKey; label: string; color: string }[] = [
  { key: 'visitors', label: 'Jumlah Pengunjung', color: '#dc2626' },
  { key: 'motorkux', label: 'Download MotorkuX', color: '#7c3aed' },
  { key: 'service', label: 'Jumlah Service', color: '#f97316' },
  { key: 'hot_prospect', label: 'Hot Prospect', color: '#2563eb' },
  { key: 'deals', label: 'Deal on the Spot', color: '#059669' },
  { key: 'sales', label: 'Jumlah Sales Hadir', color: '#0891b2' },
  { key: 'qr_scans', label: 'Jumlah Scan QR', color: '#ca8a04' },
  { key: 'test_rides', label: 'Test Ride', color: '#db2777' },
];

const ALL_METRIC_KEYS: MetricKey[] = METRICS.map((m) => m.key);

const EventCountdown: React.FC<{ eventDate: string; startTime?: string | null; status: string }> = ({
  eventDate,
  startTime,
  status,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (status === 'completed') {
    return (
      <span className="inline-flex items-center rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
        Selesai
      </span>
    );
  }

  const timePart = startTime && startTime.length >= 5 ? startTime.slice(0, 5) : '08:00';
  const targetMs = new Date(`${eventDate}T${timePart}:00`).getTime();
  const diffMs = targetMs - nowMs;

  if (diffMs <= 0) {
    return (
      <span className="inline-flex items-center rounded-lg bg-zinc-100 border border-zinc-200 px-2 py-0.5 text-[11px] font-semibold text-zinc-600">
        Selesai / Lewat
      </span>
    );
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const hoursTotal = Math.floor(totalSeconds / 3600);

  if (hoursTotal >= 24) {
    const days = Math.floor(hoursTotal / 24);
    const remHours = hoursTotal % 24;
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-orange-50 border border-orange-200 px-2 py-0.5 text-[11px] font-semibold text-orange-700">
        <Clock className="h-3 w-3" />
        {days} hari {remHours} jam lagi
      </span>
    );
  }

  const hh = String(hoursTotal).padStart(2, '0');
  const mm = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSeconds % 60).padStart(2, '0');

  return (
    <span className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2 py-0.5 text-[11px] font-mono font-bold text-white shadow-xs">
      <Clock className="h-3 w-3" />
      {hh}:{mm}:{ss}
    </span>
  );
};

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [chartLoading, setChartLoading] = useState(false);
  const [focusedMetric, setFocusedMetric] = useState<MetricKey | null>(null);
  const [period, setPeriod] = useState<PeriodFilter>('monthly');
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return d.toISOString().slice(0, 10);
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  useEffect(() => {
    const params: Record<string, string> = { period };
    if (period === 'custom') {
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
    }

    if (data) setChartLoading(true);
    api
      .get('/dashboard', { params })
      .then((res) => setData(res.data))
      .finally(() => {
        setLoading(false);
        setChartLoading(false);
      });
  }, [period, dateFrom, dateTo]);

  const toggleMetric = (key: MetricKey) => {
    setFocusedMetric((prev) => (prev === key ? null : key));
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonCard count={4} />
      </div>
    );
  }

  if (!data) return null;

  const { stats, upcoming_events, performance, performance_meta, recent_activities, calendar_events } = data;
  const visibleMetrics = focusedMetric ? METRICS.filter((m) => m.key === focusedMetric) : METRICS;
  const hasReportData = performance_meta?.has_data ?? performance.some((p) =>
    ALL_METRIC_KEYS.some((k) => (p[k] ?? 0) > 0)
  );

  // Calendar grid
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthName = now.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });

  const eventsByDate = calendar_events.reduce<Record<string, RoadshowEvent[]>>((acc, ev) => {
    acc[ev.event_date] = acc[ev.event_date] || [];
    acc[ev.event_date].push(ev);
    return acc;
  }, {});

  const selectedDateEvents = selectedDate ? eventsByDate[selectedDate] || [] : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Dashboard Operasional</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Ringkasan jadwal roadshow, absensi lapangan, dan performa laporan Motif27.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/events"
            className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            Lihat Jadwal
          </Link>
          <Link
            to="/attendance"
            className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors"
          >
            Absensi Lapangan
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500">Total Roadshow</span>
            <div className="rounded-lg bg-red-50 p-2 text-red-600">
              <CalendarDays className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-zinc-900">{stats.total_events}</p>
          <p className="mt-1 text-xs text-zinc-500">
            <span className="font-semibold text-orange-600">{stats.upcoming_events}</span> akan datang •{' '}
            <span className="font-semibold text-emerald-600">{stats.completed_events}</span> selesai
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500">Absensi Lapangan</span>
            <div className="rounded-lg bg-orange-50 p-2 text-orange-600">
              <Camera className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-zinc-900">{stats.total_attendances}</p>
          <p className="mt-1 text-xs text-zinc-500">
            <span className="font-semibold text-emerald-600">{stats.completed_attendances}</span> check-out tuntas
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500">Laporan Motif27</span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
              <ClipboardCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-zinc-900">{stats.total_reports}</p>
          <p className="mt-1 text-xs text-zinc-500">
            Kelengkapan report <span className="font-semibold text-zinc-900">{stats.report_completion_rate}%</span>
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500">Perlu Dilengkapi</span>
            <div className="rounded-lg bg-zinc-100 p-2 text-zinc-700">
              <AlertTriangle className="h-4 w-4 text-orange-600" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-zinc-900">{stats.incomplete_events}</p>
          <p className="mt-1 text-xs text-zinc-500">Event upcoming belum lengkap info/GPS</p>
        </div>
      </div>

      {/* Single Multi-Line Performance Chart & Clickable Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-red-600" />
                Tren Performa Roadshow (Multi-Line Chart)
                {chartLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Periode aktual Motif27 ({performance_meta?.date_from || '-'} s/d {performance_meta?.date_to || '-'})
              </p>
            </div>

            {/* Period Filter */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['daily', 'Harian'],
                  ['weekly', 'Mingguan'],
                  ['monthly', 'Bulanan'],
                  ['custom', 'Custom'],
                ] as [PeriodFilter, string][]
              ).map(([pKey, pLabel]) => (
                <button
                  key={pKey}
                  type="button"
                  onClick={() => setPeriod(pKey)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition-colors ${
                    period === pKey
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  {pLabel}
                </button>
              ))}
            </div>
          </div>

          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs">
              <span className="font-semibold text-zinc-600">Rentang Tanggal:</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs"
              />
              <span className="text-zinc-400">s/d</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs"
              />
            </div>
          )}

          {/* Metric Filter (Single-Selection Toggle with Default All) */}
          <div className="rounded-xl border border-zinc-100 bg-zinc-50/80 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-zinc-700 inline-flex items-center gap-1.5">
                <Filter className="h-3.5 w-3.5 text-red-600" />
                Filter Garis Metrik ({visibleMetrics.length}/{METRICS.length} aktif)
              </span>
              {focusedMetric !== null && (
                <button
                  type="button"
                  onClick={() => setFocusedMetric(null)}
                  className="text-[11px] font-semibold text-red-600 hover:text-red-700"
                >
                  Tampilkan Semua
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {METRICS.map((m) => {
                const active = focusedMetric === null || focusedMetric === m.key;
                const isFocused = focusedMetric === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => toggleMetric(m.key)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-all ${
                      isFocused
                        ? 'bg-zinc-900 text-white border-zinc-900 ring-2 ring-red-500/30'
                        : active
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-400 border-zinc-200 opacity-65 hover:opacity-100 hover:text-zinc-700'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full transition-opacity"
                      style={{ backgroundColor: m.color, opacity: active ? 1 : 0.4 }}
                    />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Single Multi-Line Chart */}
          <MultiLinePerformanceChart
            data={performance}
            activeMetrics={visibleMetrics}
            hasReportData={hasReportData}
          />
        </div>

        {/* Clickable Calendar Widget */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-zinc-900 capitalize">{monthName}</h2>
            <Link to="/events" className="text-xs font-semibold text-red-600 hover:text-red-700">
              Kalender Penuh
            </Link>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-zinc-400 mb-2">
            {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {Array.from({ length: firstDay }).map((_, idx) => (
              <div key={`empty-${idx}`} className="h-9" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const dayEvents = eventsByDate[dateStr] || [];
              const isToday = day === now.getDate();

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  className={`h-9 flex flex-col items-center justify-center rounded-lg relative transition-colors ${
                    isToday
                      ? 'bg-zinc-900 text-white font-bold hover:bg-zinc-800'
                      : dayEvents.length > 0
                      ? 'bg-red-50 text-red-700 font-semibold hover:bg-red-100'
                      : 'text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <span>{day}</span>
                  {dayEvents.length > 0 && (
                    <span className="h-1.5 w-1.5 rounded-full bg-orange-500 absolute bottom-1" />
                  )}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-[11px] text-zinc-400 text-center">
            Klik tanggal untuk melihat daftar event
          </p>
        </div>
      </div>

      {/* Upcoming Events with Real-time Countdown & Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-zinc-900">Jadwal Roadshow Mendatang</h2>
            <Link to="/events" className="text-xs font-semibold text-red-600 hover:underline">
              Semua Event
            </Link>
          </div>
          <div className="space-y-3">
            {upcoming_events.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">Belum ada jadwal mendatang.</p>
            ) : (
              upcoming_events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-zinc-100 p-3.5 hover:border-zinc-200 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold text-red-600">{ev.event_code}</span>
                      <EventCountdown eventDate={ev.event_date} startTime={ev.start_time} status={ev.status} />
                    </div>
                    <p className="text-sm font-semibold text-zinc-900 truncate mt-1">{ev.name}</p>
                    <p className="text-xs text-zinc-500 flex items-center gap-1.5 mt-1">
                      <MapPin className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                      <span className="truncate">
                        {ev.location_name} ({ev.area})
                      </span>
                    </p>
                  </div>
                  <div className="text-right shrink-0 space-y-1.5">
                    <p className="text-xs font-semibold text-zinc-800">{ev.event_date}</p>
                    <button
                      type="button"
                      onClick={() => navigate(`/events?detail=${ev.id}`)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                    >
                      <Eye className="h-3 w-3" /> Detail
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-zinc-900 mb-4">Aktivitas Terbaru</h2>
          <div className="space-y-3">
            {recent_activities.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">Belum ada aktivitas tercatat.</p>
            ) : (
              recent_activities.map((act) => (
                <div key={act.id} className="flex items-start gap-3 border-b border-zinc-100 pb-3 last:border-0 last:pb-0">
                  <div
                    className={`mt-0.5 rounded-lg p-2 ${
                      act.kind === 'attendance' ? 'bg-orange-50 text-orange-600' : 'bg-emerald-50 text-emerald-600'
                    }`}
                  >
                    {act.kind === 'attendance' ? (
                      <Clock className="h-4 w-4" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-zinc-900">{act.title}</p>
                    <p className="text-xs text-zinc-500 truncate mt-0.5">{act.subtitle}</p>
                  </div>
                  <StatusBadge status={act.status} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Modal Daftar Event pada Tanggal Terpilih */}
      <Modal
        open={!!selectedDate}
        onClose={() => setSelectedDate(null)}
        title={`Jadwal Roadshow: ${selectedDate}`}
        subtitle={`${selectedDateEvents.length} event ditemukan pada tanggal ini.`}
        maxWidth="lg"
      >
        {selectedDateEvents.length === 0 ? (
          <p className="text-xs text-zinc-500 py-6 text-center">Tidak ada jadwal roadshow pada tanggal ini.</p>
        ) : (
          <div className="space-y-3">
            {selectedDateEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border border-zinc-200 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-red-600">{ev.event_code}</span>
                    <StatusBadge status={ev.status} />
                  </div>
                  <p className="text-sm font-semibold text-zinc-900 mt-1">{ev.name}</p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {ev.team_display_name} • {ev.dealer_record?.name || ev.dealer || '-'}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {ev.location_name} ({ev.area}) {ev.start_time ? `• ${ev.start_time}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(null);
                    navigate(`/events?detail=${ev.id}`);
                  }}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
                >
                  <Eye className="h-3.5 w-3.5" /> Detail
                </button>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
};
