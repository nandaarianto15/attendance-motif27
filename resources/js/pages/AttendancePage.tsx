import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, Crosshair, MapPin, Navigation, ShieldAlert, Users } from 'lucide-react';
import api from '@/lib/api';
import { Attendance, AttendanceMember, RoadshowEvent } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';

export const AttendancePage: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();

  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [events, setEvents] = useState<RoadshowEvent[]>([]);
  const [loading, setLoading] = useState(true);

  // Check-in Modal
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [area, setArea] = useState('');
  const [locationName, setLocationName] = useState('');
  const [district, setDistrict] = useState('');
  const [personnelName, setPersonnelName] = useState(user?.name || '');
  const [taggedMembers, setTaggedMembers] = useState<AttendanceMember[]>([]);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Check-out Modal
  const [checkOutTarget, setCheckOutTarget] = useState<Attendance | null>(null);
  const [checkOutGps, setCheckOutGps] = useState<{ lat: number; lng: number } | null>(null);
  const [checkOutPhoto, setCheckOutPhoto] = useState<File | null>(null);
  const [checkOutPreview, setCheckOutPreview] = useState<string | null>(null);
  const [checkOutNotes, setCheckOutNotes] = useState('');

  // Detail Modal
  const [detailTarget, setDetailTarget] = useState<Attendance | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [attRes, evRes] = await Promise.all([
        api.get('/attendances'),
        api.get('/events', { params: { all: true } }),
      ]);
      setAttendances(attRes.data.data || []);
      setEvents(evRes.data.data || []);
    } catch {
      showToast('error', 'Gagal Memuat', 'Tidak dapat memuat data absensi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const captureGps = (setter: (val: { lat: number; lng: number }) => void) => {
    if (!navigator.geolocation) {
      showToast('error', 'GPS Tidak Didukung', 'Browser Anda tidak mendukung Geolocation.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setter({
          lat: Number(pos.coords.latitude.toFixed(7)),
          lng: Number(pos.coords.longitude.toFixed(7)),
        });
        setGpsLoading(false);
        showToast('success', 'GPS Terkunci', 'Koordinat lokasi saat ini berhasil diambil.');
      },
      () => {
        setGpsLoading(false);
        showToast('error', 'Gagal Mengambil GPS', 'Pastikan izin lokasi browser aktif.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleEventChange = (evIdStr: string) => {
    setSelectedEventId(evIdStr);
    const ev = events.find((e) => e.id === Number(evIdStr));
    if (ev) {
      setArea(ev.area);
      setLocationName(ev.location_name);
      setDistrict(ev.district || '');
      const pool: AttendanceMember[] =
        ev.personnel?.map((p) => ({
          team_member_id: p.team_member_id ?? null,
          name: p.name,
          role: p.role,
        })) ?? [];
      setTaggedMembers(pool);
    }
  };

  const toggleMember = (member: AttendanceMember) => {
    setTaggedMembers((prev) => {
      const exists = prev.some((m) => m.name === member.name && m.role === member.role);
      if (exists) return prev.filter((m) => !(m.name === member.name && m.role === member.role));
      return [...prev, member];
    });
  };

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gps || !photoFile) {
      showToast('warning', 'Lengkapi Data', 'Koordinat GPS dan foto absensi wajib diisi.');
      return;
    }
    if (taggedMembers.length === 0) {
      showToast('warning', 'Tag Anggota Team', 'Pilih minimal satu anggota team yang hadir.');
      return;
    }

    setSubmitting(true);
    try {
      const ev = events.find((item) => item.id === Number(selectedEventId));
      const fd = new FormData();
      fd.append('roadshow_event_id', selectedEventId);
      if (ev?.team_id) fd.append('team_id', String(ev.team_id));
      fd.append('area', area);
      fd.append('location_name', locationName);
      fd.append('district', district);
      fd.append('personnel_name', personnelName);
      fd.append('latitude', String(gps.lat));
      fd.append('longitude', String(gps.lng));
      fd.append('photo', photoFile);
      fd.append('members', JSON.stringify(taggedMembers));
      fd.append('client_reported_at', new Date().toISOString());
      if (notes) fd.append('notes', notes);

      await api.post('/attendances/check-in', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      showToast('success', 'Check-In Berhasil', 'Absensi & foto timestamp overlay tersimpan.');
      setCheckInOpen(false);
      setPhotoFile(null);
      setPhotoPreview(null);
      loadData();
    } catch (err: any) {
      showToast('error', 'Check-In Gagal', err.response?.data?.message || 'Terjadi kesalahan saat check-in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkOutTarget || !checkOutGps || !checkOutPhoto) {
      showToast('warning', 'Lengkapi Data', 'GPS dan foto check-out wajib diisi.');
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
      setCheckOutTarget(null);
      setCheckOutPhoto(null);
      setCheckOutPreview(null);
      loadData();
    } catch (err: any) {
      showToast('error', 'Check-Out Gagal', err.response?.data?.message || 'Terjadi kesalahan.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedEventObj = events.find((e) => e.id === Number(selectedEventId));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Absensi Lapangan</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            1 perwakilan per team melakukan check-in & check-out dengan GPS dan foto timestamp permanen.
          </p>
        </div>
        {hasPermission('attendance.submit') && (
          <button
            type="button"
            onClick={() => {
              setPersonnelName(user?.name || '');
              setCheckInOpen(true);
              captureGps(setGps);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors shadow-xs"
          >
            <Camera className="h-4 w-4" />
            Check-In Event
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
                          Jarak {att.check_in_distance_meters} m dari titik event
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <p className="text-zinc-800">
                        In: <span className="font-semibold">{att.check_in_at ? new Date(att.check_in_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'}</span>
                      </p>
                      <p className="text-zinc-500 mt-0.5">
                        Out: <span className="font-semibold">{att.check_out_at ? new Date(att.check_out_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'}</span>
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={att.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        onClick={() => setDetailTarget(att)}
                        className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        Detail Foto
                      </button>
                      {att.status === 'checked_in' && hasPermission('attendance.submit') && (
                        <button
                          onClick={() => {
                            setCheckOutTarget(att);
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

      {/* Check-In Modal */}
      <Modal
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        title="Check-In Absensi Roadshow"
        subtitle="Foto akan otomatis diberi watermark timestamp & koordinat GPS permanen oleh server."
        maxWidth="2xl"
      >
        <form onSubmit={handleCheckIn} className="space-y-4">
          <div className="rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-800 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>Hanya satu anggota per team yang wajib mengisi absensi untuk event ini.</span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Pilih Event Roadshow *</label>
            <select
              required
              value={selectedEventId}
              onChange={(e) => handleEventChange(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm"
            >
              <option value="">-- Pilih Jadwal Event --</option>
              {events
                .filter((e) => e.status !== 'cancelled')
                .map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    [{ev.event_date}] {ev.name} — {ev.team_display_name}
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Nama Personil Pengisi *</label>
              <input
                type="text"
                required
                value={personnelName}
                onChange={(e) => setPersonnelName(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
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
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Kecamatan</label>
              <input
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Tag Multiple Members */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 space-y-2">
            <p className="text-xs font-semibold text-zinc-800">
              Tag Anggota Team yang Hadir ({taggedMembers.length} dipilih)
            </p>
            <div className="flex flex-wrap gap-2">
              {(selectedEventObj?.personnel?.length
                ? selectedEventObj.personnel
                : selectedEventObj?.team?.members?.map((m) => ({
                    team_member_id: m.id,
                    name: m.name,
                    role: m.role_in_team,
                  })) || []
              ).map((m, idx) => {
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
              {!selectedEventObj && (
                <span className="text-xs text-zinc-500">Pilih event terlebih dahulu untuk melihat daftar anggota.</span>
              )}
            </div>
          </div>

          {/* GPS Capture */}
          <div className="flex items-center justify-between rounded-xl border border-zinc-200 p-3">
            <div className="text-xs">
              <p className="font-semibold text-zinc-800 flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-red-600" />
                Koordinat GPS Check-In
              </p>
              <p className="text-zinc-500 mt-0.5">
                {gps ? `${gps.lat.toFixed(6)}, ${gps.lng.toFixed(6)}` : 'Belum ada koordinat'}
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

          {/* Photo Capture */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Foto Absensi (Kamera / Upload) *</label>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              required
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setPhotoFile(f);
                setPhotoPreview(f ? URL.createObjectURL(f) : null);
              }}
              className="block w-full text-xs text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-red-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-red-700 hover:file:bg-red-100"
            />
            {photoPreview && (
              <img src={photoPreview} alt="Preview" className="mt-2 h-40 w-full object-cover rounded-xl border border-zinc-200" />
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
              onClick={() => setCheckInOpen(false)}
              className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {submitting ? 'Mengunggah...' : 'Submit Check-In'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Check-Out Modal */}
      <Modal
        open={!!checkOutTarget}
        onClose={() => setCheckOutTarget(null)}
        title="Check-Out Absensi"
        subtitle={checkOutTarget?.event?.name || checkOutTarget?.location_name}
        maxWidth="lg"
      >
        <form onSubmit={handleCheckOut} className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-zinc-200 p-3">
            <div className="text-xs">
              <p className="font-semibold text-zinc-800">Koordinat GPS Check-Out</p>
              <p className="text-zinc-500 mt-0.5">
                {checkOutGps ? `${checkOutGps.lat.toFixed(6)}, ${checkOutGps.lng.toFixed(6)}` : 'Belum terkunci'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => captureGps(setCheckOutGps)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Crosshair className="h-3.5 w-3.5" /> Ambil GPS
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Foto Check-Out *</label>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              required
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setCheckOutPhoto(f);
                setCheckOutPreview(f ? URL.createObjectURL(f) : null);
              }}
              className="block w-full text-xs text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-orange-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-orange-700"
            />
            {checkOutPreview && (
              <img src={checkOutPreview} alt="Preview" className="mt-2 h-40 w-full object-cover rounded-xl border" />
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
              onClick={() => setCheckOutTarget(null)}
              className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-orange-600 px-5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
            >
              {submitting ? 'Memproses...' : 'Selesaikan Check-Out'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Foto Modal */}
      <Modal
        open={!!detailTarget}
        onClose={() => setDetailTarget(null)}
        title="Detail Bukti Absensi & Timestamp Overlay"
        subtitle={detailTarget?.event?.name}
        maxWidth="2xl"
      >
        {detailTarget && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-zinc-200 p-3 space-y-2">
                <p className="font-bold text-zinc-900 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Foto Check-In
                </p>
                {detailTarget.check_in_photo_url ? (
                  <img
                    src={detailTarget.check_in_photo_url}
                    alt="Check-In"
                    className="w-full h-52 object-cover rounded-lg border"
                  />
                ) : (
                  <div className="h-52 rounded-lg bg-zinc-100 flex items-center justify-center text-zinc-400">
                    Tidak ada foto (Data Seeder)
                  </div>
                )}
                <p className="text-zinc-600">
                  Waktu: {detailTarget.check_in_at ? new Date(detailTarget.check_in_at).toLocaleString('id-ID') : '-'}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-200 p-3 space-y-2">
                <p className="font-bold text-zinc-900 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-orange-600" /> Foto Check-Out
                </p>
                {detailTarget.check_out_photo_url ? (
                  <img
                    src={detailTarget.check_out_photo_url}
                    alt="Check-Out"
                    className="w-full h-52 object-cover rounded-lg border"
                  />
                ) : (
                  <div className="h-52 rounded-lg bg-zinc-100 flex items-center justify-center text-zinc-400">
                    Belum Check-Out / Tanpa Foto
                  </div>
                )}
                <p className="text-zinc-600">
                  Waktu: {detailTarget.check_out_at ? new Date(detailTarget.check_out_at).toLocaleString('id-ID') : '-'}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3">
              <p className="font-semibold text-zinc-800 mb-1.5">Anggota Hadir:</p>
              <div className="flex flex-wrap gap-1.5">
                {detailTarget.members?.map((m, i) => (
                  <span key={i} className="rounded-md bg-white border border-zinc-200 px-2 py-0.5 text-[11px]">
                    {m.name} ({m.role || 'Crew'})
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
