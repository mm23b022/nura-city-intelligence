import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis, Legend as RLegend, ScatterChart, Scatter, ZAxis, LabelList } from 'recharts';
import { FlaskConical, MapPinned, Info } from 'lucide-react';
import { useApp, rangeLabel } from '../hooks/useApp';
import { PageHeader } from '../components/layout/PageHeader';
import { Badge, Card, MiniStat, PageSkeleton, Segmented, Select, cx, useDelayed, Delta } from '../components/common/ui';
import { DataTable } from '../components/tables/DataTable';
import { ExportButton } from '../components/common/ExportButton';
import { CityMap, type MapZone } from '../components/maps/CityMap';
import { ChartBox, TooltipBox, axisProps, gridProps, C, SERIES, legendStyle } from '../components/charts/kit';
import { RangeSwitch } from './shared';
import { ZONES } from '../data/reference';
import { DAY, dayStart, fmtDay, hrs, inr, inrShort, num, pct } from '../utils/format';

type Metric = 'gap' | 'wait' | 'util' | 'cancel' | 'revenue';
const METRICS: { value: Metric; label: string }[] = [
  { value: 'gap', label: 'Unfulfilled demand' },
  { value: 'wait', label: 'Pickup time' },
  { value: 'util', label: 'Utilisation' },
  { value: 'cancel', label: 'Cancellation rate' },
  { value: 'revenue', label: 'Revenue' },
];

