import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, Search, X } from 'lucide-react';
import { Field } from '@/components/forms/Field';
import { useDebounce } from '@/hooks/useDebounce';
import { useQuery } from '@/hooks/useQuery';
import { contactsApi } from '@/services/crm';
import { cn } from '@/utils/cn';

export interface PickedContact {
  id: string;
  label: string;
}

/** Searchable contact combobox backed by GET /contacts?search=… */
export function ContactPicker({
  value,
  onChange,
  label = 'Contact',
  error,
}: {
  value: PickedContact | null;
  onChange: (c: PickedContact | null) => void;
  label?: string;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const debounced = useDebounce(query.trim(), 250);
  const ref = useRef<HTMLDivElement>(null);
  const results = useQuery(() => contactsApi.list({ search: debounced, limit: 8, sortBy: 'firstName', sortOrder: 'asc' }), [debounced], {
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  const items = results.data?.items ?? [];

  return (
    <Field label={label} error={error}>
      <div ref={ref} className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className={cn('input flex items-center justify-between gap-2 text-left', error && 'input-error')}
        >
          <span className={cn('truncate', !value && 'text-subtle')}>{value?.label ?? 'Select a contact (optional)'}</span>
          <span className="flex items-center gap-1">
            {value && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear contact"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.stopPropagation();
                    onChange(null);
                  }
                }}
                className="rounded p-0.5 text-subtle hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
            <ChevronDown className="h-4 w-4 text-subtle" />
          </span>
        </button>
        {open && (
          <div className="absolute z-50 mt-1.5 w-full animate-fade-in rounded-xl border border-line bg-white shadow-[var(--shadow-pop)]">
            <div className="relative border-b border-line p-2">
              <Search className="pointer-events-none absolute top-1/2 left-4.5 h-4 w-4 -translate-y-1/2 text-subtle" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search contacts…"
                aria-label="Search contacts"
                className="h-8 w-full rounded-lg bg-slate-50 pr-3 pl-8 text-[13px] focus:outline-none"
              />
            </div>
            <ul role="listbox" className="scrollbar-thin max-h-60 overflow-y-auto p-1">
              {results.loading && !results.data ? (
                <li className="flex items-center justify-center gap-2 py-4 text-[13px] text-muted">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading…
                </li>
              ) : results.error ? (
                <li className="py-4 text-center text-[13px] text-rose-600">{results.error}</li>
              ) : items.length === 0 ? (
                <li className="py-4 text-center text-[13px] text-muted">No contacts found</li>
              ) : (
                items.map((c) => {
                  const lbl = `${c.firstName} ${c.lastName}${c.company ? ` · ${c.company}` : ''}`;
                  const selected = value?.id === c.id;
                  return (
                    <li key={c.id} role="option" aria-selected={selected}>
                      <button
                        type="button"
                        onClick={() => {
                          onChange({ id: c.id, label: lbl });
                          setOpen(false);
                          setQuery('');
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition hover:bg-slate-50',
                          selected && 'bg-brand-50 text-brand-700',
                        )}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">
                            {c.firstName} {c.lastName}
                          </span>
                          {(c.company || c.email) && <span className="block truncate text-xs text-muted">{c.company ?? c.email}</span>}
                        </span>
                        {selected && <Check className="h-4 w-4 shrink-0" />}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
      </div>
    </Field>
  );
}
