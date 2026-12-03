import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  BellRing,
  Calendar as CalendarIcon,
  Edit3,
  Eye,
  List,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import api from '@/lib/api';
import { Dealer, EventPersonnel, RoadshowEvent, Team } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EventCountdown } from '@/components/ui/EventCountdown';
import { LeafletMapPicker, ReverseGeocodeAddress } from '@/components/map/LeafletMapPicker';
import { RegionOption, SearchableRegionSelect } from '@/components/ui/SearchableRegionSelect';

const ROLES = ['PIC', 'Sales', 'Mekanik', 'Player', 'Singer', 'Crew'];
const todayStr = () => new Date().toISOString().slice(0, 10);

const emptyForm = {
  name: '',
  event_date: todayStr(),
  start_time: '09:00',
  end_time: '17:00',
  team_id: '' as string | number,
  dealer_id: '' as string | number,
  area: '',
  province: '',
  province_id: '',
  regency: '',
  regency_id: '',
  district: '',
  district_id: '',
  village: '',
  village_id: '',
  location_name: '',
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
  const [searchParams, setSearchParams] = useSearchParams();

  const [events, setEvents] = useState<RoadshowEvent[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [dealers, setDealers] = useState<Dealer[]>([]);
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

  // Detail Modal
  const [detailEvent, setDetailEvent] = useState<RoadshowEvent | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<RoadshowEvent | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Custom personnel quick add
  const [customPersonName, setCustomPersonName] = useState('');
  const [customPersonRole, setCustomPersonRole] = useState('Sales');
  const [customPersonPhone, setCustomPersonPhone] = useState('');

  // Indonesian Region Dependent Dropdowns
  const [provinces, setProvinces] = useState<RegionOption[]>([]);
  const [regencies, setRegencies] = useState<RegionOption[]>([]);
  const [districts, setDistricts] = useState<RegionOption[]>([]);
  const [villages, setVillages] = useState<RegionOption[]>([]);
  const [loadingRegions, setLoadingRegions] = useState({
    provinces: false,
    regencies: false,
    districts: false,
    villages: false,
  });

  const normalizeRegion = (str: string) =>
    str
      .toLowerCase()
      .replace(/^(provinsi|kabupaten|kab\.|kota|kecamatan|kec\.|kelurahan|kel\.|desa)\s+/i, '')
      .trim();

  const findBestMatch = (options: RegionOption[], target?: string): RegionOption | undefined => {
    if (!target || options.length === 0) return undefined;
    const normTarget = normalizeRegion(target);
    return (
      options.find((o) => normalizeRegion(o.name) === normTarget) ||
      options.find((o) => normalizeRegion(o.name).includes(normTarget) || normTarget.includes(normalizeRegion(o.name)))
    );
  };

  const fetchProvinces = async (): Promise<RegionOption[]> => {
    if (provinces.length > 0) return provinces;
    setLoadingRegions((prev) => ({ ...prev, provinces: true }));
    try {
      const res = await api.get('/regions/provinces');
      const list: RegionOption[] = res.data.data || [];
      setProvinces(list);
      return list;
    } catch {
      return [];
    } finally {
      setLoadingRegions((prev) => ({ ...prev, provinces: false }));
    }
  };

  const fetchRegencies = async (provinceId: string): Promise<RegionOption[]> => {
    if (!provinceId) {
      setRegencies([]);
      return [];
    }
    setLoadingRegions((prev) => ({ ...prev, regencies: true }));
    try {
      const res = await api.get(`/regions/regencies/${provinceId}`);
      const list: RegionOption[] = res.data.data || [];
      setRegencies(list);
      return list;
    } catch {
      return [];
    } finally {
      setLoadingRegions((prev) => ({ ...prev, regencies: false }));
    }
  };

  const fetchDistricts = async (regencyId: string): Promise<RegionOption[]> => {
    if (!regencyId) {
      setDistricts([]);
      return [];
    }
    setLoadingRegions((prev) => ({ ...prev, districts: true }));
    try {
      const res = await api.get(`/regions/districts/${regencyId}`);
      const list: RegionOption[] = res.data.data || [];
      setDistricts(list);
      return list;
    } catch {
      return [];
    } finally {
      setLoadingRegions((prev) => ({ ...prev, districts: false }));
    }
  };

  const fetchVillages = async (districtId: string): Promise<RegionOption[]> => {
    if (!districtId) {
      setVillages([]);
      return [];
    }
    setLoadingRegions((prev) => ({ ...prev, villages: true }));
    try {
      const res = await api.get(`/regions/villages/${districtId}`);
      const list: RegionOption[] = res.data.data || [];
      setVillages(list);
      return list;
    } catch {
      return [];
    } finally {
      setLoadingRegions((prev) => ({ ...prev, villages: false }));
    }
  };

  const geocodeRegionToMap = async (parts: string[]) => {
    const clean = parts.filter(Boolean);
    if (clean.length === 0) return;
    const primary = clean.join(', ') + ', Indonesia';
    const fallback1 = clean.slice(1).join(', ') + (clean.length > 1 ? ', Indonesia' : '');
    const fallback2 = clean[clean.length - 1] + ', Indonesia';

    try {
      const res = await api.get('/regions/geocode', {
        params: { q: primary, fallback_q: fallback1, fallback_q2: fallback2 },
      });
      const hit = res.data?.data;
      if (hit?.lat && hit?.lng) {
        setForm((prev) => ({
          ...prev,
          latitude: hit.lat,
          longitude: hit.lng,
          address: prev.address || hit.display_name || clean.join(', '),
        }));
      }
    } catch {
      showToast('warning', 'Koordinat Tidak Ditemukan', 'Lokasi wilayah tidak ditemukan di peta. Koordinat sebelumnya dipertahankan.');
    }
  };

  const loadMasterData = async () => {
    try {
      const [teamRes, dealerRes] = await Promise.all([
        api.get('/teams'),
        api.get('/dealers', { params: { active_only: true } }),
      ]);
      setTeams(teamRes.data.data || []);
      setDealers(dealerRes.data.data || []);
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
    loadMasterData();
    fetchProvinces();
  }, []);

  useEffect(() => {
    loadEvents();
  }, [page, search, areaFilter, teamFilter, statusFilter, viewMode]);

  // Open detail modal if ?detail=ID is present (e.g. from Dashboard Calendar)
  useEffect(() => {
    const detailId = searchParams.get('detail');
    if (detailId) {
      api
        .get(`/events/${detailId}`)
        .then((res) => setDetailEvent(res.data.data))
        .catch(() => {});
    }
  }, [searchParams]);

  const closeDetail = () => {
    setDetailEvent(null);
    if (searchParams.has('detail')) {
      searchParams.delete('detail');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const openCreate = () => {
    setEditingEvent(null);
    setRegencies([]);
    setDistricts([]);
    setVillages([]);
    setForm({ ...emptyForm, event_date: todayStr(), personnel: [] });
    fetchProvinces();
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
      dealer_id: ev.dealer_id || '',
      area: ev.area,
      province: ev.province || '',
      province_id: ev.province_id || '',
      regency: ev.regency || '',
      regency_id: ev.regency_id || '',
      district: ev.district || '',
      district_id: ev.district_id || '',
      village: ev.village || '',
      village_id: ev.village_id || '',
      location_name: ev.location_name,
      address: ev.address || '',
      latitude: ev.latitude ?? null,
      longitude: ev.longitude ?? null,
      status: ev.status,
      notes: ev.notes || '',
      personnel: ev.personnel || [],
    });
    fetchProvinces();
    if (ev.province_id) fetchRegencies(ev.province_id);
    if (ev.regency_id) fetchDistricts(ev.regency_id);
    if (ev.district_id) fetchVillages(ev.district_id);
    setModalOpen(true);
  };

  const isEditingFinishedOrPast =
    !!editingEvent &&
    (['completed', 'cancelled'].includes(editingEvent.status) || editingEvent.event_date < todayStr());

  const handleTeamSelect = (teamIdStr: string) => {
    if (isEditingFinishedOrPast) return;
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

  const handleAddressResolved = async (addr: ReverseGeocodeAddress) => {
    const provList = await fetchProvinces();
    const matchedProv = findBestMatch(provList, addr.province);

    let regList: RegionOption[] = [];
    let matchedReg: RegionOption | undefined;
    if (matchedProv) {
      regList = await fetchRegencies(matchedProv.id);
      matchedReg = findBestMatch(regList, addr.regency);
    }

    let distList: RegionOption[] = [];
    let matchedDist: RegionOption | undefined;
    if (matchedReg) {
      distList = await fetchDistricts(matchedReg.id);
      matchedDist = findBestMatch(distList, addr.district);
    }

    let vilList: RegionOption[] = [];
    let matchedVil: RegionOption | undefined;
    if (matchedDist) {
      vilList = await fetchVillages(matchedDist.id);
      matchedVil = findBestMatch(vilList, addr.village);
    }

    setForm((prev) => ({
      ...prev,
      province: matchedProv?.name || addr.province || prev.province,
      province_id: matchedProv?.id || prev.province_id,
      regency: matchedReg?.name || addr.regency || prev.regency,
      regency_id: matchedReg?.id || prev.regency_id,
      district: matchedDist?.name || addr.district || prev.district,
      district_id: matchedDist?.id || prev.district_id,
      village: matchedVil?.name || addr.village || prev.village,
      village_id: matchedVil?.id || prev.village_id,
      address: addr.address || prev.address,
    }));
  };

  const addCustomPersonnel = () => {
    if (!customPersonName.trim() || isEditingFinishedOrPast) return;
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
    if (isEditingFinishedOrPast) return;
    setForm((prev) => ({
      ...prev,
      personnel: prev.personnel.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent && form.event_date < todayStr() && form.personnel.length > 0) {
      showToast('error', 'Tanggal Tidak Valid', 'Event lampau tidak boleh diberikan penugasan baru.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        team_id: Number(form.team_id),
        dealer_id: Number(form.dealer_id),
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

  const calendarGroups = events.reduce<Record<string, RoadshowEvent[]>>((acc, ev) => {
    acc[ev.event_date] = acc[ev.event_date] || [];
    acc[ev.event_date].push(ev);
    return acc;
  }, {});

  const hasActiveFilters = Boolean(search || areaFilter || teamFilter || statusFilter);

  const handleResetFilters = () => {
    setSearch('');
    setAreaFilter('');
    setTeamFilter('');
    setStatusFilter('');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Jadwal Roadshow</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Kelola titik lokasi pada Map, dealer terhubung, team, personil, dan pengingat otomatis H-7 hingga hari H.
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
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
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
        <button
          type="button"
          onClick={handleResetFilters}
          disabled={!hasActiveFilters}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Filter
        </button>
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
                    onClick={() => setDetailEvent(ev)}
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
                    <div className="mt-2">
                      <EventCountdown
                        eventDate={ev.event_date}
                        startTime={ev.start_time}
                        endTime={ev.end_time}
                        status={ev.status}
                      />
                    </div>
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
                  <th className="px-4 py-3">Event & Dealer</th>
                  <th className="px-4 py-3">Tanggal & Jam</th>
                  <th className="px-4 py-3">Team & Personil</th>
                  <th className="px-4 py-3">Lokasi & Alamat</th>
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
                      <p className="text-[11px] text-zinc-500">{ev.dealer_record?.name || ev.dealer || 'Dealer belum dipilih'}</p>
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
                      <div className="mt-1">
                        <EventCountdown
                          eventDate={ev.event_date}
                          startTime={ev.start_time}
                          endTime={ev.end_time}
                          status={ev.status}
                        />
                      </div>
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
                        <button
                          onClick={() => setDetailEvent(ev)}
                          className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                          title="Detail Event"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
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
        subtitle="Pilih lokasi pada Map atau pilih Alamat Event (Provinsi hingga Kelurahan), lalu tentukan dealer dan team."
        maxWidth="4xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          {isEditingFinishedOrPast && (
            <div className="rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-800">
              Event ini sudah lewat atau selesai. Penugasan team dan personil dikunci agar riwayat tidak berubah.
            </div>
          )}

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
                min={!editingEvent ? todayStr() : undefined}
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
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Pilih Team *</label>
              <select
                required
                disabled={isEditingFinishedOrPast}
                value={form.team_id}
                onChange={(e) => handleTeamSelect(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none disabled:bg-zinc-100"
              >
                <option value="">-- Pilih Team dari Manajemen Team --</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.area || 'Semua Area'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Pilih Dealer *</label>
              <select
                required
                value={form.dealer_id}
                onChange={(e) => setForm({ ...form, dealer_id: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none"
              >
                <option value="">-- Pilih Dealer --</option>
                {dealers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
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
          </div>

          {/* Interactive Leaflet Map with Reverse Geocoding */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Map Lokasi Event (Indonesia)</label>
            <LeafletMapPicker
              latitude={form.latitude}
              longitude={form.longitude}
              onChange={(lat, lng) => setForm((prev) => ({ ...prev, latitude: lat, longitude: lng }))}
              onAddressResolved={handleAddressResolved}
              onGeocodeError={(msg) => showToast('warning', 'Geocoding Map', msg)}
            />
          </div>

          {/* Alamat Event: Dependent Searchable Region Dropdowns */}
          <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-zinc-900">Alamat Event</h4>
              <span className="text-[11px] text-zinc-500">Sinkron otomatis dua arah dengan Map</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <SearchableRegionSelect
                label="Provinsi"
                required
                value={form.province}
                options={provinces}
                loading={loadingRegions.provinces}
                placeholder="Cari atau ketik Provinsi..."
                onSelect={(opt) => {
                  setForm((prev) => ({
                    ...prev,
                    province: opt.name,
                    province_id: opt.id,
                    regency: '',
                    regency_id: '',
                    district: '',
                    district_id: '',
                    village: '',
                    village_id: '',
                  }));
                  setDistricts([]);
                  setVillages([]);
                  fetchRegencies(opt.id);
                  geocodeRegionToMap([opt.name]);
                }}
                onTextChange={(txt) =>
                  setForm((prev) => ({
                    ...prev,
                    province: txt,
                    province_id: '',
                    regency: '',
                    regency_id: '',
                    district: '',
                    district_id: '',
                    village: '',
                    village_id: '',
                  }))
                }
                onClear={() => {
                  setRegencies([]);
                  setDistricts([]);
                  setVillages([]);
                  setForm((prev) => ({
                    ...prev,
                    province: '',
                    province_id: '',
                    regency: '',
                    regency_id: '',
                    district: '',
                    district_id: '',
                    village: '',
                    village_id: '',
                  }));
                }}
              />

              <SearchableRegionSelect
                label="Kabupaten / Kota"
                required
                value={form.regency}
                options={regencies}
                loading={loadingRegions.regencies}
                disabled={!form.province}
                placeholder="Cari Kabupaten / Kota..."
                onSelect={(opt) => {
                  setForm((prev) => ({
                    ...prev,
                    regency: opt.name,
                    regency_id: opt.id,
                    district: '',
                    district_id: '',
                    village: '',
                    village_id: '',
                  }));
                  setVillages([]);
                  fetchDistricts(opt.id);
                  geocodeRegionToMap([opt.name, form.province]);
                }}
                onTextChange={(txt) =>
                  setForm((prev) => ({
                    ...prev,
                    regency: txt,
                    regency_id: '',
                    district: '',
                    district_id: '',
                    village: '',
                    village_id: '',
                  }))
                }
                onClear={() => {
                  setDistricts([]);
                  setVillages([]);
                  setForm((prev) => ({
                    ...prev,
                    regency: '',
                    regency_id: '',
                    district: '',
                    district_id: '',
                    village: '',
                    village_id: '',
                  }));
                }}
              />

              <SearchableRegionSelect
                label="Kecamatan"
                required
                value={form.district}
                options={districts}
                loading={loadingRegions.districts}
                disabled={!form.regency}
                placeholder="Cari Kecamatan..."
                onSelect={(opt) => {
                  setForm((prev) => ({
                    ...prev,
                    district: opt.name,
                    district_id: opt.id,
                    village: '',
                    village_id: '',
                  }));
                  fetchVillages(opt.id);
                  geocodeRegionToMap([opt.name, form.regency, form.province]);
                }}
                onTextChange={(txt) =>
                  setForm((prev) => ({
                    ...prev,
                    district: txt,
                    district_id: '',
                    village: '',
                    village_id: '',
                  }))
                }
                onClear={() => {
                  setVillages([]);
                  setForm((prev) => ({
                    ...prev,
                    district: '',
                    district_id: '',
                    village: '',
                    village_id: '',
                  }));
                }}
              />

              <SearchableRegionSelect
                label="Kelurahan / Desa"
                required
                value={form.village}
                options={villages}
                loading={loadingRegions.villages}
                disabled={!form.district}
                placeholder="Cari Kelurahan / Desa..."
                onSelect={(opt) => {
                  setForm((prev) => ({
                    ...prev,
                    village: opt.name,
                    village_id: opt.id,
                  }));
                  geocodeRegionToMap([opt.name, form.district, form.regency, form.province]);
                }}
                onTextChange={(txt) =>
                  setForm((prev) => ({ ...prev, village: txt, village_id: '' }))
                }
                onClear={() =>
                  setForm((prev) => ({ ...prev, village: '', village_id: '' }))
                }
              />

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Deskripsi Alamat Lengkap *</label>
                <textarea
                  rows={2}
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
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
                  {!isEditingFinishedOrPast && (
                    <button
                      type="button"
                      onClick={() => removePersonnel(idx)}
                      className="text-zinc-400 hover:text-red-600 ml-1"
                    >
                      &times;
                    </button>
                  )}
                </span>
              ))}
            </div>

            {!isEditingFinishedOrPast && (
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
            )}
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

      {/* Event Detail Modal */}
      <Modal
        open={!!detailEvent}
        onClose={closeDetail}
        title={detailEvent?.name || 'Detail Event'}
        subtitle={`${detailEvent?.event_code} • ${detailEvent?.event_date}`}
        maxWidth="2xl"
      >
        {detailEvent && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
              <div>
                <p className="text-zinc-500">Team</p>
                <p className="font-semibold text-zinc-900">{detailEvent.team_display_name}</p>
              </div>
              <div>
                <p className="text-zinc-500">Dealer</p>
                <p className="font-semibold text-zinc-900">{detailEvent.dealer_record?.name || detailEvent.dealer || '-'}</p>
              </div>
              <div>
                <p className="text-zinc-500">Lokasi & Area</p>
                <p className="font-semibold text-zinc-900">
                  {detailEvent.location_name} ({detailEvent.area})
                </p>
              </div>
              <div>
                <p className="text-zinc-500">Jam Acara & Countdown</p>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <p className="font-semibold text-zinc-900">
                    {detailEvent.start_time || '-'} s/d {detailEvent.end_time || '-'}
                  </p>
                  <EventCountdown
                    eventDate={detailEvent.event_date}
                    startTime={detailEvent.start_time}
                    endTime={detailEvent.end_time}
                    status={detailEvent.status}
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <p className="text-zinc-500">Alamat Event</p>
                <p className="font-medium text-zinc-800">
                  {[detailEvent.village, detailEvent.district, detailEvent.regency, detailEvent.province]
                    .filter(Boolean)
                    .join(', ') || '-'}
                </p>
                <p className="text-zinc-500 mt-0.5">{detailEvent.address || '-'}</p>
              </div>
            </div>

            {detailEvent.latitude !== null && detailEvent.longitude !== null && (
              <LeafletMapPicker
                latitude={detailEvent.latitude ?? null}
                longitude={detailEvent.longitude ?? null}
                readOnly
                height="200px"
              />
            )}

            <div>
              <p className="font-semibold text-zinc-800 mb-1.5">Personil Ditugaskan ({detailEvent.personnel?.length ?? 0}):</p>
              <div className="flex flex-wrap gap-1.5">
                {detailEvent.personnel?.map((p, i) => (
                  <span key={i} className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1">
                    <b className="text-red-600">{p.role}</b> • {p.name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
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
