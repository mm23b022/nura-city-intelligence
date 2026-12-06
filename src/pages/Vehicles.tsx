import { useMemo, useState } from 'react';
import { Eye, LayoutGrid, Rows3, Wrench } from 'lucide-react';
import { useApp } from '../hooks/useApp';
import { PageHeader } from '../components/layout/PageHeader';
import { DataTable } from '../components/tables/DataTable';
import { BatteryCell, Button, Card, LinkText, Meter, PageSkeleton, Segmented, Select, StatusPill, cx, inputCls, useDelayed } from '../components/common/ui';
import { ExportButton } from '../components/common/ExportButton';
import { ZONES } from '../data/reference';
import { ago, dayStart, fmtDate, km, num, statusLabel } from '../utils/format';
import { go } from '../hooks/useRoute';
import { sessionStore } from '../components/layout/TopBar';
import type { VehicleStatus } from '../types';

export function VehiclesPage() {
  const { repo, tick } = useApp();
  const ready = useDelayed();
  const [view, setView] = useState<'table' | 'grid'>('table');
  const [status, setStatus] = useState<'all' | VehicleStatus>('all');
  const [zone, setZone] = useState('all');
  const [battery, setBattery] = useState('all');
  const [q, setQ] = useState('');

  const rows = useMemo(() => {
    const today = repo.vehicleLeaderboard(dayStart(repo.now), repo.now);
    const tmap = new Map(today.map((r) => [r.vehicle.id, r.trips]));
    return repo.vehicles.map((v) => {
      const l = repo.liveById(v.id);
      const d = repo.driver(v.driverId);
      const lt = repo.lifetime(v.id);
      return { v, l, d, odo: lt.km, trips: tmap.get(v.id) ?? 0, range: Math.round((v.model.ratedRangeKm * (v.soh / 100) * l.soc) / 100) };
    });
  }, [repo, tick]);

  const filtered = rows.filter((r) => {
    if (status !== 'all' && r.l.status !== status) return false;
    if (zone !== 'all' && r.v.zoneId !== zone) return false;
    if (battery === 'lt20' && r.l.soc >= 20) return false;
    if (battery === '20to50' && (r.l.soc < 20 || r.l.soc > 50)) return false;
    if (battery === 'gt50' && r.l.soc <= 50) return false;
    if (q.trim()) {
      const s = q.toLowerCase();
      if (!`${r.v.id} ${r.v.registration} ${r.d?.name ?? ''} ${r.v.model.name}`.toLowerCase().includes(s)) return false;
    }
    return true;
  });

  if (!ready) return <PageSkeleton />;
  const raise = (id: string) => {
    sessionStore.set('maint.new', id);
    go('maintenance');
  };

  return (
    <div className="animate-fadein">
      <PageHeader
        title="Vehicle Management"
        subtitle={`${repo.vehicles.length} registered autos. Click any auto to open its full profile.`}
        actions={
          <>
            <Segmented
              size="sm"
              value={view}
              onChange={setView}
              options={[
                { value: 'table', label: <Rows3 className="h-3.5 w-3.5" />, title: 'Table view' },
                { value: 'grid', label: <LayoutGrid className="h-3.5 w-3.5" />, title: 'Grid view' },
              ]}
            />
            <ExportButton
              filename="nura-vehicles.csv"
              rows={() =>
                filtered.map((r) => ({
                  auto_id: r.v.id,
                  registration: r.v.registration,
                  model: r.v.model.name,
                  driver: r.d?.name ?? '',
                  driver_id: r.d?.id ?? '',
                  zone: repo.zoneName(r.v.zoneId),
                  battery_pct: Math.round(r.l.soc),
                  est_range_km: r.range,
                  odometer_km: Math.round(r.odo),
                  todays_trips: r.trips,
                  status: statusLabel[r.l.status],
                  last_active: fmtDate(r.l.lastActiveAt),
                }))
              }
            />
          </>
        }
      />
      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-2 p-4 pb-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Auto ID, registration, driver, model" className={cx(inputCls, 'min-w-[220px] flex-1 sm:max-w-sm')} aria-label="Search vehicles" />
          <Select
            label="Status"
            value={status}
            onChange={setStatus}
            className="w-40"
            options={[{ value: 'all', label: 'All statuses' }, ...(['available', 'on_trip', 'idle', 'charging', 'maintenance', 'offline'] as VehicleStatus[]).map((s) => ({ value: s, label: statusLabel[s] }))]}
          />
          <Select label="Zone" value={zone} onChange={setZone} className="w-40" options={[{ value: 'all', label: 'All zones' }, ...ZONES.map((z) => ({ value: z.id, label: z.name }))]} />
          <Select
            label="Battery"
            value={battery}
            onChange={setBattery}
            className="w-36"
            options={[
              { value: 'all', label: 'Any battery' },
              { value: 'lt20', label: 'Below 20%' },
              { value: '20to50', label: '20–50%' },
              { value: 'gt50', label: 'Above 50%' },
            ]}
          />
          <span className="ml-auto text-xs text-ink-2">{filtered.length} autos</span>
        </div>
        {view === 'table' ? (
          <DataTable
            rows={filtered}
            rowKey={(r) => r.v.id}
            onRowClick={(r) => go(`vehicle-${r.v.id}`)}
            pageSize={15}
            resetKey={`${status}${zone}${battery}${q}`}
            defaultSort={{ key: 'id', dir: 'asc' }}
            columns={[
              { key: 'id', header: 'Auto ID', sort: (r) => r.v.id, render: (r) => <span className="font-semibold text-ink">{r.v.id}</span> },
              { key: 'reg', header: 'Registration', sort: (r) => r.v.registration, render: (r) => <span className="text-ink-2">{r.v.registration}</span> },
              { key: 'model', header: 'Model', sort: (r) => r.v.model.name, render: (r) => r.v.model.name, hideBelow: 'lg' },
              { key: 'drv', header: 'Assigned driver', sort: (r) => r.d?.name ?? '~', render: (r) => (r.d ? <LinkText to={`driver-${r.d.id}`}>{r.d.name}</LinkText> : <span className="text-ink-2">Unassigned</span>) },
              { key: 'zone', header: 'Zone', sort: (r) => r.v.zoneId, render: (r) => repo.zoneName(r.v.zoneId), hideBelow: 'md' },
              { key: 'bat', header: 'Battery', sort: (r) => r.l.soc, render: (r) => <BatteryCell soc={r.l.soc} /> },
              { key: 'range', header: 'Est. range', align: 'right', sort: (r) => r.range, render: (r) => km(r.range), hideBelow: 'md' },
              { key: 'odo', header: 'Odometer', align: 'right', sort: (r) => r.odo, render: (r) => km(r.odo), hideBelow: 'lg' },
              { key: 'trips', header: "Today's trips", align: 'right', sort: (r) => r.trips, render: (r) => num(r.trips) },
              { key: 'st', header: 'Status', sort: (r) => r.l.status, render: (r) => <StatusPill status={r.l.status} /> },
              { key: 'last', header: 'Last active', sort: (r) => r.l.lastActiveAt, render: (r) => <span className="text-ink-2">{r.l.status === 'offline' || r.l.status === 'maintenance' ? ago(r.l.lastActiveAt, repo.now) : 'Now'}</span>, hideBelow: 'md' },
              {
                key: 'act',
                header: 'Actions',
                render: (r) => (
                  <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                    <Button size="sm" variant="ghost" icon={Eye} onClick={() => go(`vehicle-${r.v.id}`)} title="Open profile">
                      View
                    </Button>
                    <Button size="sm" variant="ghost" icon={Wrench} onClick={() => raise(r.v.id)} title="Raise a maintenance ticket">
                      Ticket
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        ) : (
          <div className="grid gap-3 p-4 pt-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {filtered.slice(0, 60).map((r) => (
              <button key={r.v.id} onClick={() => go(`vehicle-${r.v.id}`)} className="rounded-xl border border-line bg-bg-2/60 p-4 text-left transition hover:border-em/40 hover:bg-card-up">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[15px] font-semibold text-ink">{r.v.id}</p>
                    <p className="text-[11px] text-ink-2">{r.v.registration}</p>
                  </div>
                  <StatusPill status={r.l.status} />
                </div>
                <div className="mt-3">
                  <div className="mb-1 flex justify-between text-[11px] text-ink-2">
                    <span>Battery</span>
                    <span className="tabular-nums text-ink">
                      {Math.round(r.l.soc)}% · {km(r.range)}
                    </span>
                  </div>
                  <Meter value={r.l.soc} />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <p className="text-ink-2">Driver</p>
                    <p className="truncate text-ink">{r.d?.name ?? 'Unassigned'}</p>
                  </div>
                  <div>
                    <p className="text-ink-2">Zone</p>
                    <p className="text-ink">{repo.zoneName(r.v.zoneId)}</p>
                  </div>
                  <div>
                    <p className="text-ink-2">Today's trips</p>
                    <p className="text-ink tabular-nums">{r.trips}</p>
                  </div>
                  <div>
                    <p className="text-ink-2">Odometer</p>
                    <p className="text-ink tabular-nums">{km(r.odo)}</p>
                  </div>
                </div>
              </button>
            ))}
            {filtered.length > 60 && <p className="col-span-full py-2 text-center text-xs text-ink-2">Showing the first 60 of {filtered.length}. Use filters or the table view to see more.</p>}
          </div>
        )}
      </Card>
    </div>
  );
}
