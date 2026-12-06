import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Bell, CalendarDays, Car, ChevronDown, ChevronRight, LogOut, Menu, RefreshCw, Route as RouteIcon, Search, Settings, User, UserRound, X } from 'lucide-react';
import { useApp, rangeLabel } from '../../hooks/useApp';
import { go } from '../../hooks/useRoute';
import { Avatar, Badge, Button, Field, Modal, StatusPill, cx, inputCls } from '../common/ui';
import { ago, DAY, dayStart, fmtDate, fmtDateTime, inr, IST_OFFSET, statusLabel } from '../../utils/format';
import type { DateRange, Role } from '../../types';
import { ROLE_PERMS } from '../../hooks/useApp';

export interface Crumb {
  label: string;
  to?: string;
}

function useOutside(ref: React.RefObject<HTMLElement>, on: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && on();
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, on]);
}

export function TopBar({ crumbs, onMenu, onLogout }: { crumbs: Crumb[]; onMenu: () => void; onLogout: () => void }) {
  const title = crumbs[crumbs.length - 1]?.label ?? '';
  return (
    <header className="sticky top-0 z-[500] flex h-16 items-center gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur-md lg:px-6">
      <button onClick={onMenu} className="grid h-9 w-9 place-items-center rounded-lg border border-line text-ink-2 lg:hidden" aria-label="Open menu">
        <Menu className="h-4 w-4" />
      </button>
      <div className="min-w-0 flex-1">
        <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-[11px] text-ink-2 sm:flex">
          {crumbs.slice(0, -1).map((c) => (
            <span key={c.label} className="flex items-center gap-1">
              {c.to ? (
                <button onClick={() => go(c.to!)} className="hover:text-em">
                  {c.label}
                </button>
              ) : (
                c.label
              )}
              <ChevronRight className="h-3 w-3 opacity-50" />
            </span>
          ))}
        </nav>
        <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</p>
      </div>
      <GlobalSearch />
      <MobileSearchButton />
      <DateRangeControl />
      <RefreshIndicator />
      <Notifications />
      <ProfileMenu onLogout={onLogout} />
    </header>
  );
}

function GlobalSearch() {
  const { repo, tick } = useApp();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useOutside(ref, () => setOpen(false));
  const res = useMemo(() => repo.search(q), [q, repo, tick]);
  const flat: { to: string }[] = [...res.vehicles.map((v) => ({ to: `vehicle-${v.id}` })), ...res.drivers.map((d) => ({ to: `driver-${d.id}` })), ...res.bookings.map((b) => ({ to: `trip-${b.id}` })), ...res.customers.map((c) => ({ to: `trips?${c.id}` }))];

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target as HTMLElement)?.closest('input,textarea,select')) {
        e.preventDefault();
        setMobile(true);
        setTimeout(() => input.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const pick = (to: string) => {
    if (to.startsWith('trips?')) {
      sessionStore.set('trips.customer', to.slice(6));
      go('trips');
      window.dispatchEvent(new Event('nura:trips-filter'));
    } else go(to);
    setOpen(false);
    setMobile(false);
    setQ('');
  };
  const total = flat.length;

  return (
    <div ref={ref} className={cx('relative', mobile ? 'fixed inset-x-3 top-3 z-[600] md:static md:inset-auto' : 'hidden md:block')}>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && flat[0]) pick(flat[0].to);
            if (e.key === 'Escape') {
              setOpen(false);
              setMobile(false);
            }
          }}
          placeholder="Search auto, reg. no, driver, booking…"
          aria-label="Global search"
          className={cx(inputCls, 'w-full pl-8 pr-10 md:w-[300px] xl:w-[340px]')}
        />
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-line px-1.5 text-[10px] text-ink-2 md:block">/</kbd>
        {mobile && (
          <button className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-2 md:hidden" onClick={() => setMobile(false)} aria-label="Close search">
            <X className="h-4 w-4" />
          </button>
        )}
      </label>
      {open && q.trim().length >= 2 && (
        <div className="absolute right-0 top-11 z-50 max-h-[70vh] w-full overflow-y-auto rounded-xl border border-line bg-[#0D140F] p-1.5 shadow-pop md:w-[420px]">
          {total === 0 && <p className="px-3 py-6 text-center text-xs text-ink-2">No results for “{q}”. Try an Auto ID (NA-042), registration, driver name, booking ID (BK-…) or customer (CUS-…).</p>}
          <Group title="Autos" show={res.vehicles.length > 0}>
            {res.vehicles.map((v) => {
              const l = repo.liveById(v.id);
              return (
                <Item key={v.id} icon={Car} onClick={() => pick(`vehicle-${v.id}`)} title={`${v.id} · ${v.registration}`} sub={`${repo.driver(v.driverId)?.name ?? 'No driver'} · ${repo.zoneName(v.zoneId)}`} right={<StatusPill status={l.status} />} />
              );
            })}
          </Group>
          <Group title="Drivers" show={res.drivers.length > 0}>
            {res.drivers.map((d) => (
              <Item key={d.id} icon={UserRound} onClick={() => pick(`driver-${d.id}`)} title={d.name} sub={`${d.id} · ${d.vehicleId ?? 'No auto'} · ${repo.zoneName(d.zoneId)}`} />
            ))}
          </Group>
          <Group title="Bookings & trips" show={res.bookings.length > 0}>
            {res.bookings.map((b) => (
              <Item key={b.id} icon={RouteIcon} onClick={() => pick(`trip-${b.id}`)} title={`${b.id} · ${b.tripId}`} sub={`${fmtDateTime(b.requestedAt)} · ${b.pickup.label} → ${b.drop.label}`} right={<Badge>{statusLabel[b.status]}</Badge>} />
            ))}
          </Group>
          <Group title="Customer references" show={res.customers.length > 0}>
            {res.customers.map((c) => (
              <Item key={c.id} icon={User} onClick={() => pick(`trips?${c.id}`)} title={c.id} sub={`${c.trips} bookings · open in Trips`} />
            ))}
          </Group>
        </div>
      )}
    </div>
  );
}

