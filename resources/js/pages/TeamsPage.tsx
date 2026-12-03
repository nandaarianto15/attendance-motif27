import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Edit3, History, MapPin, Plus, Trash2, UserPlus, Users, XCircle } from 'lucide-react';
import api from '@/lib/api';
import { Team } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';

const MEMBER_ROLES = ['PIC', 'Sales', 'Mekanik', 'Player', 'Singer', 'Crew'];

export const TeamsPage: React.FC = () => {
  const { user, hasPermission, hasRole } = useAuth();
  const { showToast } = useToast();

  const [teams, setTeams] = useState<Team[]>([]);
  const [availableUsers, setAvailableUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [teamModal, setTeamModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [form, setForm] = useState({
    name: '',
    code: '',
    area: '',
    pic_user_id: '' as string | number,
    description: '',
    member_user_ids: [] as number[],
  });
  const [memberSearch, setMemberSearch] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick Register Member Modal (from Create Team assignment)
  const [quickRegisterOpen, setQuickRegisterOpen] = useState(false);
  const [quickForm, setQuickForm] = useState({ name: '', phone: '', email: '', position: 'Sales' });
  const [quickSaving, setQuickSaving] = useState(false);

  const [memberModalTeam, setMemberModalTeam] = useState<Team | null>(null);
  const [memberForm, setMemberForm] = useState({ name: '', role_in_team: 'Sales', phone: '', email: '' });
  const [addingMember, setAddingMember] = useState(false);

  // Team Activity History State
  const [historyTeam, setHistoryTeam] = useState<Team | null>(null);
  const [historyData, setHistoryData] = useState<{ events: any[]; assignment_logs: any[] } | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [histDateFrom, setHistDateFrom] = useState('');
  const [histDateTo, setHistDateTo] = useState('');
  const [histEventId, setHistEventId] = useState('');
  const [histMemberId, setHistMemberId] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);

  const loadTeams = async () => {
    setLoading(true);
    try {
      const [teamsRes, usersRes] = await Promise.all([
        api.get('/teams'),
        api.get('/teams/available-users').catch(() => ({ data: { data: [] } })),
      ]);
      setTeams(teamsRes.data.data || []);
      setAvailableUsers(usersRes.data.data || []);
    } catch {
      showToast('error', 'Gagal Memuat', 'Tidak dapat memuat daftar team.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeams();
  }, []);

  const canManageSpecificTeam = (team: Team) => {
    if (hasPermission('teams.manage')) return true;
    return hasRole('pic') && team.pic_user_id === user?.id;
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        code: form.code,
        area: form.area,
        pic_user_id: form.pic_user_id ? Number(form.pic_user_id) : null,
        description: form.description,
        ...(editingTeam ? {} : { member_user_ids: form.member_user_ids }),
      };

      if (editingTeam) {
        await api.put(`/teams/${editingTeam.id}`, payload);
        showToast('success', 'Team Diperbarui', 'Data team berhasil disimpan.');
      } else {
        await api.post('/teams', payload);
        showToast('success', 'Team Dibuat', 'Team baru dan anggota berhasil ditambahkan.');
      }
      setTeamModal(false);
      loadTeams();
    } catch (err: any) {
      showToast('error', 'Gagal', err.response?.data?.message || 'Periksa kembali nama/kode team.');
    } finally {
      setSaving(false);
    }
  };

  const toggleMemberSelect = (userId: number) => {
    setForm((prev) => ({
      ...prev,
      member_user_ids: prev.member_user_ids.includes(userId)
        ? prev.member_user_ids.filter((id) => id !== userId)
        : [...prev.member_user_ids, userId],
    }));
  };

  const handleQuickRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickSaving(true);
    try {
      const res = await api.post('/teams/quick-register-member', {
        name: quickForm.name,
        phone: quickForm.phone,
        email: quickForm.email || undefined,
        position: quickForm.position || 'Sales',
      });
      const newUser = res.data.data;
      setAvailableUsers((prev) => [...prev, newUser]);
      setForm((prev) => ({
        ...prev,
        member_user_ids: prev.member_user_ids.includes(newUser.id)
          ? prev.member_user_ids
          : [...prev.member_user_ids, newUser.id],
      }));
      showToast('success', 'Anggota Didaftarkan', res.data.message);
      setQuickForm({ name: '', phone: '', email: '', position: 'Sales' });
      setQuickRegisterOpen(false);
    } catch (err: any) {
      showToast('error', 'Gagal Mendaftar', err.response?.data?.message || 'Nomor HP atau email sudah terdaftar.');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberModalTeam) return;
    setAddingMember(true);
    try {
      const res = await api.post(`/teams/${memberModalTeam.id}/members`, {
        name: memberForm.name,
        role_in_team: memberForm.role_in_team,
        phone: memberForm.phone,
        email: memberForm.email || undefined,
      });
      showToast('success', 'Anggota & Akun Dibuat', res.data.message);
      setMemberForm({ name: '', role_in_team: 'Sales', phone: '', email: '' });
      loadTeams();
      setMemberModalTeam(null);
    } catch (err: any) {
      showToast('error', 'Gagal', err.response?.data?.message || 'Nomor HP atau email sudah terdaftar.');
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMember = async (teamId: number, memberId: number) => {
    try {
      await api.delete(`/teams/${teamId}/members/${memberId}`);
      showToast('success', 'Anggota Dihapus', 'Anggota telah dikeluarkan dari team.');
      loadTeams();
    } catch (err: any) {
      showToast('error', 'Gagal', err.response?.data?.message || 'Tidak dapat menghapus anggota.');
    }
  };

  const handleDeleteTeam = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/teams/${deleteTarget.id}`);
      showToast('success', 'Team Dihapus', `${deleteTarget.name} berhasil dihapus.`);
      setDeleteTarget(null);
      loadTeams();
    } catch {
      showToast('error', 'Gagal', 'Tidak dapat menghapus team.');
    }
  };

  const loadHistory = async (team: Team, overrides?: { dateFrom?: string; dateTo?: string; eventId?: string; memberId?: string }) => {
    setHistoryLoading(true);
    try {
      const df = overrides?.dateFrom ?? histDateFrom;
      const dt = overrides?.dateTo ?? histDateTo;
      const evId = overrides?.eventId ?? histEventId;
      const memId = overrides?.memberId ?? histMemberId;

      const res = await api.get(`/teams/${team.id}/history`, {
        params: {
          date_from: df || undefined,
          date_to: dt || undefined,
          event_id: evId || undefined,
          member_id: memId || undefined,
        },
      });
      setHistoryData({
        events: res.data.events || [],
        assignment_logs: res.data.assignment_logs || [],
      });
    } catch (err: any) {
      showToast('error', 'Gagal', err.response?.data?.message || 'Tidak dapat memuat riwayat team.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const openHistory = (team: Team) => {
    setHistoryTeam(team);
    setHistDateFrom('');
    setHistDateTo('');
    setHistEventId('');
    setHistMemberId('');
    loadHistory(team, { dateFrom: '', dateTo: '', eventId: '', memberId: '' });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Manajemen Team & Personil</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Penambahan anggota otomatis membuat akun login (password awal = Nomor HP, wajib ganti saat login pertama).
          </p>
        </div>
        {hasPermission('teams.manage') && (
          <button
            onClick={() => {
              setEditingTeam(null);
              setMemberSearch('');
              setForm({ name: '', code: '', area: '', pic_user_id: '', description: '', member_user_ids: [] });
              setTeamModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
          >
            <Plus className="h-4 w-4" />
            Buat Team Baru
          </button>
        )}
      </div>

      {loading ? (
        <SkeletonCard count={3} />
      ) : teams.length === 0 ? (
        <EmptyState icon={Users} title="Belum ada team" description="Buat team roadshow pertama Anda." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {teams.map((team) => {
            const canEditMembers = canManageSpecificTeam(team);
            return (
              <div key={team.id} className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded-md bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">
                        {team.code}
                      </span>
                      <h3 className="text-base font-bold text-zinc-900 mt-1.5">{team.name}</h3>
                      <p className="text-xs text-zinc-500">{team.area || 'Semua Area'}</p>
                    </div>
                    {hasPermission('teams.manage') && (
                      <div className="flex gap-1">
                        <button
                          onClick={() => {
                            setEditingTeam(team);
                            setForm({
                              name: team.name,
                              code: team.code,
                              area: team.area || '',
                              pic_user_id: team.pic_user_id || '',
                              description: team.description || '',
                              member_user_ids: [],
                            });
                            setTeamModal(true);
                          }}
                          className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(team)}
                          className="rounded-lg border border-zinc-200 p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-zinc-100 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-700">Anggota ({team.members?.length ?? 0})</span>
                      {canEditMembers && (
                        <button
                          onClick={() => setMemberModalTeam(team)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline"
                        >
                          <UserPlus className="h-3 w-3" /> Tambah Anggota
                        </button>
                      )}
                    </div>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                      {team.members?.map((m) => (
                        <div key={m.id} className="flex items-center justify-between rounded-lg bg-zinc-50 px-2.5 py-1.5 text-xs">
                          <div>
                            <span className="font-semibold text-zinc-900">{m.name}</span>
                            <span className="ml-1.5 text-[10px] font-semibold text-orange-600">{m.role_in_team}</span>
                            {m.phone && <p className="text-[10px] text-zinc-500">{m.phone}</p>}
                          </div>
                          {canEditMembers && (
                            <button
                              onClick={() => handleRemoveMember(team.id, m.id)}
                              className="text-zinc-400 hover:text-red-600"
                              title="Keluarkan anggota"
                            >
                              &times;
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-100 flex items-center justify-between text-[11px] text-zinc-500">
                  <span>
                    {team.events_count ?? 0} Event • {team.attendances_count ?? 0} Absensi
                  </span>
                  <button
                    onClick={() => openHistory(team)}
                    className="inline-flex items-center gap-1 font-semibold text-zinc-800 hover:text-red-600"
                  >
                    <History className="h-3.5 w-3.5" /> Riwayat Aktivitas
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Team Modal */}
      <Modal
        open={teamModal}
        onClose={() => setTeamModal(false)}
        disableClose={saving || quickRegisterOpen}
        title={editingTeam ? 'Edit Team' : 'Buat Team Baru'}
        maxWidth="lg"
      >
        <form onSubmit={handleSaveTeam} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Nama Team *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Kode Team *</label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="M27-CHARLIE"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Area Utama</label>
              <input
                type="text"
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">PIC / Leader Team</label>
              <select
                value={form.pic_user_id}
                onChange={(e) => setForm({ ...form, pic_user_id: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              >
                <option value="">-- Pilih PIC (Opsional) --</option>
                {availableUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role?.display_name || 'User'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Deskripsi</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </div>

          {!editingTeam && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-zinc-800">
                  Assign Anggota Sekaligus ({form.member_user_ids.length} dipilih)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Cari nama/email..."
                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs w-40 sm:w-44"
                  />
                  <button
                    type="button"
                    onClick={() => setQuickRegisterOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors shrink-0"
                  >
                    + Daftarkan Anggota Baru
                  </button>
                </div>
              </div>
              <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {availableUsers
                  .filter((u) =>
                    !memberSearch.trim()
                      ? true
                      : `${u.name} ${u.email}`.toLowerCase().includes(memberSearch.trim().toLowerCase())
                  )
                  .map((u) => {
                    const checked = form.member_user_ids.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => toggleMemberSelect(u.id)}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                          checked
                            ? 'border-red-600 bg-red-50 text-red-800 font-semibold'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        <span className="truncate">{u.name}</span>
                        <span className="text-[10px] text-zinc-400 shrink-0">{u.role?.display_name}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTeamModal(false)} className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold">
              Batal
            </button>
            <button type="submit" disabled={saving} className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white">
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Register Member Modal */}
      <Modal
        open={quickRegisterOpen}
        onClose={() => setQuickRegisterOpen(false)}
        disableClose={quickSaving}
        title="Daftarkan Anggota Baru"
        subtitle="Akun otomatis dibuat dengan role Member dan password awal = Nomor HP."
        maxWidth="md"
      >
        <form onSubmit={handleQuickRegister} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Nama Lengkap *</label>
            <input
              type="text"
              required
              value={quickForm.name}
              onChange={(e) => setQuickForm({ ...quickForm, name: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              placeholder="Contoh: Rizky Pratama"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Nomor HP * (Password Awal)</label>
            <input
              type="text"
              required
              value={quickForm.phone}
              onChange={(e) => setQuickForm({ ...quickForm, phone: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              placeholder="0812xxxxxxxx"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Email (Opsional)</label>
            <input
              type="email"
              value={quickForm.email}
              onChange={(e) => setQuickForm({ ...quickForm, email: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              placeholder="nama@gmail.com (otomatis jika kosong)"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Posisi / Role di Lapangan</label>
            <select
              value={quickForm.position}
              onChange={(e) => setQuickForm({ ...quickForm, position: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            >
              {MEMBER_ROLES.filter((r) => r !== 'PIC').map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setQuickRegisterOpen(false)}
              disabled={quickSaving}
              className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={quickSaving}
              className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {quickSaving ? 'Mendaftarkan...' : 'Simpan & Pilih Anggota'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Member + Auto Account Modal */}
      <Modal
        open={!!memberModalTeam}
        onClose={() => setMemberModalTeam(null)}
        title={`Tambah Anggota: ${memberModalTeam?.name}`}
        subtitle="Akun login website akan dibuat otomatis dengan password awal = Nomor HP."
        maxWidth="md"
      >
        <form onSubmit={handleAddMember} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Nama Lengkap *</label>
            <input
              type="text"
              required
              value={memberForm.name}
              onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Role dalam Team *</label>
            <select
              value={memberForm.role_in_team}
              onChange={(e) => setMemberForm({ ...memberForm, role_in_team: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            >
              {MEMBER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Nomor HP (Wajib & Unik) *</label>
            <input
              type="text"
              required
              value={memberForm.phone}
              onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })}
              placeholder="08123456789"
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Email (Opsional)</label>
            <input
              type="email"
              value={memberForm.email}
              onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
              placeholder="Kosongkan untuk generate otomatis"
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setMemberModalTeam(null)} className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold">
              Batal
            </button>
            <button type="submit" disabled={addingMember} className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white">
              {addingMember ? 'Memproses...' : 'Tambahkan & Buat Akun'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Rich Team Activity History Modal */}
      <Modal
        open={!!historyTeam}
        onClose={() => setHistoryTeam(null)}
        title={`Riwayat Aktivitas: ${historyTeam?.name}`}
        subtitle="Data relasional event, absensi check-in/out, kehadiran anggota, laporan, dan log perubahan penugasan."
        maxWidth="4xl"
      >
        {historyTeam && (
          <div className="space-y-4 text-xs">
            {/* Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <input
                type="date"
                value={histDateFrom}
                onChange={(e) => {
                  setHistDateFrom(e.target.value);
                  loadHistory(historyTeam, { dateFrom: e.target.value });
                }}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="date"
                value={histDateTo}
                onChange={(e) => {
                  setHistDateTo(e.target.value);
                  loadHistory(historyTeam, { dateTo: e.target.value });
                }}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <select
                value={histMemberId}
                onChange={(e) => {
                  setHistMemberId(e.target.value);
                  loadHistory(historyTeam, { memberId: e.target.value });
                }}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Semua Anggota</option>
                {historyTeam.members?.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role_in_team})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => openHistory(historyTeam)}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-zinc-100"
              >
                Reset Filter
              </button>
            </div>

            {historyLoading ? (
              <p className="text-center py-8 text-zinc-500">Memuat riwayat team...</p>
            ) : !historyData?.events?.length ? (
              <p className="text-center py-8 text-zinc-500">Belum ada riwayat event untuk filter ini.</p>
            ) : (
              <div className="space-y-3">
                {historyData.events.map((ev) => (
                  <div key={ev.id} className="rounded-xl border border-zinc-200 p-4 space-y-3 bg-white">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold text-red-600">{ev.event_code}</span>
                        <h4 className="text-sm font-bold text-zinc-900">{ev.name}</h4>
                        <p className="text-zinc-500 flex items-center gap-2 mt-0.5">
                          <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3" /> {ev.event_date}</span>
                          <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {ev.location_name} ({ev.area})</span>
                        </p>
                      </div>
                      <StatusBadge status={ev.status} />
                    </div>

                    {/* Assigned vs Present/Absent Members */}
                    <div>
                      <p className="font-semibold text-zinc-700 mb-1.5">
                        Kehadiran Anggota ({ev.present_count}/{ev.assigned_members.length} Hadir):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {ev.assigned_members.map((m: any, idx: number) => (
                          <span
                            key={idx}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium border ${
                              m.present
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-zinc-100 text-zinc-500 border-zinc-200'
                            }`}
                          >
                            {m.present ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                            {m.name} ({m.role})
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Attendance & Activity Summary */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-lg bg-zinc-50 p-3">
                      <div>
                        <p className="font-semibold text-zinc-800">Riwayat Check-In / Out</p>
                        {ev.attendance ? (
                          <p className="text-zinc-600 mt-0.5">
                            PIC: <b>{ev.attendance.personnel_name}</b> • In:{' '}
                            {ev.attendance.check_in_at
                              ? new Date(ev.attendance.check_in_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                              : '-'}{' '}
                            • Out:{' '}
                            {ev.attendance.check_out_at
                              ? new Date(ev.attendance.check_out_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                              : '-'}
                          </p>
                        ) : (
                          <p className="text-zinc-400 mt-0.5">Belum ada absensi</p>
                        )}
                      </div>
                      <div>
                        <p className="font-semibold text-zinc-800">Aktivitas & Laporan Motif27</p>
                        {ev.activity_report ? (
                          <p className="text-zinc-600 mt-0.5">
                            Visitor: <b>{ev.activity_report.visitors_count}</b> • Prospek:{' '}
                            <b>{ev.activity_report.hot_prospect}</b> • Deal: <b>{ev.activity_report.deal_on_spot}</b>
                          </p>
                        ) : (
                          <p className="text-zinc-400 mt-0.5">Belum ada laporan</p>
                        )}
                      </div>
                    </div>

                    {/* Photos */}
                    {(ev.attendance?.check_in_photo_url || ev.activity_report?.photos?.length > 0) && (
                      <div className="flex flex-wrap gap-2">
                        {ev.attendance?.check_in_photo_url && (
                          <a href={ev.attendance.check_in_photo_url} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-red-600 underline">
                            Foto Check-In
                          </a>
                        )}
                        {ev.attendance?.check_out_photo_url && (
                          <a href={ev.attendance.check_out_photo_url} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-orange-600 underline">
                            Foto Check-Out
                          </a>
                        )}
                        {ev.activity_report?.photos?.map((ph: any, i: number) => (
                          <a key={ph.id} href={ph.photo_url} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-zinc-700 underline">
                            Dokumentasi #{i + 1}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {/* Assignment Change Logs */}
                {historyData.assignment_logs?.length > 0 && (
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 space-y-2">
                    <h4 className="font-bold text-zinc-900">Riwayat Perubahan Penugasan</h4>
                    {historyData.assignment_logs.map((log) => (
                      <div key={log.id} className="flex items-center justify-between text-[11px] border-b border-zinc-200/70 pb-1.5 last:border-0 last:pb-0">
                        <span className="text-zinc-700">
                          <b>{log.event?.name}</b>: {log.description} ({log.changer?.name || 'Sistem'})
                        </span>
                        <span className="text-zinc-400 whitespace-nowrap ml-2">
                          {new Date(log.created_at).toLocaleDateString('id-ID')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteTeam}
        title="Hapus Team"
        message={`Yakin ingin menghapus team "${deleteTarget?.name}"?`}
      />
    </div>
  );
};
