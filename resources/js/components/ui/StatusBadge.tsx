import React from 'react';

const styles: Record<string, string> = {
  scheduled: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  ongoing: 'bg-orange-50 text-orange-700 border-orange-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
  checked_in: 'bg-orange-50 text-orange-700 border-orange-200',
  draft: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  submitted: 'bg-blue-50 text-blue-700 border-blue-200',
  verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const labels: Record<string, string> = {
  scheduled: 'Terjadwal',
  ongoing: 'Berlangsung',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
  checked_in: 'Checked-In',
  draft: 'Draft',
  submitted: 'Submitted',
  verified: 'Terverifikasi',
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cls = styles[status] ?? 'bg-zinc-100 text-zinc-700 border-zinc-200';
  const label = labels[status] ?? status;

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cls}`}>
      {label}
    </span>
  );
};
