import { useMemo } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, Tooltip, XAxis, YAxis, Legend as RLegend } from 'recharts';
import { Ban, BatteryCharging, Car, CheckCircle2, Clock, IndianRupee, Navigation, ParkingCircle, PauseCircle, PowerOff, RefreshCw, Route as RouteIcon, Wrench } from 'lucide-react';
import { useApp, rangeLabel } from '../hooks/useApp';
import { PageHeader } from '../components/layout/PageHeader';
import { Badge, Card, Kpi, LinkText, PageSkeleton, StatusPill, STATUS_COLOR, bookingTone, useDelayed, Button, Meter } from '../components/common/ui';
import { ChartBox, TooltipBox, axisProps, gridProps, C, Legend, legendStyle } from '../components/charts/kit';
import { DataTable } from '../components/tables/DataTable';
import { AlertRow, RangeSwitch, useBucketing, usePrev, ViewAll } from './shared';
import { DAY, HOUR, changePct, dayStart, fmtDate, fmtDateTime, fmtTime, inr, inrShort, num, pct, statusLabel, fmtDay } from '../utils/format';
import { go } from '../hooks/useRoute';
import type { VehicleStatus } from '../types';
import { ASSUMPTIONS } from '../data/reference';

export function Overview() {
  const { repo, tick, range, refresh, refreshing, lastRefresh } = useApp();
  const ready = useDelayed();
  const { size, fmt } = useBucketing();
  const prev = usePrev();

  const data = useMemo(() => {
    const cur = repo.summary(range.from, range.to);
    const pv = repo.summary(prev.from, prev.to);
    const counts = repo.statusCounts();
    const yday = repo.now - DAY;
    const saved = repo.now;
    repo.now = yday; // fleet snapshot at the same time yesterday, for comparison
    const countsY = { ...repo.statusCounts() };
    repo.now = saved;
    const buckets = repo.buckets(range.from, range.to, size);
    const series = buckets.map((b) => ({ t: b.key, label: fmt(b.key), requests: b.requests, completed: b.completed, cancelled: b.cancelled, failed: b.failed, gbv: Math.round(b.gbv), revenue: Math.round(b.gbv * (1 - ASSUMPTIONS.driverShare) - b.refunds) }));
    const d14 = repo.buckets(dayStart(repo.now) - 13 * DAY, repo.now, DAY);
    const util = repo.dailyUtilisation(dayStart(range.preset === 'today' ? repo.now - 13 * DAY : range.from), repo.now).map((u) => ({ label: fmtDay(u.key), utilisation: Math.round(u.utilisation * 1000) / 10 }));
    // Average requests by hour of day across the period
    const hourly = Array.from({ length: 24 }, (_, h) => ({ h, label: `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`, requests: 0 }));
    const days = Math.max(1, Math.ceil((range.to - range.from) / DAY));
    for (const t of repo.tripsIn(range.from, range.to)) hourly[Math.floor(((t.requestedAt + 5.5 * HOUR) % DAY) / HOUR)].requests++;
    hourly.forEach((x) => (x.requests = Math.round((x.requests / days) * 10) / 10));
    const leaders = repo
      .vehicleLeaderboard(range.from, range.to)
      .sort((a, b) => b.gbv - a.gbv)
      .slice(0, 8);
    const recent = repo.visibleTrips().slice(-400).reverse();
    return { cur, pv, counts, countsY, series, d14, util, hourly, leaders, recentBookings: recent.slice(0, 6), recentCancels: recent.filter((t) => t.status === 'cancelled').slice(0, 6) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, tick, range.from, range.to, size]);

  const alerts = useMemo(() => repo.alerts(), [repo, tick]);
  const maint = useMemo(
    () =>
      repo
        .tickets()
        .slice(-200)
        .sort((a, b) => Math.max(b.reportedAt, b.completedAt ?? 0) - Math.max(a.reportedAt, a.completedAt ?? 0))
        .filter((t) => (t.completedAt ?? 0) <= repo.now)
        .slice(0, 6),
    [repo, tick],
  );

  if (!ready) return <PageSkeleton />;
  const { cur, pv, counts, countsY } = data;
  const active = repo.vehicles.length - counts.offline - counts.maintenance;
  const activeY = repo.vehicles.length - countsY.offline - countsY.maintenance;
  const rl = rangeLabel(range);
  const cmp = range.preset === 'today' ? 'vs yesterday' : 'vs previous period';
  const d14 = data.d14;
  const donut = (Object.keys(counts) as VehicleStatus[]).map((k) => ({ name: statusLabel[k], key: k, value: counts[k] }));

  return (
    <div className="animate-fadein">
      <PageHeader
        title="Chennai Operations Overview"
        subtitle="Fleet performance, operational health and business intelligence."
        meta={
          <>
            <span>Last updated {fmtTime(lastRefresh)}, {fmtDate(lastRefresh)} IST</span>
            <span>·</span>
            <span>Fleet status is live (simulated); trip metrics follow the selected period: {rl}.</span>
          </>
        }
        actions={
          <>
            <RangeSwitch />
            <Button size="sm" icon={RefreshCw} onClick={refresh} disabled={refreshing}>
              {refreshing ? 'Refreshing' : 'Refresh'}
            </Button>
          </>
        }
      />

      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2/70">Fleet right now</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        <Kpi label="Total registered autos" value={num(repo.vehicles.length)} icon={Car} hint={`${repo.drivers.length} drivers`} onClick={() => go('vehicles')} />
        <Kpi label="Active autos" value={num(active)} icon={Navigation} accent delta={changePct(active, activeY)} compareLabel="vs this time yesterday" onClick={() => go('fleet-map')} />
        <Kpi label="On trips" value={num(counts.on_trip)} icon={RouteIcon} delta={changePct(counts.on_trip, countsY.on_trip)} compareLabel="vs yesterday" onClick={() => go('fleet-map')} />
        <Kpi label="Available" value={num(counts.available)} icon={ParkingCircle} delta={changePct(counts.available, countsY.available)} compareLabel="vs yesterday" onClick={() => go('fleet-map')} />
        <Kpi label="Idle (35+ min, no trip)" value={num(counts.idle)} icon={PauseCircle} delta={changePct(counts.idle, countsY.idle)} deltaInvert compareLabel="vs yesterday" onClick={() => go('fleet-map')} />
        <Kpi label="Under maintenance" value={num(counts.maintenance)} icon={Wrench} delta={changePct(counts.maintenance, countsY.maintenance)} deltaInvert compareLabel="vs yesterday" onClick={() => go('maintenance')} />
        <Kpi label="Offline" value={num(counts.offline)} icon={PowerOff} hint={`${counts.charging} charging`} onClick={() => go('fleet-map')} />
      </div>

      <p className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2/70">Trips · {rl}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <Kpi label="Total trips (bookings)" value={num(cur.requests)} icon={RouteIcon} delta={changePct(cur.requests, pv.requests)} compareLabel={cmp} spark={d14.map((b) => b.requests)} onClick={() => go('trips')} />
        <Kpi label="Completed trips" value={num(cur.completed)} icon={CheckCircle2} accent delta={changePct(cur.completed, pv.completed)} compareLabel={cmp} spark={d14.map((b) => b.completed)} onClick={() => go('trips')} />
        <Kpi label="Cancelled trips" value={num(cur.cancelled)} icon={Ban} delta={changePct(cur.cancelled, pv.cancelled)} deltaInvert compareLabel={cmp} hint={pct(cur.cancelRate * 100, 1)} spark={d14.map((b) => b.cancelled)} onClick={() => go('quality')} />
        <Kpi label={`Total revenue (GBV)`} value={inrShort(cur.gbv)} icon={IndianRupee} accent delta={changePct(cur.gbv, pv.gbv)} compareLabel={cmp} spark={d14.map((b) => b.gbv)} onClick={() => go('finance')} />
        <Kpi label="Average pickup time" value={`${cur.avgWait.toFixed(1)} min`} icon={Clock} delta={changePct(cur.avgWait, pv.avgWait)} deltaInvert compareLabel={cmp} spark={d14.map((b) => (b.waitN ? b.waitSum / b.waitN : 0))} onClick={() => go('zones')} />
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Trips over time" sub={`Bookings and completed trips · ${rl}`}>
              <ChartBox height={240}>
                <LineChart data={data.series} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} minTickGap={18} />
                  <YAxis {...axisProps} allowDecimals={false} />
                  <Tooltip content={<TooltipBox />} cursor={{ stroke: '#2A3A31' }} />
                  <RLegend wrapperStyle={legendStyle} iconType="plainline" />
                  <Line type="monotone" dataKey="requests" name="Bookings" stroke={C.info} strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="completed" name="Completed" stroke={C.em} strokeWidth={2.2} dot={false} />
                </LineChart>
              </ChartBox>
            </Card>
            <Card title="Revenue trends" sub={`Gross booking value and NURA revenue (${Math.round((1 - ASSUMPTIONS.driverShare) * 100)}% share, demo assumption)`}>
              <ChartBox height={240}>
                <AreaChart data={data.series} margin={{ top: 6, right: 8, left: -6, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gGbv" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor={C.em} stopOpacity={0.35} />
                      <stop offset="1" stopColor={C.em} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} minTickGap={18} />
                  <YAxis {...axisProps} tickFormatter={(v) => inrShort(v)} width={60} />
                  <Tooltip content={<TooltipBox fmt={(v: number) => inr(v)} />} />
                  <RLegend wrapperStyle={legendStyle} iconType="plainline" />
                  <Area type="monotone" dataKey="gbv" name="Gross booking value" stroke={C.em} fill="url(#gGbv)" strokeWidth={2} />
                  <Area type="monotone" dataKey="revenue" name="NURA revenue" stroke={C.info} fill="transparent" strokeWidth={1.8} />
                </AreaChart>
              </ChartBox>
            </Card>
            <Card title="Fleet status distribution" sub="Right now, all registered autos">
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <div className="relative h-[170px] w-[170px] shrink-0">
                  <PieChart width={170} height={170}>
                    <Pie data={donut} dataKey="value" nameKey="name" innerRadius={54} outerRadius={80} paddingAngle={2} stroke="none" onClick={() => go('fleet-map')} cursor="pointer">
                      {donut.map((d) => (
                        <Cell key={d.key} fill={STATUS_COLOR[d.key]} />
                      ))}
                    </Pie>
                    <Tooltip content={<TooltipBox />} />
                  </PieChart>
                  <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                    <div>
                      <p className="text-2xl font-semibold text-ink tabular-nums">{repo.vehicles.length}</p>
                      <p className="text-[11px] text-ink-2">autos</p>
                    </div>
                  </div>
                </div>
                <div className="w-full space-y-2">
                  {donut.map((d) => (
                    <div key={d.key} className="flex items-center justify-between gap-3 text-xs">
                      <span className="flex items-center gap-2 whitespace-nowrap text-ink-2">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: STATUS_COLOR[d.key] }} />
                        {d.name}
                      </span>
                      <span className="whitespace-nowrap tabular-nums text-ink">
                        {d.value} <span className="text-ink-2">· {pct((d.value / repo.vehicles.length) * 100)}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
            <Card title="Completed vs cancelled rides" sub={`Stacked by ${size === HOUR ? 'hour' : 'day'} · failed = no auto found`}>
              <ChartBox height={220}>
                <BarChart data={data.series} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} minTickGap={18} />
                  <YAxis {...axisProps} allowDecimals={false} />
                  <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                  <RLegend wrapperStyle={legendStyle} iconType="square" />
                  <Bar dataKey="completed" name="Completed" stackId="a" fill={C.em} />
                  <Bar dataKey="cancelled" name="Cancelled" stackId="a" fill={C.err} />
                  <Bar dataKey="failed" name="Failed" stackId="a" fill={C.warn} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ChartBox>
            </Card>
            <Card title="Fleet utilisation" sub="Time on trips (incl. pickup) ÷ time on shift, by day">
              <ChartBox height={220}>
                <LineChart data={data.util} margin={{ top: 6, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} minTickGap={18} />
                  <YAxis {...axisProps} unit="%" domain={[0, 'auto']} />
                  <Tooltip content={<TooltipBox fmt={(v: number) => `${v}%`} />} />
                  <Line type="monotone" dataKey="utilisation" name="Utilisation" stroke={C.em} strokeWidth={2.2} dot={{ r: 2, fill: C.em }} />
                </LineChart>
              </ChartBox>
            </Card>
            <Card title="Hourly ride demand" sub={`Average bookings per hour of day · ${rl}`}>
              <ChartBox height={220}>
                <BarChart data={data.hourly} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} interval={2} />
                  <YAxis {...axisProps} />
                  <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                  <Bar dataKey="requests" name="Bookings / hour" radius={[3, 3, 0, 0]}>
                    {data.hourly.map((h) => (
                      <Cell key={h.h} fill={h.requests >= Math.max(...data.hourly.map((x) => x.requests)) * 0.8 ? C.em : '#1F5A40'} />
                    ))}
                  </Bar>
                </BarChart>
              </ChartBox>
            </Card>
          </div>

          <Card title="Top-performing autos" sub={`By gross booking value · ${rl}`} pad={false} action={<ViewAll to="vehicles" />}>
            <div className="pt-2">
              <DataTable
                dense
                rows={data.leaders}
                rowKey={(r) => r.vehicle.id}
                onRowClick={(r) => go(`vehicle-${r.vehicle.id}`)}
                pageSize={8}
                columns={[
                  { key: 'id', header: 'Auto ID', render: (r) => <span className="font-medium text-ink">{r.vehicle.id}</span> },
                  { key: 'drv', header: 'Driver', render: (r) => (r.vehicle.driverId ? <LinkText to={`driver-${r.vehicle.driverId}`}>{repo.driver(r.vehicle.driverId)?.name}</LinkText> : <span className="text-ink-2">—</span>) },
                  { key: 'trips', header: 'Trips completed', align: 'right', render: (r) => num(r.trips) },
                  { key: 'rev', header: 'Revenue (GBV)', align: 'right', render: (r) => inr(r.gbv) },
                  { key: 'util', header: 'Utilisation', render: (r) => (
                      <div className="flex min-w-[110px] items-center gap-2">
                        <Meter value={r.utilisation * 100} color={C.em} className="w-16" />
                        <span className="text-xs tabular-nums">{pct(r.utilisation * 100)}</span>
                      </div>
                    ) },
                  { key: 'st', header: 'Status', render: (r) => <StatusPill status={repo.liveById(r.vehicle.id).status} /> },
                ]}
              />
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Operational alerts" sub={`${alerts.filter((a) => a.severity === 'critical').length} critical · ${alerts.filter((a) => a.severity === 'warning').length} warnings`} pad={false} action={<Badge tone={alerts.some((a) => a.severity === 'critical') ? 'red' : 'grey'}>{alerts.length}</Badge>}>
            <div className="max-h-[560px] space-y-0.5 overflow-y-auto p-2">
              {alerts.slice(0, 14).map((a) => (
                <AlertRow key={a.id} a={a} now={repo.now} />
              ))}
            </div>
          </Card>
          <Card title="Charging right now" sub="Autos plugged in at hubs">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-orange-400/10 text-orange-300">
                <BatteryCharging className="h-5 w-5" />
              </span>
              <div className="flex-1">
                <p className="text-xl font-semibold text-ink tabular-nums">{counts.charging}</p>
                <p className="text-[11px] text-ink-2">autos charging · fleet avg battery {Math.round(repo.live().reduce((a, l) => a + l.soc, 0) / repo.vehicles.length)}%</p>
              </div>
              <ViewAll to="battery" label="Battery" />
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 2xl:grid-cols-4">
        <Card title="Recent bookings" pad={false} action={<ViewAll to="trips" />}>
          <ul className="divide-y divide-line/60 px-2 pb-2">
            {data.recentBookings.map((t) => (
              <li key={t.id}>
                <button onClick={() => go(`trip-${t.id}`)} className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-white/[0.03]">
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-ink">{t.id}</span>
                    <span className="block truncate text-[11px] text-ink-2">
                      {fmtTime(t.requestedAt)} · {t.pickup.label} → {t.drop.label}
                    </span>
                  </span>
                  <Badge tone={bookingTone(t.status)}>{statusLabel[t.status]}</Badge>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Recent cancellations" pad={false} action={<ViewAll to="quality" label="Analyse" />}>
          <ul className="divide-y divide-line/60 px-2 pb-2">
            {data.recentCancels.map((t) => (
              <li key={t.id}>
                <button onClick={() => go(`trip-${t.id}`)} className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-white/[0.03]">
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-ink">{t.cancelReason}</span>
                    <span className="block truncate text-[11px] text-ink-2">
                      {t.id} · {fmtTime(t.requestedAt)} · pressed by {t.cancelledBy}
                    </span>
                  </span>
                  <span className="text-[11px] text-ink-2">{t.vehicleId}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Latest maintenance events" pad={false} action={<ViewAll to="maintenance" />}>
          <ul className="divide-y divide-line/60 px-2 pb-2">
            {maint.map((t) => (
              <li key={t.id}>
                <button onClick={() => go(`vehicle-${t.vehicleId}`)} className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-white/[0.03]">
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-ink">
                      {t.vehicleId} · {t.category}
                    </span>
                    <span className="block truncate text-[11px] text-ink-2">
                      {t.id} · {fmtDateTime(t.completedAt ?? t.reportedAt)}
                    </span>
                  </span>
                  <Badge tone={t.status === 'Completed' ? 'green' : t.status === 'Awaiting parts' ? 'amber' : 'blue'}>{t.status}</Badge>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Important operational alerts" pad={false} action={<Badge tone="red">{alerts.filter((a) => a.severity === 'critical').length} critical</Badge>}>
          <div className="px-2 pb-2">
            {alerts
              .filter((a) => a.severity !== 'info')
              .slice(0, 6)
              .map((a) => (
                <AlertRow key={a.id} a={a} now={repo.now} compact />
              ))}
          </div>
        </Card>
      </div>
      <Legend items={[]} />
    </div>
  );
}
