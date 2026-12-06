import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis, ReferenceLine } from 'recharts';
import { ArrowLeft, BatteryCharging, Car, CheckCircle2, CircleAlert, Clock, Gauge, MapPin, Play, Route as RouteIcon, UserRound, Wrench, Zap } from 'lucide-react';
import { useApp } from '../hooks/useApp';
import { Badge, Button, Card, DL, Empty, Kpi, LinkText, MiniStat, PageSkeleton, StatusPill, Tabs, bookingTone, useDelayed, Meter, Avatar, DemoTag } from '../components/common/ui';
import { DataTable } from '../components/tables/DataTable';
import { ChartBox, TooltipBox, axisProps, gridProps, C } from '../components/charts/kit';
import { CityMap } from '../components/maps/CityMap';
import { nearestZoneName } from './FleetMap';
import { DAY, HOUR, ago, dayStart, fmtDate, fmtDateTime, fmtDay, fmtTime, hrs, inr, km, mins, num, pct, statusLabel } from '../utils/format';
import { go } from '../hooks/useRoute';
import { sessionStore } from '../components/layout/TopBar';
import { ZONE_BY_ID } from '../data/reference';

type Tab = 'overview' | 'trips' | 'battery' | 'maintenance' | 'location' | 'performance' | 'timeline';

export function VehicleProfile({ id }: { id: string }) {
  const { repo, tick } = useApp();
  const ready = useDelayed(220);
  const [tab, setTab] = useState<Tab>('overview');
  const v = repo.vehicle(id);
  const data = useMemo(() => {
    if (!v) return null;
    const l = repo.liveById(v.id);
    const trips = repo.vehicleTrips(v.id).reverse();
    const lt = repo.lifetime(v.id);
    const today = dayStart(repo.now);
    const todayTrips = trips.filter((t) => t.requestedAt >= today && t.status === 'completed').length;
    return { l, trips, lt, todayTrips, downtime: repo.downtimeHours(v.id), range: Math.round((v.model.ratedRangeKm * (v.soh / 100) * l.soc) / 100) };
  }, [v, repo, tick]);

  if (!v || !data)
    return (
      <Card>
        <Empty title={`No auto found with ID “${id}”`} text="It may have been removed, or the link is wrong." action={<Button onClick={() => go('vehicles')}>Back to Vehicle Management</Button>} />
      </Card>
    );
  if (!ready) return <PageSkeleton />;
  const { l, trips, lt } = data;
  const d = repo.driver(v.driverId);
  const open = repo.openTicket(v.id);

  return (
    <div className="animate-fadein">
      <button onClick={() => go('vehicles')} className="mb-4 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-em">
        <ArrowLeft className="h-3.5 w-3.5" /> All vehicles
      </button>
      <Card className="mb-4 overflow-hidden" pad={false}>
        <div className="flex flex-col gap-5 bg-gradient-to-r from-em/[0.06] to-transparent p-5 md:flex-row md:items-center">
          <VehicleArt />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[26px] font-semibold tracking-[-0.02em] text-ink">{v.id}</h1>
              <StatusPill status={l.status} />
              {open && <Badge tone="red">Ticket {open.id}</Badge>}
              <DemoTag />
            </div>
            <p className="mt-1 text-sm text-ink-2">
              {v.registration} · {v.model.name} · {v.color}
            </p>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-xs">
              <span className="flex items-center gap-1.5 text-ink-2">
                <UserRound className="h-3.5 w-3.5" /> Driver: {d ? <LinkText to={`driver-${d.id}`}>{d.name}</LinkText> : <span className="text-ink">Unassigned</span>}
              </span>
              <span className="flex items-center gap-1.5 text-ink-2">
                <MapPin className="h-3.5 w-3.5" /> Zone: <span className="text-ink">{ZONE_BY_ID[v.zoneId].name}</span>
              </span>
              <span className="flex items-center gap-1.5 text-ink-2">
                <Clock className="h-3.5 w-3.5" /> Updated {l.status === 'offline' ? ago(l.updatedAt, repo.now) : `${fmtTime(l.updatedAt)} (simulated)`}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={MapPin} onClick={() => setTab('location')}>
              Location
            </Button>
            <Button
              size="sm"
              icon={Wrench}
              onClick={() => {
                sessionStore.set('maint.new', v.id);
                go('maintenance');
              }}
            >
              Raise ticket
            </Button>
          </div>
        </div>
      </Card>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Current battery" value={`${Math.round(l.soc)}%`} icon={BatteryCharging} accent={l.soc >= 30} hint="state of charge" />
        <Kpi label="Estimated range" value={km(data.range)} icon={Gauge} hint="estimate, not telemetry" />
        <Kpi label="Lifetime kilometres" value={km(lt.km)} icon={RouteIcon} />
        <Kpi label="Lifetime trips" value={num(lt.trips)} icon={CheckCircle2} />
        <Kpi label="Today's trips" value={num(data.todayTrips)} icon={Car} />
        <Kpi label="Total downtime" value={hrs(data.downtime)} icon={Wrench} hint="service + repairs" />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'overview', label: 'Overview' },
          { value: 'trips', label: 'Trip history', count: trips.length },
          { value: 'battery', label: 'Battery & energy' },
          { value: 'maintenance', label: 'Maintenance', count: repo.ticketsFor(v.id).length },
          { value: 'location', label: 'Location history' },
          { value: 'performance', label: 'Performance' },
          { value: 'timeline', label: 'Activity timeline' },
        ]}
      />
      <div className="mt-4">
        {tab === 'overview' && <OverviewTab id={v.id} />}
        {tab === 'trips' && <TripsTab id={v.id} />}
        {tab === 'battery' && <BatteryTab id={v.id} />}
        {tab === 'maintenance' && <MaintTab id={v.id} />}
        {tab === 'location' && <LocationTab id={v.id} />}
        {tab === 'performance' && <PerfTab id={v.id} />}
        {tab === 'timeline' && <TimelineTab id={v.id} />}
      </div>
    </div>
  );
}

