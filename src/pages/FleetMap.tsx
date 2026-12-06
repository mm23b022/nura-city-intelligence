import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BatteryCharging, Navigation, Search, X } from 'lucide-react';
import { useApp } from '../hooks/useApp';
import { PageHeader } from '../components/layout/PageHeader';
import { CityMap, type MapVehicle } from '../components/maps/CityMap';
import { BatteryCell, Button, Card, Select, StatusPill, STATUS_COLOR, cx, inputCls, DL, Badge, Skeleton, useDelayed } from '../components/common/ui';
import { ZONES, ZONE_BY_ID } from '../data/reference';
import { haversineKm } from '../data/generate';
import { ago, fmtTime, km, statusLabel } from '../utils/format';
import { go } from '../hooks/useRoute';
import type { VehicleStatus } from '../types';

const STATUSES: VehicleStatus[] = ['available', 'on_trip', 'idle', 'charging', 'maintenance', 'offline'];

export function nearestZoneName(lat: number, lng: number) {
  let best = ZONES[0];
  let bd = Infinity;
  for (const z of ZONES) {
    const d = haversineKm({ lat, lng }, z);
    if (d < bd) {
      bd = d;
      best = z;
    }
  }
  return bd < best.radiusKm * 1.6 ? best.name : `Near ${best.name}`;
}

