import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, Tooltip, XAxis, YAxis } from 'recharts';
import { Ban, MessageSquareWarning, ReceiptText, ShieldAlert, Star, UserPlus, Users, Repeat } from 'lucide-react';
import { useApp, rangeLabel } from '../hooks/useApp';
import { PageHeader } from '../components/layout/PageHeader';
import { Badge, Card, Kpi, LinkText, PageSkeleton, Segmented, useDelayed, type Tone } from '../components/common/ui';
import { DataTable } from '../components/tables/DataTable';
import { ExportButton } from '../components/common/ExportButton';
import { ChartBox, TooltipBox, axisProps, gridProps, C, SERIES } from '../components/charts/kit';
import { RangeSwitch, usePrev } from './shared';
import { DAY, changePct, dayStart, fmtDateTime, fmtDay, num, pct } from '../utils/format';
import { go } from '../hooks/useRoute';
import { partyLabel } from '../services/repo';
import type { CallAnalysis, ComplaintCategory } from '../types';

export const reviewTone = (s: CallAnalysis['review']['status']): Tone => (s === 'Confirmed' ? 'green' : s === 'Overridden' ? 'blue' : 'amber');
export const causeTone = (p: string): Tone => (p === 'driver' ? 'red' : p === 'customer' ? 'amber' : p === 'neither' ? 'green' : 'grey');