function VehicleArt() {
  return (
    <div className="grid h-[104px] w-[150px] shrink-0 place-items-center rounded-xl border border-line bg-[#0B1410]">
      <svg viewBox="0 0 150 100" width="132" height="88" aria-label="Vehicle placeholder">
        <ellipse cx="75" cy="86" rx="58" ry="5" fill="#000" opacity=".5" />
        <path d="M30 70 V40 Q32 22 52 20 H92 Q112 20 118 40 L126 62 Q128 70 120 70 Z" fill="#0F2A1E" stroke="#1F5A40" />
        <path d="M54 26 H90 Q104 26 110 42 H54 Z" fill="#0A1712" stroke="#1F5A40" />
        <rect x="36" y="44" width="80" height="4" rx="2" fill="#00D084" opacity=".85" />
        <circle cx="48" cy="72" r="11" fill="#060A08" stroke="#2B3B32" strokeWidth="3" />
        <circle cx="110" cy="72" r="11" fill="#060A08" stroke="#2B3B32" strokeWidth="3" />
        <circle cx="122" cy="52" r="3" fill="#F5D142" />
        <text x="62" y="62" fill="#00D084" fontSize="9" fontWeight="700" letterSpacing="2">NURA</text>
      </svg>
    </div>
  );
}

function OverviewTab({ id }: { id: string }) {
  const { repo } = useApp();
  const v = repo.vehicle(id)!;
  const l = repo.liveById(id);
  const d = repo.driver(v.driverId);
  const lt = repo.lifetime(id);
  const prevDrivers = repo.drivers.filter((x) => x.previousVehicleIds.includes(id));
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card title="Vehicle specifications" sub="Demo specifications (approximate)">
        <DL
          items={[
            ['Model', v.model.name],
            ['Battery capacity', `${v.model.batteryKwh} kWh`],
            ['Rated range (new)', km(v.model.ratedRangeKm)],
            ['Battery health (SoH)', `${v.soh}%`],
            ['Motor power', `${v.model.motorKw} kW`],
            ['Seats', `${v.model.seats} + driver`],
            ['Top speed', `${v.model.topSpeed} km/h`],
            ['Colour', v.color],
          ]}
        />
      </Card>
      <Card title="Registration & assignment">
        <DL
          items={[
            ['Registration number', v.registration],
            ['RTO', `Chennai (TN ${v.registration.split(' ')[1]})`],
            ['Commissioned', fmtDate(v.commissionedAt)],
            ['Age', `${Math.floor((repo.now - v.commissionedAt) / DAY)} days`],
            ['Assigned driver', d ? <LinkText to={`driver-${d.id}`}>{d.name}</LinkText> : 'Unassigned (spare)'],
            ['Current zone', nearestZoneName(l.lat, l.lng)],
            ['Home zone', ZONE_BY_ID[v.zoneId].name],
            ['Current status', statusLabel[l.status]],
            ['Odometer', km(lt.km)],
            ['Lifetime trips', num(lt.trips)],
          ]}
        />
        {prevDrivers.length > 0 && <p className="mt-3 text-[11px] text-ink-2">Previously driven by {prevDrivers.map((p) => p.name).join(', ')}.</p>}
      </Card>
      <Card title="Recent activity" sub="Latest events for this auto">
        <Timeline id={id} limit={8} />
      </Card>
    </div>
  );
}

