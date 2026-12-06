import { useEffect, useState, type ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, ChevronRight, Info, Inbox, X, Minus } from 'lucide-react';
import type { VehicleStatus } from '../../types';
import { statusLabel } from '../../utils/format';
import { go } from '../../hooks/useRoute';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export const STATUS_COLOR: Record<VehicleStatus, string> = {
  available: '#00D084',
  on_trip: '#60A5FA',
  idle: '#F5D142',
  charging: '#FB923C',
  maintenance: '#F06464',
  offline: '#6B7A71',
};

export function Card({ children, className, pad = true, title, action, sub }: { children: ReactNode; className?: string; pad?: boolean; title?: ReactNode; action?: ReactNode; sub?: ReactNode }) {
  return (
    <section className={cx('rounded-2xl border border-line bg-card shadow-card', className)}>
      {title && (
        <header className="flex items-start justify-between gap-3 px-5 pt-4">
          <div className="min-w-0">
            <h3 className="text-[13px] font-semibold tracking-[-0.005em] text-ink">{title}</h3>
            {sub && <p className="mt-0.5 text-xs text-ink-2">{sub}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      <div className={cx(pad && 'p-5', pad && !!title && 'pt-3', className?.includes('flex-col') && 'flex min-h-0 flex-1 flex-col')}>{children}</div>
    </section>
  );
}

export function Delta({ value, invert = false, suffix = '%', className }: { value: number; invert?: boolean; suffix?: string; className?: string }) {
  if (!isFinite(value)) return null;
  const flat = Math.abs(value) < 0.5;
  const good = flat ? null : invert ? value < 0 : value > 0;
  const Icon = flat ? Minus : value > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cx('inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums', good === null ? 'bg-white/5 text-ink-2' : good ? 'bg-em/10 text-em' : 'bg-err/10 text-err', className)}>
      <Icon className="h-3 w-3" />
      {Math.abs(value).toFixed(Math.abs(value) < 10 ? 1 : 0)}
      {suffix}
    </span>
  );
}

export function Spark({ data, color = '#00D084', height = 28 }: { data: number[]; color?: string; height?: number }) {
  if (data.length < 2) return null;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const w = 84;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${height - 3 - ((v - min) / Math.max(1e-9, max - min)) * (height - 6)}`).join(' ');
  return (
    <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} className="overflow-visible" aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" opacity=".9" />
    </svg>
  );
}

export function Kpi({ label, value, icon: Icon, delta, deltaInvert, hint, spark, accent, onClick, compareLabel }: { label: string; value: ReactNode; icon?: any; delta?: number; deltaInvert?: boolean; hint?: ReactNode; spark?: number[]; accent?: boolean; onClick?: () => void; compareLabel?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={cx(
        'group relative flex min-h-[118px] flex-col justify-between overflow-hidden rounded-2xl border bg-card p-4 text-left shadow-card transition',
        accent ? 'border-em/25 bg-gradient-to-br from-em/[0.07] to-transparent' : 'border-line',
        onClick && 'hover:border-em/40 hover:bg-card-up',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-ink-2">{label}</p>
        {Icon && (
          <span className={cx('grid h-7 w-7 place-items-center rounded-lg', accent ? 'bg-em/15 text-em' : 'bg-white/[0.04] text-ink-2 group-hover:text-em')}>
            <Icon className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink tabular-nums">{value}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-2">
            {delta !== undefined && <Delta value={delta} invert={deltaInvert} />}
            {delta !== undefined && <span>{compareLabel ?? 'vs previous'}</span>}
            {hint && <span>{hint}</span>}
          </div>
        </div>
        {spark && <Spark data={spark} color={accent ? '#00D084' : '#5E8A72'} />}
      </div>
    </button>
  );
}

export function StatusPill({ status, className }: { status: VehicleStatus; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.06] bg-white/[0.03] px-2 py-0.5 text-[11px] font-medium text-ink', className)}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: STATUS_COLOR[status] }} />
      {statusLabel[status]}
    </span>
  );
}

const TONES = {
  green: 'border-em/25 bg-em/10 text-em',
  red: 'border-err/25 bg-err/10 text-err',
  amber: 'border-warn/25 bg-warn/10 text-warn',
  blue: 'border-info/25 bg-info/10 text-info',
  grey: 'border-white/10 bg-white/[0.04] text-ink-2',
  orange: 'border-orange-400/25 bg-orange-400/10 text-orange-300',
};
export type Tone = keyof typeof TONES;
export function Badge({ children, tone = 'grey', className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium', TONES[tone], className)}>{children}</span>;
}

export const bookingTone = (s: string): Tone => (s === 'completed' ? 'green' : s === 'cancelled' ? 'red' : s === 'failed' ? 'amber' : s === 'in_progress' ? 'blue' : 'grey');

export function Button({ children, onClick, variant = 'secondary', size = 'md', icon: Icon, className, disabled, type = 'button', title }: { children?: ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md'; icon?: any; className?: string; disabled?: boolean; type?: 'button' | 'submit'; title?: string }) {
  return (
    <button
      type={type}
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'inline-flex select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-em/60 disabled:cursor-not-allowed disabled:opacity-40',
        size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3.5 text-[13px]',
        variant === 'primary' && 'bg-em text-[#04140C] hover:bg-[#19DB93] shadow-[0_6px_20px_-8px_rgba(0,208,132,.6)]',
        variant === 'secondary' && 'border border-line bg-card-up text-ink hover:border-em/40 hover:text-white',
        variant === 'ghost' && 'text-ink-2 hover:bg-white/[0.04] hover:text-ink',
        variant === 'danger' && 'border border-err/30 bg-err/10 text-err hover:bg-err/20',
        className,
      )}
    >
      {Icon && <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />}
      {children}
    </button>
  );
}

export function Select<T extends string>({ value, onChange, options, className, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; className?: string; label?: string }) {
  return (
    <label className={cx('relative inline-flex items-center', className)}>
      {label && <span className="sr-only">{label}</span>}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-line bg-card-up pl-3 pr-8 text-[13px] text-ink outline-none transition hover:border-em/40 focus:border-em/60"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-[#111914]">
            {o.label}
          </option>
        ))}
      </select>
      <ChevronRight className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 rotate-90 text-ink-2" />
    </label>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; title?: string }[]; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex rounded-lg border border-line bg-bg-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cx('rounded-md font-medium transition', size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]', value === o.value ? 'bg-em/15 text-em' : 'text-ink-2 hover:text-ink')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto border-b border-line px-1" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cx('relative -mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-[13px] font-medium transition', value === t.value ? 'border-em text-ink' : 'border-transparent text-ink-2 hover:text-ink')}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 rounded bg-white/[0.06] px-1.5 py-px text-[10px] tabular-nums text-ink-2">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Empty({ title = 'Nothing here yet', text, icon: Icon = Inbox, action }: { title?: string; text?: ReactNode; icon?: any; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="mb-3 grid h-11 w-11 place-items-center rounded-xl border border-line bg-white/[0.02] text-ink-2">
        <Icon className="h-5 w-5" />
      </span>
      <p className="text-sm font-medium text-ink">{title}</p>
      {text && <p className="mt-1 max-w-sm text-xs text-ink-2">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-shimmer rounded-lg bg-[linear-gradient(90deg,#121A15_0%,#1A251E_50%,#121A15_100%)] bg-[length:800px_100%]', className)} />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[118px] rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <Skeleton className="h-72 rounded-2xl lg:col-span-2" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}

export function Meter({ value, color, className, height = 6 }: { value: number; color?: string; className?: string; height?: number }) {
  const v = Math.max(0, Math.min(100, value));
  const c = color ?? (v < 15 ? '#F06464' : v < 30 ? '#F5B942' : '#00D084');
  return (
    <div className={cx('w-full overflow-hidden rounded-full bg-white/[0.06]', className)} style={{ height }}>
      <div className="h-full rounded-full transition-all" style={{ width: `${v}%`, background: c }} />
    </div>
  );
}

export function BatteryCell({ soc }: { soc: number }) {
  return (
    <div className="flex min-w-[92px] items-center gap-2">
      <Meter value={soc} className="w-12" />
      <span className={cx('text-xs tabular-nums', soc < 15 ? 'text-err' : soc < 30 ? 'text-warn' : 'text-ink')}>{Math.round(soc)}%</span>
    </div>
  );
}

export function Avatar({ name, size = 32, className }: { name: string; size?: number; className?: string }) {
  const parts = name.replace(/\./g, '').split(' ').filter(Boolean);
  const ini = (parts[parts.length - 1]?.[0] ?? '') + (parts[0]?.[0] ?? '');
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) | 0;
  const hues = ['#0F3D2B', '#123C33', '#16362A', '#1B3A2E', '#103A35'];
  return (
    <span className={cx('grid shrink-0 place-items-center rounded-full border border-em/20 font-semibold text-em', className)} style={{ width: size, height: size, fontSize: size * 0.36, background: hues[Math.abs(h) % hues.length] }}>
      {ini.toUpperCase()}
    </span>
  );
}

export function LinkText({ to, children, className }: { to: string; children: ReactNode; className?: string }) {
  return (
    <a
      href={`#${to}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        go(to);
      }}
      className={cx('font-medium text-ink underline-offset-2 transition hover:text-em hover:underline', className)}
    >
      {children}
    </a>
  );
}

