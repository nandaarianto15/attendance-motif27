import React, { useEffect, useState } from 'react';
import { Bell, BellRing, CheckCheck, MessageSquare } from 'lucide-react';
import api from '@/lib/api';
import { AppNotification } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatDateTime } from '@/lib/format';

export const NotificationsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [whatsappLogs, setWhatsappLogs] = useState<any[]>([]);
  const [whatsappEnabled, setWhatsappEnabled] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const res = await api.get('/notifications');
      setNotifications(res.data.notifications || []);
      setWhatsappLogs(res.data.whatsapp_logs || []);
      setWhatsappEnabled(res.data.whatsapp_enabled || false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const markRead = async (id: number) => {
    await api.post(`/notifications/${id}/read`);
    loadNotifications();
  };

  const markAllRead = async () => {
    await api.post('/notifications/read-all');
    showToast('success', 'Selesai', 'Semua notifikasi ditandai telah dibaca.');
    loadNotifications();
  };

  const runReminders = async () => {
    const res = await api.post('/notifications/run-reminders');
    showToast(
      'success',
      'Reminder Diproses',
      `${res.data.result?.notifications_dispatched ?? 0} notifikasi pengingat baru dibuat.`
    );
    loadNotifications();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Notifikasi & Reminder</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Pengingat otomatis H-7, H-3, H-1, Hari H, serta peringatan data event yang belum lengkap.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasPermission('events.create') && (
            <button
              onClick={runReminders}
              className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 hover:bg-orange-100"
            >
              <BellRing className="h-3.5 w-3.5" /> Jalankan Cek Reminder
            </button>
          )}
          <button
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
          >
            <CheckCheck className="h-3.5 w-3.5" /> Tandai Semua Dibaca
          </button>
        </div>
      </div>

      {!loading && notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="Tidak ada notifikasi"
          description="Semua pengingat event dan aktivitas terbaru akan muncul di sini."
        />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => !n.read_at && markRead(n.id)}
              className={`rounded-2xl border p-4 transition-colors cursor-pointer ${
                n.read_at
                  ? 'border-zinc-200 bg-white text-zinc-600'
                  : 'border-red-200 bg-red-50/40 text-zinc-900'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    {!n.read_at && <span className="h-2 w-2 rounded-full bg-red-600" />}
                    <span className="text-[11px] font-bold uppercase text-orange-600">{n.type}</span>
                  </div>
                  <p className="text-sm font-semibold text-zinc-900 mt-0.5">{n.title}</p>
                  <p className="text-xs text-zinc-600 mt-1">{n.message}</p>
                </div>
                <span className="text-[11px] text-zinc-400 whitespace-nowrap">
                  {formatDateTime(n.created_at)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* WhatsApp Integration Readiness */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-emerald-600" />
            Integrasi WhatsApp Gateway (Siap Pakai)
          </h3>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              whatsappEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-600'
            }`}
          >
            {whatsappEnabled ? 'Aktif' : 'Mode Log / Standby'}
          </span>
        </div>
        <p className="text-xs text-zinc-500">
          Setiap notifikasi otomatis dicatat ke antrean WhatsApp. Aktifkan <code className="bg-zinc-100 px-1 rounded">WHATSAPP_ENABLED=true</code> dan isi token gateway di <code className="bg-zinc-100 px-1 rounded">.env</code> untuk pengiriman langsung.
        </p>

        {whatsappLogs.length > 0 && (
          <div className="space-y-1.5 pt-2">
            {whatsappLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="flex items-center justify-between rounded-xl bg-zinc-50 px-3 py-2 text-xs">
                <div>
                  <span className="font-semibold text-zinc-900">{log.recipient_name || log.recipient_phone}</span>
                  <span className="text-zinc-500 ml-2">({log.recipient_phone})</span>
                </div>
                <span className="rounded bg-zinc-200 px-2 py-0.5 text-[10px] font-semibold uppercase">
                  {log.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
