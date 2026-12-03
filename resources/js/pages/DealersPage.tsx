import React, { useEffect, useState } from 'react';
import { Building2, Edit3, MapPin, Phone, Plus, Search, Trash2, User } from 'lucide-react';
import api from '@/lib/api';
import { Dealer } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonTable } from '@/components/ui/Skeleton';

const emptyDealer = {
  name: '',
  pic_name: '',
  contact_name: '',
  phone: '',
  address: '',
  is_active: true,
};

export const DealersPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();

  const [dealers, setDealers] = useState<Dealer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Dealer | null>(null);
  const [form, setForm] = useState({ ...emptyDealer });
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Dealer | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDealers = async () => {
    setLoading(true);
    try {
      const res = await api.get('/dealers', { params: { search: search || undefined } });
      setDealers(res.data.data || []);
    } catch {
      showToast('error', 'Gagal Memuat', 'Tidak dapat memuat daftar dealer.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDealers();
  }, [search]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyDealer });
    setModalOpen(true);
  };

  const openEdit = (d: Dealer) => {
    setEditing(d);
    setForm({
      name: d.name,
      pic_name: d.pic_name || '',
      contact_name: d.contact_name || '',
      phone: d.phone || '',
      address: d.address || '',
      is_active: d.is_active,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/dealers/${editing.id}`, form);
        showToast('success', 'Dealer Diperbarui', 'Data dealer berhasil disimpan.');
      } else {
        await api.post('/dealers', form);
        showToast('success', 'Dealer Ditambahkan', 'Dealer baru berhasil disimpan.');
      }
      setModalOpen(false);
      loadDealers();
    } catch (err: any) {
      showToast('error', 'Gagal', err.response?.data?.message || 'Periksa kembali data dealer.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/dealers/${deleteTarget.id}`);
      showToast('success', 'Dealer Dihapus', `${deleteTarget.name} telah dihapus.`);
      setDeleteTarget(null);
      loadDealers();
    } catch (err: any) {
      showToast('error', 'Tidak Dapat Menghapus', err.response?.data?.message || 'Dealer masih memiliki event.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Manajemen Dealer</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Kelola master data dealer Honda beserta PIC, kontak, dan alamat yang terhubung ke jadwal event.
          </p>
        </div>
        {hasPermission('events.create') && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
          >
            <Plus className="h-4 w-4" /> Tambah Dealer
          </button>
        )}
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4">
        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama dealer, PIC, atau alamat..."
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-9 pr-3 py-2 text-xs focus:border-red-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <SkeletonTable rows={5} />
      ) : dealers.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Belum ada data dealer"
          description="Tambahkan dealer Honda agar dapat dipilih pada jadwal roadshow."
        />
      ) : (
        <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600 font-semibold">
                <tr>
                  <th className="px-4 py-3">Nama Dealer</th>
                  <th className="px-4 py-3">PIC & Kontak</th>
                  <th className="px-4 py-3">Alamat</th>
                  <th className="px-4 py-3">Total Event</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {dealers.map((d) => (
                  <tr key={d.id} className="hover:bg-zinc-50/70">
                    <td className="px-4 py-3.5 font-semibold text-zinc-900">{d.name}</td>
                    <td className="px-4 py-3.5">
                      <p className="text-zinc-800 inline-flex items-center gap-1">
                        <User className="h-3 w-3 text-zinc-400" /> {d.pic_name || '-'}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-0.5 flex items-center gap-1">
                        <Phone className="h-3 w-3 text-zinc-400" />
                        {d.contact_name ? `${d.contact_name} • ` : ''}
                        {d.phone || '-'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 max-w-xs">
                      <p className="text-zinc-600 inline-flex items-start gap-1">
                        <MapPin className="h-3.5 w-3.5 text-zinc-400 shrink-0 mt-0.5" />
                        <span>{d.address || '-'}</span>
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-full bg-orange-50 border border-orange-200 px-2.5 py-0.5 text-[11px] font-semibold text-orange-700">
                        {d.events_count ?? 0} Event
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          d.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-500'
                        }`}
                      >
                        {d.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-1">
                      {hasPermission('events.update') && (
                        <button
                          onClick={() => openEdit(d)}
                          className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100"
                          title="Edit Dealer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {hasPermission('events.delete') && (
                        <button
                          onClick={() => setDeleteTarget(d)}
                          className="rounded-lg border border-zinc-200 p-1.5 text-red-600 hover:bg-red-50"
                          title="Hapus Dealer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Dealer' : 'Tambah Dealer Baru'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Nama Dealer *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Contoh: Daya Motor Cimahi"
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Nama PIC Dealer</label>
              <input
                type="text"
                value={form.pic_name}
                onChange={(e) => setForm({ ...form, pic_name: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Nama Kontak</label>
              <input
                type="text"
                value={form.contact_name}
                onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Nomor HP / Telepon</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Alamat Lengkap</label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-zinc-700">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            Dealer Aktif
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Dealer'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Dealer"
        message={`Yakin ingin menghapus dealer "${deleteTarget?.name}"?`}
      />
    </div>
  );
};