export function InfoTip({ text }: { text: string }) {
  return (
    <span className="group relative inline-flex align-middle">
      <Info className="h-3.5 w-3.5 text-ink-2/70" />
      <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-60 -translate-x-1/2 rounded-lg border border-line bg-[#0B110D] px-3 py-2 text-[11px] font-normal leading-relaxed text-ink-2 opacity-0 shadow-pop transition group-hover:opacity-100">
        {text}
      </span>
    </span>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-6" onMouseDown={onClose}>
      <div role="dialog" aria-modal className={cx('flex max-h-[92vh] w-full animate-fadein flex-col rounded-t-2xl border border-line bg-[#0E1511] shadow-pop sm:rounded-2xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-ink-2 hover:bg-white/5 hover:text-ink" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-ink-2/80">{hint}</span>}
    </label>
  );
}
export const inputCls = 'h-9 w-full rounded-lg border border-line bg-card-up px-3 text-[13px] text-ink placeholder:text-ink-2/60 outline-none transition focus:border-em/60';

export function DL({ items, cols = 2 }: { items: [string, ReactNode][]; cols?: number }) {
  return (
    <dl className={cx('grid gap-x-6 gap-y-3', cols === 3 ? 'sm:grid-cols-3' : cols === 1 ? '' : 'sm:grid-cols-2')}>
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[11px] font-medium text-ink-2">{k}</dt>
          <dd className="mt-0.5 break-words text-[13px] text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function MiniStat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-bg-2/60 px-3.5 py-3">
      <p className="text-[11px] font-medium text-ink-2">{label}</p>
      <p className="mt-1 text-lg font-semibold tracking-[-0.01em] text-ink tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-ink-2">{sub}</p>}
    </div>
  );
}

export function DemoTag({ children = 'Demo data', className }: { children?: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 rounded-md border border-warn/20 bg-warn/[0.07] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-warn/90', className)}>{children}</span>;
}

/** Simulated network latency so pages show their loading state like a real API would. */
export function useDelayed(ms = 260) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return ready;
}
