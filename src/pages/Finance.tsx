import { useMemo } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis, Legend as RLegend } from 'recharts';
import { BatteryCharging, Car, IndianRupee, Lock, Receipt, Route as RouteIcon, Users, Wallet, Wrench } from 'lucide-react';
import { useApp, rangeLabel } from '../hooks/useApp';
import { PageHeader } from '../components/layout/PageHeader';
import { Badge, Card, Empty, Kpi, LinkText, PageSkeleton, useDelayed } from '../components/common/ui';
import { DataTable } from '../components/tables/DataTable';
import { ExportButton } from '../components/common/ExportButton';
import { ChartBox, TooltipBox, axisProps, gridProps, C, legendStyle } from '../components/charts/kit';
import { RangeSwitch, usePrev } from './shared';
import { ASSUMPTIONS } from '../data/reference';
import { DAY, IST_OFFSET, changePct, dayStart, fmtDate, fmtDay, inr, inrShort, num, pct } from '../utils/format';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
import { go } from '../hooks/useRoute';

export function FinancePage() {
  const { repo, tick, range, can } = useApp();
  const ready = useDelayed();
  const prev = usePrev();
  const share = 1 - ASSUMPTIONS.driverShare;

  const data = useMemo(() => {
    const cur = repo.summary(range.from, range.to);
    const pv = repo.summary(prev.from, prev.to);
    const today = dayStart(repo.now);
    // Daily revenue & cost, last 30 days (independent of range so trends always show)
    const from30 = today - 29 * DAY;
    const daily = Array.from({ length: 30 }, (_, i) => {
      const f = from30 + i * DAY;
      const s = repo.summary(f, Math.min(f + DAY, repo.now));
      return { label: fmtDay(f), gbv: Math.round(s.gbv), revenue: Math.round(s.companyRevenue), charging: Math.round(s.chargeCost), maintenance: Math.round(s.maintCost), fixed: Math.round(s.fixedCost), opCost: Math.round(s.opCost) };
    });
    const weekly = Array.from({ length: 8 }, (_, i) => {
      const f = today - (7 * (8 - i) - 1) * DAY;
      const s = repo.summary(f, Math.min(f + 7 * DAY, repo.now));
      return { label: `Wk of ${fmtDay(f)}`, gbv: Math.round(s.gbv), revenue: Math.round(s.companyRevenue), opCost: Math.round(s.opCost) };
    });
    const months = new Map<string, { label: string; gbv: number; revenue: number; days: Set<number> }>();
    for (const t of repo.tripsIn(repo.d.start, repo.now)) {
      if (t.status !== 'completed') continue;
      const ist = new Date(t.requestedAt + IST_OFFSET);
      const lab = `${MONTHS[ist.getUTCMonth()]} ${ist.getUTCFullYear()}`;
      const m = months.get(lab) ?? { label: lab, gbv: 0, revenue: 0, days: new Set() };
      m.gbv += t.finalFare;
      m.revenue += t.finalFare * share - t.payment.refund;
      m.days.add(dayStart(t.requestedAt));
      months.set(lab, m);
    }
    const monthly = [...months.values()].map((m) => ({ label: `${m.label}${m.days.size < 28 ? ` (${m.days.size} d)` : ''}`, gbv: Math.round(m.gbv), revenue: Math.round(m.revenue) }));
    const zones = repo.zoneStats(range.from, range.to).map((z) => ({ name: z.zone.name, id: z.zone.id, gbv: Math.round(z.revenue), trips: z.completed, autos: z.assigned, perAuto: z.revenue / Math.max(1, z.assigned), cost: z.summary.opCost, util: z.utilisation }));
    const vl = repo.vehicleLeaderboard(range.from, range.to).map((r) => ({ ...r, perKm: r.km ? r.gbv / r.km : 0 }));
    const dl = repo.driverLeaderboard(range.from, range.to);
    const refunds = repo.tripsIn(range.from, range.to).filter((t) => t.payment.refund > 0 || t.fare.discount > 0);
    return { cur, pv, daily, weekly, monthly, zones, vl, dl, refunds };
  }, [repo, tick, range.from, range.to, prev.from, prev.to, share]);

  if (!can('viewFinance'))
    return (
      <Card>
        <Empty icon={Lock} title="Finance is restricted for your role" text="Ask a Super Admin or Finance Manager for access. (Switch the preview role from the profile menu.)" />
      </Card>
    );
  if (!ready) return <PageSkeleton />;
  const { cur, pv } = data;
  const rl = rangeLabel(range);
  const cmp = range.preset === 'today' ? 'vs yesterday' : 'vs previous period';
  const topV = data.vl.slice().sort((a, b) => b.gbv - a.gbv);
  const activeV = data.vl.filter((r) => r.shiftMin > 180);
  const lowV = activeV.slice().sort((a, b) => a.gbv - b.gbv);
  const expense = [
    { k: 'Charging (electricity)', v: cur.chargeCost, note: `${Math.round(cur.chargeKwh).toLocaleString('en-IN')} kWh × ₹${ASSUMPTIONS.chargingCostPerKwh}` },
    { k: 'Maintenance & repairs', v: cur.maintCost, note: 'completed tickets in period' },
    { k: 'Fixed vehicle costs', v: cur.fixedCost, note: `₹${ASSUMPTIONS.fixedCostPerVehicleDay}/auto/day: insurance, parking, telematics, depot` },
  ];

  return (
    <div className="animate-fadein">
      <PageHeader
        title="Revenue & Finance"
        subtitle={`Gross booking value, NURA revenue and driver earnings are kept separate. Period: ${rl}.`}
        actions={
          <>
            <RangeSwitch />
            <ExportButton
              filename="nura-revenue-daily.csv"
              rows={() => data.daily.map((d) => ({ day: d.label, gross_booking_value: d.gbv, nura_revenue: d.revenue, charging_cost: d.charging, maintenance_cost: d.maintenance, fixed_cost: d.fixed, total_operating_cost: d.opCost }))}
            />
          </>
        }
      />
      <div className="mb-4 rounded-xl border border-info/20 bg-info/[0.05] px-4 py-3 text-xs leading-relaxed text-ink-2">
        <span className="font-semibold text-info">Demo assumptions · </span>
        Drivers keep {ASSUMPTIONS.driverShare * 100}% of each fare; NURA revenue = {Math.round(share * 100)}% of fares minus refunds. Charging at ₹{ASSUMPTIONS.chargingCostPerKwh}/kWh. Fixed cost ₹{ASSUMPTIONS.fixedCostPerVehicleDay} per auto per day. GST is not included. All figures come from the synthetic trip, charging and maintenance records.
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Gross booking value" value={inrShort(cur.gbv)} icon={Receipt} accent delta={changePct(cur.gbv, pv.gbv)} compareLabel={cmp} />
        <Kpi label="NURA revenue" value={inrShort(cur.companyRevenue)} icon={IndianRupee} accent delta={changePct(cur.companyRevenue, pv.companyRevenue)} compareLabel={cmp} />
        <Kpi label="Driver payouts" value={inrShort(cur.driverPayout)} icon={Users} delta={changePct(cur.driverPayout, pv.driverPayout)} compareLabel={cmp} />
        <Kpi label="Total operating costs" value={inrShort(cur.opCost)} icon={Wallet} delta={changePct(cur.opCost, pv.opCost)} deltaInvert compareLabel={cmp} />
        <Kpi label="Charging costs" value={inrShort(cur.chargeCost)} icon={BatteryCharging} delta={changePct(cur.chargeCost, pv.chargeCost)} deltaInvert compareLabel={cmp} />
        <Kpi label="Maintenance expenses" value={inrShort(cur.maintCost)} icon={Wrench} delta={changePct(cur.maintCost, pv.maintCost)} deltaInvert compareLabel={cmp} />
        <Kpi label="Revenue per auto" value={inr(cur.gbv / repo.vehicles.length)} icon={Car} hint="GBV ÷ all registered autos" />
        <Kpi label="Revenue per kilometre" value={`₹${(cur.km ? cur.gbv / cur.km : 0).toFixed(1)}`} icon={RouteIcon} hint="GBV ÷ trip km" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Daily revenue" sub="Last 30 days">
          <ChartBox height={250}>
            <AreaChart data={data.daily} margin={{ top: 6, right: 8, left: -4, bottom: 0 }}>
              <defs>
                <linearGradient id="fg1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={C.em} stopOpacity={0.3} />
                  <stop offset="1" stopColor={C.em} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} minTickGap={24} />
              <YAxis {...axisProps} tickFormatter={inrShort} width={72} />
              <Tooltip content={<TooltipBox fmt={(x: number) => inr(x)} />} />
              <RLegend wrapperStyle={legendStyle} iconType="plainline" />
              <Area dataKey="gbv" name="Gross booking value" stroke={C.em} fill="url(#fg1)" strokeWidth={2} />
              <Area dataKey="revenue" name="NURA revenue" stroke={C.info} fill="transparent" strokeWidth={1.8} />
            </AreaChart>
          </ChartBox>
        </Card>
        <Card title="Revenue vs operating cost" sub="NURA revenue against charging, maintenance and fixed costs, by day">
          <ChartBox height={250}>
            <ComposedChart data={data.daily} margin={{ top: 6, right: 8, left: -4, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} minTickGap={24} />
              <YAxis {...axisProps} tickFormatter={inrShort} width={72} />
              <Tooltip content={<TooltipBox fmt={(x: number) => inr(x)} />} />
              <RLegend wrapperStyle={legendStyle} />
              <Bar dataKey="charging" name="Charging" stackId="c" fill="#1F5A40" />
              <Bar dataKey="maintenance" name="Maintenance" stackId="c" fill={C.warn} />
              <Bar dataKey="fixed" name="Fixed" stackId="c" fill="#3A4A41" radius={[3, 3, 0, 0]} />
              <Line dataKey="revenue" name="NURA revenue" stroke={C.em} strokeWidth={2.2} dot={false} />
            </ComposedChart>
          </ChartBox>
        </Card>
        <Card title="Weekly revenue" sub="Last 8 weeks">
          <ChartBox height={230}>
            <BarChart data={data.weekly} margin={{ top: 6, right: 8, left: -4, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} tickFormatter={(x: string) => x.replace('Wk of ', '')} />
              <YAxis {...axisProps} tickFormatter={inrShort} width={72} />
              <Tooltip content={<TooltipBox fmt={(x: number) => inr(x)} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <RLegend wrapperStyle={legendStyle} iconType="square" />
              <Bar dataKey="gbv" name="GBV" fill={C.em2} radius={[3, 3, 0, 0]} />
              <Bar dataKey="revenue" name="NURA revenue" fill={C.info} radius={[3, 3, 0, 0]} />
              <Bar dataKey="opCost" name="Operating cost" fill="#3A4A41" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartBox>
        </Card>
        <Card title="Monthly revenue" sub="Calendar months in the demo history (partial months marked)">
          <ChartBox height={230}>
            <BarChart data={data.monthly} margin={{ top: 6, right: 8, left: -4, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis {...axisProps} tickFormatter={inrShort} width={72} />
              <Tooltip content={<TooltipBox fmt={(x: number) => inr(x)} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <RLegend wrapperStyle={legendStyle} iconType="square" />
              <Bar dataKey="gbv" name="GBV" fill={C.em2} radius={[3, 3, 0, 0]} />
              <Bar dataKey="revenue" name="NURA revenue" fill={C.info} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartBox>
        </Card>
        <Card title="Revenue by zone" sub={`Gross booking value · ${rl}`}>
          <ChartBox height={280}>
            <BarChart data={data.zones.slice().sort((a, b) => b.gbv - a.gbv)} layout="vertical" margin={{ top: 0, right: 16, left: 20, bottom: 0 }}>
              <CartesianGrid {...gridProps} horizontal={false} vertical />
              <XAxis type="number" {...axisProps} tickFormatter={inrShort} />
              <YAxis type="category" dataKey="name" {...axisProps} width={90} />
              <Tooltip content={<TooltipBox fmt={(x: number) => inr(x)} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Bar dataKey="gbv" name="GBV" fill={C.em} radius={[0, 3, 3, 0]} />
            </BarChart>
          </ChartBox>
        </Card>
        <Card title="Revenue by vehicle and by driver" sub={`Top 12 each · ${rl}`}>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { title: 'Autos', rows: topV.slice(0, 12).map((r) => ({ name: r.vehicle.id, gbv: Math.round(r.gbv) })) },
              { title: 'Drivers', rows: data.dl.slice().sort((a, b) => b.gbv - a.gbv).slice(0, 12).map((r) => ({ name: r.driver.name, gbv: Math.round(r.gbv) })) },
            ].map((g) => (
              <div key={g.title}>
                <p className="mb-1 text-[11px] text-ink-2">{g.title}</p>
                <ChartBox height={260}>
                  <BarChart data={g.rows} layout="vertical" margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="name" {...axisProps} width={g.title === 'Autos' ? 52 : 88} tick={{ fill: C.axis, fontSize: 10 }} />
                    <Tooltip content={<TooltipBox fmt={(x: number) => inr(x)} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                    <Bar dataKey="gbv" name="GBV" fill={g.title === 'Autos' ? C.em2 : C.info} radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ChartBox>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        {[
          { title: 'Highest-revenue autos', rows: topV.slice(0, 10) },
          { title: 'Lowest-revenue autos', rows: lowV.slice(0, 10), sub: 'Only autos with at least 3 hours on shift in the period' },
        ].map((tbl) => (
          <Card key={tbl.title} title={tbl.title} sub={tbl.sub ?? rl} pad={false}>
            <div className="pt-2">
              <DataTable
                dense
                rows={tbl.rows}
                rowKey={(r) => r.vehicle.id}
                onRowClick={(r) => go(`vehicle-${r.vehicle.id}`)}
                pageSize={10}
                columns={[
                  { key: 'id', header: 'Auto', render: (r) => <span className="font-medium">{r.vehicle.id}</span> },
                  { key: 'd', header: 'Driver', render: (r) => repo.driver(r.vehicle.driverId)?.name ?? '—', hideBelow: 'md' },
                  { key: 'z', header: 'Zone', render: (r) => repo.zoneName(r.vehicle.zoneId), hideBelow: 'lg' },
                  { key: 't', header: 'Trips', align: 'right', render: (r) => num(r.trips) },
                  { key: 'g', header: 'GBV', align: 'right', render: (r) => inr(r.gbv) },
                  { key: 'k', header: '₹/km', align: 'right', render: (r) => r.perKm.toFixed(1) },
                  { key: 'u', header: 'Utilisation', align: 'right', render: (r) => pct(r.utilisation * 100) },
                ]}
              />
            </div>
          </Card>
        ))}
        <Card title="Zone performance" sub={rl} pad={false}>
          <div className="pt-2">
            <DataTable
              dense
              rows={data.zones}
              rowKey={(z) => z.id}
              onRowClick={() => go('zones')}
              pageSize={10}
              defaultSort={{ key: 'g', dir: 'desc' }}
              columns={[
                { key: 'n', header: 'Zone', render: (z) => <span className="font-medium">{z.name}</span>, sort: (z) => z.name },
                { key: 'a', header: 'Autos', align: 'right', render: (z) => z.autos, sort: (z) => z.autos },
                { key: 't', header: 'Trips', align: 'right', render: (z) => num(z.trips), sort: (z) => z.trips },
                { key: 'g', header: 'GBV', align: 'right', render: (z) => inr(z.gbv), sort: (z) => z.gbv },
                { key: 'p', header: 'GBV / auto', align: 'right', render: (z) => inr(z.perAuto), sort: (z) => z.perAuto },
                { key: 'u', header: 'Utilisation', align: 'right', render: (z) => pct(z.util * 100), sort: (z) => z.util },
              ]}
            />
          </div>
        </Card>
        <Card title="Expense breakdown" sub={rl}>
          <div className="space-y-3">
            {expense.map((e) => (
              <div key={e.k}>
                <div className="mb-1 flex justify-between text-[13px]">
                  <span className="text-ink">{e.k}</span>
                  <span className="tabular-nums text-ink">{inr(e.v)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/[0.05]">
                  <div className="h-full rounded-full bg-em2" style={{ width: `${(e.v / Math.max(1, cur.opCost)) * 100}%`, background: C.em2 }} />
                </div>
                <p className="mt-0.5 text-[11px] text-ink-2">{e.note}</p>
              </div>
            ))}
            <div className="flex justify-between border-t border-line pt-3 text-[13px] font-semibold">
              <span>Total operating cost</span>
              <span className="tabular-nums">{inr(cur.opCost)}</span>
            </div>
            <div className="flex justify-between text-[13px]">
              <span className="text-ink-2">NURA revenue − operating cost</span>
              <span className={`tabular-nums font-semibold ${cur.companyRevenue - cur.opCost >= 0 ? 'text-em' : 'text-err'}`}>{inr(cur.companyRevenue - cur.opCost)}</span>
            </div>
          </div>
        </Card>
        <Card title="Refunds and adjustments" sub={`${data.refunds.length} bookings with a refund or discount · ${rl}`} pad={false} className="xl:col-span-2">
          <div className="pt-2">
            <DataTable
              dense
              rows={data.refunds.slice().reverse()}
              rowKey={(t) => t.id}
              onRowClick={(t) => go(`trip-${t.id}`)}
              pageSize={8}
              empty={<p className="px-4 py-8 text-center text-xs text-ink-2">No refunds or discounts in this period.</p>}
              columns={[
                { key: 'id', header: 'Booking', render: (t) => <LinkText to={`trip-${t.id}`}>{t.id}</LinkText> },
                { key: 'at', header: 'Date', render: (t) => fmtDate(t.requestedAt) },
                { key: 'f', header: 'Fare', align: 'right', render: (t) => inr(t.finalFare) },
                { key: 'disc', header: 'Discount', align: 'right', render: (t) => (t.fare.discount ? inr(t.fare.discount) : '—') },
                { key: 'r', header: 'Refund', align: 'right', render: (t) => (t.payment.refund ? inr(t.payment.refund) : '—') },
                { key: 's', header: 'Payment', render: (t) => <Badge tone={t.payment.status === 'Refunded' ? 'blue' : 'grey'}>{t.payment.status}</Badge> },
              ]}
            />
          </div>
        </Card>
      </div>
    </div>
  );
}