function TripsTab({ id }: { id: string }) {
  const { repo } = useApp();
  const trips = useMemo(() => repo.vehicleTrips(id).reverse(), [repo, id]);
  return (
    <Card pad={false}>
      <div className="pt-3">
        <DataTable
          rows={trips}
          rowKey={(t) => t.id}
          onRowClick={(t) => go(`trip-${t.id}`)}
          searchable
          searchText={(t) => `${t.id} ${t.pickup.label} ${t.drop.label} ${t.status}`}
          searchPlaceholder="Search booking, place, status"
          pageSize={14}
          columns={[
            { key: 'id', header: 'Booking ID', render: (t) => <span className="font-medium">{t.id}</span>, sort: (t) => t.requestedAt },
            { key: 'at', header: 'Date & time', render: (t) => fmtDateTime(t.requestedAt), sort: (t) => t.requestedAt },
            { key: 'p', header: 'Pickup', render: (t) => t.pickup.label, hideBelow: 'md' },
            { key: 'd', header: 'Destination', render: (t) => t.drop.label, hideBelow: 'md' },
            { key: 'km', header: 'Distance', align: 'right', render: (t) => km(t.distanceKm), sort: (t) => t.distanceKm },
            { key: 'dur', header: 'Duration', align: 'right', render: (t) => (t.durationMin ? mins(t.durationMin) : '—'), sort: (t) => t.durationMin, hideBelow: 'lg' },
            { key: 'fare', header: 'Fare', align: 'right', render: (t) => (t.finalFare ? inr(t.finalFare) : <span className="text-ink-2">—</span>), sort: (t) => t.finalFare },
            { key: 'st', header: 'Status', render: (t) => <Badge tone={bookingTone(t.status)}>{statusLabel[t.status]}</Badge>, sort: (t) => t.status },
          ]}
        />
      </div>
    </Card>
  );
}

