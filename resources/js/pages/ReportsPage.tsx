import React, { useEffect, useState } from 'react';
import {
  ClipboardList,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import api, { downloadAuthenticatedFile } from '@/lib/api';
import { ActivityReport, DisplayProduct, RoadshowEvent } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { formatTime } from '@/lib/format';

const asCount = (value: string | number | null | undefined) =>
  value !== null && value !== undefined && /^\d+$/.test(String(value)) ? String(value) : '0';

const emptyReport = {
  roadshow_event_id: '',
  event_name: '',
  report_date: new Date().toISOString().slice(0, 10),
  location_name: '',
  area: '',
  dealer: '',
  district: '',
  regency: '',
  mechanics_count: '0',
  visitors_count: '0',
  motorkux_downloads: '0',
  service_count: '0',
  hot_prospect: '0',
  deal_on_spot: '0',
  sales_count: '0',
  qr_scan_count: '0',
  test_ride_count: '0',
  display_products: [{ name: '', unit_count: '' }] as DisplayProduct[],
  player_name: '',
  player_phone: '',
  singer_name: '',
  singer_phone: '',
  check_in_time: '',
  check_out_time: '',
  notes: '',
  status: 'submitted' as ActivityReport['status'],
};

export const ReportsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();

  const [reports, setReports] = useState<ActivityReport[]>([]);
  const [events, setEvents] = useState<RoadshowEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ActivityReport | null>(null);
  const [form, setForm] = useState({ ...emptyReport });
  const [photos, setPhotos] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  const [viewTarget, setViewTarget] = useState<ActivityReport | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ActivityReport | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [repRes, evRes] = await Promise.all([
        api.get('/reports', { params: { search: search || undefined } }),
        api.get('/events', { params: { all: true } }),
      ]);
      setReports(repRes.data.data || []);
      setEvents(evRes.data.data || []);
    } catch {
      showToast('error', 'Gagal Memuat', 'Tidak dapat memuat daftar laporan Motif27.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [search]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyReport, display_products: [{ name: '', unit_count: '' }] });
    setPhotos([]);
    setFormOpen(true);
  };

  const openEdit = (r: ActivityReport) => {
    setEditing(r);
    setForm({
      roadshow_event_id: String(r.roadshow_event_id),
      event_name: r.event_name,
      report_date: r.report_date,
      location_name: r.location_name,
      area: r.area,
      dealer: r.dealer || '',
      district: r.district || '',
      regency: r.regency || '',
      mechanics_count: asCount(r.mechanics_count),
      visitors_count: asCount(r.visitors_count),
      motorkux_downloads: asCount(r.motorkux_downloads),
      service_count: asCount(r.service_count),
      hot_prospect: asCount(r.hot_prospect),
      deal_on_spot: asCount(r.deal_on_spot),
      sales_count: asCount(r.sales_count),
      qr_scan_count: asCount(r.qr_scan_count),
      test_ride_count: asCount(r.test_ride_count),
      display_products: r.display_products?.length ? r.display_products : [{ name: '', unit_count: '' }],
      player_name: r.player_name || '',
      player_phone: r.player_phone || '',
      singer_name: r.singer_name || '',
      singer_phone: r.singer_phone || '',
      check_in_time: r.check_in_time ? formatTime(r.check_in_time) : '',
      check_out_time: r.check_out_time ? formatTime(r.check_out_time) : '',
      notes: r.notes || '',
      status: r.status,
    });
    setPhotos([]);
    setFormOpen(true);
  };

  const handleEventSelect = (eventId: string) => {
    const ev = events.find((e) => e.id === Number(eventId));
    if (!ev) {
      setForm((p) => ({ ...p, roadshow_event_id: eventId }));
      return;
    }

    const player = ev.personnel?.find((p) => p.role.toLowerCase() === 'player');
    const singer = ev.personnel?.find((p) => p.role.toLowerCase() === 'singer');
    const att = ev.attendances?.[0];

    setForm((prev) => ({
      ...prev,
      roadshow_event_id: eventId,
      event_name: ev.name,
      report_date: ev.event_date,
      location_name: ev.location_name,
      area: ev.area,
      dealer: ev.dealer_record?.name || ev.dealer || '',
      district: ev.district || '',
      regency: ev.regency || '',
      player_name: player?.name || '',
      player_phone: player?.phone || '',
      singer_name: singer?.name || '',
      singer_phone: singer?.phone || '',
      check_in_time: att?.check_in_at
        ? formatTime(att.check_in_at)
        : ev.start_time ? formatTime(ev.start_time) : '',
      check_out_time: att?.check_out_at
        ? formatTime(att.check_out_at)
        : ev.end_time ? formatTime(ev.end_time) : '',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (k === 'display_products') {
          const clean = (v as DisplayProduct[]).filter((p) => p.name.trim() !== '');
          fd.append('display_products', JSON.stringify(clean));
        } else {
          fd.append(k, String(v ?? ''));
        }
      });
      photos.forEach((file) => fd.append('photos[]', file));

      if (editing) {
        await api.post(`/reports/${editing.id}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast('success', 'Laporan Diperbarui', 'Perubahan laporan Motif27 berhasil disimpan.');
      } else {
        await api.post('/reports', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast('success', 'Laporan Disimpan', 'Laporan kegiatan Motif27 berhasil dibuat.');
      }
      setFormOpen(false);
      loadData();
    } catch (err: any) {
      showToast('error', 'Gagal Menyimpan', err.response?.data?.message || 'Periksa kembali input Anda.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/reports/${deleteTarget.id}`);
      showToast('success', 'Laporan Dihapus', 'Laporan berhasil dihapus.');
      setDeleteTarget(null);
      loadData();
    } catch {
      showToast('error', 'Gagal Menghapus', 'Tidak dapat menghapus laporan.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async (report: ActivityReport, type: 'pdf' | 'excel') => {
    try {
      const ext = type === 'pdf' ? 'pdf' : 'xlsx';
      await downloadAuthenticatedFile(`/reports/${report.id}/export/${type}`, `laporan-${report.id}.${ext}`);
      showToast('success', 'Ekspor Berhasil', `File ${ext.toUpperCase()} sedang diunduh.`);
    } catch {
      showToast('error', 'Gagal Ekspor', 'Tidak dapat mengekspor laporan.');
    }
  };

  const metricFields: { key: keyof typeof emptyReport; label: string }[] = [
    { key: 'mechanics_count', label: 'Jumlah Mekanik Hadir' },
    { key: 'sales_count', label: 'Jumlah Sales Hadir' },
    { key: 'visitors_count', label: 'Jumlah Pengunjung' },
    { key: 'motorkux_downloads', label: 'Download MotorkuX' },
    { key: 'service_count', label: 'Jumlah Service' },
    { key: 'hot_prospect', label: 'Hot Prospect' },
    { key: 'deal_on_spot', label: 'Deal On The Spot' },
    { key: 'qr_scan_count', label: 'Jumlah Scan QR' },
    { key: 'test_ride_count', label: 'Test Ride' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Laporan Kegiatan (Format Motif27)</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Masukkan angka indikator, multiple produk display, dokumentasi foto, serta ekspor PDF & Excel.
          </p>
        </div>
        {hasPermission('reports.create') && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors shadow-xs"
          >
            <Plus className="h-4 w-4" />
            Buat Laporan Motif27
          </button>
        )}
      </div>

      {/* Search */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4">
        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama event, dealer, area..."
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-9 pr-3 py-2 text-xs focus:border-red-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <SkeletonTable rows={5} />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Belum ada laporan kegiatan"
          description="Buat laporan Motif27 pertama untuk event roadshow yang sudah berjalan."
        />
      ) : (
        <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600 font-semibold">
                <tr>
                  <th className="px-4 py-3">Tanggal & Event</th>
                  <th className="px-4 py-3">Area & Dealer</th>
                  <th className="px-4 py-3">Pengunjung / Prospek / Deal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi & Ekspor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {reports.map((rep) => (
                  <tr key={rep.id} className="hover:bg-zinc-50/70">
                    <td className="px-4 py-3.5">
                      <span className="text-[11px] font-semibold text-red-600">{rep.report_date}</span>
                      <p className="font-semibold text-zinc-900 mt-0.5">{rep.event_name}</p>
                      <p className="text-[11px] text-zinc-500">{rep.location_name}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-zinc-800">{rep.area}</p>
                      <p className="text-[11px] text-zinc-500">{rep.dealer || '-'}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="rounded bg-zinc-100 px-2 py-0.5 font-medium">
                          Visitor: <b>{rep.visitors_count}</b>
                        </span>
                        <span className="rounded bg-orange-50 text-orange-700 px-2 py-0.5 font-medium">
                          Prospek: <b>{rep.hot_prospect}</b>
                        </span>
                        <span className="rounded bg-emerald-50 text-emerald-700 px-2 py-0.5 font-medium">
                          Deal: <b>{rep.deal_on_spot}</b>
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={rep.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setViewTarget(rep)}
                          className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100"
                          title="Lihat Detail"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {hasPermission('reports.export') && (
                          <>
                            <button
                              onClick={() => handleExport(rep, 'pdf')}
                              className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                              title="Export PDF"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleExport(rep, 'excel')}
                              className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                              title="Export Excel"
                            >
                              <FileSpreadsheet className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        {hasPermission('reports.update') && (
                          <button
                            onClick={() => openEdit(rep)}
                            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100"
                            title="Edit"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {hasPermission('reports.delete') && (
                          <button
                            onClick={() => setDeleteTarget(rep)}
                            className="rounded-lg border border-zinc-200 p-1.5 text-red-600 hover:bg-red-50"
                            title="Hapus"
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
        </div>
      )}

      {/* Form Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Laporan Motif27' : 'Buat Laporan Motif27'}
        subtitle='Isi angka, teks, atau "-" jika tidak ada aktivitas pada indikator tertentu.'
        maxWidth="4xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Pilih Jadwal Roadshow *</label>
              <SearchableSelect
                ariaLabel="Pilih jadwal roadshow"
                required
                disabled={!!editing}
                value={form.roadshow_event_id}
                placeholder="-- Pilih Event --"
                options={[
                  { value: '', label: '-- Pilih Event --' },
                  ...events.map((event) => ({
                    value: String(event.id),
                    label: `[${event.event_date}] ${event.name} (${event.area})`,
                  })),
                ]}
                onChange={handleEventSelect}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Nama Event *</label>
              <input
                type="text"
                required
                value={form.event_name}
                onChange={(e) => setForm({ ...form, event_name: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Tanggal *</label>
              <input
                type="date"
                required
                value={form.report_date}
                onChange={(e) => setForm({ ...form, report_date: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Area *</label>
              <input
                type="text"
                required
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Dealer</label>
              <input
                type="text"
                value={form.dealer}
                onChange={(e) => setForm({ ...form, dealer: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Lokasi *</label>
              <input
                type="text"
                required
                value={form.location_name}
                onChange={(e) => setForm({ ...form, location_name: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Kecamatan</label>
                <input
                  type="text"
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Kabupaten</label>
                <input
                  type="text"
                  value={form.regency}
                  onChange={(e) => setForm({ ...form, regency: e.target.value })}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Motif27 Metrics */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
            <h4 className="text-xs font-bold text-zinc-900 mb-3">Indikator Kegiatan (Support "-", Angka, atau Teks)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {metricFields.map((f) => (
                <div key={f.key}>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">{f.label}</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="1"
                    value={String(form[f.key] ?? '-')}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Multiple Display Products */}
          <div className="rounded-xl border border-zinc-200 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-zinc-900">Produk Display</h4>
              <button
                type="button"
                onClick={() =>
                  setForm((p) => ({
                    ...p,
                    display_products: [...p.display_products, { name: '', unit_count: '' }],
                  }))
                }
                className="text-xs font-semibold text-red-600 hover:underline"
              >
                + Tambah Produk
              </button>
            </div>
            {form.display_products.map((prod, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                <input
                  type="text"
                  value={prod.name}
                  onChange={(e) => {
                    const next = [...form.display_products];
                    next[idx].name = e.target.value;
                    setForm({ ...form, display_products: next });
                  }}
                  placeholder="Nama Produk (mis: Honda Stylo 160)"
                  className="sm:col-span-3 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={prod.unit_count || ''}
                  onChange={(e) => {
                    const next = [...form.display_products];
                    next[idx].unit_count = e.target.value;
                    setForm({ ...form, display_products: next });
                  }}
                  placeholder="Unit (mis: 2)"
                  className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      display_products: p.display_products.filter((_, i) => i !== idx),
                    }))
                  }
                  className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs text-red-600 hover:bg-red-50"
                >
                  Hapus
                </button>
              </div>
            ))}
          </div>

          {/* Player, Singer, Check-in/out */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Nama Player</label>
              <input
                type="text"
                value={form.player_name}
                onChange={(e) => setForm({ ...form, player_name: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Kontak Player</label>
              <input
                type="text"
                value={form.player_phone}
                onChange={(e) => setForm({ ...form, player_phone: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Nama Singer</label>
              <input
                type="text"
                value={form.singer_name}
                onChange={(e) => setForm({ ...form, singer_name: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Kontak Singer</label>
              <input
                type="text"
                value={form.singer_phone}
                onChange={(e) => setForm({ ...form, singer_phone: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Jam Check-In</label>
              <input
                type="time"
                value={form.check_in_time}
                onChange={(e) => setForm({ ...form, check_in_time: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Jam Check-Out</label>
              <input
                type="time"
                value={form.check_out_time}
                onChange={(e) => setForm({ ...form, check_out_time: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Dokumentasi Foto Kegiatan (Multiple)</label>
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={(e) => setPhotos(Array.from(e.target.files || []))}
              className="block w-full text-xs text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-red-50 file:px-3 py-2 file:text-xs file:font-semibold file:text-red-700"
            />
            {photos.length > 0 && (
              <p className="text-[11px] text-emerald-700 mt-1">{photos.length} foto siap diunggah.</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Status Laporan</label>
              <SearchableSelect
                ariaLabel="Status laporan"
                value={form.status}
                options={[
                  { value: 'draft', label: 'Draft' },
                  { value: 'submitted', label: 'Submitted' },
                  { value: 'verified', label: 'Terverifikasi' },
                ]}
                onChange={(value) =>
                  setForm({ ...form, status: value as ActivityReport['status'] })
                }
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Catatan</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Laporan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Detail Modal */}
      <Modal
        open={!!viewTarget}
        onClose={() => setViewTarget(null)}
        title={viewTarget?.event_name || 'Detail Laporan Motif27'}
        subtitle={`${viewTarget?.report_date} • ${viewTarget?.location_name} (${viewTarget?.area})`}
        maxWidth="2xl"
      >
        {viewTarget && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                ['Mekanik Hadir', viewTarget.mechanics_count],
                ['Sales Hadir', viewTarget.sales_count],
                ['Pengunjung', viewTarget.visitors_count],
                ['Download MotorkuX', viewTarget.motorkux_downloads],
                ['Service', viewTarget.service_count],
                ['Hot Prospect', viewTarget.hot_prospect],
                ['Deal On The Spot', viewTarget.deal_on_spot],
                ['Scan QR', viewTarget.qr_scan_count],
                ['Test Ride', viewTarget.test_ride_count],
              ].map(([lbl, val]) => (
                <div key={lbl} className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
                  <p className="text-[11px] text-zinc-500">{lbl}</p>
                  <p className="text-sm font-bold text-zinc-900 mt-0.5">{val}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-zinc-200 p-3 space-y-1.5">
              <p className="font-semibold text-zinc-800">Produk Display:</p>
              <div className="flex flex-wrap gap-1.5">
                {viewTarget.display_products?.length ? (
                  viewTarget.display_products.map((p, i) => (
                    <span key={i} className="rounded-lg bg-orange-50 border border-orange-200 px-2.5 py-1 text-orange-800 font-medium">
                      {p.name} {p.unit_count ? `(${p.unit_count} unit)` : ''}
                    </span>
                  ))
                ) : (
                  <span className="text-zinc-500">-</span>
                )}
              </div>
              <p className="pt-2 text-zinc-600">
                <b>Player:</b> {viewTarget.player_name || '-'} ({viewTarget.player_phone || '-'}) •{' '}
                <b>Singer:</b> {viewTarget.singer_name || '-'} ({viewTarget.singer_phone || '-'})
              </p>
              <p className="text-zinc-600">
                <b>Check-In / Out:</b> {viewTarget.check_in_time || '-'} s/d {viewTarget.check_out_time || '-'}
              </p>
            </div>

            {viewTarget.photos && viewTarget.photos.length > 0 && (
              <div>
                <p className="font-semibold text-zinc-800 mb-2">Dokumentasi Foto:</p>
                <div className="grid grid-cols-2 gap-2">
                  {viewTarget.photos.map((ph) => (
                    <img key={ph.id} src={ph.photo_url} alt="Dokumentasi" className="h-36 w-full object-cover rounded-xl border" />
                  ))}
                </div>
              </div>
            )}

            {hasPermission('reports.export') && (
              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
                <button
                  onClick={() => handleExport(viewTarget, 'pdf')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 font-semibold text-white hover:bg-red-700"
                >
                  <Download className="h-3.5 w-3.5" /> Unduh PDF
                </button>
                <button
                  onClick={() => handleExport(viewTarget, 'excel')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-semibold text-white hover:bg-emerald-700"
                >
                  <Download className="h-3.5 w-3.5" /> Unduh Excel
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Laporan Kegiatan"
        message={`Yakin ingin menghapus laporan untuk "${deleteTarget?.event_name}"?`}
      />
    </div>
  );
};
