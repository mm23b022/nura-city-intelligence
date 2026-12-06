import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis, Legend as RLegend } from 'recharts';
import { BatteryCharging, BatteryLow, BatteryMedium, Clock, HeartPulse, PlugZap, Zap } from 'lucide-react';
import { useApp, rangeLabel } from '../hooks/useApp';
import { PageHeader } from '../components/layout/PageHeader';
import { Badge, Card, Kpi, LinkText, PageSkeleton, useDelayed } from '../components/common/ui';
import { DataTable } from '../components/tables/DataTable';
import { ExportButton } from '../components/common/ExportButton';
import { ChartBox, TooltipBox, axisProps, gridProps, C, legendStyle } from '../components/charts/kit';
import { RangeSwitch } from './shared';
import { DAY, HOUR, dayStart, fmtDateTime, fmtDay, fmtTime, inr, mins, num } from '../utils/format';
import { go } from '../hooks/useRoute';

export function BatteryPage() {
  const { repo, tick, range } = useApp();
  const ready = useDelayed();
  const data = useMemo(() => {
    const live = repo.live();
    const avg = live.reduce((a, l) => a + l.soc, 0) / live.length;
    const below20 = live.filter((l) => l.soc < 20);
    const charging = live.filter((l) => l.status === 'charging').length;
    const dist = Array.from({ length: 10 }, (_, i) => ({ label: `${i * 10}–${i * 10 + 10}%`, n: live.filter((l) => Math.min(9, Math.floor(l.soc / 10)) === i).length, i }));
    const sohBuckets = [
      { label: '95–100%', min: 95, max: 101 },
      { label: '90–95%', min: 90, max: 95 },
      { label: '85–90%', min: 85, max: 90 },
      { label: '80–85%', min: 80, max: 85 },
      { label: 'Below 80%', min: 0, max: 80 },
    ].map((b) => ({ ...b, n: repo.vehicles.filter((v) => v.soh >= b.min && v.soh < b.max).length }));
    const sessions = repo.chargingIn(range.from, range.to);
    const done = sessions.filter((s) => s.endAt);
    const avgDur = done.length ? done.reduce((a, s) => a + (s.endAt! - s.startAt), 0) / done.length / 60000 : 0;
    const kwh = sessions.reduce((a, s) => a + s.energyKwh * (s.endAt ? 1 : 0.5), 0);
    // Fleet average battery level, hourly, last 48 h (autos that are not offline-for-days)
    const active = repo.vehicles.filter((v) => repo.liveById(v.id).lastActiveAt > repo.now - 2 * DAY);
    const start = Math.floor((repo.now - 48 * HOUR) / HOUR) * HOUR;
    const level = Array.from({ length: 49 }, (_, i) => {
      const t = start + i * HOUR;
      const vals = active.map((v) => repo.socAt(v.id, t));
      return { label: `${fmtDay(t)} ${fmtTime(t)}`, avg: Math.round((vals.reduce((a, x) => a + x, 0) / vals.length) * 10) / 10, low: vals.filter((x) => x < 20).length };
    }).filter((_x, i) => start + i * HOUR <= repo.now);
    const from30 = dayStart(repo.now) - 29 * DAY;
    const byDay = Array.from({ length: 30 }, (_, i) => ({ label: fmtDay(from30 + i * DAY), sessions: 0, kwh: 0, km: 0 }));
    for (const s of repo.chargingIn(from30, repo.now)) {
      const k = Math.floor((dayStart(s.startAt) - from30) / DAY);
      byDay[k].sessions++;
      byDay[k].kwh += s.energyKwh;
    }
    for (const b of repo.buckets(from30, repo.now, DAY)) {
      const k = Math.floor((b.key - from30) / DAY);
      if (byDay[k]) byDay[k].km = b.km * 1.18;
    }
    const days = byDay.map((d) => ({ ...d, kwh: Math.round(d.kwh), whkm: d.km ? Math.round((d.kwh * 1000) / d.km) : 0 }));
    const soh = repo.vehicles.map((v) => ({ id: v.id, soh: v.soh, model: v.model.name })).sort((a, b) => a.soh - b.soh);
    return { avg, below20, charging, dist, sohBuckets, sessions: sessions.slice().reverse(), avgDur, kwh, level, days, soh };
  }, [repo, tick, range.from, range.to]);

  if (!ready) return <PageSkeleton />;
  const rl = rangeLabel(range);
  return (
    <div className="animate-fadein">
      <PageHeader
        title="Battery & Charging"
        subtitle="Electric fleet energy view. State of charge (how full) and state of health (capacity left) are shown separately. Range figures are estimates, not verified telemetry."
        actions={
          <>
            <RangeSwitch />
            <ExportButton
              filename="nura-charging-sessions.csv"
              rows={() =>
                data.sessions.map((s) => ({ session: s.id, auto_id: s.vehicleId, location: s.location, start: fmtDateTime(s.startAt), end: s.endAt ? fmtDateTime(s.endAt) : 'charging', start_soc_pct: s.startSoc, end_soc_pct: s.endSoc, energy_kwh: s.energyKwh, duration_min: s.endAt ? Math.round((s.endAt - s.startAt) / 60000) : '', cost_inr: s.cost }))
              }
            />
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Kpi label="Average battery (SoC)" value={`${Math.round(data.avg)}%`} icon={BatteryMedium} accent />
        <Kpi label="Autos below 20%" value={num(data.below20.length)} icon={BatteryLow} hint={data.below20.slice(0, 3).map((l) => l.id).join(', ')} />
        <Kpi label="Charging now" value={num(data.charging)} icon={BatteryCharging} />
        <Kpi label="Median battery health" value={`${data.soh[Math.floor(data.soh.length / 2)].soh}%`} icon={HeartPulse} hint="state of health" />
        <Kpi label="Charging sessions" value={num(data.sessions.length)} icon={PlugZap} hint={rl} />
        <Kpi label="Energy consumed" value={`${num(Math.round(data.kwh))} kWh`} icon={Zap} hint={rl} />
        <Kpi label="Avg charging duration" value={mins(data.avgDur)} icon={Clock} hint={rl} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Fleet battery distribution" sub="All autos by current state of charge">
          <ChartBox height={240}>
            <BarChart data={data.dist} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} tick={{ fill: C.axis, fontSize: 10 }} />
              <YAxis {...axisProps} allowDecimals={false} />
              <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Bar dataKey="n" name="Autos" radius={[3, 3, 0, 0]}>
                {data.dist.map((d) => (
                  <Cell key={d.i} fill={d.i < 2 ? C.err : d.i < 3 ? C.warn : C.em} />
                ))}
              </Bar>
            </BarChart>
          </ChartBox>
        </Card>
        <Card title="Battery level over time" sub="Fleet average state of charge, last 48 hours (autos active in that time)">
          <ChartBox height={240}>
            <LineChart data={data.level} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} minTickGap={60} />
              <YAxis {...axisProps} domain={[0, 100]} unit="%" />
              <ReferenceLine y={20} stroke={C.err} strokeDasharray="4 4" />
              <Tooltip content={<TooltipBox fmt={(x: number, k: string) => (k === 'avg' ? `${x}%` : x)} />} />
              <RLegend wrapperStyle={legendStyle} iconType="plainline" />
              <Line dataKey="avg" name="Average battery" stroke={C.em} strokeWidth={2} dot={false} />
              <Line dataKey="low" name="Autos below 20%" stroke={C.err} strokeWidth={1.5} dot={false} yAxisId={0} />
            </LineChart>
          </ChartBox>
        </Card>
        <Card title="Charging sessions by day" sub="Last 30 days">
          <ChartBox height={230}>
            <BarChart data={data.days} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} minTickGap={24} />
              <YAxis {...axisProps} />
              <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Bar dataKey="sessions" name="Sessions" fill={C.orange} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartBox>
        </Card>
        <Card title="Energy consumption trends" sub="kWh charged per day and efficiency (Wh per km driven)">
          <ChartBox height={230}>
            <LineChart data={data.days} margin={{ top: 6, right: 8, left: -10, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} minTickGap={24} />
              <YAxis yAxisId="l" {...axisProps} />
              <YAxis yAxisId="r" orientation="right" {...axisProps} />
              <Tooltip content={<TooltipBox fmt={(x: number, k: string) => (k === 'kwh' ? `${x} kWh` : `${x} Wh/km`)} />} />
              <RLegend wrapperStyle={legendStyle} iconType="plainline" />
              <Line yAxisId="l" dataKey="kwh" name="Energy (kWh)" stroke={C.em} strokeWidth={2} dot={false} />
              <Line yAxisId="r" dataKey="whkm" name="Wh per km" stroke={C.info} strokeWidth={1.6} dot={false} />
            </LineChart>
          </ChartBox>
        </Card>
        <Card title="Battery health distribution" sub="State of health: battery capacity left compared with new">
          <div className="space-y-2.5">
            {data.sohBuckets.map((b) => (
              <div key={b.label} className="flex items-center gap-3 text-xs">
                <span className="w-20 text-ink-2">{b.label}</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
                  <div className="h-full rounded-full" style={{ width: `${(b.n / repo.vehicles.length) * 100}%`, background: b.min >= 90 ? C.em : b.min >= 85 ? C.em2 : b.min >= 80 ? C.warn : C.err }} />
                </div>
                <span className="w-8 text-right tabular-nums text-ink">{b.n}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Battery health by vehicle" sub="Lowest 15 autos by state of health · click to open">
          <ChartBox height={260}>
            <BarChart data={data.soh.slice(0, 15)} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} onClick={(e: any) => e?.activeLabel && go(`vehicle-${e.activeLabel}`)}>
              <XAxis type="number" domain={[70, 100]} {...axisProps} unit="%" />
              <YAxis type="category" dataKey="id" {...axisProps} width={52} />
              <Tooltip content={<TooltipBox fmt={(x: number) => `${x}%`} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Bar dataKey="soh" name="State of health" radius={[0, 3, 3, 0]} cursor="pointer">
                {data.soh.slice(0, 15).map((d) => (
                  <Cell key={d.id} fill={d.soh < 82 ? C.warn : C.em2} />
                ))}
              </Bar>
            </BarChart>
          </ChartBox>
        </Card>
      </div>
      <Card title="Charging history" sub={`${data.sessions.length} sessions · ${rl}`} pad={false} className="mt-4">
        <div className="pt-2">
          <DataTable
            rows={data.sessions}
            rowKey={(s) => s.id}
            onRowClick={(s) => go(`vehicle-${s.vehicleId}`)}
            pageSize={12}
            searchable
            searchText={(s) => `${s.vehicleId} ${s.location}`}
            searchPlaceholder="Search auto or hub"
            columns={[
              { key: 'v', header: 'Auto ID', render: (s) => <LinkText to={`vehicle-${s.vehicleId}`}>{s.vehicleId}</LinkText>, sort: (s) => s.vehicleId },
              { key: 'loc', header: 'Charging location', render: (s) => s.location, sort: (s) => s.location },
              { key: 's', header: 'Start time', render: (s) => fmtDateTime(s.startAt), sort: (s) => s.startAt },
              { key: 'e', header: 'End time', render: (s) => (s.endAt ? fmtTime(s.endAt) : <Badge tone="orange">Charging</Badge>), hideBelow: 'md' },
              { key: 'sb', header: 'Starting battery', align: 'right', render: (s) => `${s.startSoc}%`, sort: (s) => s.startSoc },
              { key: 'eb', header: 'Ending battery', align: 'right', render: (s) => (s.endAt ? `${s.endSoc}%` : '—') },
              { key: 'kwh', header: 'Energy', align: 'right', render: (s) => `${s.energyKwh} kWh`, sort: (s) => s.energyKwh },
              { key: 'd', header: 'Duration', align: 'right', render: (s) => (s.endAt ? mins((s.endAt - s.startAt) / 60000) : '—'), sort: (s) => (s.endAt ?? repo.now) - s.startAt },
              { key: 'c', header: 'Cost', align: 'right', render: (s) => inr(s.cost), hideBelow: 'lg' },
            ]}
          />
        </div>
      </Card>
    </div>
  );
}