function BatteryTab({ id }: { id: string }) {
  const { repo } = useApp();
  const v = repo.vehicle(id)!;
  const l = repo.liveById(id);
  const sessions = useMemo(() => repo.chargingFor(id).reverse(), [repo, id]);
  const trace = useMemo(() => repo.socTrace(id, repo.now - 3 * DAY).map((p) => ({ t: p.t, label: `${fmtDay(p.t)} ${fmtTime(p.t)}`, soc: p.soc })), [repo, id]);
  const daily = useMemo(() => {
    const from = dayStart(repo.now) - 29 * DAY;
    const out = Array.from({ length: 30 }, (_, i) => ({ key: from + i * DAY, label: fmtDay(from + i * DAY), kwh: 0, km: 0 }));
    for (const s of sessions) {
      const k = Math.floor((dayStart(s.startAt) - from) / DAY);
      if (k >= 0 && k < 30) out[k].kwh += s.energyKwh;
    }
    for (const t of repo.vehicleTrips(id)) {
      if (t.status !== 'completed') continue;
      const k = Math.floor((dayStart(t.requestedAt) - from) / DAY);
      if (k >= 0 && k < 30) out[k].km += t.distanceKm * 1.18;
    }
    return out.map((x) => ({ ...x, kwh: Math.round(x.kwh * 10) / 10, whPerKm: x.km ? Math.round((x.kwh * 1000) / x.km) : 0 }));
  }, [repo, id, sessions]);
  const avgDur = sessions.filter((s) => s.endAt).slice(0, 30);
  const avgMin = avgDur.length ? avgDur.reduce((a, s) => a + (s.endAt! - s.startAt) / 60000, 0) / avgDur.length : 0;
  const lowEvents = trace.filter((p, i) => p.soc < 15 && (i === 0 || trace[i - 1].soc >= 15)).length;
  const totKwh = daily.reduce((a, x) => a + x.kwh, 0);
  const totKm = daily.reduce((a, x) => a + x.km, 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <MiniStat label="State of charge (now)" value={`${Math.round(l.soc)}%`} sub="how full the battery is" />
        <MiniStat label="State of health" value={`${v.soh}%`} sub="capacity left vs new" />
        <MiniStat label="Estimated range" value={km((v.model.ratedRangeKm * (v.soh / 100) * l.soc) / 100)} sub="estimate from SoC × SoH, not telemetry" />
        <MiniStat label="Energy use (30 days)" value={`${Math.round(totKwh)} kWh`} sub={`${totKm ? Math.round((totKwh * 1000) / totKm) : 0} Wh/km · avg charge ${mins(avgMin)}`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Battery level, last 3 days" sub="State of charge over time (simulated)">
          <ChartBox height={240}>
            <LineChart data={trace} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} minTickGap={50} />
              <YAxis {...axisProps} domain={[0, 100]} unit="%" />
              <ReferenceLine y={15} stroke={C.err} strokeDasharray="4 4" />
              <Tooltip content={<TooltipBox fmt={(x: number) => `${x}%`} />} />
              <Line type="stepAfter" dataKey="soc" name="Battery" stroke={C.em} strokeWidth={2} dot={false} />
            </LineChart>
          </ChartBox>
        </Card>
        <Card title="Energy consumption, last 30 days" sub="kWh charged per day">
          <ChartBox height={240}>
            <BarChart data={daily} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} minTickGap={24} />
              <YAxis {...axisProps} />
              <Tooltip content={<TooltipBox fmt={(x: number, k: string) => (k === 'kwh' ? `${x} kWh` : x)} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Bar dataKey="kwh" name="Energy charged" fill={C.em2} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartBox>
        </Card>
      </div>
      <Card title="Battery alerts" sub="Last 3 days">
        {lowEvents || l.soc < 25 ? (
          <ul className="space-y-1.5 text-[13px]">
            {l.soc < 25 && (
              <li className="flex items-center gap-2 text-warn">
                <CircleAlert className="h-4 w-4" /> Battery is at {Math.round(l.soc)}% right now.
              </li>
            )}
            {lowEvents > 0 && (
              <li className="flex items-center gap-2 text-ink">
                <CircleAlert className="h-4 w-4 text-err" /> Dropped below 15% {lowEvents} time{lowEvents > 1 ? 's' : ''}.
              </li>
            )}
          </ul>
        ) : (
          <p className="flex items-center gap-2 text-[13px] text-ink-2">
            <CheckCircle2 className="h-4 w-4 text-em" /> No low-battery events.
          </p>
        )}
      </Card>
      <Card title="Charging history" pad={false}>
        <div className="pt-2">
          <DataTable
            dense
            rows={sessions}
            rowKey={(s) => s.id}
            pageSize={10}
            columns={[
              { key: 'loc', header: 'Location', render: (s) => s.location },
              { key: 's', header: 'Start', render: (s) => fmtDateTime(s.startAt), sort: (s) => s.startAt },
              { key: 'e', header: 'End', render: (s) => (s.endAt ? fmtTime(s.endAt) : <Badge tone="orange">Charging</Badge>) },
              { key: 'from', header: 'Start → end', align: 'right', render: (s) => `${s.startSoc}% → ${s.endSoc}%` },
              { key: 'kwh', header: 'Energy', align: 'right', render: (s) => `${s.energyKwh} kWh`, sort: (s) => s.energyKwh },
              { key: 'dur', header: 'Duration', align: 'right', render: (s) => (s.endAt ? mins((s.endAt - s.startAt) / 60000) : '—') },
              { key: 'cost', header: 'Cost', align: 'right', render: (s) => inr(s.cost), hideBelow: 'md' },
            ]}
          />
        </div>
      </Card>
    </div>
  );
}