export function ZonesPage() {
  const { repo, tick, range } = useApp();
  const ready = useDelayed();
  const [metric, setMetric] = useState<Metric>('gap');
  const [sel, setSel] = useState<string>('tambaram');
  const [compare, setCompare] = useState<string[]>(['tnagar', 'tambaram', 'sholinganallur']);

  const stats = useMemo(() => repo.zoneStats(range.from, range.to), [repo, tick, range.from, range.to]);
  const days = Math.max(1, (Math.min(range.to, repo.now) - range.from) / DAY);
  const val = (z: (typeof stats)[number]) =>
    metric === 'gap' ? z.unfulfilled / Math.max(1, z.requests) : metric === 'wait' ? z.avgWait : metric === 'util' ? z.utilisation : metric === 'cancel' ? z.cancelRate : z.revenue;
  const vals = stats.map(val);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const good = metric === 'util' || metric === 'revenue';
  const mapZones: MapZone[] = stats.map((z) => {
    const f = (val(z) - lo) / Math.max(1e-9, hi - lo);
    const bad = good ? 1 - f : f;
    return {
      id: z.zone.id,
      name: z.zone.name,
      lat: z.zone.lat,
      lng: z.zone.lng,
      radiusKm: z.zone.radiusKm,
      fill: bad > 0.66 ? '#F06464' : bad > 0.33 ? '#F5B942' : '#00D084',
      opacity: 0.12 + 0.22 * (good ? f : bad),
      selected: z.zone.id === sel,
      tip: `${z.zone.name}: ${fmtMetric(metric, val(z))}`,
    };
  });

  const trend = useMemo(() => {
    const from = dayStart(repo.now) - 29 * DAY;
    const series = compare.map((id) => repo.buckets(from, repo.now, DAY, (t) => t.pickupZone === id && t.status === 'completed', `zone-${id}`));
    return Array.from({ length: 30 }, (_, i) => {
      const row: Record<string, number | string> = { label: fmtDay(from + i * DAY) };
      compare.forEach((id, k) => {
        const b = series[k][i];
        row[id] = b && b.waitN ? Math.round((b.waitSum / b.waitN) * 10) / 10 : 0;
      });
      return row;
    });
  }, [repo, tick, compare]);

  if (!ready) return <PageSkeleton />;
  const z = stats.find((x) => x.zone.id === sel)!;
  const fleetTph = (() => {
    const s = repo.summary(range.from, range.to);
    return s.busyMin ? s.completed / (s.busyMin / 60) : 1.6;
  })();
  const rl = rangeLabel(range);
  const gaps = stats
    .map((x) => {
      const dailyReq = x.requests / days;
      const perAuto = x.assigned ? x.completed / days / x.assigned : 0;
      const needed = perAuto ? Math.ceil((x.unfulfilled / days) / Math.max(4, perAuto * 0.8)) : 0;
      return { ...x, dailyReq, needed };
    })
    .sort((a, b) => b.unfulfilled / Math.max(1, b.requests) - a.unfulfilled / Math.max(1, a.requests));

  return (
    <div className="animate-fadein">
      <PageHeader
        title="Zone & Expansion Analytics"
        subtitle="Demand, supply and service quality by area, to plan concentric expansion while keeping enough autos in each zone. Zones are illustrative demo areas, not confirmed NURA territories."
        actions={
          <>
            <RangeSwitch />
            <ExportButton
              filename="nura-zones.csv"
              rows={() =>
                stats.map((x) => ({ zone: x.zone.name, assigned_autos: x.assigned, active_autos: x.active, available_now: x.available, on_trip_now: x.onTrip, ride_requests: x.requests, completed: x.completed, unfulfilled: x.unfulfilled, avg_pickup_min: x.avgWait.toFixed(1), revenue_inr: Math.round(x.revenue), utilisation_pct: (x.utilisation * 100).toFixed(1), cancellation_pct: (x.cancelRate * 100).toFixed(1), idle_hours: x.idleHours.toFixed(1) }))
              }
            />
          </>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card
          title="Chennai zone view"
          sub={`Shaded by ${METRICS.find((m) => m.value === metric)!.label.toLowerCase()} · ${rl} · click a zone`}
          action={<Select label="Colour zones by" value={metric} onChange={setMetric} options={METRICS} className="w-48" />}
        >
          <CityMap className="h-[480px]" zones={mapZones} onZoneClick={setSel} showZoneLabels zoom={11} />
          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-ink-2">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-em" /> Healthy
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-warn" /> Watch
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-err" /> Needs attention
            </span>
          </div>
        </Card>
        <Card title={z.zone.name} sub={`Zone metrics · ${rl}`} action={<Badge tone={z.unfulfilled / Math.max(1, z.requests) > 0.08 ? 'red' : 'green'}>{pct((z.unfulfilled / Math.max(1, z.requests)) * 100, 1)} unfulfilled</Badge>}>
          <div className="grid grid-cols-2 gap-2">
            <MiniStat label="Assigned autos" value={z.assigned} />
            <MiniStat label="Active now" value={z.active} sub={`${z.available} available · ${z.onTrip} on trip`} />
            <MiniStat label="Ride requests" value={num(z.requests)} />
            <MiniStat label="Completed trips" value={num(z.completed)} />
            <MiniStat label="Unfulfilled requests" value={num(z.unfulfilled)} sub="no auto + long-ETA cancels" />
            <MiniStat label="Avg pickup time" value={`${z.avgWait.toFixed(1)} min`} />
            <MiniStat label="Revenue (GBV)" value={inrShort(z.revenue)} />
            <MiniStat label="Utilisation" value={pct(z.utilisation * 100)} />
            <MiniStat label="Cancellation rate" value={pct(z.cancelRate * 100, 1)} />
            <MiniStat label="Idle time" value={hrs(z.idleHours)} sub="on shift, no trip" />
          </div>
        </Card>
      </div>

      <Card title="All zones" sub={rl} pad={false} className="mt-4">
        <div className="pt-2">
          <DataTable
            rows={stats}
            rowKey={(x) => x.zone.id}
            onRowClick={(x) => setSel(x.zone.id)}
            pageSize={10}
            defaultSort={{ key: 'req', dir: 'desc' }}
            columns={[
              { key: 'n', header: 'Zone', render: (x) => <span className="font-medium">{x.zone.name}</span>, sort: (x) => x.zone.name },
              { key: 'a', header: 'Autos', align: 'right', render: (x) => x.assigned, sort: (x) => x.assigned },
              { key: 'act', header: 'Active', align: 'right', render: (x) => x.active, sort: (x) => x.active, hideBelow: 'md' },
              { key: 'av', header: 'Available', align: 'right', render: (x) => x.available, sort: (x) => x.available, hideBelow: 'lg' },
              { key: 'ot', header: 'On trips', align: 'right', render: (x) => x.onTrip, sort: (x) => x.onTrip, hideBelow: 'lg' },
              { key: 'req', header: 'Requests', align: 'right', render: (x) => num(x.requests), sort: (x) => x.requests },
              { key: 'c', header: 'Completed', align: 'right', render: (x) => num(x.completed), sort: (x) => x.completed, hideBelow: 'md' },
              { key: 'u', header: 'Unfulfilled', align: 'right', render: (x) => num(x.unfulfilled), sort: (x) => x.unfulfilled },
              { key: 'w', header: 'Pickup', align: 'right', render: (x) => `${x.avgWait.toFixed(1)} min`, sort: (x) => x.avgWait },
              { key: 'r', header: 'Revenue', align: 'right', render: (x) => inr(x.revenue), sort: (x) => x.revenue, hideBelow: 'md' },
              { key: 'ut', header: 'Utilisation', align: 'right', render: (x) => pct(x.utilisation * 100), sort: (x) => x.utilisation },
              { key: 'cr', header: 'Cancel %', align: 'right', render: (x) => pct(x.cancelRate * 100, 1), sort: (x) => x.cancelRate, hideBelow: 'md' },
              { key: 'i', header: 'Idle', align: 'right', render: (x) => hrs(x.idleHours), sort: (x) => x.idleHours, hideBelow: 'lg' },
            ]}
          />
        </div>
      </Card>

      <Card
        className="mt-4"
        title="Zone comparison"
        sub="Pick two or more zones"
        action={<span className="text-[11px] text-ink-2">{compare.length} selected</span>}
      >
        <div className="mb-4 flex flex-wrap gap-1.5">
          {ZONES.map((zz) => {
            const on = compare.includes(zz.id);
            return (
              <button
                key={zz.id}
                onClick={() => setCompare((c) => (on ? (c.length > 2 ? c.filter((x) => x !== zz.id) : c) : [...c, zz.id].slice(-5)))}
                className={cx('rounded-lg border px-2.5 py-1.5 text-xs transition', on ? 'border-em/50 bg-em/10 text-em' : 'border-line text-ink-2 hover:text-ink')}
                aria-pressed={on}
              >
                {zz.name}
              </button>
            );
          })}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-[11px] text-ink-2">
                  <th className="pb-2 text-left font-medium">Metric</th>
                  {compare.map((id, i) => (
                    <th key={id} className="pb-2 text-right font-medium" style={{ color: SERIES[i] }}>
                      {repo.zoneName(id)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ['Autos assigned', (x: any) => x.assigned],
                  ['Autos per km²', (x: any) => x.density.toFixed(2)],
                  ['Requests / day', (x: any) => (x.requests / days).toFixed(0)],
                  ['Requests per auto / day', (x: any) => (x.requests / days / Math.max(1, x.assigned)).toFixed(1)],
                  ['Service coverage', (x: any) => pct((1 - x.unfulfilled / Math.max(1, x.requests)) * 100, 1)],
                  ['Avg pickup', (x: any) => `${x.avgWait.toFixed(1)} min`],
                  ['Utilisation', (x: any) => pct(x.utilisation * 100)],
                  ['Cancellation rate', (x: any) => pct(x.cancelRate * 100, 1)],
                  ['Revenue / auto / day', (x: any) => inr(x.revenue / days / Math.max(1, x.assigned))],
                ].map(([k, f]) => (
                  <tr key={k as string} className="border-t border-line/60">
                    <td className="py-2 text-ink-2">{k as string}</td>
                    {compare.map((id) => (
                      <td key={id} className="py-2 text-right tabular-nums text-ink">
                        {(f as any)(stats.find((s) => s.zone.id === id))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <p className="mb-1 text-[11px] text-ink-2">Pickup-time trend, last 30 days (min)</p>
            <ChartBox height={250}>
              <LineChart data={trend} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="label" {...axisProps} minTickGap={24} />
                <YAxis {...axisProps} />
                <Tooltip content={<TooltipBox fmt={(x: number) => `${x} min`} />} />
                <RLegend wrapperStyle={legendStyle} iconType="plainline" />
                {compare.map((id, i) => (
                  <Line key={id} dataKey={id} name={repo.zoneName(id)} stroke={SERIES[i]} strokeWidth={2} dot={false} />
                ))}
              </LineChart>
            </ChartBox>
          </div>
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Demand vs supply" sub={`Requests per day vs autos assigned · bubble size = unfulfilled · ${rl}`}>
          <ChartBox height={280}>
            <ScatterChart margin={{ top: 10, right: 20, left: -6, bottom: 4 }}>
              <CartesianGrid {...gridProps} vertical />
              <XAxis type="number" dataKey="autos" name="Autos" {...axisProps} label={{ value: 'Autos assigned', position: 'insideBottom', offset: -2, fill: C.axis, fontSize: 11 }} />
              <YAxis type="number" dataKey="req" name="Requests/day" {...axisProps} />
              <ZAxis type="number" dataKey="unf" range={[60, 600]} name="Unfulfilled/day" />
              <Tooltip content={<TooltipBox />} cursor={{ strokeDasharray: '3 3' }} />
              <Scatter data={stats.map((x) => ({ name: x.zone.name, autos: x.assigned, req: Math.round(x.requests / days), unf: Math.round((x.unfulfilled / days) * 10) / 10 }))} fill={C.em}>
                <LabelList dataKey="name" position="top" fill="#A3B8AD" fontSize={10} />
              </Scatter>
            </ScatterChart>
          </ChartBox>
        </Card>
        <Card title="Potential capacity gaps" sub="Zones ranked by share of requests not served · autos needed is a rough estimate">
          <ul className="space-y-2.5">
            {gaps.slice(0, 6).map((x) => {
              const share = x.unfulfilled / Math.max(1, x.requests);
              return (
                <li key={x.zone.id}>
                  <button className="w-full text-left" onClick={() => setSel(x.zone.id)}>
                    <div className="mb-1 flex justify-between gap-2 text-xs">
                      <span className="text-ink">
                        {x.zone.name} <span className="text-ink-2">· {x.assigned} autos · {x.density.toFixed(2)}/km²</span>
                      </span>
                      <span className="tabular-nums text-ink-2">
                        {pct(share * 100, 1)} unserved{x.needed > 0 ? ` · ~${x.needed} more autos` : ''}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/[0.05]">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(100, share * 600)}%`, background: share > 0.08 ? C.err : share > 0.05 ? C.warn : C.em }} />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[11px] text-ink-2">Unserved = no auto found + cancelled because the pickup ETA was too long. “More autos” = unserved trips per day ÷ trips a typical auto in that zone completes per day.</p>
        </Card>
        <Card title="Auto density and service coverage" sub="Autos per km² against share of requests served">
          <ChartBox height={260}>
            <BarChart data={stats.map((x) => ({ name: x.zone.name, density: Math.round(x.density * 100) / 100, coverage: Math.round((1 - x.unfulfilled / Math.max(1, x.requests)) * 1000) / 10 }))} margin={{ top: 6, right: 8, left: -14, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="name" {...axisProps} tick={{ fill: C.axis, fontSize: 10 }} interval={0} angle={-25} textAnchor="end" height={50} />
              <YAxis yAxisId="l" {...axisProps} />
              <YAxis yAxisId="r" orientation="right" {...axisProps} domain={[50, 100]} allowDataOverflow unit="%" />
              <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <RLegend wrapperStyle={legendStyle} />
              <Bar yAxisId="l" dataKey="density" name="Autos per km²" fill={C.em2} radius={[3, 3, 0, 0]} />
              <Bar yAxisId="r" dataKey="coverage" name="Coverage %" fill={C.info} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartBox>
        </Card>
        <Simulator stats={stats} days={days} fleetTph={fleetTph} initialZone={gaps[0].zone.id} />
      </div>
    </div>
  );
}

function fmtMetric(m: Metric, v: number) {
  return m === 'gap' ? `${(v * 100).toFixed(1)}% unfulfilled` : m === 'wait' ? `${v.toFixed(1)} min pickup` : m === 'util' ? `${(v * 100).toFixed(0)}% utilisation` : m === 'cancel' ? `${(v * 100).toFixed(1)}% cancelled` : inrShort(v);
}

function Simulator({ stats, days, fleetTph, initialZone }: { stats: any[]; days: number; fleetTph: number; initialZone: string }) {
  const [zone, setZone] = useState(initialZone);
  const [add, setAdd] = useState<'5' | '10' | '20' | '30'>('10');
  const [growth, setGrowth] = useState(15);
  const [hours, setHours] = useState<'12' | '16' | '20' | '24'>('16');
  const [source, setSource] = useState<'new' | 'move'>('new');
  const z = stats.find((s) => s.zone.id === zone);
  const n = Number(add);
  const H = Number(hours);
  // ---- Illustrative model (stated on screen) ----
  const A = Math.max(1, z.assigned);
  const D = z.requests / days; // requests per day
  const served0 = z.completed / days;
  const D1 = D * (1 + growth / 100);
  const A1 = A + n;
  const Hcur = z.summary.shiftMin > 0 ? Math.min(24, z.summary.shiftMin / 60 / days / A) : 10; // hours worked per auto per day now
  const cap0 = A * Hcur * fleetTph * 0.85; // trips per day the zone can handle at 85% busy
  const cap1 = A1 * H * fleetTph * 0.85;
  const served1 = Math.min(D1 * 0.97, cap1);
  const util0 = z.utilisation;
  const util1 = Math.min(0.95, served0 > 0 ? util0 * (served1 / served0) * ((A * Hcur) / (A1 * H)) : served1 / (A1 * H * fleetTph));
  const cov0 = 1 - z.unfulfilled / Math.max(1, z.requests);
  const cov1 = Math.min(0.99, Math.max(cov0, served1 / D1));
  const wait1 = z.avgWait * Math.sqrt(A / A1) * (1 + (growth / 100) * 0.25);
  // Impact if autos are moved from other zones (taken evenly from the 3 best-covered zones)
  const donors = stats
    .filter((s) => s.zone.id !== zone)
    .sort((a, b) => a.unfulfilled / Math.max(1, a.requests) - b.unfulfilled / Math.max(1, b.requests))
    .slice(0, 3)
    .map((s) => {
      const take = Math.round(n / 3);
      const a1 = Math.max(1, s.assigned - take);
      return { name: s.zone.name, take, waitBefore: s.avgWait, waitAfter: s.avgWait * Math.sqrt(s.assigned / a1) };
    });
  return (
    <Card title="Expansion simulator" sub="Illustrative scenario from demo assumptions — not a forecast" action={<FlaskConical className="h-4 w-4 text-em" />}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-ink-2">Zone</span>
          <Select label="Zone" value={zone} onChange={setZone} options={ZONES.map((x) => ({ value: x.id, label: x.name }))} className="w-full" />
        </label>
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-2">Additional autos</span>
          <Segmented size="sm" value={add} onChange={setAdd} options={['5', '10', '20', '30'].map((x) => ({ value: x as '5', label: `+${x}` }))} />
        </div>
        <label className="block">
          <span className="mb-1.5 flex justify-between text-xs font-medium text-ink-2">
            Expected demand growth <span className="tabular-nums text-ink">{growth}%</span>
          </span>
          <input type="range" min={0} max={60} step={5} value={growth} onChange={(e) => setGrowth(Number(e.target.value))} className="w-full" aria-label="Expected demand growth" />
        </label>
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-2">Operating hours per auto</span>
          <Segmented size="sm" value={hours} onChange={setHours} options={['12', '16', '20', '24'].map((x) => ({ value: x as '12', label: `${x} h` }))} />
        </div>
        <div className="sm:col-span-2">
          <span className="mb-1.5 block text-xs font-medium text-ink-2">Where the autos come from</span>
          <Segmented
            size="sm"
            value={source}
            onChange={setSource}
            options={[
              { value: 'new', label: 'New autos' },
              { value: 'move', label: 'Moved from other zones' },
            ]}
          />
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3">
        <SimStat label="Supply" before={`${A} autos`} after={`${A1} autos`} delta={(n / A) * 100} />
        <SimStat label="Daily capacity" before={`${Math.round(cap0)} trips (${Hcur.toFixed(1)} h/auto)`} after={`${Math.round(cap1)} trips`} delta={((cap1 - cap0) / Math.max(1, cap0)) * 100} />
        <SimStat label="Expected utilisation" before={pct(util0 * 100)} after={pct(util1 * 100)} delta={(util1 - util0) * 100} suffix=" pts" />
        <SimStat label="Service coverage" before={pct(cov0 * 100, 1)} after={pct(cov1 * 100, 1)} delta={(cov1 - cov0) * 100} suffix=" pts" />
        <SimStat label="Avg pickup time" before={`${z.avgWait.toFixed(1)} min`} after={`${wait1.toFixed(1)} min`} delta={((wait1 - z.avgWait) / z.avgWait) * 100} invert />
        <SimStat label="Requests / day" before={D.toFixed(0)} after={D1.toFixed(0)} delta={growth} />
      </div>
      <div className="mt-3 rounded-lg border border-line bg-bg-2/60 p-3 text-xs">
        <p className="mb-1 font-medium text-ink">Impact on existing zones</p>
        {source === 'new' ? (
          <p className="text-ink-2">New autos: no autos are taken from other zones, so their service stays the same.</p>
        ) : (
          <ul className="space-y-1">
            {donors.map((d) => (
              <li key={d.name} className="flex justify-between text-ink-2">
                <span>
                  {d.name}: −{d.take} autos
                </span>
                <span className="tabular-nums">
                  pickup {d.waitBefore.toFixed(1)} → <span className="text-warn">{d.waitAfter.toFixed(1)} min</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="mt-3 flex gap-1.5 text-[11px] leading-relaxed text-ink-2">
        <Info className="mt-0.5 h-3 w-3 shrink-0" />
        How it works: capacity = autos × operating hours × {fleetTph.toFixed(2)} trips per busy hour (fleet average) × 85%. Utilisation scales from today’s observed value. Pickup time scales with 1/√(autos), a common rule of thumb for how far the nearest auto is. Based on synthetic demo data with no validated accuracy.
      </p>
    </Card>
  );
}

function SimStat({ label, before, after, delta, suffix = '%', invert }: { label: string; before: string; after: string; delta: number; suffix?: string; invert?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-bg-2/60 px-3 py-2.5">
      <p className="text-[11px] text-ink-2">{label}</p>
      <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-ink">{after}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-2">
        from {before} <Delta value={delta} suffix={suffix} invert={invert} />
      </p>
    </div>
  );
}

export { MapPinned };
