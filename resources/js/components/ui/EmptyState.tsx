import React from 'react';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ icon: Icon, title, description, action }) => {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white py-12 px-6 text-center">
      <div className="rounded-full bg-zinc-100 p-3.5 text-zinc-500 mb-3">
        <Icon className="h-6 w-6" />
      </div>
      <h4 className="text-sm font-semibold text-zinc-900">{title}</h4>
      <p className="mt-1 max-w-sm text-xs text-zinc-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