function MaintTab({ id }: { id: string }) {
  const { repo } = useApp();
  const tickets = repo.ticketsFor(id).slice().reverse();
  const last = repo.lastService(id);
  const due = repo.nextServiceDue(id);
  const cost = tickets.reduce((a, t) => a + t.cost, 0);
  const parts = [...new Set(tickets.flatMap((t) => t.partsReplaced))];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <MiniStat label="Last service" value={fmtDate(last)} sub={ago(last, repo.now)} />
        <MiniStat label="Next service due" value={fmtDate(due)} sub={due < repo.now ? <span className="text-err">Overdue by {Math.floor((repo.now - due) / DAY)} days</span> : `in ${Math.ceil((due - repo.now) / DAY)} days`} />
        <MiniStat label="Repair & service cost" value={inr(cost)} sub={`${tickets.length} tickets`} />
        <MiniStat label="Downtime" value={hrs(repo.downtimeHours(id))} sub="all tickets" />
      </div>
      <Card title="Components replaced">
        {parts.length ? (
          <div className="flex flex-wrap gap-1.5">
            {parts.map((p) => (
              <Badge key={p}>{p}</Badge>
            ))}
          </div>
        ) : (
          <p className="text-[13px] text-ink-2">No components replaced yet.</p>
        )}
      </Card>
      <Card title="Service history & repair tickets" pad={false}>
        <div className="pt-2">
          <DataTable
            rows={tickets}
            rowKey={(t) => t.id}
            pageSize={10}
            columns={[
              { key: 'id', header: 'Ticket', render: (t) => <span className="font-medium">{t.id}</span> },
              { key: 'cat', header: 'Category', render: (t) => t.category },
              { key: 'at', header: 'Reported', render: (t) => fmtDate(t.reportedAt), sort: (t) => t.reportedAt },
              { key: 'pr', header: 'Priority', render: (t) => <Badge tone={t.priority === 'Critical' ? 'red' : t.priority === 'High' ? 'amber' : 'grey'}>{t.priority}</Badge>, hideBelow: 'md' },
              { key: 'sc', header: 'Service centre', render: (t) => t.serviceCentre, hideBelow: 'lg' },
              { key: 'st', header: 'Status', render: (t) => <Badge tone={t.status === 'Completed' ? 'green' : t.status === 'Awaiting parts' ? 'amber' : 'blue'}>{t.status}</Badge> },
              { key: 'parts', header: 'Parts', render: (t) => <span className="text-ink-2">{t.partsReplaced.join(', ') || '—'}</span>, hideBelow: 'lg' },
              { key: 'cost', header: 'Cost', align: 'right', render: (t) => (t.cost ? inr(t.cost) : '—'), sort: (t) => t.cost },
              { key: 'dt', header: 'Downtime', align: 'right', render: (t) => (t.completedAt ? hrs(t.downtimeHours) : 'ongoing') },
            ]}
          />
        </div>
      </Card>
    </div>
  );
}

