import { useMemo, useState } from 'react';
import { Eye, Star } from 'lucide-react';
import { useApp, rangeLabel } from '../hooks/useApp';
import { PageHeader } from '../components/layout/PageHeader';
import { DataTable } from '../components/tables/DataTable';
import { Avatar, Badge, Button, Card, LinkText, PageSkeleton, Select, cx, inputCls, useDelayed, type Tone } from '../components/common/ui';
import { ExportButton } from '../components/common/ExportButton';
import { ZONES } from '../data/reference';
import { hrs, inr, maskPhone, num } from '../utils/format';
import { go } from '../hooks/useRoute';
import { RangeSwitch } from './shared';
import type { Driver } from '../types';
import type { Repo } from '../services/repo';

export function driverStatus(repo: Repo, d: Driver): { label: string; tone: Tone } {
  if (d.employment === 'On leave') return { label: 'On leave', tone: 'amber' };
  if (!d.vehicleId) return { label: 'No auto', tone: 'grey' };
  const l = repo.liveById(d.vehicleId);
  if (l.status === 'maintenance') return { label: 'Auto in service', tone: 'red' };
  if (l.status === 'offline') return { label: 'Off shift', tone: 'grey' };
  if (l.status === 'on_trip') return { label: 'On trip', tone: 'blue' };
  if (l.status === 'charging') return { label: 'Charging', tone: 'orange' };
  return { label: l.status === 'idle' ? 'On shift · idle' : 'On shift · available', tone: 'green' };
}

export function DriversPage() {
  const { repo, tick, range, can } = useApp();
  const ready = useDelayed();
  const [zone, setZone] = useState('all');
  const [st, setSt] = useState('all');
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const lb = repo.driverLeaderboard(range.from, range.to);
    return lb.map((r) => ({ ...r, status: driverStatus(repo, r.driver) }));
  }, [repo, tick, range.from, range.to]);
  const filtered = rows.filter((r) => {
    if (zone !== 'all' && r.driver.zoneId !== zone) return false;
    if (st !== 'all' && r.status.label.split(' ·')[0] !== st) return false;
    if (q && !`${r.driver.name} ${r.driver.id} ${r.driver.vehicleId}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  if (!ready) return <PageSkeleton />;
  const rl = rangeLabel(range);
  return (
    <div className="animate-fadein">
      <PageHeader
        title="Driver Management"
        subtitle={`${repo.drivers.length} drivers. Trips, hours and earnings below are for: ${rl}.`}
        actions={
          <>
            <RangeSwitch />
            <ExportButton
              filename="nura-drivers.csv"
              rows={() =>
                filtered.map((r) => ({
                  driver_id: r.driver.id,
                  name: r.driver.name,
                  auto: r.driver.vehicleId ?? '',
                  zone: repo.zoneName(r.driver.zoneId),
                  phone: can('viewContacts') ? r.driver.phone : maskPhone(r.driver.phone),
                  status: r.status.label,
                  trips: r.trips,
                  hours: Math.round(r.hours * 10) / 10,
                  earnings_inr: Math.round(r.earnings),
                  rating: r.rating ? r.rating.toFixed(2) : '',
                }))
              }
            />
          </>
        }
      />
      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-2 p-4 pb-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, driver ID, auto" className={cx(inputCls, 'min-w-[220px] flex-1 sm:max-w-sm')} aria-label="Search drivers" />
          <Select label="Zone" value={zone} onChange={setZone} className="w-40" options={[{ value: 'all', label: 'All zones' }, ...ZONES.map((z) => ({ value: z.id, label: z.name }))]} />
          <Select
            label="Status"
            value={st}
            onChange={setSt}
            className="w-44"
            options={['all', 'On shift', 'On trip', 'Charging', 'Off shift', 'On leave', 'Auto in service'].map((x) => ({ value: x, label: x === 'all' ? 'All statuses' : x }))}
          />
          <span className="ml-auto text-xs text-ink-2">{filtered.length} drivers · phone numbers are masked{can('viewContacts') ? ' (open a profile to reveal)' : ' for your role'}</span>
        </div>
        <DataTable
          rows={filtered}
          rowKey={(r) => r.driver.id}
          onRowClick={(r) => go(`driver-${r.driver.id}`)}
          pageSize={15}
          resetKey={`${zone}${st}${q}`}
          defaultSort={{ key: 'trips', dir: 'desc' }}
          columns={[
            { key: 'id', header: 'Driver ID', sort: (r) => r.driver.id, render: (r) => <span className="text-ink-2">{r.driver.id}</span>, hideBelow: 'md' },
            {
              key: 'name',
              header: 'Driver',
              sort: (r) => r.driver.name,
              render: (r) => (
                <span className="flex items-center gap-2.5">
                  <Avatar name={r.driver.name} size={28} />
                  <span className="font-medium text-ink">{r.driver.name}</span>
                </span>
              ),
            },
            { key: 'auto', header: 'Assigned auto', sort: (r) => r.driver.vehicleId ?? '', render: (r) => (r.driver.vehicleId ? <LinkText to={`vehicle-${r.driver.vehicleId}`}>{r.driver.vehicleId}</LinkText> : '—') },
            { key: 'zone', header: 'Zone', sort: (r) => r.driver.zoneId, render: (r) => repo.zoneName(r.driver.zoneId), hideBelow: 'lg' },
            { key: 'phone', header: 'Phone', render: (r) => <span className="text-ink-2 tabular-nums">{maskPhone(r.driver.phone)}</span>, hideBelow: 'lg' },
            { key: 'st', header: 'Current status', sort: (r) => r.status.label, render: (r) => <Badge tone={r.status.tone}>{r.status.label}</Badge> },
            { key: 'trips', header: 'Trips', align: 'right', sort: (r) => r.trips, render: (r) => num(r.trips) },
            { key: 'hrs', header: 'Working hours', align: 'right', sort: (r) => r.hours, render: (r) => hrs(r.hours), hideBelow: 'md' },
            { key: 'earn', header: 'Earnings', align: 'right', sort: (r) => r.earnings, render: (r) => inr(r.earnings) },
            {
              key: 'rating',
              header: 'Rating',
              align: 'right',
              sort: (r) => r.rating,
              render: (r) =>
                r.rating ? (
                  <span className="inline-flex items-center gap-1">
                    <Star className="h-3 w-3 fill-warn text-warn" />
                    {r.rating.toFixed(2)}
                  </span>
                ) : (
                  <span className="text-ink-2">—</span>
                ),
            },
            {
              key: 'act',
              header: 'Actions',
              render: (r) => (
                <Button size="sm" variant="ghost" icon={Eye} onClick={() => go(`driver-${r.driver.id}`)}>
                  Profile
                </Button>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
