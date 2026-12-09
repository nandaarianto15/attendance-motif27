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
  MapPin,
} from 'lucide-react';
import api from '@/lib/api';
import { RoadshowEvent } from '@/types';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { EventCountdown } from '@/components/ui/EventCountdown';
import { MemberDashboard, MemberSummaryData, StatPeriod } from '@/components/dashboard/MemberDashboard';
import {
  MetricDefinition,
  MetricKey,
  MultiLinePerformanceChart,
  PerformancePoint,
} from '@/components/charts/MultiLinePerformanceChart';
import { formatTime } from '@/lib/format';

const performanceMetrics: MetricDefinition[] = [
  { key: 'visitors', label: 'Pengunjung', color: '#dc2626', description: 'Jumlah pengunjung yang berinteraksi di area roadshow.' },
  { key: 'motorkux', label: 'MotorkuX', color: '#ea580c', description: 'Jumlah pengunjung yang mendaftar atau menggunakan MotorkuX.' },
  { key: 'service', label: 'Service', color: '#059669', description: 'Jumlah pelanggan yang menggunakan layanan servis.' },
  { key: 'hot_prospect', label: 'Hot Prospect', color: '#7c3aed', description: 'Jumlah calon pelanggan dengan minat pembelian tinggi.' },
  { key: 'deals', label: 'Deal', color: '#2563eb', description: 'Jumlah transaksi atau kesepakatan yang tercapai.' },
  { key: 'sales', label: 'Penjualan', color: '#0891b2', description: 'Jumlah unit kendaraan yang berhasil terjual.' },
  { key: 'qr_scans', label: 'Scan QR', color: '#c026d3', description: 'Jumlah pemindaian kode QR selama kegiatan.' },
  { key: 'test_rides', label: 'Test Ride', color: '#65a30d', description: 'Jumlah pelanggan yang mencoba kendaraan.' },
];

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
  recent_activities: {
    id: string;
    kind: string;
    title: string;
    subtitle: string;
    timestamp: string;
    status: string;
  }[];
  calendar_events: RoadshowEvent[];
  performance: PerformancePoint[];
  performance_meta: {
    period: string;
    granularity: string;
    date_from: string;
    date_to: string;
    has_data: boolean;
  };
  member_summary?: MemberSummaryData;
}

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, hasRole } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [attendanceRefresh, setAttendanceRefresh] = useState(0);
  const [statPeriod, setStatPeriod] = useState<StatPeriod>('monthly');
  const [performancePeriod, setPerformancePeriod] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [activeMetrics, setActiveMetrics] = useState<MetricKey[]>(
    performanceMetrics.map((metric) => metric.key)
  );
  const [hoveredMetricDescription, setHoveredMetricDescription] = useState<MetricKey | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  useEffect(() => {
    const refreshAttendanceSummary = () => setAttendanceRefresh((current) => current + 1);
    window.addEventListener('attendance-status-changed', refreshAttendanceSummary);
    return () => window.removeEventListener('attendance-status-changed', refreshAttendanceSummary);
  }, []);

  useEffect(() => {
    api
      .get('/dashboard', { params: { stat_period: statPeriod, period: performancePeriod } })
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, [statPeriod, performancePeriod, attendanceRefresh]);

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonCard count={4} />
      </div>
    );
  }

  if (!data) return null;

  if (hasRole('member') && user && data.member_summary) {
    return (
      <MemberDashboard
        user={user}
        upcomingEvents={data.upcoming_events}
        memberSummary={data.member_summary}
        statPeriod={statPeriod}
        onStatPeriodChange={setStatPeriod}
      />
    );
  }

  const { stats, upcoming_events, recent_activities, calendar_events } = data;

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
            to="/attendance?open=1"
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

      <div className="space-y-6">
        {/* Performance Trend and Calendar */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">Tren Performa Motif27</h2>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  {data.performance_meta.date_from} s/d {data.performance_meta.date_to}
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-0.5">
                {([
                  ['daily', 'Harian'],
                  ['weekly', 'Mingguan'],
                  ['monthly', 'Bulanan'],
                ] as const).map(([period, label]) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() => setPerformancePeriod(period)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      performancePeriod === period ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="relative mb-3 flex flex-wrap gap-1.5">
              {performanceMetrics.map((metric) => {
                const active = activeMetrics.includes(metric.key);

                return (
                  <button
                    key={metric.key}
                    type="button"
                    aria-pressed={active}
                    aria-describedby={
                      hoveredMetricDescription === metric.key ? 'performance-metric-description' : undefined
                    }
                    onMouseEnter={() => setHoveredMetricDescription(metric.key)}
                    onMouseLeave={() => setHoveredMetricDescription(null)}
                    onFocus={() => setHoveredMetricDescription(metric.key)}
                    onBlur={() => setHoveredMetricDescription(null)}
                    onClick={() =>
                      setActiveMetrics((current) => {
                        return current.includes(metric.key)
                          ? current.filter((key) => key !== metric.key)
                          : [...current, metric.key];
                      })
                    }
                    className={`rounded-lg border px-2 py-1 text-[10px] font-semibold ${
                      active ? 'border-zinc-300 bg-zinc-100 text-zinc-800' : 'border-zinc-200 text-zinc-500'
                    }`}
                  >
                    {metric.label}
                  </button>
                );
              })}
              {hoveredMetricDescription && (
                <div
                  id="performance-metric-description"
                  role="tooltip"
                  className="absolute left-0 top-full z-20 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-zinc-200 bg-white px-3 py-2 text-[11px] font-normal text-zinc-700 shadow-lg"
                >
                  {performanceMetrics.find((metric) => metric.key === hoveredMetricDescription)?.description}
                </div>
              )}
            </div>
            <MultiLinePerformanceChart
              data={data.performance}
              activeMetrics={performanceMetrics.filter((metric) => activeMetrics.includes(metric.key))}
              hasReportData={data.performance_meta.has_data}
            />
          </section>

          <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold capitalize text-zinc-900">{monthName}</h2>
              <Link to="/events" className="text-xs font-semibold text-red-600 hover:text-red-700">
                Kalender Penuh
              </Link>
            </div>
            <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-zinc-400">
              {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((dayName) => (
                <div key={dayName}>{dayName}</div>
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
                    className={`relative flex h-9 flex-col items-center justify-center rounded-lg transition-colors ${
                      isToday
                        ? 'bg-zinc-900 font-bold text-white hover:bg-zinc-800'
                        : dayEvents.length > 0
                        ? 'bg-red-50 font-semibold text-red-700 hover:bg-red-100'
                        : 'text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    <span>{day}</span>
                    {dayEvents.length > 0 && <span className="absolute bottom-1 h-1.5 w-1.5 rounded-full bg-orange-500" />}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-center text-[11px] text-zinc-400">
              Klik tanggal untuk melihat daftar event
            </p>
          </section>
        </div>

        {/* Upcoming Roadshows and Recent Activity */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900">Jadwal Roadshow Mendatang</h2>
              <Link to="/events" className="text-xs font-semibold text-red-600 hover:underline">
                Semua Event
              </Link>
            </div>
            <div className="space-y-3">
              {upcoming_events.length === 0 ? (
                <p className="py-4 text-center text-xs text-zinc-500">Belum ada jadwal mendatang.</p>
              ) : (
                upcoming_events.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-zinc-100 p-3.5 transition-colors hover:border-zinc-200"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-red-600">{ev.event_code}</span>
                        <EventCountdown
                          eventDate={ev.event_date}
                          startTime={ev.start_time}
                          endTime={ev.end_time}
                          status={ev.status}
                          showSeconds
                        />
                      </div>
                      <p className="mt-1 truncate text-sm font-semibold text-zinc-900">{ev.name}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        <span className="truncate">{ev.location_name} ({ev.area})</span>
                      </p>
                    </div>
                    <div className="shrink-0 space-y-1.5 text-right">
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
          </section>

          <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
            <h2 className="mb-4 text-sm font-semibold text-zinc-900">Aktivitas Terbaru</h2>
            <div className="space-y-3">
              {recent_activities.length === 0 ? (
                <p className="py-4 text-center text-xs text-zinc-500">Belum ada aktivitas tercatat.</p>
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
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-zinc-900">{act.title}</p>
                      <p className="mt-0.5 truncate text-xs text-zinc-500">{act.subtitle}</p>
                    </div>
                    <StatusBadge status={act.status} />
                  </div>
                ))
              )}
            </div>
          </section>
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
                    {ev.location_name} ({ev.area}) {ev.start_time ? `• ${formatTime(ev.start_time)}` : ''}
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
