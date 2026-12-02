import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  CalendarDays,
  Camera,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';

const routeLabels: Record<string, string> = {
  '/': 'Dashboard',
  '/events': 'Jadwal Roadshow',
  '/attendance': 'Absensi Lapangan',
  '/reports': 'Laporan Motif27',
  '/teams': 'Manajemen Team',
  '/monitoring': 'Rekap & Monitoring',
  '/notifications': 'Notifikasi & Reminder',
  '/users': 'Manajemen User & RBAC',
};

export const AppLayout: React.FC = () => {
  const { user, logout, hasPermission } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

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

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard.view' },
    { to: '/events', label: 'Jadwal Roadshow', icon: CalendarDays, perm: 'events.view' },
    { to: '/attendance', label: 'Absensi Lapangan', icon: Camera, perm: 'attendance.view' },
    { to: '/reports', label: 'Laporan Motif27', icon: ClipboardList, perm: 'reports.view' },
    { to: '/teams', label: 'Manajemen Team', icon: Users, perm: 'teams.view' },
    { to: '/monitoring', label: 'Rekap & Monitoring', icon: BarChart3, perm: 'reports.view' },
    { to: '/notifications', label: 'Notifikasi', icon: Bell, perm: 'notifications.view', badge: unreadCount },
    { to: '/users', label: 'User & RBAC', icon: ShieldCheck, perm: 'users.manage' },
  ].filter((item) => hasPermission(item.perm));

  const currentLabel = routeLabels[location.pathname] ?? 'Dashboard';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-zinc-50 text-zinc-900">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-zinc-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-zinc-900 text-zinc-100 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 h-16 border-b border-zinc-800">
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

        <div className="p-4 border-t border-zinc-800">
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

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur border-b border-zinc-200 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg p-2 text-zinc-600 hover:bg-zinc-100"
            >
              <Menu className="h-5 w-5" />
            </button>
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

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