export function FleetMapPage() {
  const { repo, tick, changed } = useApp();
  const ready = useDelayed(200);
  const [statusF, setStatusF] = useState<Set<VehicleStatus>>(new Set());
  const [zone, setZone] = useState('all');
  const [battery, setBattery] = useState('all');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [live, setLive] = useState(true);

  // Simulated movement: advance the clock every 5 s while this page is open.
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => {
      repo.refresh(Date.now());
      changed();
    }, 5000);
    return () => clearInterval(t);
  }, [live, repo, changed]);

  const all = useMemo(() => repo.live(), [repo, tick]);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return all.filter((l) => {
      const v = repo.vehicle(l.id)!;
      if (statusF.size && !statusF.has(l.status)) return false;
      if (zone !== 'all' && v.zoneId !== zone) return false;
      if (battery === 'lt20' && l.soc >= 20) return false;
      if (battery === '20to50' && (l.soc < 20 || l.soc > 50)) return false;
      if (battery === 'gt50' && l.soc <= 50) return false;
      if (s) {
        const d = repo.driver(v.driverId);
        if (!(`${v.id} ${v.registration} ${d?.name ?? ''} ${d?.id ?? ''}`.toLowerCase().includes(s))) return false;
      }
      return true;
    });
  }, [all, statusF, zone, battery, q, repo]);

  const markers: MapVehicle[] = useMemo(
    () => filtered.map((l) => ({ id: l.id, lat: l.lat, lng: l.lng, color: STATUS_COLOR[l.status], tip: `${l.id} · ${statusLabel[l.status]} · ${Math.round(l.soc)}%` })),
    [filtered],
  );
  const counts = useMemo(() => {
    const c = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<VehicleStatus, number>;
    for (const l of all) c[l.status]++;
    return c;
  }, [all]);
  const critical = repo.alerts().filter((a) => a.severity === 'critical').length;
  const selLive = sel ? all.find((l) => l.id === sel) : null;
  const toggle = (s: VehicleStatus) =>
    setStatusF((prev) => {
      const n = new Set(prev);
      n.has(s) ? n.delete(s) : n.add(s);
      return n;
    });

  return (
    <div className="animate-fadein">
      <PageHeader
        title="Live Fleet Map"
        subtitle="Where every auto is and what it is doing. Positions are simulated from the demo trip schedule, not real GPS."
        actions={
          <Button size="sm" variant={live ? 'secondary' : 'ghost'} onClick={() => setLive((x) => !x)}>
            <span className={cx('h-1.5 w-1.5 rounded-full', live ? 'animate-pulsedot bg-em' : 'bg-ink-2')} />
            {live ? 'Simulation running · 5 s' : 'Simulation paused'}
          </Button>
        }
      />
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[
          ['Autos on map', filtered.length, '#F4F7F5'],
          ['Available', counts.available, STATUS_COLOR.available],
          ['On trips', counts.on_trip, STATUS_COLOR.on_trip],
          ['Idle', counts.idle, STATUS_COLOR.idle],
          ['Critical alerts', critical, '#F06464'],
        ].map(([l, v, c]) => (
          <div key={l as string} className="rounded-xl border border-line bg-card px-3.5 py-2.5">
            <p className="text-[11px] text-ink-2">{l}</p>
            <p className="text-lg font-semibold tabular-nums" style={{ color: c as string }}>
              {v}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="relative">
          {ready ? (
            <CityMap vehicles={markers} selectedId={sel} onVehicleClick={setSel} className="h-[min(72vh,760px)] min-h-[460px]" fit={selLive ? [[selLive.lat, selLive.lng]] : undefined} />
          ) : (
            <Skeleton className="h-[min(72vh,760px)] min-h-[460px] rounded-xl" />
          )}
          <div className="absolute left-3 top-3 z-[450] flex flex-wrap gap-1.5">
            {STATUSES.map((s) => {
              const on = statusF.has(s);
              return (
                <button
                  key={s}
                  onClick={() => toggle(s)}
                  className={cx('flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium backdrop-blur transition', on ? 'border-em/50 bg-[#0B1A12]/90 text-ink' : 'border-line bg-[#080B09]/80 text-ink-2 hover:text-ink')}
                  aria-pressed={on}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[s] }} />
                  {statusLabel[s]} <span className="tabular-nums text-ink-2">{counts[s]}</span>
                </button>
              );
            })}
            {statusF.size > 0 && (
              <button onClick={() => setStatusF(new Set())} className="rounded-lg border border-line bg-[#080B09]/80 px-2.5 py-1.5 text-[11px] text-em">
                Show all
              </button>
            )}
          </div>
          {selLive && <VehiclePopup id={selLive.id} onClose={() => setSel(null)} />}
        </div>

        <Card pad={false} className="flex max-h-[min(72vh,760px)] min-h-[460px] flex-col">
          <div className="space-y-2 border-b border-line p-3">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-2" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Auto ID, registration or driver" className={cx(inputCls, 'pl-8')} aria-label="Search vehicles" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Select label="Zone" value={zone} onChange={setZone} options={[{ value: 'all', label: 'All zones' }, ...ZONES.map((z) => ({ value: z.id, label: z.name }))]} />
              <Select
                label="Battery"
                value={battery}
                onChange={setBattery}
                options={[
                  { value: 'all', label: 'Any battery' },
                  { value: 'lt20', label: 'Below 20%' },
                  { value: '20to50', label: '20–50%' },
                  { value: 'gt50', label: 'Above 50%' },
                ]}
              />
            </div>
            <p className="text-[11px] text-ink-2">
              Showing {filtered.length} of {all.length} autos
            </p>
          </div>
          <ul className="flex-1 overflow-y-auto p-1.5">
            {filtered
              .slice()
              .sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || a.id.localeCompare(b.id))
              .map((l) => {
                const v = repo.vehicle(l.id)!;
                const d = repo.driver(v.driverId);
                return (
                  <li key={l.id}>
                    <button onClick={() => setSel(l.id)} className={cx('flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition', sel === l.id ? 'bg-em/[0.08]' : 'hover:bg-white/[0.03]')}>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: STATUS_COLOR[l.status] }} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-medium text-ink">
                          {l.id} <span className="font-normal text-ink-2">· {d?.name ?? 'No driver'}</span>
                        </span>
                        <span className="block truncate text-[11px] text-ink-2">
                          {statusLabel[l.status]} · {nearestZoneName(l.lat, l.lng)}
                        </span>
                      </span>
                      <span className={cx('text-xs tabular-nums', l.soc < 15 ? 'text-err' : l.soc < 30 ? 'text-warn' : 'text-ink-2')}>{Math.round(l.soc)}%</span>
                    </button>
                  </li>
                );
              })}
            {!filtered.length && <p className="px-3 py-10 text-center text-xs text-ink-2">No autos match these filters.</p>}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function VehiclePopup({ id, onClose }: { id: string; onClose: () => void }) {
  const { repo } = useApp();
  const l = repo.liveById(id);
  const v = repo.vehicle(id)!;
  const d = repo.driver(v.driverId);
  const trip = l.tripId ? repo.trip(l.tripId) : null;
  const range = Math.round((v.model.ratedRangeKm * (v.soh / 100) * l.soc) / 100);
  return (
    <div className="absolute right-3 top-3 z-[460] w-[min(340px,calc(100%-24px))] animate-fadein rounded-2xl border border-line bg-[#0C130F]/95 shadow-pop backdrop-blur">
      <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <p className="text-[15px] font-semibold text-ink">{v.id}</p>
          <p className="text-[11px] text-ink-2">
            {v.registration} · {v.model.name}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <StatusPill status={l.status} />
          <button onClick={onClose} className="grid h-7 w-7 place-items-center rounded-md text-ink-2 hover:bg-white/5 hover:text-ink" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="space-y-3 px-4 py-3">
        <DL
          items={[
            ['Driver', d ? d.name : 'No driver assigned'],
            ['Current location', nearestZoneName(l.lat, l.lng)],
            ['Battery (state of charge)', <BatteryCell key="b" soc={l.soc} />],
            ['Estimated range', `${km(range)} (estimate)`],
            ['Home zone', ZONE_BY_ID[v.zoneId].name],
            ['Last updated', l.status === 'offline' ? ago(l.updatedAt, repo.now) : `${fmtTime(l.updatedAt)} (simulated)`],
          ]}
        />
        {trip && (
          <div className="rounded-xl border border-info/20 bg-info/[0.06] p-3 text-xs">
            <p className="mb-1 flex items-center gap-1.5 font-medium text-info">
              <Navigation className="h-3.5 w-3.5" /> Current trip · {statusLabel[trip.status]}
            </p>
            <p className="text-ink">
              {trip.pickup.label} <ArrowRight className="inline h-3 w-3" /> {trip.drop.label}
            </p>
            <p className="mt-0.5 text-ink-2">
              {trip.id} · {km(trip.distanceKm)} · est. ₹{trip.estimatedFare}
            </p>
          </div>
        )}
        {l.status === 'charging' && (
          <Badge tone="orange">
            <BatteryCharging className="h-3 w-3" /> Charging at {repo.chargingFor(id).slice(-1)[0]?.location}
          </Badge>
        )}
        <Button variant="primary" className="w-full" onClick={() => go(`vehicle-${id}`)}>
          View Vehicle Profile
        </Button>
      </div>
    </div>
  );
}