export function MobileSearchButton() {
  return (
    <button
      className="grid h-9 w-9 place-items-center rounded-lg border border-line text-ink-2 md:hidden"
      aria-label="Search"
      onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '/' }))}
    >
      <Search className="h-4 w-4" />
    </button>
  );
}

export const sessionStore = {
  m: new Map<string, string>(),
  set(k: string, v: string) {
    this.m.set(k, v);
  },
  take(k: string) {
    const v = this.m.get(k);
    this.m.delete(k);
    return v;
  },
  /** Read without removing (safe inside React state initialisers, which may run twice). */
  peek(k: string) {
    return this.m.get(k);
  },
};

function Group({ title, show, children }: { title: string; show: boolean; children: ReactNode }) {
  if (!show) return null;
  return (
    <div className="py-1">
      <p className="px-2.5 pb-1 pt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-2/60">{title}</p>
      {children}
    </div>
  );
}
function Item({ icon: Icon, title, sub, right, onClick }: { icon: any; title: string; sub: string; right?: ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition hover:bg-em/[0.06]">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[0.04] text-ink-2">
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-ink">{title}</span>
        <span className="block truncate text-[11px] text-ink-2">{sub}</span>
      </span>
      {right}
    </button>
  );
}

function DateRangeControl() {
  const { range, setPreset, repo } = useApp();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false));
  const toInput = (ms: number) => new Date(ms + IST_OFFSET).toISOString().slice(0, 10);
  const [from, setFrom] = useState(toInput(range.from));
  const [to, setTo] = useState(toInput(Math.min(range.to, repo.now)));
  useEffect(() => {
    const on = () => {
      setFrom(toInput(range.from));
      setTo(toInput(Math.min(range.to, repo.now)));
      setCustom(true);
    };
    window.addEventListener('nura:custom-range', on);
    return () => window.removeEventListener('nura:custom-range', on);
  });
  const minDate = toInput(repo.d.start);
  const maxDate = toInput(repo.now);
  const opts: { v: DateRange['preset']; l: string }[] = [
    { v: 'today', l: 'Today' },
    { v: '7d', l: 'Last 7 days' },
    { v: '30d', l: 'Last 30 days' },
    { v: 'custom', l: 'Custom range…' },
  ];
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex h-9 items-center gap-2 rounded-lg border border-line bg-card-up px-3 text-[13px] text-ink transition hover:border-em/40" aria-haspopup="menu" aria-expanded={open}>
        <CalendarDays className="h-4 w-4 text-em" />
        <span className="hidden sm:inline">{range.preset === 'custom' ? `${fmtDate(range.from).slice(0, 6)} – ${fmtDate(range.to).slice(0, 6)}` : rangeLabel(range)}</span>
        <ChevronDown className="h-3.5 w-3.5 text-ink-2" />
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-48 rounded-xl border border-line bg-[#0D140F] p-1.5 shadow-pop" role="menu">
          {opts.map((o) => (
            <button
              key={o.v}
              role="menuitem"
              onClick={() => {
                setOpen(false);
                if (o.v === 'custom') setCustom(true);
                else setPreset(o.v);
              }}
              className={cx('flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] transition hover:bg-white/[0.04]', range.preset === o.v ? 'text-em' : 'text-ink')}
            >
              {o.l}
            </button>
          ))}
        </div>
      )}
      <Modal
        open={custom}
        onClose={() => setCustom(false)}
        title="Custom date range"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCustom(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const f = dayStart(Date.parse(from) - IST_OFFSET + 12 * 3600_000);
                const t = dayStart(Date.parse(to) - IST_OFFSET + 12 * 3600_000) + DAY;
                if (!(f < t)) return;
                setPreset('custom', { from: f, to: t });
                setCustom(false);
              }}
            >
              Apply
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="From">
            <input type="date" className={inputCls} value={from} min={minDate} max={maxDate} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To">
            <input type="date" className={inputCls} value={to} min={minDate} max={maxDate} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <p className="mt-3 text-xs text-ink-2">The demo dataset holds {Math.round((repo.now - repo.d.start) / DAY)} days of synthetic history (from {fmtDate(repo.d.start)}).</p>
      </Modal>
    </div>
  );
}

