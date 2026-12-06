import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis, Legend as RLegend } from 'recharts';
import { ArrowLeft, Car, CheckCircle2, Clock, Eye, EyeOff, IndianRupee, Lock, MapPin, Phone, Scale, ShieldCheck, Star } from 'lucide-react';
import { useApp } from '../hooks/useApp';
import { Avatar, Badge, Button, Card, DL, DemoTag, Empty, Kpi, LinkText, MiniStat, PageSkeleton, Tabs, bookingTone, useDelayed } from '../components/common/ui';
import { DataTable } from '../components/tables/DataTable';
import { ChartBox, TooltipBox, axisProps, gridProps, C, legendStyle } from '../components/charts/kit';
import { DAY, dayStart, fmtDate, fmtDateTime, fmtDay, hrs, inr, km, maskPhone, num, pct, statusLabel } from '../utils/format';
import { go } from '../hooks/useRoute';
import { driverStatus } from './Drivers';
import { partyLabel, shiftMinutes } from '../services/repo';
import { ASSUMPTIONS } from '../data/reference';

type Tab = 'performance' | 'trips' | 'earnings' | 'quality' | 'documents';

export function DriverProfile({ id }: { id: string }) {
  const { repo, tick, can, user, toast } = useApp();
  const ready = useDelayed(220);
  const [tab, setTab] = useState<Tab>('performance');
  const [reveal, setReveal] = useState(false);
  const d = repo.driver(id);

  const data = useMemo(() => {
    if (!d) return null;
    const now = repo.now;
    const today = dayStart(now);
    const from = today - 29 * DAY;
    const trips = repo.driverTrips(d.id);
    const shifts = repo.shiftsFor(d.id);
    const days = Array.from({ length: 30 }, (_, i) => ({ key: from + i * DAY, label: fmtDay(from + i * DAY), trips: 0, earnings: 0, hours: 0, busy: 0, idle: 0, rSum: 0, rN: 0 }));
    for (const t of trips) {
      if (t.requestedAt < from) continue;
      const k = Math.floor((dayStart(t.requestedAt) - from) / DAY);
      const x = days[k];
      if (!x) continue;
      if (t.status === 'completed') {
        x.trips++;
        x.earnings += t.finalFare * ASSUMPTIONS.driverShare;
        if (t.rating) {
          x.rSum += t.rating;
          x.rN++;
        }
      }
      if (t.assignedAt && t.endedAt && (t.status === 'completed' || t.status === 'cancelled')) x.busy += (Math.min(t.endedAt, now) - t.assignedAt) / 3600000;
    }
    for (const s of shifts) {
      const k = Math.floor((s.day - from) / DAY);
      if (k < 0 || k >= 30) continue;
      days[k].hours += shiftMinutes(s, s.start, s.end, now) / 60;
    }
    days.forEach((x) => (x.idle = Math.max(0, x.hours - x.busy)));
    const s30 = repo.summary(from, now, { driverId: d.id });
    const zone30 = repo.summary(from, now, { zoneId: d.zoneId });
    const fleet = repo.driverLeaderboard(from, now);
    const me = fleet.find((x) => x.driver.id === d.id)!;
    const zonePeers = fleet.filter((x) => x.driver.zoneId === d.zoneId && x.hours > 20);
    const peerAvg = (f: (x: (typeof fleet)[number]) => number) => zonePeers.reduce((a, x) => a + f(x), 0) / Math.max(1, zonePeers.length);
    const cancels = trips.filter((t) => t.status === 'cancelled' && t.requestedAt >= from);
    const byWho = { customer: cancels.filter((t) => t.cancelledBy === 'customer').length, driver: cancels.filter((t) => t.cancelledBy === 'driver').length };
    const reasons = new Map<string, number>();
    cancels.forEach((t) => reasons.set(t.cancelReason!, (reasons.get(t.cancelReason!) ?? 0) + 1));
    const calls = repo.calls().filter((c) => c.bookingId && repo.trip(c.bookingId)?.driverId === d.id);
    const complaints = repo.complaints().filter((c) => c.driverId === d.id);
    const ratingDist = [1, 2, 3, 4, 5].map((r) => ({ label: `${r}★`, n: trips.filter((t) => t.rating === r && t.requestedAt >= from).length }));
    const worked = days.filter((x) => x.hours > 0).length;
    return { trips: trips.slice().reverse(), days, s30, zone30, me, peerAvg, cancels, byWho, reasons, calls, complaints, ratingDist, worked, todayHours: days[29].hours };
  }, [d, repo, tick]);

  if (!d || !data)
    return (
      <Card>
        <Empty title={`No driver found with ID “${id}”`} action={<Button onClick={() => go('drivers')}>Back to drivers</Button>} />
      </Card>
    );
  if (!ready) return <PageSkeleton />;
  const st = driverStatus(repo, d);
  const showPhone = () => {
    if (!can('viewContacts')) {
      toast('Your role cannot view driver contact details.', 'err');
      return;
    }
    setReveal((r) => !r);
    if (!reveal) repo.log(user.name, 'Viewed driver phone number', d.id);
  };

  return (
    <div className="animate-fadein">
      <button onClick={() => go('drivers')} className="mb-4 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-em">
        <ArrowLeft className="h-3.5 w-3.5" /> All drivers
      </button>
      <Card className="mb-4" pad={false}>
        <div className="flex flex-col gap-5 bg-gradient-to-r from-em/[0.06] to-transparent p-5 md:flex-row md:items-center">
          <Avatar name={d.name} size={72} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-ink">{d.name}</h1>
              <Badge tone={st.tone}>{st.label}</Badge>
              <Badge tone={d.employment === 'Active' ? 'green' : d.employment === 'Probation' ? 'blue' : 'amber'}>{d.employment}</Badge>
              <DemoTag />
            </div>
            <p className="mt-1 text-sm text-ink-2">
              {d.id} · joined {fmtDate(d.joinedAt)} · speaks {d.languages.join(', ')}
            </p>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink-2">
              <span className="flex items-center gap-1.5">
                <Car className="h-3.5 w-3.5" /> Auto: {d.vehicleId ? <LinkText to={`vehicle-${d.vehicleId}`}>{d.vehicleId}</LinkText> : 'none'}
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" /> Zone: <span className="text-ink">{repo.zoneName(d.zoneId)}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" /> Usual shift: <span className="text-ink">{String(d.shiftStart).padStart(2, '0')}:00 · {d.shiftHours} h</span>
              </span>
              <span className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" />
                <span className="tabular-nums text-ink">{reveal ? d.phone : maskPhone(d.phone)}</span>
                <button onClick={showPhone} className="inline-flex items-center gap-1 text-em hover:underline" title={can('viewContacts') ? 'Reveal (logged)' : 'Not allowed for your role'}>
                  {!can('viewContacts') ? <Lock className="h-3 w-3" /> : reveal ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  {reveal ? 'Hide' : 'Reveal'}
                </button>
              </span>
            </div>
          </div>
        </div>
      </Card>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Trips, 30 days" value={num(data.s30.completed)} icon={CheckCircle2} accent />
        <Kpi label="Earnings, 30 days" value={inr(data.me.earnings)} icon={IndianRupee} hint={`${ASSUMPTIONS.driverShare * 100}% of fares`} />
        <Kpi label="Active hours today" value={hrs(data.todayHours)} icon={Clock} />
        <Kpi label="Attendance" value={`${data.worked}/30 days`} icon={ShieldCheck} />
        <Kpi label="Customer rating" value={data.me.rating ? data.me.rating.toFixed(2) : '—'} icon={Star} hint={`${data.me.ratingN} ratings`} />
        <Kpi label="Utilisation" value={pct(data.me.utilisation * 100)} icon={Scale} hint={`zone avg ${pct(data.peerAvg((x) => x.utilisation) * 100)}`} />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'performance', label: 'Performance' },
          { value: 'trips', label: 'Trip history', count: data.trips.length },
          { value: 'earnings', label: 'Earnings & hours' },
          { value: 'quality', label: 'Ratings, complaints & cancellations', count: data.complaints.length },
          { value: 'documents', label: 'Documents & vehicles' },
        ]}
      />
      <div className="mt-4">
        {tab === 'performance' && (
          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Fair performance analysis" sub="Compared with drivers in the same zone (last 30 days)" className="lg:col-span-1">
              <FairAnalysis data={data} zoneName={repo.zoneName(d.zoneId)} />
            </Card>
            <Card title="Trips per day" sub="Last 30 days" className="lg:col-span-2">
              <ChartBox height={250}>
                <BarChart data={data.days} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} minTickGap={24} />
                  <YAxis {...axisProps} allowDecimals={false} />
                  <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                  <Bar dataKey="trips" name="Completed trips" fill={C.em} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ChartBox>
            </Card>
            <Card title="Customer ratings" sub="Daily average, last 30 days" className="lg:col-span-3">
              <ChartBox height={200}>
                <LineChart data={data.days.map((x) => ({ ...x, rating: x.rN ? Math.round((x.rSum / x.rN) * 100) / 100 : null }))} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} minTickGap={24} />
                  <YAxis {...axisProps} domain={[1, 5]} />
                  <Tooltip content={<TooltipBox />} />
                  <Line dataKey="rating" name="Avg rating" stroke={C.warn} strokeWidth={2} dot={{ r: 2 }} connectNulls />
                </LineChart>
              </ChartBox>
            </Card>
          </div>
        )}
        {tab === 'trips' && (
          <Card pad={false}>
            <div className="pt-3">
              <DataTable
                rows={data.trips}
                rowKey={(t) => t.id}
                onRowClick={(t) => go(`trip-${t.id}`)}
                searchable
                searchText={(t) => `${t.id} ${t.pickup.label} ${t.drop.label} ${t.status} ${t.vehicleId}`}
                pageSize={14}
                columns={[
                  { key: 'id', header: 'Booking ID', render: (t) => <span className="font-medium">{t.id}</span> },
                  { key: 'at', header: 'Date & time', render: (t) => fmtDateTime(t.requestedAt), sort: (t) => t.requestedAt },
                  { key: 'auto', header: 'Auto', render: (t) => t.vehicleId },
                  { key: 'route', header: 'Route', render: (t) => `${t.pickup.label} → ${t.drop.label}`, hideBelow: 'md' },
                  { key: 'km', header: 'Distance', align: 'right', render: (t) => km(t.distanceKm) },
                  { key: 'fare', header: 'Fare', align: 'right', render: (t) => (t.finalFare ? inr(t.finalFare) : '—'), sort: (t) => t.finalFare },
                  { key: 'r', header: 'Rating', align: 'right', render: (t) => (t.rating ? `${t.rating}★` : '—'), hideBelow: 'md' },
                  { key: 'st', header: 'Status', render: (t) => <Badge tone={bookingTone(t.status)}>{statusLabel[t.status]}</Badge> },
                ]}
              />
            </div>
          </Card>
        )}
        {tab === 'earnings' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Earnings over time" sub={`Driver share (${ASSUMPTIONS.driverShare * 100}% of completed fares, demo assumption)`}>
              <ChartBox height={250}>
                <LineChart data={data.days.map((x) => ({ ...x, earnings: Math.round(x.earnings) }))} margin={{ top: 6, right: 8, left: -4, bottom: 0 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} minTickGap={24} />
                  <YAxis {...axisProps} tickFormatter={(x) => `₹${x}`} />
                  <Tooltip content={<TooltipBox fmt={(x: number) => inr(x)} />} />
                  <Line dataKey="earnings" name="Earnings" stroke={C.em} strokeWidth={2} dot={false} />
                </LineChart>
              </ChartBox>
            </Card>
            <Card title="Working hours & idle time" sub="Hours on shift per day, split into busy and idle">
              <ChartBox height={250}>
                <BarChart data={data.days.map((x) => ({ ...x, busy: Math.round(x.busy * 10) / 10, idle: Math.round(x.idle * 10) / 10 }))} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} minTickGap={24} />
                  <YAxis {...axisProps} />
                  <Tooltip content={<TooltipBox fmt={(x: number) => `${x} h`} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                  <RLegend wrapperStyle={legendStyle} iconType="square" />
                  <Bar dataKey="busy" name="On trips" stackId="h" fill={C.em} />
                  <Bar dataKey="idle" name="Idle on shift" stackId="h" fill="#2A4A3A" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ChartBox>
            </Card>
          </div>
        )}
        {tab === 'quality' && (
          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Ratings distribution" sub="Last 30 days">
              <div className="space-y-2">
                {data.ratingDist
                  .slice()
                  .reverse()
                  .map((r) => {
                    const max = Math.max(1, ...data.ratingDist.map((x) => x.n));
                    return (
                      <div key={r.label} className="flex items-center gap-3 text-xs">
                        <span className="w-6 text-ink-2">{r.label}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
                          <div className="h-full rounded-full bg-warn" style={{ width: `${(r.n / max) * 100}%` }} />
                        </div>
                        <span className="w-8 text-right tabular-nums text-ink">{r.n}</span>
                      </div>
                    );
                  })}
              </div>
            </Card>
            <Card title="Cancellation analysis" sub="Last 30 days · who pressed cancel is not the same as who caused it">
              <DL
                cols={1}
                items={[
                  ['Cancelled bookings', `${data.cancels.length} of ${data.s30.requests} (${pct(data.s30.cancelRate * 100, 1)})`],
                  ['Zone average', pct(data.zone30.cancelRate * 100, 1)],
                  ['Pressed by customer / by driver', `${data.byWho.customer} / ${data.byWho.driver}`],
                ]}
              />
              <div className="mt-3 space-y-1.5">
                {[...data.reasons].sort((a, b) => b[1] - a[1]).map(([r, n]) => (
                  <div key={r} className="flex justify-between text-xs">
                    <span className="text-ink-2">{r}</span>
                    <span className="tabular-nums text-ink">{n}</span>
                  </div>
                ))}
              </div>
            </Card>
            <Card title="AI call reviews" sub="From Customer & Service Quality">
              {data.calls.length ? (
                <ul className="space-y-2">
                  {data.calls.map((c) => (
                    <li key={c.id}>
                      <button onClick={() => go(`call-${c.id}`)} className="w-full rounded-lg border border-line px-3 py-2 text-left text-xs hover:border-em/40">
                        <p className="font-medium text-ink">
                          {c.id} · {c.rootCause}
                        </p>
                        <p className="text-ink-2">
                          Caused by: {partyLabel(c.review.finalCause ?? c.causedBy)} · {c.review.status}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-ink-2">No analysed calls involving this driver.</p>
              )}
            </Card>
            <Card title="Complaints" sub="Raised on this driver's bookings" pad={false} className="lg:col-span-3">
              <div className="pt-2">
                <DataTable
                  dense
                  rows={data.complaints.slice().reverse()}
                  rowKey={(c) => c.id}
                  onRowClick={(c) => go(`trip-${c.bookingId}`)}
                  pageSize={8}
                  empty={<p className="px-4 py-8 text-center text-xs text-ink-2">No complaints.</p>}
                  columns={[
                    { key: 'id', header: 'Complaint', render: (c) => c.id },
                    { key: 'b', header: 'Booking', render: (c) => c.bookingId },
                    { key: 'at', header: 'Raised', render: (c) => fmtDateTime(c.raisedAt) },
                    { key: 'cat', header: 'Category', render: (c) => c.category },
                    { key: 'ag', header: 'About', render: (c) => (c.against === 'driver' ? 'Driver' : c.against === 'customer' ? 'Customer' : 'Service') },
                    { key: 'st', header: 'Status', render: (c) => <Badge tone={c.status === 'Resolved' ? 'green' : 'amber'}>{c.status}</Badge> },
                  ]}
                />
              </div>
            </Card>
          </div>
        )}
        {tab === 'documents' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Documents & verification" sub="Numbers are not shown or stored in this dashboard">
              <ul className="divide-y divide-line/60">
                {d.documents.map((doc) => (
                  <li key={doc.name} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                    <span className="text-ink">{doc.name}</span>
                    <span className="flex items-center gap-2">
                      {doc.validTill && <span className="text-[11px] text-ink-2">till {fmtDate(doc.validTill)}</span>}
                      <Badge tone={doc.status === 'Verified' ? 'green' : doc.status === 'Pending' ? 'amber' : 'red'}>{doc.status}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title="Assigned and previous vehicles">
              <DL
                cols={1}
                items={[
                  ['Current auto', d.vehicleId ? <LinkText to={`vehicle-${d.vehicleId}`}>{`${d.vehicleId} · ${repo.vehicle(d.vehicleId)!.registration}`}</LinkText> : 'None'],
                  ['Previous autos', d.previousVehicleIds.length ? d.previousVehicleIds.map((x, i) => <LinkText key={x} to={`vehicle-${x}`}>{`${i ? ', ' : ''}${x}`}</LinkText>) : 'None'],
                  ['Employment status', d.employment],
                  ['Contact details', can('viewContacts') ? 'Visible to your role (reveals are logged)' : 'Hidden for your role'],
                ]}
              />
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

function FairAnalysis({ data, zoneName }: { data: any; zoneName: string }) {
  const me = data.me;
  const pa = data.peerAvg;
  const driverCaused = data.calls.filter((c: any) => (c.review.finalCause ?? c.causedBy) === 'driver').length;
  const rows: [string, string, string, boolean | null][] = [
    ['Trips per working hour', (me.trips / Math.max(1, me.hours)).toFixed(2), (pa((x: any) => x.trips / Math.max(1, x.hours))).toFixed(2), me.trips / Math.max(1, me.hours) >= pa((x: any) => x.trips / Math.max(1, x.hours)) * 0.95],
    ['Utilisation', pct(me.utilisation * 100), pct(pa((x: any) => x.utilisation) * 100), me.utilisation >= pa((x: any) => x.utilisation) * 0.95],
    ['Rating', me.rating ? me.rating.toFixed(2) : '—', pa((x: any) => x.rating).toFixed(2), me.rating ? me.rating >= pa((x: any) => x.rating) - 0.1 : null],
    ['Cancellations pressed by driver', String(me.cancelledByDriver), pa((x: any) => x.cancelledByDriver).toFixed(1), me.cancelledByDriver <= pa((x: any) => x.cancelledByDriver) * 1.3 + 1],
  ];
  return (
    <div>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-ink-2">
            <th className="pb-2 text-left font-medium">Measure</th>
            <th className="pb-2 text-right font-medium">Driver</th>
            <th className="pb-2 text-right font-medium">{zoneName} avg</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([k, a, b, ok]) => (
            <tr key={k} className="border-t border-line/60">
              <td className="py-2 text-ink">{k}</td>
              <td className={`py-2 text-right tabular-nums ${ok === null ? 'text-ink' : ok ? 'text-em' : 'text-warn'}`}>{a}</td>
              <td className="py-2 text-right tabular-nums text-ink-2">{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 rounded-lg border border-line bg-bg-2/60 p-3 text-[11px] leading-relaxed text-ink-2">
        Cancellation counts alone are not used to judge drivers. Of {data.cancels.length} cancelled bookings, the customer pressed cancel on {data.byWho.customer}. AI call reviews found the driver caused {driverCaused} of the {data.calls.length} reviewed calls; long ETAs, road closures and vehicle faults are not counted against the driver. Every finding needs human confirmation.
      </div>
    </div>
  );
}

export { MiniStat };
