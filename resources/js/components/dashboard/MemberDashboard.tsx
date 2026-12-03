import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  LogIn,
  MapPin,
} from 'lucide-react';
import { Attendance, ActivityReport, RoadshowEvent, Team, User } from '@/types';
import { EventCountdown } from '@/components/ui/EventCountdown';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatClockTime, formatTime } from '@/lib/format';

export type StatPeriod = 'weekly' | 'monthly' | 'yearly';

export interface MemberSummaryData {
  stat_period: StatPeriod;
  present_count: number;
  late_count: number;
  current_attendance: Attendance | null;
  teams: Team[];
  recent_attendances: Attendance[];
  recent_reports: ActivityReport[];
}

interface MemberDashboardProps {
  user: User;
  upcomingEvents: RoadshowEvent[];
  memberSummary: MemberSummaryData;
  statPeriod: StatPeriod;
  onStatPeriodChange: (period: StatPeriod) => void;
}

function getGreeting(hour: number): string {
  if (hour < 11) return 'Selamat Pagi';
  if (hour < 15) return 'Selamat Siang';
  if (hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export const MemberDashboard: React.FC<MemberDashboardProps> = ({
  user,
  upcomingEvents,
  memberSummary,
  statPeriod,
  onStatPeriodChange,
}) => {
  const navigate = useNavigate();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const greeting = getGreeting(now.getHours());
  const formattedDate = now.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const formattedTime = formatClockTime(now);

  const activeCheckIn = memberSummary.current_attendance;

  return (
    <div className="space-y-4">
      {/* Greeting & Live Clock Card */}
      <div className="rounded-2xl bg-zinc-900 text-white p-5 relative overflow-hidden shadow-md">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-red-600/25 blur-2xl" />
        <div className="relative flex flex-row items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-orange-400">{formattedDate}</p>
            <h1 className="text-lg sm:text-xl font-bold mt-0.5">
              {greeting}, {user.name}
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              {user.role?.display_name || 'Member'} {user.position ? `• ${user.position}` : ''}
            </p>
          </div>
          <div className="inline-flex shrink-0 items-center rounded-xl border border-zinc-700 bg-zinc-800/90 px-3.5 py-2 font-mono text-sm font-bold text-orange-300">
            {formattedTime}
          </div>
        </div>

        {/* Primary Check-In / Check-Out CTA */}
        <div className="relative mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/attendance?open=1')}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 active:scale-[0.99] px-4 py-3 text-sm font-bold text-white shadow-lg shadow-red-600/25 transition-all"
          >
            <Camera className="h-4 w-4" />
            {activeCheckIn ? 'Lanjutkan Check-Out' : 'Check-In Absensi'}
          </button>
          <Link
            to="/reports"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 px-4 py-3 text-xs font-semibold text-white transition-colors"
          >
            <ClipboardList className="h-4 w-4 text-orange-400" />
            Laporan Saya
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
        <h2 className="text-sm font-bold text-zinc-900">Team Saya</h2>
        {memberSummary.teams.length === 0 ? (
          <p className="mt-2 text-xs text-zinc-500">Akun Anda belum tergabung dalam team.</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {memberSummary.teams.map((team) => (
              <div key={team.id} className="rounded-xl border border-red-100 bg-red-50/60 px-3 py-2">
                <p className="text-xs font-semibold text-zinc-900">{team.name}</p>
                {team.area && <p className="mt-0.5 text-[11px] text-zinc-500">{team.area}</p>}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Attendance Summary + Weekly / Monthly / Yearly Filter */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-zinc-900">Ringkasan Kehadiran</h2>
          <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-0.5">
            {(
              [
                ['weekly', 'Mingguan'],
                ['monthly', 'Bulanan'],
                ['yearly', 'Tahunan'],
              ] as [StatPeriod, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onStatPeriodChange(key)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${statPeriod === key ? 'bg-red-600 text-white' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-800">Hadir</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-extrabold text-emerald-900 mt-1">{memberSummary.present_count}</p>
            <p className="text-[11px] text-emerald-700 mt-0.5">Absensi tercatat</p>
          </div>

          <div className="rounded-xl border border-orange-200 bg-orange-50/60 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-orange-800">Terlambat</span>
              <Clock className="h-4 w-4 text-orange-600" />
            </div>
            <p className="text-2xl font-extrabold text-orange-900 mt-1">{memberSummary.late_count}</p>
            <p className="text-[11px] text-orange-700 mt-0.5">&gt;15 menit dari jadwal</p>
          </div>
        </div>
      </div>

      {/* Upcoming Assigned Events */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-red-600" />
            Jadwal Event Mendatang
          </h2>
          <Link to="/events" className="text-xs font-semibold text-red-600">
            Lihat Semua
          </Link>
        </div>

        {upcomingEvents.length === 0 ? (
          <p className="text-xs text-zinc-500 py-3 text-center">Belum ada jadwal event yang ditugaskan.</p>
        ) : (
          <div className="space-y-2.5">
            {upcomingEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-3 flex items-start justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold text-red-600">{ev.event_date}</span>
                    <EventCountdown
                      eventDate={ev.event_date}
                      startTime={ev.start_time}
                      endTime={ev.end_time}
                      status={ev.status}
                      showSeconds
                    />
                  </div>
                  <p className="text-xs font-bold text-zinc-900 mt-1 truncate">{ev.name}</p>
                  <p className="text-[11px] text-zinc-500 flex items-center gap-1 mt-0.5 truncate">
                    <MapPin className="h-3 w-3 text-zinc-400 shrink-0" />
                    <span className="truncate">{ev.location_name}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/events?detail=${ev.id}`)}
                  className="shrink-0 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Own Attendance & Own Reports History */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-2.5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
              <LogIn className="h-4 w-4 text-orange-600" />
              Riwayat Absensi Saya
            </h2>
            <Link to="/attendance" className="text-xs font-semibold text-red-600">
              Detail
            </Link>
          </div>
          {memberSummary.recent_attendances.length === 0 ? (
            <p className="text-xs text-zinc-500 py-3 text-center">Belum ada riwayat absensi pribadi.</p>
          ) : (
            <div className="space-y-2">
              {memberSummary.recent_attendances.map((att) => (
                <div key={att.id} className="flex items-center justify-between rounded-xl border border-zinc-100 p-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-zinc-900 truncate">{att.event?.name || att.location_name}</p>
                    <p className="text-[11px] text-zinc-500">{att.attendance_date}</p>
                  </div>
                  <StatusBadge status={att.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-2.5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
              <ClipboardList className="h-4 w-4 text-emerald-600" />
              Laporan Saya
            </h2>
            <Link to="/reports" className="text-xs font-semibold text-red-600">
              Detail
            </Link>
          </div>
          {memberSummary.recent_reports.length === 0 ? (
            <p className="text-xs text-zinc-500 py-3 text-center">Belum ada laporan Motif27 pribadi.</p>
          ) : (
            <div className="space-y-2">
              {memberSummary.recent_reports.map((rep) => (
                <div key={rep.id} className="flex items-center justify-between rounded-xl border border-zinc-100 p-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-zinc-900 truncate">{rep.event_name}</p>
                    <p className="text-[11px] text-zinc-500">{rep.report_date}</p>
                  </div>
                  <StatusBadge status={rep.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
