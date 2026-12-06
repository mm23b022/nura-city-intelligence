import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { cx, Empty, inputCls } from '../common/ui';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  /** Value used for sorting. Omit to make the column unsortable. */
  sort?: (row: T) => number | string;
  align?: 'left' | 'right' | 'center';
  className?: string;
  hideBelow?: 'sm' | 'md' | 'lg';
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  pageSize = 12,
  searchable,
  searchText,
  searchPlaceholder = 'Search…',
  toolbar,
  defaultSort,
  empty,
  dense,
  resetKey,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string;
  onRowClick?: (r: T) => void;
  pageSize?: number;
  searchable?: boolean;
  searchText?: (r: T) => string;
  searchPlaceholder?: string;
  toolbar?: ReactNode;
  defaultSort?: { key: string; dir: 'asc' | 'desc' };
  empty?: ReactNode;
  dense?: boolean;
  resetKey?: unknown;
}) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState(defaultSort ?? null);
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [q, resetKey, rows.length]);

  const filtered = useMemo(() => {
    if (!q.trim() || !searchText) return rows;
    const s = q.trim().toLowerCase();
    return rows.filter((r) => searchText(r).toLowerCase().includes(s));
  }, [rows, q, searchText]);

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sort) return filtered;
    const f = col.sort;
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const x = f(a);
      const y = f(b);
      return (x < y ? -1 : x > y ? 1 : 0) * dir;
    });
  }, [filtered, sort, columns]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const p = Math.min(page, pages - 1);
  const view = sorted.slice(p * pageSize, p * pageSize + pageSize);
  const hide = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell' };

  return (
    <div>
      {(searchable || toolbar) && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3 pt-1">
          {searchable && (
            <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} className={cx(inputCls, 'pl-8')} aria-label="Search table" />
            </label>
          )}
          {toolbar}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-[13px]">
          <thead>
            <tr>
              {columns.map((c) => {
                const active = sort?.key === c.key;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    className={cx(
                      'sticky top-0 z-[1] whitespace-nowrap border-y border-line bg-[#0F1712] px-4 py-2.5 text-[11px] font-medium text-ink-2',
                      c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left',
                      c.hideBelow && hide[c.hideBelow],
                      c.className,
                    )}
                  >
                    {c.sort ? (
                      <button
                        className={cx('inline-flex items-center gap-1 transition hover:text-ink', active && 'text-ink')}
                        onClick={() => setSort(active ? { key: c.key, dir: sort!.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: 'desc' })}
                      >
                        {c.header}
                        {active ? sort!.dir === 'asc' ? <ArrowUp className="h-3 w-3 text-em" /> : <ArrowDown className="h-3 w-3 text-em" /> : <ArrowDown className="h-3 w-3 opacity-0" />}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {view.map((r) => (
              <tr key={rowKey(r)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cx('group transition-colors', onRowClick && 'cursor-pointer hover:bg-em/[0.035]')}>
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={cx(
                      'whitespace-nowrap border-b border-line/60 px-4 text-ink',
                      dense ? 'py-2' : 'py-2.5',
                      c.align === 'right' ? 'text-right tabular-nums' : c.align === 'center' ? 'text-center' : 'text-left',
                      c.hideBelow && hide[c.hideBelow],
                      c.className,
                    )}
                  >
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!view.length && (empty ?? <Empty title="No matching records" text="Try clearing the search or filters." />)}
      </div>
      {sorted.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-ink-2">
          <span className="tabular-nums">
            {p * pageSize + 1}–{Math.min(sorted.length, (p + 1) * pageSize)} of {sorted.length.toLocaleString('en-IN')}
          </span>
          <div className="flex items-center gap-1">
            <button className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-2 transition hover:text-ink disabled:opacity-30" disabled={p === 0} onClick={() => setPage(p - 1)} aria-label="Previous page">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 tabular-nums">
              Page {p + 1} / {pages}
            </span>
            <button className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-2 transition hover:text-ink disabled:opacity-30" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} aria-label="Next page">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
