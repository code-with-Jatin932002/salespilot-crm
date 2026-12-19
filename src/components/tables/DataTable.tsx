import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '@/utils/cn';
import { EmptyState, ErrorState, Skeleton } from '../common/States';

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Enables header click sorting with this backend sort field. */
  sortKey?: string;
  className?: string;
  headerClassName?: string;
  /** Hide on small screens. */
  hideOnMobile?: boolean;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onRowClick?: (row: T) => void;
  sort?: { sortBy: string; sortOrder: 'asc' | 'desc' };
  onSortChange?: (s: { sortBy: string; sortOrder: 'asc' | 'desc' }) => void;
  empty?: ReactNode;
  footer?: ReactNode;
  /** Dim rows while re-fetching. */
  refreshing?: boolean;
  /** Adds a checkbox column; keys come from `rowKey`. */
  selection?: { selected: Set<string>; onChange: (next: Set<string>) => void };
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  error,
  onRetry,
  onRowClick,
  sort,
  onSortChange,
  empty,
  footer,
  refreshing,
  selection,
}: DataTableProps<T>) {
  if (error && !rows) return <ErrorState message={error} onRetry={onRetry} />;

  const keys = rows?.map(rowKey) ?? [];
  const allSelected = Boolean(selection && keys.length) && keys.every((k) => selection!.selected.has(k));
  const toggle = (ks: string[], on: boolean) => {
    const next = new Set(selection!.selected);
    ks.forEach((k) => (on ? next.add(k) : next.delete(k)));
    selection!.onChange(next);
  };

  const toggleSort = (key: string) => {
    if (!onSortChange) return;
    if (sort && sort.sortBy === key) onSortChange({ sortBy: key, sortOrder: sort.sortOrder === 'asc' ? 'desc' : 'asc' });
    else onSortChange({ sortBy: key, sortOrder: 'asc' });
  };

  return (
    <div>
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[13px]">
          <thead>
            <tr className="border-b border-line bg-slate-50/70">
              {selection && (
                <th scope="col" className="w-10 py-2.5 pl-5">
                  <input type="checkbox" aria-label="Select all rows on this page" checked={allSelected} onChange={(e) => toggle(keys, e.target.checked)} className="h-4 w-4 accent-brand-600" />
                </th>
              )}
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn('px-5 py-2.5 text-xs font-medium tracking-wide text-muted uppercase', c.hideOnMobile && 'hidden md:table-cell', c.headerClassName)}
                  aria-sort={sort && sort.sortBy === c.sortKey ? (sort.sortOrder === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  {c.sortKey && onSortChange ? (
                    <button onClick={() => toggleSort(c.sortKey!)} className="inline-flex items-center gap-1 uppercase transition hover:text-ink">
                      {c.header}
                      {sort && sort.sortBy === c.sortKey ? (
                        sort.sortOrder === 'asc' ? (
                          <ArrowUp className="h-3 w-3 text-brand-600" />
                        ) : (
                          <ArrowDown className="h-3 w-3 text-brand-600" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-40" />
                      )}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={cn('divide-y divide-line transition-opacity', refreshing && 'opacity-60')}>
            {loading && !rows
              ? Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    {selection && <td />}
                    {columns.map((c) => (
                      <td key={c.key} className={cn('px-5 py-3.5', c.hideOnMobile && 'hidden md:table-cell')}>
                        <Skeleton className="h-4 w-full max-w-[160px]" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows?.map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn('group transition-colors', onRowClick && 'cursor-pointer hover:bg-brand-50/40')}
                  >
                    {selection && (
                      <td className="w-10 py-3 pl-5" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label="Select row"
                          checked={selection.selected.has(rowKey(row))}
                          onChange={(e) => toggle([rowKey(row)], e.target.checked)}
                          className="h-4 w-4 accent-brand-600"
                        />
                      </td>
                    )}
                    {columns.map((c) => (
                      <td key={c.key} className={cn('px-5 py-3 align-middle text-ink-2', c.hideOnMobile && 'hidden md:table-cell', c.className)}>
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {!loading && rows && rows.length === 0 && (empty ?? <EmptyState title="No results" description="Try adjusting your search or filters." />)}
      {footer}
    </div>
  );
}
