import React, { useEffect, useState } from 'react';
import { BarChart3, Download, FileSpreadsheet, FileText } from 'lucide-react';
import api, { downloadAuthenticatedFile } from '@/lib/api';
import { RoadshowEvent, Team } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';

export const MonitoringPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [teams, setTeams] = useState<Team[]>([]);
  const [events, setEvents] = useState<RoadshowEvent[]>([]);
  const [summary, setSummary] = useState<any>({});
  const [byArea, setByArea] = useState<any[]>([]);

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [teamId, setTeamId] = useState('');
  const [area, setArea] = useState('');
  const [dealer, setDealer] = useState('');

  const loadMonitoring = async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = {};
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      if (teamId) params.team_id = teamId;
      if (area) params.area = area;
      if (dealer) params.dealer = dealer;

      const [monRes, teamRes] = await Promise.all([
        api.get('/monitoring', { params }),
        api.get('/teams'),
      ]);
      setSummary(monRes.data.summary || {});
      setByArea(monRes.data.by_area || []);
      setEvents(monRes.data.events || []);
      setTeams(teamRes.data.data || []);
    } catch {
      showToast('error', 'Gagal Memuat', 'Tidak dapat memuat data rekap monitoring.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMonitoring();
  }, [dateFrom, dateTo, teamId, area, dealer]);

  const handleExport = async (type: 'pdf' | 'excel') => {
    try {
      const qs = new URLSearchParams();
      if (dateFrom) qs.set('date_from', dateFrom);
      if (dateTo) qs.set('date_to', dateTo);
      if (teamId) qs.set('team_id', teamId);
      if (area) qs.set('area', area);
      if (dealer) qs.set('dealer', dealer);

      const ext = type === 'pdf' ? 'pdf' : 'xlsx';
      await downloadAuthenticatedFile(`/monitoring/export/${type}?${qs.toString()}`, `rekap-roadshow.${ext}`);
      showToast('success', 'Ekspor Berhasil', `Rekap ${ext.toUpperCase()} sedang diunduh.`);
    } catch {
      showToast('error', 'Gagal Ekspor', 'Tidak dapat mengekspor data.');
    }
  };

  const uniqueAreas = Array.from(new Set(teams.map((t) => t.area).filter(Boolean) as string[]));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Rekap & Monitoring Roadshow</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Pantau kelengkapan absensi, laporan Motif27, dan performa per periode, team, area, dan dealer.
          </p>
        </div>
        {hasPermission('reports.export') && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleExport('pdf')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              <FileText className="h-3.5 w-3.5" /> Export PDF
            </button>
            <button
              onClick={() => handleExport('excel')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs"
          title="Dari Tanggal"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs"
          title="Sampai Tanggal"
        />
        <select
          value={teamId}
          onChange={(e) => setTeamId(e.target.value)}
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs"
        >
          <option value="">Semua Team</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select
          value={area}
          onChange={(e) => setArea(e.target.value)}
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs"
        >
          <option value="">Semua Area</option>
          {uniqueAreas.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={dealer}
          onChange={(e) => setDealer(e.target.value)}
          placeholder="Filter Dealer..."
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs"
        />
      </div>

      {loading ? (
        <SkeletonCard count={4} />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
            {[
              ['Total Event', summary.total_events ?? 0],
              ['Total Pengunjung', summary.total_visitors ?? 0],
              ['Hot Prospect', summary.total_hot_prospect ?? 0],
              ['Deal On The Spot', summary.total_deals ?? 0],
              ['Download MotorkuX', summary.total_motorkux ?? 0],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-2xl border border-zinc-200 bg-white p-4">
                <p className="text-[11px] font-medium text-zinc-500">{label}</p>
                <p className="text-xl font-bold text-zinc-900 mt-1">{val}</p>
              </div>
            ))}
          </div>

          {/* Per Area Breakdown */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-zinc-900 mb-3 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-red-600" /> Performa per Area
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {byArea.map((a) => (
                <div key={a.area} className="rounded-xl border border-zinc-100 bg-zinc-50 p-3.5 text-xs">
                  <p className="font-bold text-zinc-900">{a.area}</p>
                  <p className="text-zinc-600 mt-1">
                    {a.events} Event • {a.attendances} Absensi • {a.reports} Report •{' '}
                    <span className="font-semibold text-orange-600">{a.deals} Deal</span>
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Recap Table */}
          <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3">Tanggal & Event</th>
                    <th className="px-4 py-3">Team & Area</th>
                    <th className="px-4 py-3">Status Event</th>
                    <th className="px-4 py-3">Absensi</th>
                    <th className="px-4 py-3">Report Motif27</th>
                    <th className="px-4 py-3">Pengunjung / Deal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {events.map((ev) => {
                    const att = ev.attendances?.[0];
                    const rep = ev.activity_report;
                    return (
                      <tr key={ev.id} className="hover:bg-zinc-50/70">
                        <td className="px-4 py-3">
                          <span className="text-[11px] font-semibold text-red-600">{ev.event_date}</span>
                          <p className="font-semibold text-zinc-900">{ev.name}</p>
                          <p className="text-[11px] text-zinc-500">{ev.dealer || '-'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-zinc-800">{ev.team_display_name}</p>
                          <p className="text-[11px] text-zinc-500">{ev.area}</p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={ev.status} />
                        </td>
                        <td className="px-4 py-3">
                          {att ? (
                            <StatusBadge status={att.status} />
                          ) : (
                            <span className="text-[11px] text-zinc-400">Belum Absen</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {rep ? (
                            <StatusBadge status={rep.status} />
                          ) : (
                            <span className="text-[11px] text-zinc-400">Belum Lapor</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {rep ? `${rep.visitors_count} / ${rep.deal_on_spot} deal` : '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
