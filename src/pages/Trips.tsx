import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useApp, rangeLabel } from '../hooks/useApp';
import { PageHeader } from '../components/layout/PageHeader';
import { DataTable } from '../components/tables/DataTable';
import { Badge, Card, LinkText, MiniStat, PageSkeleton, Select, bookingTone, cx, inputCls, useDelayed } from '../components/common/ui';
import { ExportButton } from '../components/common/ExportButton';
import { ZONES } from '../data/reference';
import { fmtDateTime, inr, km, mins, num, pct, statusLabel } from '../utils/format';
import { go } from '../hooks/useRoute';
import { RangeSwitch } from './shared';
import { sessionStore } from '../components/layout/TopBar';
import type { BookingStatus, CancelReason } from '../types';

const STATUSES: BookingStatus[] = ['requested', 'assigned', 'arriving', 'in_progress', 'completed', 'cancelled', 'failed'];
const REASONS: CancelReason[] = ['Customer changed plans', 'Long pickup ETA', 'Driver asked extra fare', 'Driver refused destination', 'Wrong pickup location', 'Customer not reachable', 'Vehicle issue', 'Road blocked', 'Booked by mistake'];

export function TripsPage() {
  const { repo, tick, range } = useApp();
  const ready = useDelayed();
  const [status, setStatus] = useState<'all' | BookingStatus>('all');
  const [zone, setZone] = useState('all');
  const [reason, setReason] = useState('all');
  const [auto, setAuto] = useState('');
  const [driver, setDriver] = useState('');
  const [customer, setCustomer] = useState(() => sessionStore.peek('trips.customer') ?? '');
  useEffect(() => {
    sessionStore.take('trips.customer');
    const on = () => setCustomer(sessionStore.take('trips.customer') ?? '');
    window.addEventListener('nura:trips-filter', on);
    return () => window.removeEventListener('nura:trips-filter', on);
  }, []);

  // A customer filter (from global search) looks across the whole history, not just the selected period.
  const base = useMemo(() => (customer ? repo.visibleTrips() : repo.tripsIn(range.from, range.to)), [repo, tick, range.from, range.to, customer]);
  const rows = useMemo(() => {
    const a = auto.trim().toLowerCase();
    const dq = driver.trim().toLowerCase();
    return base
      .filter((t) => {
        if (status !== 'all' && t.status !== status) return false;
        if (zone !== 'all' && t.pickupZone !== zone) return false;
        if (reason !== 'all' && t.cancelReason !== reason) return false;
        if (a && !(t.vehicleId ?? '').toLowerCase().includes(a)) return false;
        if (customer && t.customerId !== customer) return false;
        if (dq) {
          const d = repo.driver(t.driverId);
          if (!d || !`${d.name} ${d.id}`.toLowerCase().includes(dq)) return false;
        }
        return true;
      })
      .reverse();
  }, [base, status, zone, reason, auto, driver, customer, repo]);

  if (!ready) return <PageSkeleton />;
  const completed = rows.filter((t) => t.status === 'completed');
  const gbv = completed.reduce((s, t) => s + t.finalFare, 0);
  const cancelled = rows.filter((t) => t.status === 'cancelled').length;
  const live = rows.filter((t) => ['requested', 'assigned', 'arriving', 'in_progress'].includes(t.status)).length;

  return (
    <div className="animate-fadein">
      <PageHeader
        title="Trips & Bookings"
        subtitle={`Every booking in the selected period (${rangeLabel(range)}). Click a row for the full trip record.`}
        actions={
          <>
            <RangeSwitch />
            <ExportButton
              filename="nura-trips.csv"
              rows={() =>
                rows.slice(0, 20000).map((t) => ({
                  booking_id: t.id,
                  trip_id: t.tripId,
                  customer_ref: t.customerId,
                  driver: repo.driver(t.driverId)?.name ?? '',
                  auto_id: t.vehicleId ?? '',
                  booking_time: fmtDateTime(t.requestedAt),
                  pickup: t.pickup.label,
                  pickup_zone: repo.zoneName(t.pickupZone),
                  destination: t.drop.label,
                  estimated_fare: t.estimatedFare,
                  final_fare: t.finalFare,
                  distance_km: t.distanceKm,
                  duration_min: t.durationMin,
                  status: statusLabel[t.status],
                  cancel_reason: t.cancelReason ?? '',
                  cancelled_by: t.cancelledBy ?? '',
                }))
              }
            />
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <MiniStat label="Bookings" value={num(rows.length)} />
        <MiniStat label="Completed" value={num(completed.length)} sub={pct((completed.length / Math.max(1, rows.length)) * 100)} />
        <MiniStat label="Cancelled" value={num(cancelled)} sub={pct((cancelled / Math.max(1, rows.length)) * 100, 1)} />
        <MiniStat label="In progress now" value={num(live)} />
        <MiniStat label="Fares collected" value={inr(gbv)} />
      </div>
      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-2 p-4 pb-3">
          <Select label="Status" value={status} onChange={setStatus} className="w-40" options={[{ value: 'all', label: 'All statuses' }, ...STATUSES.map((s) => ({ value: s, label: statusLabel[s] }))]} />
          <Select label="Zone" value={zone} onChange={setZone} className="w-40" options={[{ value: 'all', label: 'All pickup zones' }, ...ZONES.map((z) => ({ value: z.id, label: z.name }))]} />
          <Select label="Cancellation reason" value={reason} onChange={setReason} className="w-52" options={[{ value: 'all', label: 'Any cancellation reason' }, ...REASONS.map((r) => ({ value: r, label: r }))]} />
          <input value={auto} onChange={(e) => setAuto(e.target.value)} placeholder="Auto ID" className={cx(inputCls, 'w-28')} aria-label="Filter by auto" />
          <input value={driver} onChange={(e) => setDriver(e.target.value)} placeholder="Driver name or ID" className={cx(inputCls, 'w-44')} aria-label="Filter by driver" />
          {customer && (
            <button onClick={() => setCustomer('')} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-em/40 bg-em/10 px-3 text-xs text-em">
              Customer {customer} · all history <X className="h-3 w-3" />
            </button>
          )}
        </div>
        <DataTable
          rows={rows}
          rowKey={(t) => t.id}
          onRowClick={(t) => go(`trip-${t.id}`)}
          pageSize={15}
          searchable
          searchText={(t) => `${t.id} ${t.tripId} ${t.customerId} ${t.pickup.label} ${t.drop.label}`}
          searchPlaceholder="Search booking ID, customer ref, place"
          resetKey={`${status}${zone}${reason}${auto}${driver}${customer}${range.from}`}
          columns={[
            { key: 'id', header: 'Booking ID', sort: (t) => t.requestedAt, render: (t) => <span className="font-medium text-ink">{t.id}</span> },
            { key: 'cust', header: 'Customer ref.', render: (t) => <span className="text-ink-2">{t.customerId}</span>, hideBelow: 'lg' },
            { key: 'drv', header: 'Driver', render: (t) => (t.driverId ? <LinkText to={`driver-${t.driverId}`}>{repo.driver(t.driverId)!.name}</LinkText> : <span className="text-ink-2">—</span>), hideBelow: 'md' },
            { key: 'auto', header: 'Auto', render: (t) => (t.vehicleId ? <LinkText to={`vehicle-${t.vehicleId}`}>{t.vehicleId}</LinkText> : <span className="text-ink-2">—</span>) },
            { key: 'at', header: 'Booking time', sort: (t) => t.requestedAt, render: (t) => fmtDateTime(t.requestedAt) },
            { key: 'p', header: 'Pickup', render: (t) => t.pickup.label, hideBelow: 'lg' },
            { key: 'd', header: 'Destination', render: (t) => t.drop.label, hideBelow: 'lg' },
            { key: 'est', header: 'Est. fare', align: 'right', sort: (t) => t.estimatedFare, render: (t) => inr(t.estimatedFare), hideBelow: 'md' },
            { key: 'fin', header: 'Final fare', align: 'right', sort: (t) => t.finalFare, render: (t) => (t.finalFare ? inr(t.finalFare) : <span className="text-ink-2">—</span>) },
            { key: 'km', header: 'Distance', align: 'right', sort: (t) => t.distanceKm, render: (t) => km(t.distanceKm), hideBelow: 'md' },
            { key: 'dur', header: 'Duration', align: 'right', sort: (t) => t.durationMin, render: (t) => (t.durationMin ? mins(t.durationMin) : '—'), hideBelow: 'lg' },
            { key: 'st', header: 'Status', sort: (t) => t.status, render: (t) => <Badge tone={bookingTone(t.status)}>{statusLabel[t.status]}</Badge> },
          ]}
        />
      </Card>
    </div>
  );
}
