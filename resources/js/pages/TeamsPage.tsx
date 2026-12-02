import React, { useEffect, useState } from 'react';
import { Edit3, History, Plus, Trash2, UserPlus, Users } from 'lucide-react';
import api from '@/lib/api';
import { Team } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/Skeleton';

const MEMBER_ROLES = ['PIC', 'Sales', 'Mekanik', 'Player', 'Singer', 'Crew'];

export const TeamsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();

  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);

  const [teamModal, setTeamModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [form, setForm] = useState({ name: '', code: '', area: '', description: '' });
  const [saving, setSaving] = useState(false);

  const [memberModalTeam, setMemberModalTeam] = useState<Team | null>(null);
  const [memberForm, setMemberForm] = useState({ name: '', role_in_team: 'Sales', phone: '' });

  const [historyTeam, setHistoryTeam] = useState<Team | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);

  const loadTeams = async () => {
    setLoading(true);
    try {
      const res = await api.get('/teams');
      setTeams(res.data.data || []);
    } catch {
      showToast('error', 'Gagal Memuat', 'Tidak dapat memuat daftar team.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeams();
  }, []);

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingTeam) {
        await api.put(`/teams/${editingTeam.id}`, form);
        showToast('success', 'Team Diperbarui', 'Data team berhasil disimpan.');
      } else {
        await api.post('/teams', form);
        showToast('success', 'Team Dibuat', 'Team baru berhasil ditambahkan.');
      }
      setTeamModal(false);
      loadTeams();
    } catch (err: any) {
      showToast('error', 'Gagal', err.response?.data?.message || 'Periksa kembali nama/kode team.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberModalTeam) return;
    try {
      await api.post(`/teams/${memberModalTeam.id}/members`, memberForm);
      showToast('success', 'Anggota Ditambahkan', `${memberForm.name} bergabung ke ${memberModalTeam.name}.`);
      setMemberForm({ name: '', role_in_team: 'Sales', phone: '' });
      loadTeams();
      setMemberModalTeam(null);
    } catch (err: any) {
      showToast('error', 'Gagal', err.response?.data?.message || 'Tidak dapat menambah anggota.');
    }
  };

  const handleRemoveMember = async (teamId: number, memberId: number) => {
    try {
      await api.delete(`/teams/${teamId}/members/${memberId}`);
      showToast('success', 'Anggota Dihapus', 'Anggota telah dikeluarkan dari team.');
      loadTeams();
    } catch {
      showToast('error', 'Gagal', 'Tidak dapat menghapus anggota.');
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

  const openHistory = async (team: Team) => {
    try {
      const res = await api.get(`/teams/${team.id}`);
      setHistoryTeam(res.data.data);
    } catch {
      showToast('error', 'Gagal', 'Tidak dapat memuat riwayat team.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Manajemen Team & Personil</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Kelola team custom, role anggota (PIC, Sales, Mekanik, Player, Singer), kontak, dan riwayat penugasan.
          </p>
        </div>
        {hasPermission('teams.manage') && (
          <button
            onClick={() => {
              setEditingTeam(null);
              setForm({ name: '', code: '', area: '', description: '' });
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
          {teams.map((team) => (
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
                            description: team.description || '',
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
                    {hasPermission('teams.manage') && (
                      <button
                        onClick={() => setMemberModalTeam(team)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline"
                      >
                        <UserPlus className="h-3 w-3" /> Tambah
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
                        {hasPermission('teams.manage') && (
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
                  <History className="h-3.5 w-3.5" /> Riwayat
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Team Modal */}
      <Modal
        open={teamModal}
        onClose={() => setTeamModal(false)}
        title={editingTeam ? 'Edit Team' : 'Buat Team Baru'}
        maxWidth="md"
      >
        <form onSubmit={handleSaveTeam} className="space-y-3.5">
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
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Deskripsi</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </div>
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

      {/* Add Member Modal */}
      <Modal
        open={!!memberModalTeam}
        onClose={() => setMemberModalTeam(null)}
        title={`Tambah Anggota — ${memberModalTeam?.name}`}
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
            <label className="block text-xs font-semibold text-zinc-700 mb-1">No. HP / WhatsApp</label>
            <input
              type="text"
              value={memberForm.phone}
              onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setMemberModalTeam(null)} className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold">
              Batal
            </button>
            <button type="submit" className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white">
              Tambahkan
            </button>
          </div>
        </form>
      </Modal>

      {/* History Modal */}
      <Modal
        open={!!historyTeam}
        onClose={() => setHistoryTeam(null)}
        title={`Riwayat Penugasan — ${historyTeam?.name}`}
        maxWidth="2xl"
      >
        {historyTeam && (
          <div className="space-y-3 text-xs">
            {historyTeam.events?.length ? (
              historyTeam.events.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between rounded-xl border border-zinc-200 p-3">
                  <div>
                    <p className="font-semibold text-zinc-900">{ev.name}</p>
                    <p className="text-zinc-500">
                      {ev.event_date} • {ev.location_name} ({ev.area})
                    </p>
                  </div>
                  <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 font-semibold uppercase text-[10px]">
                    {ev.status}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-zinc-500 text-center py-6">Belum ada riwayat event untuk team ini.</p>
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
