import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Calendar as CalendarIcon,
  Edit3,
  List,
  MapPin,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import api from '@/lib/api';
import { EventPersonnel, RoadshowEvent, Team } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LeafletMapPicker } from '@/components/map/LeafletMapPicker';

const ROLES = ['PIC', 'Sales', 'Mekanik', 'Player', 'Singer', 'Crew'];

const emptyForm = {
  name: '',
  event_date: new Date().toISOString().slice(0, 10),
  start_time: '09:00',
  end_time: '17:00',
  team_id: '' as string | number,
  custom_team_name: '',
  dealer: '',
  area: '',
  location_name: '',
  district: '',
  regency: '',
  address: '',
  latitude: null as number | null,
  longitude: null as number | null,
  status: 'scheduled' as RoadshowEvent['status'],
  notes: '',
  personnel: [] as EventPersonnel[],
};

export const EventsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();

  const [events, setEvents] = useState<RoadshowEvent[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');

  // Filters & pagination
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);

  // Modal & Form
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<RoadshowEvent | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RoadshowEvent | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Custom personnel quick add
  const [customPersonName, setCustomPersonName] = useState('');
  const [customPersonRole, setCustomPersonRole] = useState('Sales');
  const [customPersonPhone, setCustomPersonPhone] = useState('');

  const loadTeams = async () => {
    try {
      const res = await api.get('/teams');
      setTeams(res.data.data || []);
    } catch {
      // ignore
    }
  };

  const loadEvents = async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = {
        page,
        per_page: viewMode === 'calendar' ? 100 : 10,
      };
      if (search) params.search = search;
      if (areaFilter) params.area = areaFilter;
      if (teamFilter) params.team_id = teamFilter;
      if (statusFilter) params.status = statusFilter;

      const res = await api.get('/events', { params });
      setEvents(res.data.data || []);
      setLastPage(res.data.last_page || 1);
    } catch {
      showToast('error', 'Gagal Memuat', 'Tidak dapat memuat jadwal roadshow.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeams();
  }, []);

  useEffect(() => {
    loadEvents();
  }, [page, search, areaFilter, teamFilter, statusFilter, viewMode]);

  const openCreate = () => {
    setEditingEvent(null);
    setForm({ ...emptyForm, personnel: [] });
    setModalOpen(true);
  };

  const openEdit = (ev: RoadshowEvent) => {
    setEditingEvent(ev);
    setForm({
      name: ev.name,
      event_date: ev.event_date,
      start_time: ev.start_time || '',
      end_time: ev.end_time || '',
      team_id: ev.team_id || '',
      custom_team_name: ev.custom_team_name || '',
      dealer: ev.dealer || '',
      area: ev.area,
      location_name: ev.location_name,
      district: ev.district || '',
      regency: ev.regency || '',
      address: ev.address || '',
      latitude: ev.latitude ?? null,
      longitude: ev.longitude ?? null,
      status: ev.status,
      notes: ev.notes || '',
      personnel: ev.personnel || [],
    });
    setModalOpen(true);
  };

  const handleTeamSelect = (teamIdStr: string) => {
    const teamId = teamIdStr ? Number(teamIdStr) : '';
    const selectedTeam = teams.find((t) => t.id === teamId);
    const autoPersonnel: EventPersonnel[] =
      selectedTeam?.members?.map((m) => ({
        team_member_id: m.id,
        user_id: m.user_id ?? null,
        name: m.name,
        role: m.role_in_team,
        phone: m.phone ?? '',
      })) ?? [];

    setForm((prev) => ({
      ...prev,
      team_id: teamId,
      area: prev.area || selectedTeam?.area || '',
      personnel: autoPersonnel.length > 0 ? autoPersonnel : prev.personnel,
    }));
  };

  const addCustomPersonnel = () => {
    if (!customPersonName.trim()) return;
    setForm((prev) => ({
      ...prev,
      personnel: [
        ...prev.personnel,
        {
          name: customPersonName.trim(),
          role: customPersonRole,
          phone: customPersonPhone.trim() || null,
        },
      ],
    }));
    setCustomPersonName('');
    setCustomPersonPhone('');
  };

  const removePersonnel = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      personnel: prev.personnel.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        team_id: form.team_id === '' ? null : Number(form.team_id),
      };
      if (editingEvent) {
        await api.put(`/events/${editingEvent.id}`, payload);
        showToast('success', 'Jadwal Diperbarui', 'Perubahan jadwal roadshow berhasil disimpan.');
      } else {
        await api.post('/events', payload);
        showToast('success', 'Jadwal Dibuat', 'Jadwal roadshow baru berhasil ditambahkan.');
      }
      setModalOpen(false);
      loadEvents();
    } catch (err: any) {
      showToast('error', 'Gagal Menyimpan', err.response?.data?.message || 'Periksa kembali data event.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/events/${deleteTarget.id}`);
      showToast('success', 'Jadwal Dihapus', `${deleteTarget.name} telah dihapus.`);
      setDeleteTarget(null);
      loadEvents();
    } catch (err: any) {
      showToast('error', 'Gagal Menghapus', err.response?.data?.message || 'Terjadi kesalahan.');
    } finally {
      setDeleting(false);
    }
  };

  const handleRunReminders = async () => {
    try {
      const res = await api.post('/events/reminders/run');
      showToast(
        'success',
        'Reminder Diproses',
        `${res.data.result?.notifications_dispatched ?? 0} notifikasi pengingat dikirim.`
      );
    } catch {
      showToast('error', 'Gagal', 'Tidak dapat menjalankan pengecekan reminder.');
    }
  };

  const uniqueAreas = Array.from(new Set(teams.map((t) => t.area).filter(Boolean) as string[]));

  // Calendar grouping
  const calendarGroups = events.reduce<Record<string, RoadshowEvent[]>>((acc, ev) => {
    acc[ev.event_date] = acc[ev.event_date] || [];
    acc[ev.event_date].push(ev);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Jadwal Roadshow</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Kelola titik lokasi peta, team, personil, dan pengingat otomatis H-7 hingga hari H.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'list' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'calendar' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              Kalender
            </button>
          </div>

          {hasPermission('events.create') && (
            <>
              <button
                type="button"
                onClick={handleRunReminders}
                className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 hover:bg-orange-100 transition-colors"
              >
                <BellRing className="h-3.5 w-3.5" />
                Cek Reminder
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors shadow-xs"
              >
                <Plus className="h-4 w-4" />
                Buat Jadwal
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Cari event, dealer, lokasi..."
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-9 pr-3 py-2 text-xs focus:border-red-500 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={areaFilter}
          onChange={(e) => {
            setPage(1);
            setAreaFilter(e.target.value);
          }}
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs focus:border-red-500 focus:bg-white focus:outline-none"
        >
          <option value="">Semua Area</option>
          {uniqueAreas.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <select
          value={teamFilter}
          onChange={(e) => {
            setPage(1);
            setTeamFilter(e.target.value);
          }}
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs focus:border-red-500 focus:bg-white focus:outline-none"
        >
          <option value="">Semua Team</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs focus:border-red-500 focus:bg-white focus:outline-none"
        >
          <option value="">Semua Status</option>
          <option value="scheduled">Terjadwal</option>
          <option value="ongoing">Berlangsung</option>
          <option value="completed">Selesai</option>
          <option value="cancelled">Dibatalkan</option>
        </select>
      </div>

      {/* Content */}
      {loading ? (
        <SkeletonTable rows={6} />
      ) : events.length === 0 ? (
        <EmptyState
          icon={CalendarIcon}
          title="Belum ada jadwal roadshow"
          description="Tambahkan jadwal roadshow pertama atau ubah filter pencarian Anda."
        />
      ) : viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Object.entries(calendarGroups)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([date, list]) => (
              <div key={date} className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-zinc-100 pb-2">
                  <span className="text-xs font-bold text-zinc-900">{date}</span>
                  <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                    {list.length} Event
                  </span>
                </div>
                {list.map((ev) => (
                  <div
                    key={ev.id}
                    onClick={() => hasPermission('events.update') && openEdit(ev)}
                    className="rounded-xl border border-zinc-100 bg-zinc-50 p-3 hover:border-red-200 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-red-600">{ev.event_code}</span>
                      <StatusBadge status={ev.status} />
                    </div>
                    <p className="text-xs font-semibold text-zinc-900 mt-1">{ev.name}</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      {ev.team_display_name} • {ev.location_name}
                    </p>
                  </div>
                ))}
              </div>
            ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600 font-semibold">
                <tr>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Tanggal & Jam</th>
                  <th className="px-4 py-3">Team & Personil</th>
                  <th className="px-4 py-3">Lokasi & Area</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-zinc-50/70 transition-colors">
                    <td className="px-4 py-3.5">
                      <span className="text-[11px] font-semibold text-red-600">{ev.event_code}</span>
                      <p className="font-semibold text-zinc-900 mt-0.5">{ev.name}</p>
                      <p className="text-[11px] text-zinc-500">{ev.dealer || 'Dealer belum diisi'}</p>
                      {!ev.is_complete && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-medium text-orange-700 border border-orange-200">
                          <AlertCircle className="h-3 w-3" />
                          Kurang: {ev.missing_fields.join(', ')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <p className="font-medium text-zinc-900">{ev.event_date}</p>
                      <p className="text-[11px] text-zinc-500">
                        {ev.start_time ? `${ev.start_time} - ${ev.end_time || '?'}` : 'Jam belum diatur'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-zinc-800">{ev.team_display_name}</p>
                      <p className="text-[11px] text-zinc-500 inline-flex items-center gap-1 mt-0.5">
                        <Users className="h-3 w-3" />
                        {ev.personnel?.length ?? 0} personil
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-zinc-800">{ev.location_name}</p>
                      <p className="text-[11px] text-zinc-500">
                        {ev.area}
                        {ev.district ? ` • Kec. ${ev.district}` : ''}
                      </p>
                      {ev.latitude && ev.longitude && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-medium mt-0.5">
                          <MapPin className="h-3 w-3" /> GPS Terpasang
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={ev.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {hasPermission('events.update') && (
                          <button
                            onClick={() => openEdit(ev)}
                            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                            title="Edit Jadwal"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {hasPermission('events.delete') && (
                          <button
                            onClick={() => setDeleteTarget(ev)}
                            className="rounded-lg border border-zinc-200 p-1.5 text-red-600 hover:bg-red-50"
                            title="Hapus Jadwal"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {lastPage > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-zinc-100 text-xs">
              <span className="text-zinc-500">
                Halaman {page} dari {lastPage}
              </span>
              <div className="flex gap-1.5">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg border border-zinc-200 px-3 py-1 disabled:opacity-40"
                >
                  Sebelumnya
                </button>
                <button
                  disabled={page >= lastPage}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-zinc-200 px-3 py-1 disabled:opacity-40"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingEvent ? 'Edit Jadwal Roadshow' : 'Buat Jadwal Roadshow Baru'}
        subtitle="Lengkapi detail event, pin lokasi pada peta, dan assign personil team."
        maxWidth="4xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Nama Event *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none"
                placeholder="Contoh: Honda Stylo 160 Urban Fest"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Tanggal *</label>
              <input
                type="date"
                required
                value={form.event_date}
                onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Jam Mulai</label>
                <input
                  type="time"
                  value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Jam Selesai</label>
                <input
                  type="time"
                  value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Pilih Team</label>
              <select
                value={form.team_id}
                onChange={(e) => handleTeamSelect(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none"
              >
                <option value="">-- Pilih Team --</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.area})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Custom Nama Team (Opsional)</label>
              <input
                type="text"
                value={form.custom_team_name}
                onChange={(e) => setForm({ ...form, custom_team_name: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none"
                placeholder="Isi jika menggunakan nama team khusus"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Dealer</label>
              <input
                type="text"
                value={form.dealer}
                onChange={(e) => setForm({ ...form, dealer: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none"
                placeholder="Nama Dealer Honda"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Area *</label>
              <input
                type="text"
                required
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none"
                placeholder="Contoh: Bandung Raya"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Nama Lokasi *</label>
              <input
                type="text"
                required
                value={form.location_name}
                onChange={(e) => setForm({ ...form, location_name: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none"
                placeholder="Contoh: Alun-Alun Cimahi"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Kecamatan</label>
                <input
                  type="text"
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Kabupaten/Kota</label>
                <input
                  type="text"
                  value={form.regency}
                  onChange={(e) => setForm({ ...form, regency: e.target.value })}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Alamat Lengkap</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Interactive Leaflet Map */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Pin Lokasi GPS (Leaflet Map)</label>
            <LeafletMapPicker
              latitude={form.latitude}
              longitude={form.longitude}
              onChange={(lat, lng) => setForm((prev) => ({ ...prev, latitude: lat, longitude: lng }))}
            />
          </div>

          {/* Personnel Tagging */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-zinc-900">Personil Event (PIC, Sales, Mekanik, Player, Singer)</h4>
              <span className="text-[11px] text-zinc-500">{form.personnel.length} personil ditugaskan</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {form.personnel.map((p, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs"
                >
                  <span className="font-semibold text-red-600">{p.role}</span>
                  <span className="text-zinc-800">{p.name}</span>
                  <button
                    type="button"
                    onClick={() => removePersonnel(idx)}
                    className="text-zinc-400 hover:text-red-600 ml-1"
                  >
                    &times;
                  </button>
                </span>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
              <input
                type="text"
                value={customPersonName}
                onChange={(e) => setCustomPersonName(e.target.value)}
                placeholder="Nama personil"
                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs"
              />
              <select
                value={customPersonRole}
                onChange={(e) => setCustomPersonRole(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={customPersonPhone}
                onChange={(e) => setCustomPersonPhone(e.target.value)}
                placeholder="No. HP (opsional)"
                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={addCustomPersonnel}
                className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                + Tambah Personil
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Status Event</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as any })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm"
              >
                <option value="scheduled">Terjadwal</option>
                <option value="ongoing">Berlangsung</option>
                <option value="completed">Selesai</option>
                <option value="cancelled">Dibatalkan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Catatan</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Jadwal Roadshow"
        message={`Apakah Anda yakin ingin menghapus jadwal "${deleteTarget?.name}"? Semua data absensi dan laporan terkait juga akan terhapus.`}
      />
    </div>
  );
};
