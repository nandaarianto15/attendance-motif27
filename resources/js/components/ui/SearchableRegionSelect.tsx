import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Loader2, Search, X } from 'lucide-react';

export interface RegionOption {
  id: string;
  name: string;
}

interface SearchableRegionSelectProps {
  label: string;
  required?: boolean;
  value: string;
  options: RegionOption[];
  loading?: boolean;
  disabled?: boolean;
  placeholder?: string;
  onSelect: (option: RegionOption) => void;
  onTextChange?: (text: string) => void;
  onClear?: () => void;
}

export const SearchableRegionSelect: React.FC<SearchableRegionSelectProps> = ({
  label,
  required = false,
  value,
  options,
  loading = false,
  disabled = false,
  placeholder = 'Pilih atau ketik...',
  onSelect,
  onTextChange,
  onClear,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (event: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, []);

  const filtered = query.trim()
    ? options.filter((o) => o.name.toLowerCase().includes(query.trim().toLowerCase()))
    : options;

  return (
    <div ref={wrapperRef} className="relative">
      <label className="mb-1 block text-xs font-semibold text-zinc-700">
        {label} {required && '*'}
      </label>
      <div className="relative flex items-center">
        <input
          type="text"
          required={required}
          disabled={disabled}
          value={open ? (query !== '' ? query : value) : value}
          onFocus={() => {
            if (!disabled) {
              setQuery('');
              setOpen(true);
            }
          }}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            onTextChange?.(val);
            if (!open) setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && open) {
              event.preventDefault();
              event.stopPropagation();
              setQuery('');
              setOpen(false);
            }
          }}
          placeholder={disabled ? 'Pilih wilayah di atas dahulu' : placeholder}
          className="h-10 w-full rounded-xl border border-zinc-200 bg-white py-2 pl-3 pr-14 text-sm text-zinc-900 focus:border-red-500 focus:outline-none disabled:bg-zinc-100 disabled:text-zinc-400"
        />
        <div className="absolute right-2 flex items-center gap-1">
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-500" />}
          {value && !disabled && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setQuery('');
                onClear ? onClear() : onTextChange?.('');
                setOpen(true);
              }}
              className="p-0.5 text-zinc-400 hover:text-zinc-600"
              title="Bersihkan"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => {
              e.preventDefault();
              if (!disabled) {
                setQuery('');
                setOpen((prev) => !prev);
              }
            }}
            className="p-0.5 text-zinc-400 hover:text-zinc-600 disabled:opacity-40"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </div>

      {open && !disabled && (
        <div className="absolute z-40 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-lg">
          {loading ? (
            <div className="px-3 py-3 text-xs text-zinc-500 flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-red-600" />
              Memuat daftar wilayah...
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-3 py-3 text-xs text-zinc-500 flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-zinc-400" />
              <span>
                {options.length === 0
                  ? 'Daftar wilayah kosong. Anda dapat mengetik manual.'
                  : 'Wilayah tidak cocok. Anda tetap dapat mengetik manual.'}
              </span>
            </div>
          ) : (
            filtered.slice(0, 150).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(opt);
                  setQuery('');
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-sm transition-colors hover:bg-red-50 hover:text-red-700 ${
                  value.toLowerCase() === opt.name.toLowerCase()
                    ? 'bg-red-50 font-semibold text-red-700'
                    : 'text-zinc-700'
                }`}
              >
                {opt.name}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};
