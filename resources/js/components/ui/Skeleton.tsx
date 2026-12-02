import React from 'react';

export const SkeletonCard: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="rounded-2xl border border-zinc-200 bg-white p-5 animate-pulse">
        <div className="h-3 w-24 bg-zinc-200 rounded mb-3" />
        <div className="h-7 w-16 bg-zinc-200 rounded mb-2" />
        <div className="h-3 w-32 bg-zinc-100 rounded" />
      </div>
    ))}
  </div>
);

export const SkeletonTable: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden animate-pulse">
    <div className="h-11 bg-zinc-100 border-b border-zinc-200" />
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-4 px-5 py-4 border-b border-zinc-100 last:border-0">
        <div className="h-4 w-28 bg-zinc-200 rounded" />
        <div className="h-4 w-48 bg-zinc-200 rounded" />
        <div className="h-4 w-24 bg-zinc-100 rounded ml-auto" />
      </div>
    ))}
  </div>
);
