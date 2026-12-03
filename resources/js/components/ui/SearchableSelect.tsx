import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  label?: string;
  ariaLabel?: string;
  value: string | number;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  label,
  ariaLabel,
  value,
  options,
  onChange,
  placeholder = 'Pilih atau cari...',
  required = false,
  disabled = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const inputId = useId();
  const selected = options.find((option) => option.value === String(value));
  const filtered = query.trim()
    ? options.filter((option) => option.label.toLowerCase().includes(query.trim().toLowerCase()))
    : options;

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <div ref={wrapperRef} className={`relative min-w-0 ${className}`}>
      {label && (
        <label htmlFor={inputId} className="mb-1 block text-xs font-semibold text-zinc-700">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-label={ariaLabel || label}
          disabled={disabled}
          required={required && !value}
          value={open ? query : selected?.label || ''}
          placeholder={placeholder}
          onFocus={() => {
            if (!disabled) {
              setQuery('');
              setOpen(true);
            }
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onBlur={() => {
            if (!value) setQuery('');
            setOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setOpen(false);
              setQuery('');
            }
            if (event.key === 'Enter' && open && filtered[0]) {
              event.preventDefault();
              onChange(filtered[0].value);
              setOpen(false);
              setQuery('');
            }
          }}
          className="h-10 w-full rounded-xl border border-zinc-200 bg-white py-2 pl-3 pr-9 text-sm focus:border-red-500 focus:outline-none disabled:bg-zinc-100 disabled:text-zinc-400"
        />
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
      </div>

      {open && !disabled && (
        <div role="listbox" className="absolute z-40 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-lg">
          {filtered.length === 0 ? (
            <p className="flex items-center gap-2 px-3 py-2.5 text-xs text-zinc-500">
              <Search className="h-3.5 w-3.5" /> Tidak ada pilihan yang cocok.
            </p>
          ) : (
            filtered.slice(0, 100).map((option) => (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={option.value === String(value)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                  setQuery('');
                }}
                className={`w-full px-3 py-2 text-left text-sm hover:bg-red-50 hover:text-red-700 ${
                  option.value === String(value) ? 'bg-red-50 font-semibold text-red-700' : 'text-zinc-700'
                }`}
              >
                {option.label}
              </button>
            ))
          )}
          {filtered.length > 100 && (
            <p className="border-t border-zinc-100 px-3 py-2 text-[10px] text-zinc-500">
              Menampilkan 100 pilihan pertama. Persempit pencarian untuk pilihan lainnya.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
