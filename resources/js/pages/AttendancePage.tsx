import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useSearchParams } from 'react-router-dom';
import { Camera, CheckCircle2, Crosshair, Loader2, MapPin, Navigation, RefreshCw, ShieldAlert, Users, ZoomIn } from 'lucide-react';
import api from '@/lib/api';
import { Attendance, AttendanceMember, RoadshowEvent } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { FullscreenCameraOverlay } from '@/components/camera/FullscreenCameraOverlay';
import { ImageLightbox, LightboxOverlayInfo } from '@/components/ui/ImageLightbox';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { formatDateTime, formatTime } from '@/lib/format';

interface MemberStatus {
  team_member_id?: number | null;
  name: string;
  role: string;
  checked_in: boolean;
}

interface AttendancePageProps {
  modalOnly?: boolean;
  onDismiss?: () => void;
}

const GpsMapCameraPhoto: React.FC<{
  photoUrl?: string | null;
  type: 'CHECK-IN' | 'CHECK-OUT';
  attendance: Attendance;
  timestamp?: string | null;
  lat?: number | null;
  lng?: number | null;
  onPreview?: () => void;
}> = ({ photoUrl, type, attendance, timestamp, lat, lng, onPreview }) => {
  if (!photoUrl) {
    return (
      <div className="h-60 rounded-xl bg-zinc-100 flex items-center justify-center text-zinc-400 text-xs">
        Belum ada foto {type}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onPreview}
      className="group relative w-full text-left rounded-xl overflow-hidden border border-zinc-200 bg-zinc-950 cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-red-500"
    >
      <img
        src={photoUrl}
        alt={type}
        className="w-full h-64 object-cover transition-transform duration-200 group-hover:scale-[1.02]"
      />
      <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-zinc-950/75 px-2 py-1 text-[10px] font-semibold text-white opacity-90 group-hover:opacity-100 transition-opacity">
        <ZoomIn className="h-3 w-3" /> Perbesar
      </span>
      {/* Non-destructive GPS Map Camera Visual Overlay */}
      <div className="absolute inset-x-0 bottom-0 bg-zinc-950/80 backdrop-blur-[2px] text-white p-3 border-t-2 border-red-600">
        <div className="flex items-center justify-between gap-2 mb-1">
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${
              type === 'CHECK-IN' ? 'bg-red-600 text-white' : 'bg-orange-500 text-white'
            }`}
          >
            {type}
          </span>
          <span className="text-[10px] font-mono text-orange-300">
            {formatDateTime(timestamp)}
          </span>
        </div>
        <p className="text-[11px] font-bold truncate">
          {attendance.personnel_name} • {attendance.event?.name || attendance.location_name}
        </p>
        <p className="text-[10px] text-zinc-300 truncate">
          Team: {attendance.team?.name || '-'} | Dealer: {attendance.event?.dealer_record?.name || attendance.event?.dealer || '-'}
        </p>
        <p className="text-[10px] text-zinc-400 truncate mt-0.5">
          {attendance.location_name} ({attendance.area}) | GPS:{' '}
          {lat !== null && lat !== undefined && lng !== null && lng !== undefined
            ? `${lat.toFixed(6)}, ${lng.toFixed(6)}`
            : '-'}
        </p>
      </div>
    </button>
  );
};

export const AttendancePage: React.FC<AttendancePageProps> = ({ modalOnly = false, onDismiss }) => {
  const { user, hasPermission, hasRole } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const openedFromUrl = useRef(false);
  const openedFromModal = useRef(false);

  const canTagMembers = hasRole('super_admin', 'admin', 'pic');

  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [activeAttendance, setActiveAttendance] = useState<Attendance | null>(null);
  const [assignableEvents, setAssignableEvents] = useState<RoadshowEvent[]>([]);
  const [assignableEventsLoading, setAssignableEventsLoading] = useState(true);
  const [assignableEventsError, setAssignableEventsError] = useState<string | null>(null);
  const assignableEventsRequestRef = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(true);

  // Check-in Modal State
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [selectedEventObj, setSelectedEventObj] = useState<RoadshowEvent | null>(null);
  const [memberStatuses, setMemberStatuses] = useState<MemberStatus[]>([]);
  const [area, setArea] = useState('');
  const [locationName, setLocationName] = useState('');
  const [district, setDistrict] = useState('');
  const [taggedMembers, setTaggedMembers] = useState<AttendanceMember[]>([]);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Check-out Modal State
  const [checkOutTarget, setCheckOutTarget] = useState<Attendance | null>(null);
  const [checkOutGps, setCheckOutGps] = useState<{ lat: number; lng: number } | null>(null);
  const [checkOutPhoto, setCheckOutPhoto] = useState<File | null>(null);
  const [checkOutPreview, setCheckOutPreview] = useState<string | null>(null);
  const [checkOutNotes, setCheckOutNotes] = useState('');

  // Fullscreen Camera Overlay Mode ('check-in' | 'check-out' | null)
  const [cameraMode, setCameraMode] = useState<'check-in' | 'check-out' | null>(null);

  // Detail Modal & Lightbox
  const [detailTarget, setDetailTarget] = useState<Attendance | null>(null);
  const [lightboxData, setLightboxData] = useState<{
    src: string;
    alt: string;
    overlay: LightboxOverlayInfo;
  } | null>(null);

  const openPhotoLightbox = (
    att: Attendance,
    type: 'CHECK-IN' | 'CHECK-OUT',
    photoUrl?: string | null,
    timestamp?: string | null,
    lat?: number | null,
    lng?: number | null
  ) => {
    if (!photoUrl) return;
    setLightboxData({
      src: photoUrl,
      alt: `Foto ${type} ${att.personnel_name}`,
      overlay: {
        badge: type,
        badgeVariant: type === 'CHECK-OUT' ? 'orange' : 'red',
        timestamp: formatDateTime(timestamp),
        title: `${att.personnel_name} • ${att.event?.name || att.location_name}`,
        subtitle: `Team: ${att.team?.name || '-'} | Dealer: ${att.event?.dealer_record?.name || att.event?.dealer || '-'}`,
        locationLine: `${att.location_name} (${att.area}) | GPS: ${
          lat !== null && lat !== undefined && lng !== null && lng !== undefined
            ? `${lat.toFixed(6)}, ${lng.toFixed(6)}`
            : '-'
        }`,
      },
    });
  };

  const loadAssignableEvents = async () => {
    assignableEventsRequestRef.current?.abort();
    const controller = new AbortController();
    assignableEventsRequestRef.current = controller;
    setAssignableEventsLoading(true);
    setAssignableEventsError(null);

    try {
      const response = await api.get<{ data: RoadshowEvent[] }>('/events', {
        params: { all: true, attendance_ready: true },
        signal: controller.signal,
      });

      if (assignableEventsRequestRef.current !== controller) return;
      if (!Array.isArray(response.data?.data)) {
        throw new Error('Respons daftar event tidak valid.');
      }
      setAssignableEvents(response.data.data);
    } catch (error) {
      if (axios.isCancel(error)) return;
      if (assignableEventsRequestRef.current !== controller) return;

      setAssignableEvents([]);
      setAssignableEventsError(
        axios.isAxiosError<{ message?: string }>(error)
          ? error.response?.data?.message || 'Tidak dapat memuat event Roadshow.'
          : error instanceof Error ? error.message : 'Tidak dapat memuat event Roadshow.'
      );
    } finally {
      if (assignableEventsRequestRef.current === controller) {
        assignableEventsRequestRef.current = null;
        setAssignableEventsLoading(false);
      }
    }
  };

  const loadData = async () => {
    setLoading(true);
    void loadAssignableEvents();
    try {
      const [attRes, currentRes] = await Promise.all([
        api.get('/attendances'),
        api.get('/attendances/current'),
      ]);
      setAttendances(attRes.data.data || []);
      setActiveAttendance(currentRes.data.data || null);
    } catch {
      showToast('error', 'Gagal Memuat', 'Tidak dapat memuat data absensi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    return () => assignableEventsRequestRef.current?.abort();
  }, []);

  const openAttendanceModal = () => {
    if (activeAttendance) {
      if (checkOutPreview) URL.revokeObjectURL(checkOutPreview);
      setCheckOutTarget(activeAttendance);
      setCheckOutPhoto(null);
      setCheckOutPreview(null);
      setCheckOutNotes('');
      setCheckOutGps(null);
      captureGps(setCheckOutGps);
      return;
    }

    resetCheckInForm();
    setGps(null);
    setCheckInOpen(true);
    void loadAssignableEvents();
    captureGps(setGps);
  };

  useEffect(() => {
    if (modalOnly) return;

    const handleOpenAttendanceModal = () => openAttendanceModal();
    window.addEventListener('open-attendance-modal', handleOpenAttendanceModal);
    return () => window.removeEventListener('open-attendance-modal', handleOpenAttendanceModal);
  }, [modalOnly, activeAttendance, checkOutPreview, photoPreview]);

  useEffect(() => {
    if (searchParams.get('open') !== '1') {
      openedFromUrl.current = false;
      return;
    }
    if (loading || openedFromUrl.current) return;

    openedFromUrl.current = true;
    openAttendanceModal();
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('open');
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, loading, activeAttendance]);

  useEffect(() => {
    if (!modalOnly || loading || openedFromModal.current) return;

    openedFromModal.current = true;
    openAttendanceModal();
  }, [modalOnly, loading, activeAttendance]);

  const closeCheckInModal = () => {
    setCheckInOpen(false);
    if (modalOnly) onDismiss?.();
  };

  const closeCheckOutModal = () => {
    setCheckOutTarget(null);
    if (modalOnly) onDismiss?.();
  };

  const resetCheckInForm = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setSelectedEventId('');
    setSelectedEventObj(null);
    setMemberStatuses([]);
    setArea('');
    setLocationName('');
    setDistrict('');
    setTaggedMembers([]);
    setPhotoFile(null);
    setPhotoPreview(null);
    setGps(null);
    setNotes('');
    setGpsError(null);
  };

  const captureGps = (setter: (val: { lat: number; lng: number }) => void) => {
    if (!navigator.geolocation) {
      setGpsError('Browser tidak mendukung Geolocation.');
      showToast('error', 'GPS Tidak Didukung', 'Browser Anda tidak mendukung Geolocation.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setter({
          lat: Number(pos.coords.latitude.toFixed(7)),
          lng: Number(pos.coords.longitude.toFixed(7)),
        });
        setGpsLoading(false);
        showToast('success', 'GPS Terkunci', 'Koordinat lokasi saat ini berhasil diambil.');
      },
      (err) => {
        setGpsLoading(false);
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Izin GPS ditolak. Aktifkan lokasi browser.'
            : 'Gagal mengambil koordinat GPS.';
        setGpsError(msg);
        showToast('error', 'Gagal Mengambil GPS', msg);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleEventChange = async (evIdStr: string) => {
    setSelectedEventId(evIdStr);
    setSelectedEventObj(null);
    setMemberStatuses([]);
    setArea('');
    setLocationName('');
    setDistrict('');
    setTaggedMembers([]);
    setNotes('');

    if (!evIdStr) return;

    try {
      const res = await api.get(`/events/${evIdStr}/attendance-status`);
      const ev: RoadshowEvent = res.data.event;
      const members: MemberStatus[] = res.data.members || [];

      setSelectedEventObj(ev);
      setMemberStatuses(members);
      setArea(ev.area || '');
      setLocationName(ev.location_name || '');
      setDistrict(ev.district || '');

      if (canTagMembers) {
        setTaggedMembers(
          members.filter((m) => !m.checked_in).map((m) => ({
            team_member_id: m.team_member_id ?? null,
            name: m.name,
            role: m.role,
          }))
        );
      }
    } catch {
      showToast('error', 'Gagal', 'Tidak dapat memuat status anggota event.');
    }
  };

  const toggleMember = (member: AttendanceMember) => {
    if (!canTagMembers) return;
    setTaggedMembers((prev) => {
      const exists = prev.some((m) => m.name === member.name && m.role === member.role);
      if (exists) return prev.filter((m) => !(m.name === member.name && m.role === member.role));
      return [...prev, member];
    });
  };

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || !selectedEventObj) {
      showToast('warning', 'Pilih Event', 'Pilih event yang sedang berlangsung sebelum check-in.');
      return;
    }
    if (!gps || !photoFile) {
      showToast('warning', 'Lengkapi Data', 'Koordinat GPS dan foto kamera wajib diambil.');
      return;
    }
    if (canTagMembers && taggedMembers.length === 0) {
      showToast('warning', 'Tag Anggota Team', 'PIC wajib memilih minimal satu anggota team yang hadir.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('roadshow_event_id', selectedEventId);
      if (selectedEventObj?.team_id) fd.append('team_id', String(selectedEventObj.team_id));
      fd.append('area', area);
      fd.append('location_name', locationName);
      fd.append('district', district);
      fd.append('latitude', String(gps.lat));
      fd.append('longitude', String(gps.lng));
      fd.append('photo', photoFile);
      if (canTagMembers) {
        fd.append('members', JSON.stringify(taggedMembers));
      }
      fd.append('client_reported_at', new Date().toISOString());
      if (notes) fd.append('notes', notes);

      const response = await api.post('/attendances/check-in', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      showToast('success', 'Check-In Berhasil', 'Absensi & foto kamera tersimpan.');
      setActiveAttendance(response.data.data || null);
      window.dispatchEvent(new Event('attendance-status-changed'));
      setCheckInOpen(false);
      resetCheckInForm();
      loadData();
      if (modalOnly) onDismiss?.();
    } catch (err: any) {
      showToast('error', 'Check-In Gagal', err.response?.data?.message || 'Terjadi kesalahan saat check-in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkOutTarget || !checkOutGps || !checkOutPhoto) {
      showToast('warning', 'Lengkapi Data', 'GPS dan foto kamera check-out wajib diambil.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('latitude', String(checkOutGps.lat));
      fd.append('longitude', String(checkOutGps.lng));
      fd.append('photo', checkOutPhoto);
      if (checkOutNotes) fd.append('notes', checkOutNotes);

      await api.post(`/attendances/${checkOutTarget.id}/check-out`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      showToast('success', 'Check-Out Berhasil', 'Absensi selesai dicatat.');
      if (checkOutPreview) URL.revokeObjectURL(checkOutPreview);
      setCheckOutTarget(null);
      setActiveAttendance(null);
      window.dispatchEvent(new Event('attendance-status-changed'));
      setCheckOutPhoto(null);
      setCheckOutPreview(null);
      setCheckOutNotes('');
      loadData();
      if (modalOnly) onDismiss?.();
    } catch (err: any) {
      showToast('error', 'Check-Out Gagal', err.response?.data?.message || 'Terjadi kesalahan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className={modalOnly ? 'hidden' : 'space-y-5'}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Absensi Lapangan</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Wajib kamera langsung perangkat, validasi GPS, dan tampilan overlay GPS Map Camera pada detail foto.
          </p>
        </div>
        {hasPermission('attendance.submit') && (
          <button
            type="button"
            onClick={openAttendanceModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors shadow-xs"
          >
            <Camera className="h-4 w-4" />
            {activeAttendance ? 'Lanjutkan Check-Out' : 'Check-In Event'}
          </button>
        )}
      </div>

      {loading ? (
        <SkeletonTable rows={5} />
      ) : attendances.length === 0 ? (
        <EmptyState
          icon={Camera}
          title="Belum ada data absensi"
          description="Lakukan check-in event untuk mencatat kehadiran team di lokasi roadshow."
        />
      ) : (
        <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600 font-semibold">
                <tr>
                  <th className="px-4 py-3">Tanggal & Event</th>
                  <th className="px-4 py-3">Team & Penanggung Jawab</th>
                  <th className="px-4 py-3">Lokasi & Jarak GPS</th>
                  <th className="px-4 py-3">Check-In / Out</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {attendances.map((att) => (
                  <tr key={att.id} className="hover:bg-zinc-50/70">
                    <td className="px-4 py-3.5">
                      <span className="text-[11px] font-semibold text-red-600">{att.attendance_date}</span>
                      <p className="font-semibold text-zinc-900 mt-0.5">{att.event?.name || att.location_name}</p>
                      <p className="text-[11px] text-zinc-500">{att.event?.event_code}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-zinc-900">{att.team?.name || '-'}</p>
                      <p className="text-[11px] text-zinc-500">PIC Absen: {att.personnel_name}</p>
                      <p className="text-[11px] text-zinc-500 inline-flex items-center gap-1 mt-0.5">
                        <Users className="h-3 w-3" /> {att.members?.length ?? 0} anggota hadir
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-zinc-800">{att.location_name}</p>
                      <p className="text-[11px] text-zinc-500">
                        {att.area} {att.district ? `• Kec. ${att.district}` : ''}
                      </p>
                      {att.check_in_distance_meters !== null && att.check_in_distance_meters !== undefined && (
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold mt-0.5 ${
                            att.check_in_distance_meters <= 300 ? 'text-emerald-700' : 'text-orange-600'
                          }`}
                        >
                          <Navigation className="h-3 w-3" />
                          Jarak {att.check_in_distance_meters >= 1000
                            ? `${(att.check_in_distance_meters / 1000).toFixed(1)} km`
                            : `${Math.round(att.check_in_distance_meters)} m`} dari titik event
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <p className="text-zinc-800">
                        In:{' '}
                        <span className="font-semibold">
                          {formatTime(att.check_in_at)}
                        </span>
                      </p>
                      <p className="text-zinc-500 mt-0.5">
                        Out:{' '}
                        <span className="font-semibold">
                          {formatTime(att.check_out_at)}
                        </span>
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={att.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailTarget(att)}
                        className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        Detail Foto
                      </button>
                      {att.status === 'checked_in' && hasPermission('attendance.submit') && (
                        <button
                          type="button"
                          onClick={() => {
                            if (checkOutPreview) URL.revokeObjectURL(checkOutPreview);
                            setCheckOutTarget(att);
                            setCheckOutPhoto(null);
                            setCheckOutPreview(null);
                            setCheckOutNotes('');
                            captureGps(setCheckOutGps);
                          }}
                          className="rounded-lg bg-orange-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                        >
                          Check-Out
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      </div>

      <Modal
        open={modalOnly && loading}
        onClose={() => onDismiss?.()}
        title="Menyiapkan Absensi"
        maxWidth="md"
      >
        <div role="status" className="flex items-center justify-center gap-3 py-5 text-sm text-zinc-600">
          <Loader2 className="h-5 w-5 animate-spin text-red-600" />
          Memuat status absensi Anda...
        </div>
      </Modal>

      {/* Check-In Modal */}
      <Modal
        open={checkInOpen}
        onClose={closeCheckInModal}
        disableClose={cameraMode !== null || submitting}
        title="Check-In Absensi Roadshow"
        subtitle="Nama personil otomatis mengikuti akun login dan foto diambil langsung dari kamera."
        maxWidth="2xl"
      >
        <form onSubmit={handleCheckIn} className="space-y-4">
          <div className="rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-800 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>Hanya event yang sedang berlangsung dan ditugaskan kepada Anda yang dapat dipilih. Setiap akun check-in satu kali per event.</span>
          </div>

          <div>
            {assignableEventsLoading ? (
              <div role="status" className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-3 text-xs text-zinc-600">
                <Loader2 className="h-4 w-4 animate-spin text-red-600" />
                Memuat event Roadshow...
              </div>
            ) : assignableEventsError ? (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                <span>{assignableEventsError}</span>
                <button
                  type="button"
                  onClick={() => void loadAssignableEvents()}
                  className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 font-semibold text-red-700"
                >
                  Coba Lagi
                </button>
              </div>
            ) : assignableEvents.length === 0 ? (
              <div role="status" className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-3 text-xs text-zinc-500">
                Belum ada event Roadshow yang dapat dipilih saat ini.
              </div>
            ) : (
              <SearchableSelect
                label="Pilih Event Roadshow *"
                required
                value={selectedEventId}
                placeholder="Cari event yang berlangsung..."
                options={assignableEvents.map((ev) => ({
                  value: String(ev.id),
                  label: `[${ev.event_date}] ${ev.name} (${ev.team_display_name})`,
                }))}
                onChange={(value) => handleEventChange(value)}
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Nama Personil (Akun Login)</label>
              <input
                type="text"
                readOnly
                value={user?.name || ''}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-100 px-3 py-2 text-sm text-zinc-700 cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Team & Dealer</label>
              <input
                type="text"
                readOnly
                value={
                  selectedEventObj
                    ? `${selectedEventObj.team_display_name} • ${selectedEventObj.dealer_record?.name || selectedEventObj.dealer || '-'}`
                    : '-'
                }
                className="w-full rounded-xl border border-zinc-200 bg-zinc-100 px-3 py-2 text-sm text-zinc-700"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Area *</label>
              <input
                type="text"
                required
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Lokasi *</label>
              <input
                type="text"
                required
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Real-time Team Member Status */}
          {canTagMembers && selectedEventObj && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-zinc-800">Anggota yang sudah check-in</p>
                <span className="text-[11px] text-zinc-500">Hijau = Sudah Check-In • Abu-abu = Belum</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {memberStatuses.filter((member) => member.checked_in).map((m, idx) => (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                      m.checked_in
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                        : 'bg-zinc-100 border-zinc-200 text-zinc-500'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${m.checked_in ? 'bg-emerald-500' : 'bg-zinc-400'}`} />
                    {m.name} ({m.role})
                  </span>
                ))}
              </div>

              {canTagMembers && (
                <div className="pt-2 border-t border-zinc-200/80">
                  <p className="text-xs font-semibold text-zinc-800 mb-1.5">
                    Tag Anggota Hadir (Khusus PIC/Admin): {taggedMembers.length} dipilih
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {memberStatuses.filter((member) => !member.checked_in).map((m, idx) => {
                      const active = taggedMembers.some((t) => t.name === m.name);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => toggleMember({ team_member_id: m.team_member_id, name: m.name, role: m.role })}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'border-red-600 bg-red-600 text-white'
                              : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                          }`}
                        >
                          {m.name} ({m.role})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* GPS Capture */}
          <div className="flex items-center justify-between rounded-xl border border-zinc-200 p-3">
            <div className="text-xs">
              <p className="font-semibold text-zinc-800 flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-red-600" />
                Koordinat GPS Check-In
              </p>
              <p className="text-zinc-500 mt-0.5">
                {gps ? `${gps.lat.toFixed(6)}, ${gps.lng.toFixed(6)}` : gpsError || 'Belum ada koordinat'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => captureGps(setGps)}
              disabled={gpsLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {gpsLoading ? 'Mencari...' : 'Ambil GPS'}
            </button>
          </div>

          {/* Step 1 -> Step 2 Trigger: Ambil Gambar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-zinc-700">Foto Kamera Langsung *</label>
              <span className="text-[11px] text-zinc-400">Wajib kamera langsung (tanpa galeri)</span>
            </div>

            {photoPreview ? (
              <div className="space-y-2">
                <div className="relative rounded-xl overflow-hidden border border-zinc-200 bg-zinc-950">
                  <img src={photoPreview} alt="Preview Check-In" className="w-full h-56 object-cover" />
                  <div className="absolute inset-x-0 bottom-0 bg-zinc-950/80 backdrop-blur-[2px] text-white p-2.5 border-t-2 border-red-600 text-[10px]">
                    <p className="font-bold truncate">
                      {user?.name} • {selectedEventObj?.name || locationName || 'Event Roadshow'}
                    </p>
                    <p className="text-zinc-300 truncate">
                      {locationName || '-'} ({area || '-'}) | GPS:{' '}
                      {gps ? `${gps.lat.toFixed(6)}, ${gps.lng.toFixed(6)}` : '-'}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setCameraMode('check-in')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Ambil Gambar Ulang
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-6 flex flex-col items-center justify-center text-center gap-3">
                <Camera className="h-7 w-7 text-zinc-400" />
                <div>
                  <p className="text-xs font-semibold text-zinc-700">Belum ada foto check-in</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Klik tombol di bawah untuk membuka kamera fullscreen perangkat.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCameraMode('check-in')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors"
                >
                  <Camera className="h-4 w-4" /> Ambil Gambar
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Catatan (Opsional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
            <button
              type="button"
              onClick={closeCheckInModal}
              disabled={submitting}
              className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !photoFile || !gps}
              className="rounded-xl bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitting ? 'Mengunggah...' : 'Submit Check-In'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Check-Out Modal */}
      <Modal
        open={!!checkOutTarget}
        onClose={closeCheckOutModal}
        disableClose={cameraMode !== null || submitting}
        title="Check-Out Absensi"
        subtitle={checkOutTarget?.event?.name || checkOutTarget?.location_name}
        maxWidth="lg"
      >
        <form onSubmit={handleCheckOut} className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-zinc-200 p-3">
            <div className="text-xs">
              <p className="font-semibold text-zinc-800">Koordinat GPS Check-Out</p>
              <p className="text-zinc-500 mt-0.5">
                {checkOutGps ? `${checkOutGps.lat.toFixed(6)}, ${checkOutGps.lng.toFixed(6)}` : gpsError || 'Belum terkunci'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => captureGps(setCheckOutGps)}
              disabled={gpsLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Crosshair className="h-3.5 w-3.5" /> {gpsLoading ? 'Mencari...' : 'Ambil GPS'}
            </button>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-zinc-700">Foto Kamera Check-Out *</label>
            {checkOutPreview ? (
              <div className="space-y-2">
                <div className="relative rounded-xl overflow-hidden border border-zinc-200 bg-zinc-950">
                  <img src={checkOutPreview} alt="Preview Check-Out" className="w-full h-56 object-cover" />
                  <div className="absolute inset-x-0 bottom-0 bg-zinc-950/80 backdrop-blur-[2px] text-white p-2.5 border-t-2 border-orange-500 text-[10px]">
                    <p className="font-bold truncate">
                      {user?.name} • {checkOutTarget?.event?.name || checkOutTarget?.location_name}
                    </p>
                    <p className="text-zinc-300 truncate">
                      GPS: {checkOutGps ? `${checkOutGps.lat.toFixed(6)}, ${checkOutGps.lng.toFixed(6)}` : '-'}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setCameraMode('check-out')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Ambil Gambar Ulang
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-6 flex flex-col items-center justify-center text-center gap-3">
                <Camera className="h-7 w-7 text-zinc-400" />
                <div>
                  <p className="text-xs font-semibold text-zinc-700">Belum ada foto check-out</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Klik tombol di bawah untuk membuka kamera fullscreen perangkat.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCameraMode('check-out')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 transition-colors"
                >
                  <Camera className="h-4 w-4" /> Ambil Gambar
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Catatan Akhir</label>
            <input
              type="text"
              value={checkOutNotes}
              onChange={(e) => setCheckOutNotes(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeCheckOutModal}
              disabled={submitting}
              className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !checkOutPhoto || !checkOutGps}
              className="rounded-xl bg-orange-600 px-5 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitting ? 'Memproses...' : 'Selesaikan Check-Out'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Fullscreen Camera Overlay (renders on top of Check-In / Check-Out Modal) */}
      <FullscreenCameraOverlay
        open={cameraMode !== null}
        mode={cameraMode === 'check-out' ? 'CHECK-OUT' : 'CHECK-IN'}
        eventName={
          cameraMode === 'check-out'
            ? checkOutTarget?.event?.name || checkOutTarget?.location_name || 'Check-Out Roadshow'
            : selectedEventObj?.name || 'Check-In Roadshow'
        }
        locationLabel={
          cameraMode === 'check-out'
            ? `${checkOutTarget?.location_name || '-'} (${checkOutTarget?.area || '-'})`
            : `${locationName || '-'} (${area || '-'})`
        }
        personnelName={user?.name || '-'}
        gps={cameraMode === 'check-out' ? checkOutGps : gps}
        gpsLoading={gpsLoading}
        gpsError={gpsError}
        onRefreshGps={() => captureGps(cameraMode === 'check-out' ? setCheckOutGps : setGps)}
        onUsePhoto={(file, url) => {
          if (cameraMode === 'check-out') {
            if (checkOutPreview) URL.revokeObjectURL(checkOutPreview);
            setCheckOutPhoto(file);
            setCheckOutPreview(url);
          } else {
            if (photoPreview) URL.revokeObjectURL(photoPreview);
            setPhotoFile(file);
            setPhotoPreview(url);
          }
          setCameraMode(null);
        }}
        onCancel={() => setCameraMode(null)}
      />

      {/* Detail Foto with Non-Destructive GPS Map Camera Overlay */}
      <Modal
        open={!!detailTarget}
        onClose={() => setDetailTarget(null)}
        disableClose={!!lightboxData}
        title="Detail Bukti Absensi: GPS Map Camera Overlay"
        subtitle={detailTarget?.event?.name}
        maxWidth="2xl"
      >
        {detailTarget && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <p className="font-bold text-zinc-900 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Foto Check-In
                </p>
                <GpsMapCameraPhoto
                  photoUrl={detailTarget.check_in_photo_url}
                  type="CHECK-IN"
                  attendance={detailTarget}
                  timestamp={detailTarget.check_in_at}
                  lat={detailTarget.check_in_lat}
                  lng={detailTarget.check_in_lng}
                  onPreview={() =>
                    openPhotoLightbox(
                      detailTarget,
                      'CHECK-IN',
                      detailTarget.check_in_photo_url,
                      detailTarget.check_in_at,
                      detailTarget.check_in_lat,
                      detailTarget.check_in_lng
                    )
                  }
                />
              </div>

              <div className="space-y-2">
                <p className="font-bold text-zinc-900 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-orange-600" /> Foto Check-Out
                </p>
                <GpsMapCameraPhoto
                  photoUrl={detailTarget.check_out_photo_url}
                  type="CHECK-OUT"
                  attendance={detailTarget}
                  timestamp={detailTarget.check_out_at}
                  lat={detailTarget.check_out_lat}
                  lng={detailTarget.check_out_lng}
                  onPreview={() =>
                    openPhotoLightbox(
                      detailTarget,
                      'CHECK-OUT',
                      detailTarget.check_out_photo_url,
                      detailTarget.check_out_at,
                      detailTarget.check_out_lat,
                      detailTarget.check_out_lng
                    )
                  }
                />
              </div>
            </div>

            {hasRole('member') ? null : <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3">
              <p className="font-semibold text-zinc-800 mb-1.5">Anggota Hadir ({detailTarget.members?.length ?? 0}):</p>
              <div className="flex flex-wrap gap-1.5">
                {detailTarget.members?.map((m, i) => (
                  <span key={i} className="rounded-md bg-white border border-zinc-200 px-2 py-0.5 text-[11px]">
                    {m.name} ({m.role || 'Crew'})
                  </span>
                ))}
              </div>
            </div>}
          </div>
        )}
      </Modal>

      <ImageLightbox
        open={!!lightboxData}
        src={lightboxData?.src || ''}
        alt={lightboxData?.alt || 'Preview Foto Absensi'}
        overlay={lightboxData?.overlay}
        onClose={() => setLightboxData(null)}
      />
    </>
  );
};
