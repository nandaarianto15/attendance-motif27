import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, Lock, UserCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

const demoAccounts = [
  { label: 'Super Admin', email: 'superadmin.motif27@gmail.com', role: 'Full Access' },
  { label: 'Admin', email: 'admin.motif27@gmail.com', role: 'Operasional' },
  { label: 'PIC / Leader', email: 'pic.alpha.motif27@gmail.com', role: 'Team Alpha' },
  { label: 'Member', email: 'member.motif27@gmail.com', role: 'Read-Only' },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('superadmin.motif27@gmail.com');
  const [password, setPassword] = useState('password');
  const [submitting, setSubmitting] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login(email, password);
      showToast('success', 'Berhasil Masuk', 'Selamat datang di Roadshow Management System.');
      navigate('/');
    } catch (err: any) {
      showToast('error', 'Gagal Masuk', err.response?.data?.message || 'Periksa email / nomor HP dan password Anda.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 rounded-3xl overflow-hidden bg-white shadow-2xl border border-zinc-800">
        {/* Left brand panel */}
        <div className="bg-zinc-900 text-white p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-red-600/20 blur-2xl" />
          <div className="absolute -left-12 -bottom-12 h-40 w-40 rounded-full bg-orange-500/15 blur-2xl" />

          <div className="relative">
            <div className="inline-flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-red-600 flex items-center justify-center font-bold text-lg text-white">
                H
              </div>
              <div>
                <p className="text-base font-bold tracking-tight">MOTIF27</p>
                <p className="text-xs text-orange-400 font-medium">Honda Roadshow System</p>
              </div>
            </div>

            <h1 className="mt-8 text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
              Kendalikan Jadwal, Absensi GPS & Laporan Roadshow dalam Satu Platform.
            </h1>
            <p className="mt-3 text-sm text-zinc-400 leading-relaxed">
              Dirancang khusus untuk operasional tim lapangan Honda, mulai dari penjadwalan titik peta, absensi kamera GPS, hingga ekspor laporan Motif27.
            </p>
          </div>

          <div className="relative mt-8 pt-6 border-t border-zinc-800 text-xs text-zinc-400">
            <p className="font-semibold text-zinc-200">Operasional Terintegrasi</p>
            <p className="mt-1">Login mendukung Email maupun Nomor HP anggota team yang terdaftar.</p>
          </div>
        </div>

        {/* Right form panel */}
        <div className="p-8 sm:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-zinc-900">Masuk ke Sistem</h2>
            <p className="text-xs text-zinc-500 mt-1">Gunakan email atau nomor HP terdaftar untuk mengakses dashboard.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Email atau Nomor HP</label>
              <div className="relative">
                <UserCheck className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-10 pr-4 py-2.5 text-sm text-zinc-900 focus:border-red-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20"
                  placeholder="nama@gmail.com atau 0812..."
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-10 pr-4 py-2.5 text-sm text-zinc-900 focus:border-red-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60 transition-colors shadow-sm"
            >
              {submitting ? 'Memproses...' : 'Masuk Sekarang'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Accordion Akun Demo on Right Form Area */}
          <div className="mt-6 pt-5 border-t border-zinc-100">
            <button
              type="button"
              onClick={() => setDemoOpen((prev) => !prev)}
              className="w-full flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 transition-colors"
            >
              <span>Akun Demo</span>
              <ChevronDown
                className={`h-4 w-4 text-zinc-500 transition-transform duration-300 ${demoOpen ? 'rotate-180' : ''
                  }`}
              />
            </button>

            <div
              className={`grid transition-all duration-300 ease-in-out ${demoOpen ? 'grid-rows-[1fr] opacity-100 mt-2.5' : 'grid-rows-[0fr] opacity-0'
                }`}
            >
              <div className="overflow-hidden">
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 space-y-2">
                  <p className="text-[11px] text-zinc-500">
                    Password semua akun demo: <span className="font-bold text-zinc-800">password</span>
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {demoAccounts.map((acc) => (
                      <button
                        key={acc.email}
                        type="button"
                        onClick={() => {
                          setEmail(acc.email);
                          setPassword('password');
                        }}
                        className="text-left rounded-lg border border-zinc-200 bg-white px-2.5 py-2 hover:border-red-400 hover:bg-red-50/40 transition-colors"
                      >
                        <p className="text-xs font-semibold text-zinc-900">{acc.label}</p>
                        <p className="text-[10px] text-zinc-500 truncate">{acc.email}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
