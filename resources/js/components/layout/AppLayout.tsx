import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  Camera,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import api from '@/lib/api';

const routeLabels: Record<string, string> = {
  '/': 'Dashboard',
  '/events': 'Jadwal Roadshow',
  '/dealers': 'Manajemen Dealer',
  '/attendance': 'Absensi Lapangan',
  '/reports': 'Laporan Motif27',
  '/teams': 'Manajemen Team',
  '/monitoring': 'Rekap & Monitoring',
  '/notifications': 'Notifikasi & Reminder',
  '/users': 'Manajemen User & RBAC',
};

export const AppLayout: React.FC = () => {
  const { user, logout, refreshUser, hasPermission, hasRole } = useAuth();
  const isMember = hasRole('member');
  const { showToast } = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasActiveAttendance, setHasActiveAttendance] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Force password change state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  useEffect(() => {
    let mounted = true;
    const loadUnread = async () => {
      try {
        const res = await api.get('/notifications');
        if (mounted) setUnreadCount(res.data.unread_count ?? 0);
      } catch {
        // ignore
      }
    };
    loadUnread();
    const interval = setInterval(loadUnread, 30000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [location.pathname]);

  useEffect(() => {
    if (!hasPermission('attendance.view')) return;

    let mounted = true;
    const loadCurrentAttendance = async () => {
      try {
        const res = await api.get('/attendances/current');
        if (mounted) setHasActiveAttendance(Boolean(res.data.data));
      } catch {
        if (mounted) setHasActiveAttendance(false);
      }
    };

    window.addEventListener('attendance-status-changed', loadCurrentAttendance);
    loadCurrentAttendance();
    const interval = setInterval(loadCurrentAttendance, 30000);
    return () => {
      mounted = false;
      clearInterval(interval);
      window.removeEventListener('attendance-status-changed', loadCurrentAttendance);
    };
  }, [hasPermission, location.pathname]);

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard.view' },
    { to: '/events', label: 'Jadwal Roadshow', icon: CalendarDays, perm: 'events.view' },
    { to: '/dealers', label: 'Manajemen Dealer', icon: Building2, perm: 'events.view', hideForMember: true },
    { to: '/attendance', label: 'Absensi Lapangan', icon: Camera, perm: 'attendance.view' },
    { to: '/reports', label: 'Laporan Motif27', icon: ClipboardList, perm: 'reports.view' },
    { to: '/teams', label: 'Manajemen Team', icon: Users, perm: 'teams.view', hideForMember: true },
    { to: '/monitoring', label: 'Rekap & Monitoring', icon: BarChart3, perm: 'reports.view', hideForMember: true },
    { to: '/notifications', label: 'Notifikasi', icon: Bell, perm: 'notifications.view', badge: unreadCount },
    { to: '/users', label: 'User & RBAC', icon: ShieldCheck, perm: 'users.manage' },
  ].filter((item) => hasPermission(item.perm) && !(item.hideForMember && isMember));

  const bottomNavItems = [
    { to: '/', label: 'Beranda', icon: LayoutDashboard, perm: 'dashboard.view' },
    { to: '/events', label: 'Jadwal', icon: CalendarDays, perm: 'events.view' },
    { to: '/attendance', label: 'Absensi', icon: ClipboardCheck, perm: 'attendance.view' },
    { to: '/reports', label: 'Laporan', icon: ClipboardList, perm: 'reports.view' },
  ].filter((item) => hasPermission(item.perm));

  const currentLabel = routeLabels[location.pathname] ?? 'Dashboard';
  const renderBottomNavItem = (item: (typeof bottomNavItems)[number]) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.to === '/'}
        className={({ isActive }) =>
          `flex flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 min-w-[54px] text-[10px] font-semibold transition-colors ${
            isActive ? 'text-red-600 bg-red-50' : 'text-zinc-500 hover:text-zinc-900'
          }`
        }
      >
        <Icon className="h-4 w-4" />
        <span>{item.label}</span>
      </NavLink>
    );
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleForceChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast('error', 'Password Tidak Cocok', 'Konfirmasi password harus sama.');
      return;
    }
    setChangingPass(true);
    try {
      const res = await api.post('/auth/change-password', {
        password: newPassword,
        password_confirmation: confirmPassword,
      });
      refreshUser(res.data.user);
      setNewPassword('');
      setConfirmPassword('');
      showToast('success', 'Password Diperbarui', 'Akun Anda kini aman digunakan.');
    } catch (err: any) {
      showToast('error', 'Gagal', err.response?.data?.message || 'Minimal 6 karakter.');
    } finally {
      setChangingPass(false);
    }
  };

  return (
    <div className="h-screen w-full overflow-hidden flex bg-zinc-50 text-zinc-900">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-zinc-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Fixed 100vh Sidebar with internal scrolling */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 h-screen w-64 shrink-0 bg-zinc-900 text-zinc-100 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 h-16 shrink-0 border-b border-zinc-800">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-red-600 flex items-center justify-center font-bold text-white shadow-sm">
              H
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight text-white leading-none">MOTIF27</p>
              <p className="text-[11px] text-orange-400 font-medium mt-0.5">Honda Roadshow</p>
            </div>
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-zinc-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                ) : null}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 shrink-0 border-t border-zinc-800">
          <div className="rounded-xl bg-zinc-800/70 p-3">
            <p className="text-xs font-semibold text-white truncate">{user?.name}</p>
            <p className="text-[11px] text-orange-400 font-medium mt-0.5">
              {user?.role?.display_name ?? 'User'}
            </p>
            <button
              onClick={handleLogout}
              className="mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-700/70 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-red-600 hover:text-white transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Independent Scrolling Main Content */}
      <div className="flex-1 h-screen overflow-y-auto flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 shrink-0 bg-white/90 backdrop-blur border-b border-zinc-200 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {!isMember && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden rounded-lg p-2 text-zinc-600 hover:bg-zinc-100"
                aria-label="Buka menu"
              >
                <Menu className="h-5 w-5" />
              </button>
            )}
            <nav className="flex items-center gap-1.5 text-xs text-zinc-500">
              <Link to="/" className="hover:text-zinc-900 font-medium">
                Roadshow
              </Link>
              <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
              <span className="font-semibold text-zinc-900">{currentLabel}</span>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/notifications"
              className="relative rounded-xl border border-zinc-200 bg-white p-2 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 transition-colors"
              title="Notifikasi"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-red-600 text-[10px] font-bold text-white flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden rounded-xl border border-zinc-200 bg-white p-2 text-zinc-600 hover:bg-red-50 hover:text-red-600 transition-colors"
              title="Keluar"
            >
              <LogOut className="h-4 w-4" />
            </button>
            <div className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-zinc-200">
              <div className="h-8 w-8 rounded-full bg-orange-100 text-orange-700 font-bold text-xs flex items-center justify-center">
                {user?.name?.charAt(0).toUpperCase() ?? 'U'}
              </div>
              <div className="leading-tight">
                <p className="text-xs font-semibold text-zinc-900">{user?.name}</p>
                <p className="text-[11px] text-zinc-500">{user?.role?.display_name}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-28 lg:pb-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi Mobile"
        className="fixed bottom-3 left-1/2 z-40 w-[calc(100%-1rem)] max-w-lg -translate-x-1/2 rounded-2xl border border-zinc-200 bg-white/95 px-2 py-1.5 shadow-lg shadow-zinc-900/10 backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex items-center justify-around">
          {bottomNavItems.slice(0, 2).map(renderBottomNavItem)}
          {hasPermission('attendance.view') && (
            <button
              type="button"
              onClick={() => navigate('/attendance?open=1')}
              aria-label={hasActiveAttendance ? 'Buka check-out absensi' : 'Buka check-in absensi'}
              className="relative -mt-7 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-red-600 text-white shadow-lg shadow-red-600/30 transition-transform active:scale-95"
            >
              <Camera className="h-5 w-5" />
              {hasActiveAttendance && <span className="absolute right-0 top-0 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-white" />}
            </button>
          )}
          {bottomNavItems.slice(2).map(renderBottomNavItem)}
        </div>
      </nav>

      {/* Mandatory First-Login Password Change Modal */}
      {user?.must_change_password && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950/75 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-zinc-200">
            <div className="flex items-center gap-3 mb-4">
              <div className="rounded-xl bg-orange-100 p-2.5 text-orange-600">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Wajib Ganti Password</h3>
                <p className="text-xs text-zinc-500">
                  Demi keamanan, ubah password awal Anda sebelum melanjutkan.
                </p>
              </div>
            </div>
            <form onSubmit={handleForceChangePassword} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Password Baru *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none"
                  placeholder="Minimal 6 karakter"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Konfirmasi Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm focus:border-red-500 focus:outline-none"
                  placeholder="Ulangi password baru"
                />
              </div>
              <button
                type="submit"
                disabled={changingPass}
                className="w-full rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {changingPass ? 'Menyimpan...' : 'Simpan Password Baru'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