function LocationTab({ id }: { id: string }) {
  const { repo } = useApp();
  const l = repo.liveById(id);
  const [day, setDay] = useState(0);
  const from = dayStart(repo.now) - day * DAY;
  const trips = repo.vehicleTrips(id).filter((t) => t.requestedAt >= from && t.requestedAt < from + DAY && t.status === 'completed');
  const lines = trips.map((t) => ({ pts: [[t.pickup.lat, t.pickup.lng], [t.drop.lat, t.drop.lng]] as [number, number][], color: '#00D084', weight: 2.5 }));
  const pts = trips.flatMap((t) => [
    { lat: t.pickup.lat, lng: t.pickup.lng, color: '#60A5FA', tip: `Pickup ${fmtTime(t.pickupWaitMin ? t.arrivedAt! : t.requestedAt)} · ${t.pickup.label}`, r: 4 },
    { lat: t.drop.lat, lng: t.drop.lng, color: '#00D084', tip: `Drop ${fmtTime(t.endedAt!)} · ${t.drop.label}`, r: 4 },
  ]);
  // zones visited (30 days)
  const zoneCounts = new Map<string, number>();
  for (const t of repo.vehicleTrips(id).filter((t) => t.requestedAt > repo.now - 30 * DAY && t.status === 'completed')) zoneCounts.set(t.pickupZone, (zoneCounts.get(t.pickupZone) ?? 0) + 1);
  const zones = [...zoneCounts].sort((a, b) => b[1] - a[1]);
  const maxZ = zones[0]?.[1] ?? 1;
  // idle periods: gaps > 35 min within shifts
  const idle: { from: number; to: number }[] = [];
  const sorted = trips.slice().sort((a, b) => a.requestedAt - b.requestedAt);
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i].requestedAt - (sorted[i - 1].endedAt ?? 0);
    if (gap > 35 * 60000) idle.push({ from: sorted[i - 1].endedAt!, to: sorted[i].requestedAt });
  }
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <Card
        title="Route history"
        sub={`${trips.length} completed trips · ${fmtDate(from)}`}
        action={
          <select value={day} onChange={(e) => setDay(Number(e.target.value))} className="h-8 rounded-lg border border-line bg-card-up px-2 text-xs text-ink">
            {Array.from({ length: 7 }, (_, i) => (
              <option key={i} value={i} className="bg-[#111914]">
                {i === 0 ? 'Today' : i === 1 ? 'Yesterday' : fmtDate(dayStart(repo.now) - i * DAY)}
              </option>
            ))}
          </select>
        }
      >
        <CityMap
          className="h-[460px]"
          vehicles={day === 0 ? [{ id, lat: l.lat, lng: l.lng, color: '#F4F7F5', tip: `${id} · now` }] : []}
          lines={lines}
          points={pts}
          fit={pts.length ? pts.map((p) => [p.lat, p.lng] as [number, number]) : [[l.lat, l.lng]]}
          showZoneLabels
        />
        <p className="mt-2 text-[11px] text-ink-2">Straight lines join pickup and drop points (route shape is not recorded in the demo).</p>
      </Card>
      <div className="space-y-4">
        <Card title="Current location">
          <DL
            cols={1}
            items={[
              ['Location', nearestZoneName(l.lat, l.lng)],
              ['Coordinates', `${l.lat.toFixed(4)}, ${l.lng.toFixed(4)}`],
              ['Last GPS update', l.status === 'offline' ? ago(l.updatedAt, repo.now) : `${fmtTime(l.updatedAt)} (simulated)`],
            ]}
          />
        </Card>
        <Card title="Operating zones" sub="Pickups by zone, last 30 days">
          <div className="space-y-2">
            {zones.map(([z, n]) => (
              <div key={z}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-ink">{repo.zoneName(z)}</span>
                  <span className="tabular-nums text-ink-2">{n}</span>
                </div>
                <Meter value={(n / maxZ) * 100} color={C.em2} />
              </div>
            ))}
          </div>
        </Card>
        <Card title="Previous locations" sub="Latest drop points">
          <ul className="space-y-1.5 text-xs">
            {repo
              .vehicleTrips(id)
              .filter((t) => t.status === 'completed')
              .slice(-6)
              .reverse()
              .map((t) => (
                <li key={t.id} className="flex justify-between gap-2">
                  <span className="truncate text-ink">{t.drop.label}</span>
                  <span className="shrink-0 text-ink-2">{fmtDateTime(t.endedAt!)}</span>
                </li>
              ))}
          </ul>
        </Card>
        <Card title="Idle periods" sub="Gaps over 35 min between trips on this day">
          {idle.length ? (
            <ul className="space-y-1.5 text-xs">
              {idle.map((g) => (
                <li key={g.from} className="flex justify-between">
                  <span className="text-ink">
                    {fmtTime(g.from)} – {fmtTime(g.to)}
                  </span>
                  <span className="text-ink-2">{mins((g.to - g.from) / 60000)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-ink-2">No long idle gaps.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

function PerfTab({ id }: { id: string }) {
  const { repo } = useApp();
  const now = repo.now;
  const today = dayStart(now);
  const s7 = repo.summary(today - 6 * DAY, now, { vehicleId: id });
  const s30 = repo.summary(today - 29 * DAY, now, { vehicleId: id });
  const sToday = repo.summary(today, now, { vehicleId: id });
  const daily = useMemo(() => {
    const trips = repo.vehicleTrips(id);
    const from = today - 29 * DAY;
    const out = Array.from({ length: 30 }, (_, i) => ({ label: fmtDay(from + i * DAY), trips: 0, revenue: 0 }));
    for (const t of trips) {
      if (t.status !== 'completed' || t.requestedAt < from) continue;
      const k = Math.floor((dayStart(t.requestedAt) - from) / DAY);
      out[k].trips++;
      out[k].revenue += t.finalFare;
    }
    return out;
  }, [repo, id, today]);
  const fleet30 = repo.summary(today - 29 * DAY, now);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <MiniStat label="Trips today" value={num(sToday.completed)} />
        <MiniStat label="Trips, 7 days" value={num(s7.completed)} />
        <MiniStat label="Trips, 30 days" value={num(s30.completed)} />
        <MiniStat label="Revenue, 30 days" value={inr(s30.gbv)} sub="gross booking value" />
        <MiniStat label="Avg trip distance" value={km(s30.completed ? s30.km / s30.completed : 0)} />
        <MiniStat label="Utilisation" value={pct(s30.utilisation * 100)} sub={`fleet ${pct(fleet30.utilisation * 100)}`} />
        <MiniStat label="Idle hours, 30 days" value={hrs(Math.max(0, s30.shiftMin - s30.busyMin) / 60)} />
        <MiniStat label="Cancellation rate" value={pct(s30.cancelRate * 100, 1)} sub={`fleet ${pct(fleet30.cancelRate * 100, 1)}`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Daily trips" sub="Completed trips, last 30 days">
          <ChartBox height={240}>
            <BarChart data={daily} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} minTickGap={24} />
              <YAxis {...axisProps} allowDecimals={false} />
              <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Bar dataKey="trips" name="Trips" fill={C.em} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartBox>
        </Card>
        <Card title="Revenue generated" sub="Gross booking value per day">
          <ChartBox height={240}>
            <LineChart data={daily} margin={{ top: 6, right: 8, left: -4, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} minTickGap={24} />
              <YAxis {...axisProps} tickFormatter={(x) => `₹${x}`} />
              <Tooltip content={<TooltipBox fmt={(x: number) => inr(x)} />} />
              <Line dataKey="revenue" name="Revenue" stroke={C.em} strokeWidth={2} dot={false} />
            </LineChart>
          </ChartBox>
        </Card>
      </div>
    </div>
  );
}

type Ev = { at: number; icon: any; tone: string; title: string; sub?: string; link?: string };
function useEvents(id: string): Ev[] {
  const { repo, tick } = useApp();
  return useMemo(() => {
    const v = repo.vehicle(id)!;
    const evs: Ev[] = [];
    const d = repo.driver(v.driverId);
    evs.push({ at: v.commissionedAt, icon: Car, tone: 'text-em', title: 'Vehicle commissioned', sub: v.registration });
    if (d) evs.push({ at: Math.max(d.joinedAt, v.commissionedAt), icon: UserRound, tone: 'text-em', title: `Assigned to ${d.name}`, link: `driver-${d.id}` });
    for (const pd of repo.drivers.filter((x) => x.previousVehicleIds.includes(id))) evs.push({ at: pd.joinedAt + 20 * DAY, icon: UserRound, tone: 'text-info', title: `Driver changed: ${pd.name} moved to ${pd.vehicleId}`, link: `driver-${pd.id}` });
    const from = repo.now - 7 * DAY;
    for (const t of repo.vehicleTrips(id).filter((t) => t.requestedAt > from)) {
      if (t.status === 'completed') {
        evs.push({ at: t.startedAt!, icon: Play, tone: 'text-info', title: `Trip started · ${t.pickup.label}`, sub: t.id, link: `trip-${t.id}` });
        evs.push({ at: t.endedAt!, icon: CheckCircle2, tone: 'text-em', title: `Trip completed · ${t.drop.label} · ${inr(t.finalFare)}`, sub: t.id, link: `trip-${t.id}` });
      } else if (t.status === 'cancelled') evs.push({ at: t.endedAt!, icon: CircleAlert, tone: 'text-err', title: `Booking cancelled · ${t.cancelReason}`, sub: t.id, link: `trip-${t.id}` });
      else if (t.status === 'in_progress') evs.push({ at: t.startedAt!, icon: Play, tone: 'text-info', title: `Trip in progress · to ${t.drop.label}`, sub: t.id, link: `trip-${t.id}` });
    }
    for (const c of repo.chargingFor(id).filter((c) => c.startAt > from)) evs.push({ at: c.endAt ?? c.startAt, icon: Zap, tone: 'text-orange-300', title: c.endAt ? `Battery charged ${c.startSoc}% → ${c.endSoc}%` : `Charging started at ${c.startSoc}%`, sub: c.location });
    for (const t of repo.ticketsFor(id)) {
      evs.push({ at: t.reportedAt, icon: Wrench, tone: t.periodic ? 'text-ink-2' : 'text-warn', title: t.periodic ? 'Periodic service started' : `Issue reported · ${t.category}`, sub: `${t.id} · ${t.serviceCentre}` });
      if (t.completedAt && t.completedAt <= repo.now) evs.push({ at: t.completedAt, icon: CheckCircle2, tone: 'text-em', title: `Service performed · ${t.category}`, sub: `${t.id} · ${inr(t.cost)}` });
    }
    return evs.filter((e) => e.at <= repo.now).sort((a, b) => b.at - a.at);
  }, [repo, id, tick]);
}

function Timeline({ id, limit }: { id: string; limit: number }) {
  const evs = useEvents(id).slice(0, limit);
  const { repo } = useApp();
  return (
    <ol className="relative space-y-3 border-l border-line pl-4">
      {evs.map((e, i) => {
        const Icon = e.icon;
        return (
          <li key={i} className="relative">
            <span className="absolute -left-[25px] top-0.5 grid h-[17px] w-[17px] place-items-center rounded-full border border-line bg-card">
              <Icon className={`h-2.5 w-2.5 ${e.tone}`} />
            </span>
            <p className="text-[13px] text-ink">{e.link ? <LinkText to={e.link}>{e.title}</LinkText> : e.title}</p>
            <p className="text-[11px] text-ink-2">
              {fmtDateTime(e.at)} {e.sub ? `· ${e.sub}` : ''} · {ago(e.at, repo.now)}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function TimelineTab({ id }: { id: string }) {
  const [n, setN] = useState(30);
  const total = useEvents(id).length;
  return (
    <Card title="Activity timeline" sub="Trips, charging and service from the last 7 days, plus key lifetime events">
      <Timeline id={id} limit={n} />
      {n < total && (
        <Button size="sm" className="mt-4" onClick={() => setN(n + 40)}>
          Show more ({total - n} older)
        </Button>
      )}
    </Card>
  );
}

export { Avatar, HOUR };
