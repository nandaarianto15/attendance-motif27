import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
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
import { Modal } from '@/components/ui/Modal';
import { RoadshowEventDetails } from '@/components/events/RoadshowEventDetails';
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
  const [now, setNow] = useState(() => new Date());
  const [eventsModalOpen, setEventsModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<RoadshowEvent | null>(null);
  const [activeEventSlide, setActiveEventSlide] = useState(0);
  const eventCarouselRef = useRef<HTMLDivElement | null>(null);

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
  const sortedUpcomingEvents = [...upcomingEvents]
    .sort((first, second) =>
      first.event_date.localeCompare(second.event_date) ||
      (first.start_time || '').localeCompare(second.start_time || '')
    );
  const displayedEvents = sortedUpcomingEvents.slice(0, 5);
  const openAttendanceModal = () => window.dispatchEvent(new Event('open-attendance-modal'));

  useEffect(() => {
    setActiveEventSlide(0);
    eventCarouselRef.current?.scrollTo({ left: 0 });
  }, [upcomingEvents]);

  const updateActiveEventSlide = () => {
    const carousel = eventCarouselRef.current;
    if (!carousel) return;

    const carouselLeft = carousel.getBoundingClientRect().left;
    const slides = Array.from(carousel.children) as HTMLElement[];
    let nearestSlide = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;

    slides.forEach((slide, index) => {
      const distance = Math.abs(slide.getBoundingClientRect().left - carouselLeft);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestSlide = index;
      }
    });

    setActiveEventSlide((current) => current === nearestSlide ? current : nearestSlide);
  };

  const scrollToEventSlide = (index: number) => {
    const carousel = eventCarouselRef.current;
    const slide = carousel?.children[index] as HTMLElement | undefined;
    if (!carousel || !slide) return;

    carousel.scrollTo({
      left: carousel.scrollLeft + slide.getBoundingClientRect().left - carousel.getBoundingClientRect().left,
      behavior: 'smooth',
    });
  };

  const renderEventCard = (event: RoadshowEvent, showDetailsButton = false) => (
    <div
      key={event.id}
      className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-3 flex items-start justify-between gap-2.5"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-semibold text-red-600">{event.event_date}</span>
          <EventCountdown
            eventDate={event.event_date}
            startTime={event.start_time}
            endTime={event.end_time}
            status={event.status}
            showSeconds
          />
        </div>
        <p className="text-xs font-bold text-zinc-900 mt-1">{event.name}</p>
        <p className="text-[11px] text-zinc-500 flex items-center gap-1 mt-0.5">
          <MapPin className="h-3 w-3 text-zinc-400 shrink-0" />
          <span>{event.location_name}</span>
        </p>
        {showDetailsButton && (
          <p className="mt-1 text-[11px] text-zinc-500">
            {event.start_time || '--:--'} – {event.end_time || '--:--'} · {event.team_display_name}
          </p>
        )}
      </div>
      {showDetailsButton && (
        <button
          type="button"
          onClick={() => setSelectedEvent(event)}
          aria-label={`Lihat detail ${event.name}`}
          className="shrink-0 rounded-lg border border-zinc-200 bg-white p-2 text-zinc-700"
        >
          <Eye className="h-4 w-4" />
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-zinc-900 text-white p-5 relative overflow-hidden shadow-md">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-red-600/25 blur-2xl" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-orange-400">{formattedDate}</p>
            <h1 className="text-lg sm:text-xl font-bold mt-0.5">
              {greeting}, {user.name}
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              {user.role?.display_name || 'Member'} {user.position ? `• ${user.position}` : ''}
            </p>
          </div>
          <div className="inline-flex shrink-0 items-center rounded-xl border border-zinc-700 bg-zinc-800/90 px-3 py-2 font-mono text-sm font-bold text-orange-300">
            {formattedTime}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-red-600" />
            Jadwal Event Mendatang
          </h2>
          <button
            type="button"
            onClick={() => setEventsModalOpen(true)}
            className="min-h-10 rounded-lg px-2 text-xs font-semibold text-red-600"
          >
            Lihat Semua
          </button>
        </div>

        {displayedEvents.length === 0 ? (
          <p className="text-xs text-zinc-500 py-3 text-center">Belum ada jadwal event yang ditugaskan.</p>
        ) : (
          <>
            <div
              ref={eventCarouselRef}
              onScroll={updateActiveEventSlide}
              role="region"
              aria-label="Carousel jadwal event mendatang"
              tabIndex={0}
              className="scrollbar-none flex min-w-0 snap-x snap-mandatory gap-3 overflow-x-auto overscroll-contain touch-pan-x"
            >
              {displayedEvents.map((event, index) => (
                <div
                  key={event.id}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`Event ${index + 1} dari ${displayedEvents.length}`}
                  className="w-full shrink-0 snap-start"
                >
                  {renderEventCard(event, true)}
                </div>
              ))}
            </div>
            {displayedEvents.length > 1 && (
              <div className="flex items-center justify-center gap-1" aria-label="Posisi slide event">
                {displayedEvents.map((event, index) => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => scrollToEventSlide(index)}
                    aria-label={`Tampilkan event ${index + 1} dari ${displayedEvents.length}`}
                    aria-current={activeEventSlide === index ? 'true' : undefined}
                    className="flex h-2 w-2 items-center justify-center rounded-full pt-[4.6px]"
                  >
                    <span
                      className={`block h-1.5 w-1.5 rounded-full transition-colors ${
                        activeEventSlide === index ? 'bg-red-600' : 'bg-zinc-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={openAttendanceModal}
          className="min-h-16 w-full inline-flex items-center justify-center gap-3 rounded-2xl bg-red-600 hover:bg-red-700 active:scale-[0.99] px-5 py-4 text-base font-bold text-white shadow-lg shadow-red-600/25 transition-all"
        >
          <Camera className="h-6 w-6" />
          {activeCheckIn ? 'Check-Out Sekarang' : 'Check-In Sekarang'}
        </button>
        <Link
          to="/reports"
          className="min-h-16 w-full inline-flex items-center justify-center gap-3 rounded-2xl border border-zinc-200 bg-white px-5 py-4 text-sm font-bold text-zinc-800 shadow-xs"
        >
          <ClipboardList className="h-5 w-5 text-orange-500" />
          Buka Laporan Saya
        </Link>
      </div>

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


      <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-2.5 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
            <LogIn className="h-4 w-4 text-orange-600" />
            Riwayat Absensi Saya
          </h2>
          <Link to="/attendance" className="min-h-10 inline-flex items-center px-2 text-xs font-semibold text-red-600">
            Detail
          </Link>
        </div>
        {memberSummary.recent_attendances.length === 0 ? (
          <p className="text-xs text-zinc-500 py-3 text-center">Belum ada riwayat absensi pribadi.</p>
        ) : (
          <div className="space-y-2">
            {memberSummary.recent_attendances.slice(0, 5).map((attendance) => (
              <div key={attendance.id} className="flex items-center justify-between rounded-xl border border-zinc-100 p-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-zinc-900 truncate">{attendance.event?.name || attendance.location_name}</p>
                  <p className="text-[11px] text-zinc-500">{attendance.attendance_date} · {formatTime(attendance.check_in_at)}</p>
                </div>
                <StatusBadge status={attendance.status} />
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
          <Link to="/reports" className="min-h-10 inline-flex items-center px-2 text-xs font-semibold text-red-600">
            Semua
          </Link>
        </div>
        {memberSummary.recent_reports.length === 0 ? (
          <p className="text-xs text-zinc-500 py-3 text-center">Belum ada laporan Motif27 pribadi.</p>
        ) : (
          <div className="space-y-2">
            {memberSummary.recent_reports.slice(0, 5).map((report) => (
              <div key={report.id} className="flex items-center justify-between rounded-xl border border-zinc-100 p-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-zinc-900 truncate">{report.event_name}</p>
                  <p className="text-[11px] text-zinc-500">{report.report_date}</p>
                </div>
                <StatusBadge status={report.status} />
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={eventsModalOpen}
        onClose={() => setEventsModalOpen(false)}
        title="Jadwal Event Mendatang"
        subtitle="Semua jadwal event yang ditugaskan kepada Anda."
        maxWidth="xl"
      >
        {sortedUpcomingEvents.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500">Belum ada jadwal event yang ditugaskan.</p>
        ) : (
          <div className="space-y-2.5">
            {sortedUpcomingEvents.map((event) => renderEventCard(event, true))}
          </div>
        )}
      </Modal>

      <Modal
        open={selectedEvent !== null}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent?.name || 'Detail Event'}
        subtitle={selectedEvent ? `${selectedEvent.event_code} • ${selectedEvent.event_date}` : undefined}
        maxWidth="2xl"
      >
        {selectedEvent && (
          <RoadshowEventDetails
            event={selectedEvent}
            showPersonnel={false}
            mapDraggable={false}
            showGoogleMapsLink
          />
        )}
      </Modal>
    </div>
  );
};
