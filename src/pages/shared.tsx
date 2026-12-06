// Small helpers shared by several pages.
import { useMemo } from 'react';
import { AlertTriangle, BatteryWarning, Clock, Info, MapPin, TrendingUp, UserX, Wrench } from 'lucide-react';
import { useApp } from '../hooks/useApp';
import { prevRange } from '../services/repo';
import { DAY, HOUR, fmtDay, fmtTime, ago } from '../utils/format';
import type { OpsAlert } from '../types';
import { cx, Segmented, Button } from '../components/common/ui';
import { go } from '../hooks/useRoute';

/** Bucket size and label formatter for the current range. */
export function useBucketing() {
  const { range } = useApp();
  const span = range.to - range.from;
  const size = span <= 1.05 * DAY ? HOUR : DAY;
  const fmt = (ms: number) => (size === HOUR ? fmtTime(ms).replace(':00', '') : fmtDay(ms));
  return { size, fmt, from: range.from, to: range.to };
}

export function usePrev() {
  const { range } = useApp();
  return useMemo(() => prevRange(range), [range]);
}

export function RangeSwitch() {
  const { range, setPreset } = useApp();
  return (
    <Segmented
      size="sm"
      value={range.preset}
      onChange={(v) => {
        if (v === 'custom') window.dispatchEvent(new Event('nura:custom-range'));
        else setPreset(v);
      }}
      options={[
        { value: 'today', label: 'Today' },
        { value: '7d', label: '7 days' },
        { value: '30d', label: '30 days' },
        { value: 'custom', label: 'Custom' },
      ]}
    />
  );
}

const ICON = { battery: BatteryWarning, maintenance: Wrench, inactive: Clock, cancellations: TrendingUp, driver: UserX, pickup: MapPin };
const COLOR = { critical: 'text-err bg-err/10 border-err/20', warning: 'text-warn bg-warn/10 border-warn/20', info: 'text-info bg-info/10 border-info/20' };

export function AlertRow({ a, now, compact }: { a: OpsAlert; now: number; compact?: boolean }) {
  const Icon = ICON[a.kind] ?? (a.severity === 'info' ? Info : AlertTriangle);
  return (
    <button onClick={() => go(a.link)} className={cx('flex w-full items-start gap-3 rounded-xl text-left transition hover:bg-white/[0.03]', compact ? 'px-2 py-2' : 'px-3 py-2.5')}>
      <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-lg border', COLOR[a.severity])}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-ink">{a.title}</span>
        <span className="block truncate text-[11px] text-ink-2">{a.detail}</span>
      </span>
      <span className="shrink-0 text-[10.5px] text-ink-2">{ago(a.at, now)}</span>
    </button>
  );
}

export function ViewAll({ to, label = 'View all' }: { to: string; label?: string }) {
  return (
    <Button size="sm" variant="ghost" onClick={() => go(to)}>
      {label}
    </Button>
  );
}