export function QualityPage() {
  const { repo, tick, range } = useApp();
  const ready = useDelayed();
  const prev = usePrev();
  const [callFilter, setCallFilter] = useState<'all' | 'pending' | 'done'>('pending');

  const data = useMemo(() => {
    const trips = repo.tripsIn(range.from, range.to);
    const pTrips = repo.tripsIn(prev.from, prev.to);
    const custs = new Set(trips.map((t) => t.customerId));
    const firstOf = (id: string) => repo.d.customers[Number(id.slice(4)) - 10001].firstTripAt;
    const newC = [...custs].filter((c) => firstOf(c) >= range.from).length;
    const pCusts = new Set(pTrips.map((t) => t.customerId));
    const rated = trips.filter((t) => t.rating);
    const pRated = pTrips.filter((t) => t.rating);
    const avgR = rated.reduce((a, t) => a + t.rating!, 0) / Math.max(1, rated.length);
    const pAvgR = pRated.reduce((a, t) => a + t.rating!, 0) / Math.max(1, pRated.length);
    const comps = repo.complaints().filter((c) => c.raisedAt >= range.from && c.raisedAt < range.to);
    const pComps = repo.complaints().filter((c) => c.raisedAt >= prev.from && c.raisedAt < prev.to);
    const s = repo.summary(range.from, range.to);
    const ps = repo.summary(prev.from, prev.to);
    const dist = [1, 2, 3, 4, 5].map((r) => ({ label: `${r}★`, n: rated.filter((t) => t.rating === r).length, r }));
    const catMap = new Map<ComplaintCategory, number>();
    comps.forEach((c) => catMap.set(c.category, (catMap.get(c.category) ?? 0) + 1));
    const cats = [...catMap].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n }));
    const from30 = dayStart(repo.now) - 29 * DAY;
    const trend = repo.buckets(from30, repo.now, DAY).map((b) => ({ label: fmtDay(b.key), rate: Math.round((b.cancelled / Math.max(1, b.requests)) * 1000) / 10, wait: 0 }));
    const allC = repo.complaints();
    for (const c of allC) {
      if (c.raisedAt < from30 || c.category !== 'Long wait time') continue;
      const k = Math.floor((dayStart(c.raisedAt) - from30) / DAY);
      if (trend[k]) trend[k].wait++;
    }
    const against = [
      { name: 'Driver-related', n: comps.filter((c) => c.against === 'driver').length, color: C.err },
      { name: 'Customer-related', n: comps.filter((c) => c.against === 'customer').length, color: C.warn },
      { name: 'Service / app', n: comps.filter((c) => c.against === 'service').length, color: C.info },
    ];
    const reasons = new Map<string, { n: number; customer: number; driver: number }>();
    for (const t of trips)
      if (t.status === 'cancelled') {
        const r = reasons.get(t.cancelReason!) ?? { n: 0, customer: 0, driver: 0 };
        r.n++;
        if (t.cancelledBy === 'customer') r.customer++;
        else r.driver++;
        reasons.set(t.cancelReason!, r);
      }
    return {
      custs: custs.size,
      pCusts: pCusts.size,
      newC,
      returning: custs.size - newC,
      avgR,
      pAvgR,
      comps,
      pComps,
      s,
      ps,
      dist,
      cats,
      trend,
      against,
      reasons: [...reasons].sort((a, b) => b[1].n - a[1].n),
      refunds: comps.filter((c) => c.refundRequested).length,
      pRefunds: pComps.filter((c) => c.refundRequested).length,
      fare: comps.filter((c) => c.category === 'Fare dispute').length,
      wait: comps.filter((c) => c.category === 'Long wait time').length,
    };
  }, [repo, tick, range.from, range.to, prev.from, prev.to]);

  const calls = useMemo(() => repo.calls().slice().reverse(), [repo, tick]);
  const shownCalls = calls.filter((c) => (callFilter === 'pending' ? c.review.status === 'Pending review' : callFilter === 'done' ? c.review.status !== 'Pending review' : true));

  if (!ready) return <PageSkeleton />;
  const rl = rangeLabel(range);
  const cmp = range.preset === 'today' ? 'vs yesterday' : 'vs previous period';
  const pending = calls.filter((c) => c.review.status === 'Pending review').length;
  const callSummary = { driver: 0, customer: 0, neither: 0, unknown: 0, pressedDiffers: 0 };
  calls.forEach((c) => {
    const cause = c.review.finalCause ?? c.causedBy;
    callSummary[cause as 'driver']++;
    if (c.cancelledBy !== 'unknown' && cause !== 'unknown' && c.cancelledBy !== cause) callSummary.pressedDiffers++;
  });

  return (
    <div className="animate-fadein">
      <PageHeader title="Customer & Service Quality" subtitle={`Ratings, complaints, cancellations and AI call reviews · ${rl}.`} actions={<RangeSwitch />} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Kpi label="Total customers" value={num(data.custs)} icon={Users} delta={changePct(data.custs, data.pCusts)} compareLabel={cmp} />
        <Kpi label="New customers" value={num(data.newC)} icon={UserPlus} accent hint="first ride in period" />
        <Kpi label="Returning customers" value={num(data.returning)} icon={Repeat} hint={pct((data.returning / Math.max(1, data.custs)) * 100)} />
        <Kpi label="Average rating" value={data.avgR.toFixed(2)} icon={Star} delta={changePct(data.avgR, data.pAvgR)} compareLabel={cmp} />
        <Kpi label="Total complaints" value={num(data.comps.length)} icon={MessageSquareWarning} delta={changePct(data.comps.length, data.pComps.length)} deltaInvert compareLabel={cmp} />
        <Kpi label="Cancellation rate" value={pct(data.s.cancelRate * 100, 1)} icon={Ban} delta={changePct(data.s.cancelRate, data.ps.cancelRate)} deltaInvert compareLabel={cmp} />
        <Kpi label="Refund requests" value={num(data.refunds)} icon={ReceiptText} delta={changePct(data.refunds, data.pRefunds)} deltaInvert compareLabel={cmp} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Customer ratings distribution" sub={`${num(data.dist.reduce((a, d) => a + d.n, 0))} ratings`}>
          <ChartBox height={220}>
            <BarChart data={data.dist} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis {...axisProps} />
              <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Bar dataKey="n" name="Ratings" radius={[3, 3, 0, 0]}>
                {data.dist.map((d) => (
                  <Cell key={d.r} fill={d.r >= 4 ? C.em : d.r === 3 ? C.warn : C.err} />
                ))}
              </Bar>
            </BarChart>
          </ChartBox>
        </Card>
        <Card title="Complaint categories" sub={`Fare disputes ${data.fare} · waiting-time ${data.wait}`}>
          <ChartBox height={220}>
            <BarChart data={data.cats} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
              <XAxis type="number" {...axisProps} allowDecimals={false} />
              <YAxis type="category" dataKey="name" {...axisProps} width={112} tick={{ fill: C.axis, fontSize: 10.5 }} />
              <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Bar dataKey="n" name="Complaints" fill={C.warn} radius={[0, 3, 3, 0]} />
            </BarChart>
          </ChartBox>
        </Card>
        <Card title="Who the complaints are about" sub="Driver-related vs customer-related vs service">
          <div className="flex items-center gap-4">
            <PieChart width={150} height={150}>
              <Pie data={data.against} dataKey="n" nameKey="name" innerRadius={42} outerRadius={68} stroke="none" paddingAngle={2}>
                {data.against.map((a) => (
                  <Cell key={a.name} fill={a.color} />
                ))}
              </Pie>
              <Tooltip content={<TooltipBox />} />
            </PieChart>
            <div className="space-y-2 text-xs">
              {data.against.map((a) => (
                <p key={a.name} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: a.color }} />
                  <span className="text-ink-2">{a.name}</span>
                  <span className="font-semibold tabular-nums text-ink">{a.n}</span>
                </p>
              ))}
            </div>
          </div>
        </Card>
        <Card title="Cancellation trends" sub="Daily cancellation rate and waiting-time complaints, last 30 days" className="lg:col-span-2">
          <ChartBox height={230}>
            <LineChart data={data.trend} margin={{ top: 6, right: 8, left: -14, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} minTickGap={24} />
              <YAxis yAxisId="l" {...axisProps} unit="%" />
              <YAxis yAxisId="r" orientation="right" {...axisProps} allowDecimals={false} />
              <Tooltip content={<TooltipBox fmt={(x: number, k: string) => (k === 'rate' ? `${x}%` : x)} />} />
              <Line yAxisId="l" dataKey="rate" name="Cancellation rate" stroke={C.err} strokeWidth={2} dot={false} />
              <Line yAxisId="r" dataKey="wait" name="Waiting-time complaints" stroke={C.warn} strokeWidth={1.6} dot={false} />
            </LineChart>
          </ChartBox>
        </Card>
        <Card title="Cancellation reasons" sub="Who pressed cancel, by reason (not who caused it)">
          <div className="space-y-2">
            {data.reasons.map(([r, x], i) => (
              <div key={r}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-ink">{r}</span>
                  <span className="tabular-nums text-ink-2">
                    {x.n} · cust {x.customer} / drv {x.driver}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
                  <div className="h-full rounded-full" style={{ width: `${(x.n / data.reasons[0][1].n) * 100}%`, background: SERIES[i % SERIES.length] }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card
        className="mt-4"
        pad={false}
        title="AI Call Analyzer · customer–driver conversations"
        sub="AI recommendations never apply penalties automatically. A person reviews every call."
        action={
          <>
            <Segmented
              size="sm"
              value={callFilter}
              onChange={setCallFilter}
              options={[
                { value: 'pending', label: `Needs review (${pending})` },
                { value: 'done', label: 'Reviewed' },
                { value: 'all', label: 'All' },
              ]}
            />
            <ExportButton
              filename="nura-call-analyses.csv"
              rows={() =>
                calls.map((c) => ({ call_id: c.id, booking_id: c.bookingId ?? '', recording: c.recordingRef, root_cause: c.rootCause, suggested_by: c.suggestedBy, cancel_pressed_by: c.cancelledBy, caused_by_ai: c.causedBy, confidence: c.confidence, review_status: c.review.status, final_cause: c.review.finalCause ?? '', reviewer: c.review.reviewer ?? '' }))
              }
            />
          </>
        }
      >
        <div className="grid grid-cols-2 gap-3 px-5 pb-4 pt-3 md:grid-cols-5">
          {[
            ['Calls analysed (14 d)', calls.length],
            ['Caused by driver', callSummary.driver],
            ['Caused by customer', callSummary.customer],
            ['Caused by neither', callSummary.neither],
            ['Pressed-cancel ≠ cause', callSummary.pressedDiffers],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-xl border border-line bg-bg-2/60 px-3 py-2.5">
              <p className="text-[11px] text-ink-2">{k}</p>
              <p className="text-lg font-semibold tabular-nums text-ink">{v}</p>
            </div>
          ))}
        </div>
        <DataTable
          rows={shownCalls}
          rowKey={(c) => c.id}
          onRowClick={(c) => go(`call-${c.id}`)}
          pageSize={10}
          resetKey={callFilter}
          columns={[
            { key: 'id', header: 'Call ID', render: (c) => <span className="font-medium">{c.id}</span> },
            { key: 'b', header: 'Booking', render: (c) => (c.bookingId ? <LinkText to={`trip-${c.bookingId}`}>{c.bookingId}</LinkText> : <span className="text-ink-2">Not linked</span>), hideBelow: 'md' },
            { key: 'rc', header: 'Root cause', render: (c) => c.rootCause },
            { key: 'sg', header: 'Suggested cancel', render: (c) => partyLabel(c.suggestedBy), hideBelow: 'lg' },
            { key: 'pr', header: 'Pressed cancel', render: (c) => partyLabel(c.cancelledBy), hideBelow: 'lg' },
            { key: 'cb', header: 'Caused by (AI)', render: (c) => <Badge tone={causeTone(c.causedBy)}>{partyLabel(c.causedBy)}</Badge> },
            { key: 'cf', header: 'Confidence', align: 'right', render: (c) => <span className={c.confidence < 0.7 ? 'text-warn' : ''}>{Math.round(c.confidence * 100)}%</span>, sort: (c) => c.confidence },
            { key: 'rv', header: 'Human review', render: (c) => <Badge tone={reviewTone(c.review.status)}>{c.review.status}</Badge> },
            { key: 'fr', header: 'Final resolution', render: (c) => (c.review.status === 'Pending review' ? <span className="text-ink-2">—</span> : `Caused by ${partyLabel(c.review.finalCause).toLowerCase()}`), hideBelow: 'md' },
            { key: 'at', header: 'Analysed', render: (c) => fmtDateTime(c.analysedAt), sort: (c) => c.analysedAt, hideBelow: 'lg' },
          ]}
        />
      </Card>
      <p className="mt-2 text-[11px] text-ink-2">
        <ShieldAlert className="mr-1 inline h-3 w-3" />
        Recordings and transcripts are only shown to roles with call access. Speaker labels come from the AI and can be wrong.
      </p>
    </div>
  );
}