function RefreshIndicator() {
  const { refresh, refreshing, lastRefresh } = useApp();
  const [, force] = useState(0);
  useEffect(() => {
    const t = setInterval(() => force((x) => x + 1), 15_000);
    return () => clearInterval(t);
  }, []);
  return (
    <button onClick={refresh} title="Refresh data" className="hidden h-9 items-center gap-2 rounded-lg border border-line bg-card-up px-3 text-xs text-ink-2 transition hover:border-em/40 hover:text-ink xl:flex">
      <span className={cx('h-1.5 w-1.5 rounded-full bg-em', !refreshing && 'animate-pulsedot')} />
      {refreshing ? 'Refreshing…' : `Synced ${ago(lastRefresh)}`}
      <RefreshCw className={cx('h-3.5 w-3.5', refreshing && 'animate-spin')} />
    </button>
  );
}

function Notifications() {
  const { repo, tick, changed } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false));
  const alerts = useMemo(() => repo.alerts().slice(0, 30), [repo, tick]);
  const pendingCalls = useMemo(() => repo.calls().filter((c) => c.review.status === 'Pending review').length, [repo, tick]);
  const unread = alerts.filter((a) => !repo.readAlerts.has(a.id)).length + (repo.readAlerts.has('calls') ? 0 : pendingCalls ? 1 : 0);
  const tone = { critical: 'bg-err', warning: 'bg-warn', info: 'bg-info' };
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="relative grid h-9 w-9 place-items-center rounded-lg border border-line bg-card-up text-ink-2 transition hover:border-em/40 hover:text-ink" aria-label={`Notifications, ${unread} unread`}>
        <Bell className="h-4 w-4" />
        {unread > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-em px-1 text-[9px] font-bold text-[#04140C]">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="fixed inset-x-3 top-16 z-50 rounded-xl border border-line bg-[#0D140F] shadow-pop sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[400px]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">Notifications</p>
            <button
              className="text-xs text-em hover:underline"
              onClick={() => {
                alerts.forEach((a) => repo.readAlerts.add(a.id));
                repo.readAlerts.add('calls');
                changed();
              }}
            >
              Mark all as read
            </button>
          </div>
          <div className="max-h-[60vh] overflow-y-auto p-1.5">
            {pendingCalls > 0 && (
              <button
                onClick={() => {
                  repo.readAlerts.add('calls');
                  changed();
                  go('quality');
                  setOpen(false);
                }}
                className="flex w-full gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-white/[0.03]"
              >
                <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', repo.readAlerts.has('calls') ? 'bg-transparent' : 'bg-em')} />
                <span>
                  <span className="block text-[13px] text-ink">{pendingCalls} call analyses waiting for human review</span>
                  <span className="block text-[11px] text-ink-2">Customer & Service Quality · AI never applies penalties on its own</span>
                </span>
              </button>
            )}
            {alerts.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  repo.readAlerts.add(a.id);
                  changed();
                  go(a.link);
                  setOpen(false);
                }}
                className="flex w-full gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-white/[0.03]"
              >
                <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', repo.readAlerts.has(a.id) ? 'bg-white/10' : tone[a.severity])} />
                <span className="min-w-0">
                  <span className="block truncate text-[13px] text-ink">{a.title}</span>
                  <span className="block truncate text-[11px] text-ink-2">
                    {a.detail} · {ago(a.at, repo.now)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ProfileMenu({ onLogout }: { onLogout: () => void }) {
  const { user, setRole, toast } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-lg p-0.5 pr-1 transition hover:bg-white/[0.03]" aria-label="Profile menu">
        <Avatar name={user.name} size={32} />
        <ChevronDown className="hidden h-3.5 w-3.5 text-ink-2 sm:block" />
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-72 rounded-xl border border-line bg-[#0D140F] p-1.5 shadow-pop">
          <div className="px-3 py-2.5">
            <p className="text-[13px] font-medium text-ink">{user.name}</p>
            <p className="text-[11px] text-ink-2">{user.email}</p>
          </div>
          <div className="border-t border-line px-3 py-2.5">
            <label className="mb-1.5 block text-[11px] font-medium text-ink-2">Preview as role (demo of role-based access)</label>
            <select
              value={user.role}
              onChange={(e) => {
                setRole(e.target.value as Role);
                setOpen(false);
                toast(`Now viewing as ${e.target.value}`, 'info');
              }}
              className={inputCls}
            >
              {Object.keys(ROLE_PERMS).map((r) => (
                <option key={r} className="bg-[#111914]">
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="border-t border-line pt-1.5">
            <button onClick={() => (go('settings'), setOpen(false))} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[13px] text-ink hover:bg-white/[0.04]">
              <Settings className="h-4 w-4 text-ink-2" /> Settings
            </button>
            <button onClick={onLogout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[13px] text-err hover:bg-err/10">
              <LogOut className="h-4 w-4" /> Log out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export { inr };
