// Shared chart styling so every Recharts chart looks the same.
import type { ReactNode } from 'react';
import { ResponsiveContainer } from 'recharts';

export const C = {
  em: '#00D084',
  em2: '#00A86B',
  mute: '#174C36',
  info: '#60A5FA',
  warn: '#F5B942',
  err: '#F06464',
  grey: '#5E6E65',
  grid: '#1C2A22',
  axis: '#7D8B83',
  orange: '#FB923C',
};
export const SERIES = [C.em, C.info, C.warn, '#8FD6B5', C.err, '#A3B8AD', C.orange, '#4FC3A1', '#C9D86B', '#7AA7E0'];

export const axisProps = {
  stroke: C.axis,
  tick: { fill: C.axis, fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: C.grid },
} as const;
export const gridProps = { stroke: C.grid, strokeDasharray: '3 4', vertical: false } as const;

export function ChartBox({ height = 260, children }: { height?: number; children: ReactNode }) {
  return (
    <div style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        {children as any}
      </ResponsiveContainer>
    </div>
  );
}

export function TooltipBox({ active, payload, label, fmt, labelFmt }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[150px] rounded-xl border border-line bg-[#0B110D]/95 px-3 py-2.5 shadow-pop backdrop-blur">
      {label !== undefined && <p className="mb-1.5 text-[11px] font-medium text-ink-2">{labelFmt ? labelFmt(label) : label}</p>}
      <div className="space-y-1">
        {payload.map((p: any) => (
          <div key={p.dataKey ?? p.name} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-ink-2">
              <span className="h-2 w-2 rounded-sm" style={{ background: p.color ?? p.payload?.fill }} />
              {p.name}
            </span>
            <span className="font-semibold tabular-nums text-ink">{fmt ? fmt(p.value, p.dataKey) : p.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; value?: ReactNode }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5 text-[11px] text-ink-2">
          <span className="h-2 w-2 rounded-sm" style={{ background: i.color }} />
          {i.label}
          {i.value !== undefined && <span className="font-semibold text-ink tabular-nums">{i.value}</span>}
        </span>
      ))}
    </div>
  );
}

export const legendStyle = { fontSize: 11, color: C.axis, paddingTop: 6 };
