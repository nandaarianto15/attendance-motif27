import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  AlertCircle,
  BellRing,
  Calendar as CalendarIcon,
  Edit3,
  Eye,
  List,
  Loader2,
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
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { formatTime } from '@/lib/format';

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

interface LocationSuggestion {
  lat: number;
  lng: number;
  display_name: string;
  province: string;
  regency: string;
  district: string;
  village: string;
  address: string;
}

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
  const [geocodingAddress, setGeocodingAddress] = useState(false);
  const regionGeocodeControllerRef = useRef<AbortController | null>(null);
  const [mapLocationSearch, setMapLocationSearch] = useState('');
  const [mapLocationSuggestions, setMapLocationSuggestions] = useState<LocationSuggestion[]>([]);
  const [mapLocationSearchOpen, setMapLocationSearchOpen] = useState(false);
  const [mapLocationSearchLoading, setMapLocationSearchLoading] = useState(false);
  const [mapLocationSearchError, setMapLocationSearchError] = useState('');
  const [mapLocationResolving, setMapLocationResolving] = useState(false);
  const mapLocationSearchRef = useRef<HTMLDivElement | null>(null);
  const mapLocationSearchControllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => regionGeocodeControllerRef.current?.abort(), []);

  useEffect(() => {
    const query = mapLocationSearch.trim();
    mapLocationSearchControllerRef.current?.abort();

    if (!modalOpen || query.length < 2) {
      mapLocationSearchControllerRef.current = null;
      setMapLocationSuggestions([]);
      setMapLocationSearchLoading(false);
      setMapLocationSearchError('');
      return;
    }

    const controller = new AbortController();
    mapLocationSearchControllerRef.current = controller;
    setMapLocationSuggestions([]);
    setMapLocationSearchError('');

    const timeout = window.setTimeout(async () => {
      setMapLocationSearchLoading(true);
      try {
        const res = await api.get<{ data?: LocationSuggestion[]; message?: string }>('/regions/search', {
          params: { q: query },
          signal: controller.signal,
        });
        const suggestions = (res.data?.data ?? []).filter(
          (result) =>
            Number.isFinite(result.lat) &&
            Number.isFinite(result.lng) &&
            typeof result.display_name === 'string' &&
            result.display_name.trim() !== ''
        );

        if (mapLocationSearchControllerRef.current === controller) {
          setMapLocationSuggestions(suggestions);
          if (suggestions.length === 0) {
            setMapLocationSearchError(res.data?.message || 'Lokasi tidak ditemukan. Coba tambahkan nama kota atau provinsi.');
          }
        }
      } catch (error) {
        if (axios.isCancel(error)) return;

        if (mapLocationSearchControllerRef.current === controller) {
          setMapLocationSearchError(
            axios.isAxiosError<{ message?: string }>(error)
              ? error.response?.data?.message || 'Pencarian lokasi tidak dapat dihubungi.'
              : 'Terjadi kesalahan saat mencari lokasi.'
          );
        }
      } finally {
        if (mapLocationSearchControllerRef.current === controller) {
          mapLocationSearchControllerRef.current = null;
          setMapLocationSearchLoading(false);
        }
      }
    }, 500);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
      if (mapLocationSearchControllerRef.current === controller) {
        mapLocationSearchControllerRef.current = null;
      }
    };
  }, [mapLocationSearch, modalOpen]);

  useEffect(() => {
    const handleOutsidePointerDown = (event: PointerEvent) => {
      if (mapLocationSearchRef.current && !mapLocationSearchRef.current.contains(event.target as Node)) {
        setMapLocationSearchOpen(false);
      }
    };

    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, []);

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
    } catch (error) {
      showRegionLoadError('daftar provinsi', error);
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
    } catch (error) {
      showRegionLoadError('daftar kabupaten/kota', error);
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
    } catch (error) {
      showRegionLoadError('daftar kecamatan', error);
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
    } catch (error) {
      showRegionLoadError('daftar kelurahan/desa', error);
      return [];
    } finally {
      setLoadingRegions((prev) => ({ ...prev, villages: false }));
    }
  };

  const cancelRegionGeocode = () => {
    regionGeocodeControllerRef.current?.abort();
    regionGeocodeControllerRef.current = null;
    setGeocodingAddress(false);
  };

  const geocodeRegionToMap = async (
    parts: string[],
    address = '',
    locationName = ''
  ) => {
    const clean = parts.map((part) => part.trim()).filter(Boolean);
    const queryCandidates = [
      [address, locationName, ...clean],
      [locationName, ...clean],
      clean,
      clean.slice(1),
      clean.slice(2),
    ]
      .map((queryParts) => queryParts.map((part) => part.trim()).filter(Boolean))
      .filter((queryParts) => queryParts.length > 0)
      .map((queryParts) => `${queryParts.join(', ')}, Indonesia`)
      .filter((query, index, queries) => queries.indexOf(query) === index);

    if (queryCandidates.length === 0) return;

    cancelRegionGeocode();
    const controller = new AbortController();
    regionGeocodeControllerRef.current = controller;
    setGeocodingAddress(true);

    try {
      const res = await api.get('/regions/geocode', {
        params: {
          q: queryCandidates[0],
          fallback_q: queryCandidates[1],
          fallback_q2: queryCandidates[2],
        },
        signal: controller.signal,
      });
      const hit = res.data?.data;
      if (typeof hit?.lat === 'number' && typeof hit?.lng === 'number') {
        setForm((prev) => ({
          ...prev,
          latitude: hit.lat,
          longitude: hit.lng,
          address: prev.address || hit.display_name || clean.join(', '),
        }));
      } else {
        showToast(
          'warning',
          'Koordinat Tidak Ditemukan',
          res.data?.message || 'Alamat ini belum memiliki hasil koordinat. Anda tetap dapat memilih titik pada map.'
        );
      }
    } catch (error) {
      if (axios.isCancel(error)) return;

      const message = axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || 'Layanan pencarian lokasi tidak dapat dihubungi. Anda tetap dapat memilih titik pada map.'
        : 'Terjadi kesalahan saat mencari lokasi. Anda tetap dapat memilih titik pada map.';
      const isProviderUnavailable = axios.isAxiosError(error) && (error.response?.status ?? 0) >= 500;
      showToast(
        isProviderUnavailable ? 'error' : 'warning',
        'Pencarian Lokasi Gagal',
        message
      );
    } finally {
      if (regionGeocodeControllerRef.current === controller) {
        regionGeocodeControllerRef.current = null;
        setGeocodingAddress(false);
      }
    }
  };

  const showRegionLoadError = (regionName: string, error: unknown) => {
    const detail = axios.isAxiosError<{ message?: string }>(error)
      ? error.response?.data?.message || error.message
      : 'Terjadi kesalahan yang tidak diketahui.';

    showToast('error', 'Gagal Memuat Wilayah', `Tidak dapat memuat ${regionName}. ${detail}`);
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
    setMapLocationSearch('');
    setMapLocationSearchOpen(false);
    setForm({ ...emptyForm, event_date: todayStr(), personnel: [] });
    fetchProvinces();
    setModalOpen(true);
  };

  const openEdit = (ev: RoadshowEvent) => {
    setEditingEvent(ev);
    setMapLocationSearch('');
    setMapLocationSearchOpen(false);
    setForm({
      name: ev.name,
      event_date: ev.event_date,
      start_time: ev.start_time ? formatTime(ev.start_time) : '',
      end_time: ev.end_time ? formatTime(ev.end_time) : '',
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
      province: matchedProv?.name || addr.province || '',
      province_id: matchedProv?.id || '',
      regency: matchedReg?.name || addr.regency || '',
      regency_id: matchedReg?.id || '',
      district: matchedDist?.name || addr.district || '',
      district_id: matchedDist?.id || '',
      village: matchedVil?.name || addr.village || '',
      village_id: matchedVil?.id || '',
      address: addr.address || '',
    }));
  };

  const selectMapLocation = async (suggestion: LocationSuggestion) => {
    cancelRegionGeocode();
    setForm((prev) => ({
      ...prev,
      latitude: suggestion.lat,
      longitude: suggestion.lng,
      address: suggestion.address || suggestion.display_name,
    }));
    setMapLocationSuggestions([]);
    setMapLocationSearchOpen(false);
    setMapLocationResolving(true);

    let resolvedAddress: ReverseGeocodeAddress = {
      province: suggestion.province,
      regency: suggestion.regency,
      district: suggestion.district,
      village: suggestion.village,
      address: suggestion.address || suggestion.display_name,
    };

    try {
      const missingRegionFields = [
        resolvedAddress.province,
        resolvedAddress.regency,
        resolvedAddress.district,
        resolvedAddress.village,
      ].some((value) => !value?.trim());

      if (missingRegionFields) {
        let reverseGeocodeError = '';
        try {
          const res = await api.get<{ data?: ReverseGeocodeAddress | null }>('/regions/reverse-geocode', {
            params: { lat: suggestion.lat, lng: suggestion.lng },
          });
          const reverseAddress = res.data?.data;
          if (reverseAddress) {
            resolvedAddress = {
              province: reverseAddress.province || resolvedAddress.province,
              regency: reverseAddress.regency || resolvedAddress.regency,
              district: reverseAddress.district || resolvedAddress.district,
              village: reverseAddress.village || resolvedAddress.village,
              address: resolvedAddress.address || reverseAddress.address,
            };
          } else {
            reverseGeocodeError = 'Alamat wilayah tidak ditemukan untuk koordinat tersebut.';
          }
        } catch (error) {
          reverseGeocodeError = axios.isAxiosError<{ message?: string }>(error)
            ? error.response?.data?.message || 'Layanan reverse geocoding tidak tersedia.'
            : 'Terjadi kesalahan saat menyinkronkan wilayah.';
        }

        const stillMissingRegionFields = [
          resolvedAddress.province,
          resolvedAddress.regency,
          resolvedAddress.district,
          resolvedAddress.village,
        ].some((value) => !value?.trim());
        if (stillMissingRegionFields) {
          showToast(
            'warning',
            'Wilayah Belum Lengkap',
            `${reverseGeocodeError || 'Sebagian informasi wilayah tidak tersedia.'} Periksa kembali field wilayah sebelum menyimpan.`
          );
        }
      }

      await handleAddressResolved(resolvedAddress);
    } finally {
      setMapLocationResolving(false);
    }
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

  const uniqueAreas = Array.from(
    new Set([
      ...teams.map((team) => team.area).filter(Boolean),
      ...events.map((event) => event.area).filter(Boolean),
    ] as string[])
  );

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
            className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pl-9 pr-3 text-sm focus:border-red-500 focus:bg-white focus:outline-none"
          />
        </div>
        <SearchableSelect
          ariaLabel="Filter area"
          value={areaFilter}
          placeholder="Semua Area"
          options={[
            { value: '', label: 'Semua Area' },
            ...uniqueAreas.map((area) => ({ value: area, label: area })),
          ]}
          onChange={(value) => {
            setPage(1);
            setAreaFilter(value);
          }}
        />
        <SearchableSelect
          ariaLabel="Filter team"
          value={teamFilter}
          placeholder="Semua Team"
          options={[
            { value: '', label: 'Semua Team' },
            ...teams.map((team) => ({ value: String(team.id), label: team.name })),
          ]}
          onChange={(value) => {
            setPage(1);
            setTeamFilter(value);
          }}
        />
        <SearchableSelect
          ariaLabel="Filter status"
          value={statusFilter}
          placeholder="Semua Status"
          options={[
            { value: '', label: 'Semua Status' },
            { value: 'scheduled', label: 'Terjadwal' },
            { value: 'ongoing', label: 'Berlangsung' },
            { value: 'completed', label: 'Selesai' },
            { value: 'cancelled', label: 'Dibatalkan' },
          ]}
          onChange={(value) => {
            setPage(1);
            setStatusFilter(value);
          }}
        />
        <button
          type="button"
          onClick={handleResetFilters}
          disabled={!hasActiveFilters}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-45"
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
                        showSeconds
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
                        {ev.start_time ? `${formatTime(ev.start_time)} - ${formatTime(ev.end_time)}` : 'Jam belum diatur'}
                      </p>
                      <div className="mt-1">
                        <EventCountdown
                          eventDate={ev.event_date}
                          startTime={ev.start_time}
                          endTime={ev.end_time}
                          status={ev.status}
                          showSeconds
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
                      {/* {ev.latitude && ev.longitude && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-medium mt-0.5">
                          <MapPin className="h-3 w-3" /> GPS Terpasang
                        </span>
                      )} */}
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
              <SearchableSelect
                ariaLabel="Pilih Team"
                required
                disabled={isEditingFinishedOrPast}
                value={form.team_id}
                placeholder="Cari team..."
                options={teams.map((team) => ({
                  value: String(team.id),
                  label: `${team.name} (${team.area || 'Semua Area'})`,
                }))}
                onChange={handleTeamSelect}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Pilih Dealer *</label>
              <SearchableSelect
                ariaLabel="Pilih Dealer"
                required
                value={form.dealer_id}
                placeholder="-- Pilih Dealer --"
                options={[
                  { value: '', label: '-- Pilih Dealer --' },
                  ...dealers.map((dealer) => ({ value: String(dealer.id), label: dealer.name })),
                ]}
                onChange={(value) => setForm({ ...form, dealer_id: value })}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Area *</label>
              <input
                type="text"
                required
                list="event-area-options"
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none"
                placeholder="Contoh: Bandung Raya"
              />
              <datalist id="event-area-options">
                {uniqueAreas.map((option) => <option key={option} value={option} />)}
              </datalist>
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
            <div ref={mapLocationSearchRef} className="relative z-10 mb-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  role="combobox"
                  aria-label="Cari lokasi event"
                  disabled={mapLocationResolving}
                  aria-expanded={
                    mapLocationSearchOpen &&
                    (mapLocationSearchLoading || mapLocationSearchError !== '' || mapLocationSuggestions.length > 0)
                  }
                  aria-autocomplete="list"
                  aria-controls="roadshow-location-suggestions"
                  value={mapLocationSearch}
                  onFocus={() => setMapLocationSearchOpen(true)}
                  onChange={(event) => {
                    setMapLocationSearch(event.target.value);
                    setMapLocationSearchOpen(true);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape' && mapLocationSearchOpen) {
                      event.preventDefault();
                      event.stopPropagation();
                      setMapLocationSearchOpen(false);
                    }
                  }}
                  placeholder="Cari alamat, tempat, atau nama lokasi di Indonesia..."
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-red-500 focus:outline-none disabled:bg-zinc-100"
                />
              </div>
              {mapLocationSearchOpen &&
                (mapLocationSearchLoading || mapLocationSearchError || mapLocationSuggestions.length > 0) && (
                  <div
                    id="roadshow-location-suggestions"
                    role="listbox"
                    className="absolute inset-x-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-xl"
                  >
                    {mapLocationSearchLoading && (
                      <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-zinc-500">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-red-600" />
                        Mencari lokasi...
                      </div>
                    )}
                    {mapLocationSuggestions.map((suggestion) => (
                      <button
                        key={`${suggestion.lat}-${suggestion.lng}`}
                        type="button"
                        disabled={mapLocationResolving}
                        role="option"
                        aria-selected={false}
                        onClick={() => selectMapLocation(suggestion)}
                        className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left text-sm text-zinc-700 transition-colors hover:bg-red-50 hover:text-red-700"
                      >
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                        <span className="min-w-0 break-words">{suggestion.display_name}</span>
                      </button>
                    ))}
                    {mapLocationSearchError && (
                      <p role="status" className="px-3 py-2.5 text-xs text-zinc-500">
                        {mapLocationSearchError}
                      </p>
                    )}
                  </div>
                )}
              {mapLocationResolving && (
                <p role="status" className="mt-1.5 text-xs text-zinc-500">
                  Menyinkronkan alamat dan wilayah dari titik yang dipilih...
                </p>
              )}
            </div>
            <LeafletMapPicker
              latitude={form.latitude}
              longitude={form.longitude}
              onChange={(lat, lng) => {
                cancelRegionGeocode();
                setForm((prev) => ({ ...prev, latitude: lat, longitude: lng }));
              }}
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
                  cancelRegionGeocode();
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
                }}
                onTextChange={(txt) => {
                  cancelRegionGeocode();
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
                  }));
                }}
                onClear={() => {
                  cancelRegionGeocode();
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
                  cancelRegionGeocode();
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
                }}
                onTextChange={(txt) => {
                  cancelRegionGeocode();
                  setForm((prev) => ({
                    ...prev,
                    regency: txt,
                    regency_id: '',
                    district: '',
                    district_id: '',
                    village: '',
                    village_id: '',
                  }));
                }}
                onClear={() => {
                  cancelRegionGeocode();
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
                  cancelRegionGeocode();
                  setForm((prev) => ({
                    ...prev,
                    district: opt.name,
                    district_id: opt.id,
                    village: '',
                    village_id: '',
                  }));
                  fetchVillages(opt.id);
                }}
                onTextChange={(txt) => {
                  cancelRegionGeocode();
                  setForm((prev) => ({
                    ...prev,
                    district: txt,
                    district_id: '',
                    village: '',
                    village_id: '',
                  }));
                }}
                onClear={() => {
                  cancelRegionGeocode();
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
                  geocodeRegionToMap(
                    [opt.name, form.district, form.regency, form.province],
                    form.address,
                    form.location_name
                  );
                }}
                onTextChange={(txt) => {
                  cancelRegionGeocode();
                  setForm((prev) => ({ ...prev, village: txt, village_id: '' }));
                }}
                onClear={() => {
                  cancelRegionGeocode();
                  setForm((prev) => ({ ...prev, village: '', village_id: '' }));
                }}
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
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    disabled={geocodingAddress || ![form.address, form.location_name, form.village, form.district, form.regency, form.province].some((part) => part.trim())}
                    onClick={() =>
                      geocodeRegionToMap(
                        [form.village, form.district, form.regency, form.province],
                        form.address,
                        form.location_name
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {geocodingAddress ? 'Mencari lokasi...' : 'Cari Lokasi pada Map'}
                  </button>
                </div>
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
                  className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-sm"
                />
                <SearchableSelect
                  ariaLabel="Role personil"
                  value={customPersonRole}
                  options={ROLES.map((role) => ({ value: role, label: role }))}
                  onChange={setCustomPersonRole}
                />
                <input
                  type="text"
                  value={customPersonPhone}
                  onChange={(e) => setCustomPersonPhone(e.target.value)}
                  placeholder="No. HP (opsional)"
                  className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-sm"
                />
                <button
                  type="button"
                  onClick={addCustomPersonnel}
                  className="h-10 rounded-xl bg-zinc-900 px-3 text-sm font-semibold text-white hover:bg-zinc-800"
                >
                  + Tambah Personil
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Status Event</label>
              <SearchableSelect
                ariaLabel="Status event"
                value={form.status}
                options={[
                  { value: 'scheduled', label: 'Terjadwal' },
                  { value: 'ongoing', label: 'Berlangsung' },
                  { value: 'completed', label: 'Selesai' },
                  { value: 'cancelled', label: 'Dibatalkan' },
                ]}
                onChange={(value) =>
                  setForm({ ...form, status: value as RoadshowEvent['status'] })
                }
              />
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
                    {formatTime(detailEvent.start_time)} s/d {formatTime(detailEvent.end_time)}
                  </p>
                  <EventCountdown
                    eventDate={detailEvent.event_date}
                    startTime={detailEvent.start_time}
                    endTime={detailEvent.end_time}
                    status={detailEvent.status}
                    showSeconds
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
