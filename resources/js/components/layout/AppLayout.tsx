import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  Camera,
  ChevronRight,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  KeyRound,
  Loader2,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import api from '@/lib/api';
import { AttendancePage } from '@/pages/AttendancePage';
import { Modal } from '@/components/ui/Modal';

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
  const [attendanceModalOpen, setAttendanceModalOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileForm, setProfileForm] = useState({ name: '', email: '', phone: '', position: '' });
  const profileDropdownRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const openAttendanceModal = () => {
      if (location.pathname !== '/attendance') {
        setAttendanceModalOpen(true);
      }
    };
    window.addEventListener('open-attendance-modal', openAttendanceModal);
    return () => window.removeEventListener('open-attendance-modal', openAttendanceModal);
  }, [location.pathname]);

  useEffect(() => {
    if (!profileMenuOpen) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !profileDropdownRef.current?.contains(event.target)) {
        setProfileMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProfileMenuOpen(false);
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    if (!profileModalOpen || !user) return;

    setProfileForm({
      name: user.name,
      email: user.email,
      phone: user.phone ?? '',
      position: user.position ?? '',
    });
    setProfileError('');
  }, [profileModalOpen, user]);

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
  ].filter((item) => hasPermission(item.perm) && !(isMember && item.to === '/events'));

  const currentLabel = routeLabels[location.pathname] ?? 'Dashboard';
  const renderBottomNavItem = (item: (typeof bottomNavItems)[number]) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.to === '/'}
        className={({ isActive }) =>
          `flex min-h-12 min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[10px] font-semibold transition-colors ${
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

  const handleProfileUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProfileError('');
    setSavingProfile(true);

    try {
      const response = await api.put('/auth/profile', {
        name: profileForm.name.trim(),
        email: profileForm.email.trim(),
        phone: profileForm.phone.trim() || null,
        position: profileForm.position.trim() || null,
      });

      refreshUser(response.data.user);
      setProfileModalOpen(false);
      showToast('success', 'Profil Diperbarui', 'Data profil Anda berhasil disimpan.');
    } catch (err: any) {
      const message = err.response?.data?.message || 'Tidak dapat menyimpan perubahan profil.';
      setProfileError(message);
      showToast('error', 'Gagal Memperbarui Profil', message);
    } finally {
      setSavingProfile(false);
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
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {!isMember && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden rounded-lg p-2 text-zinc-600 hover:bg-zinc-100"
                aria-label="Buka menu"
              >
                <Menu className="h-5 w-5" />
              </button>
            )}
            <nav
              aria-label="Breadcrumb"
              className="flex min-w-0 items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs text-zinc-500"
            >
              <Link to="/" className="shrink-0 font-medium hover:text-zinc-900">
                Roadshow
              </Link>
              <ChevronRight className="h-3 w-3 shrink-0 text-zinc-400 sm:h-3.5 sm:w-3.5" />
              <span className="min-w-0 truncate font-semibold text-zinc-900">{currentLabel}</span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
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
            <div className="relative" ref={profileDropdownRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((open) => !open)}
                aria-label="Menu profil"
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                className="rounded-xl border border-zinc-200 bg-white p-2 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 transition-colors sm:hidden"
              >
                <UserRound className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                className="hidden items-center gap-2 rounded-xl border border-transparent py-1 pl-2 pr-1 text-left hover:border-zinc-200 hover:bg-zinc-50 sm:flex"
              >
                <div className="h-8 w-8 rounded-full bg-orange-100 text-orange-700 font-bold text-xs flex items-center justify-center">
                  {user?.name?.charAt(0).toUpperCase() ?? 'U'}
                </div>
                <div className="leading-tight">
                  <p className="text-xs font-semibold text-zinc-900">{user?.name}</p>
                  <p className="text-[11px] text-zinc-500">{user?.role?.display_name}</p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
              </button>
              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-[60] mt-2 w-52 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl"
                >
                  <div className="border-b border-zinc-100 px-3 py-2 sm:hidden">
                    <p className="truncate text-xs font-semibold text-zinc-900">{user?.name}</p>
                    <p className="truncate text-[11px] text-zinc-500">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setProfileModalOpen(true);
                    }}
                    className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <UserRound className="h-4 w-4 text-zinc-500" />
                    Edit Profil
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden rounded-xl border border-zinc-200 bg-white p-2 text-zinc-600 hover:bg-red-50 hover:text-red-600 transition-colors"
              title="Keluar"
            >
              <LogOut className="h-4 w-4" />
            </button>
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
          {bottomNavItems.slice(0, isMember ? 1 : 2).map(renderBottomNavItem)}
          {hasPermission('attendance.submit') && (
            <div className={`flex shrink-0 flex-col items-center gap-0.5 ${isMember ? '-mt-5 h-[62px]' : ''}`}>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event('open-attendance-modal'))}
                aria-label={hasActiveAttendance ? 'Buka modal check-out absensi' : 'Buka modal check-in absensi'}
                className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-red-600 text-white shadow-lg shadow-red-600/30 transition-transform active:scale-95"
              >
                <Camera className="h-6 w-6" />
                {hasActiveAttendance && <span className="absolute right-0 top-0 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-white" />}
              </button>
            </div>
          )}
          {bottomNavItems.slice(isMember ? 1 : 2).map(renderBottomNavItem)}
        </div>
      </nav>

      {attendanceModalOpen && (
        <AttendancePage modalOnly onDismiss={() => setAttendanceModalOpen(false)} />
      )}

      <Modal
        open={profileModalOpen}
        onClose={() => {
          if (!savingProfile) setProfileModalOpen(false);
        }}
        title="Edit Profil"
        subtitle="Perbarui informasi akun Anda."
        maxWidth="lg"
        disableClose={savingProfile}
      >
        <form onSubmit={handleProfileUpdate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-name" className="mb-1 block text-xs font-semibold text-zinc-700">
                Nama Lengkap
              </label>
              <input
                id="profile-name"
                type="text"
                required
                maxLength={150}
                autoComplete="name"
                value={profileForm.name}
                onChange={(event) => setProfileForm({ ...profileForm, name: event.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="profile-email" className="mb-1 block text-xs font-semibold text-zinc-700">
                Email
              </label>
              <input
                id="profile-email"
                type="email"
                required
                maxLength={255}
                autoComplete="email"
                value={profileForm.email}
                onChange={(event) => setProfileForm({ ...profileForm, email: event.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="profile-phone" className="mb-1 block text-xs font-semibold text-zinc-700">
                Nomor Telepon
              </label>
              <input
                id="profile-phone"
                type="tel"
                maxLength={30}
                autoComplete="tel"
                value={profileForm.phone}
                onChange={(event) => setProfileForm({ ...profileForm, phone: event.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="profile-position" className="mb-1 block text-xs font-semibold text-zinc-700">
                Posisi
              </label>
              <input
                id="profile-position"
                type="text"
                maxLength={60}
                value={profileForm.position}
                onChange={(event) => setProfileForm({ ...profileForm, position: event.target.value })}
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>
          {profileError && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {profileError}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 border-t border-zinc-100 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setProfileModalOpen(false)}
              disabled={savingProfile}
              className="min-h-11 rounded-xl border border-zinc-200 px-4 py-2 text-sm font-semibold text-zinc-700 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
              {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
            </button>
          </div>
        </form>
      </Modal>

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
