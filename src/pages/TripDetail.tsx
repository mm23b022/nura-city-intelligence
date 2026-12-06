import { ArrowLeft, Ban, CheckCircle2, Circle, FileAudio, Lock, MessageSquareQuote, Star } from 'lucide-react';
import { useApp } from '../hooks/useApp';
import { Badge, Button, Card, DL, DemoTag, Empty, LinkText, PageSkeleton, bookingTone, cx, useDelayed } from '../components/common/ui';
import { CityMap } from '../components/maps/CityMap';
import { fmtDateTime, fmtTime, inr, km, mins, statusLabel } from '../utils/format';
import { go } from '../hooks/useRoute';
import { partyLabel } from '../services/repo';
import { ASSUMPTIONS } from '../data/reference';

export function TripDetail({ id }: { id: string }) {
  const { repo, can, user } = useApp();
  const ready = useDelayed(200);
  const t = repo.trip(id);
  if (!t)
    return (
      <Card>
        <Empty title={`No booking found with ID “${id}”`} action={<Button onClick={() => go('trips')}>Back to trips</Button>} />
      </Card>
    );
  if (!ready) return <PageSkeleton />;
  const v = t.vehicleId ? repo.vehicle(t.vehicleId) : null;
  const d = repo.driver(t.driverId);
  const calls = repo.calls().filter((c) => c.bookingId === t.id);
  const complaints = repo.complaints().filter((c) => c.bookingId === t.id);
  const steps: { label: string; at: number | null; done: boolean; bad?: boolean }[] = [
    { label: 'Booking requested', at: t.requestedAt, done: true },
    { label: t.status === 'failed' ? 'No auto available nearby' : 'Auto assigned', at: t.assignedAt ?? (t.status === 'failed' ? t.endedAt : null), done: t.assignedAt != null || t.status === 'failed', bad: t.status === 'failed' },
    { label: 'Driver arrived at pickup', at: t.arrivedAt, done: t.arrivedAt != null && t.arrivedAt <= repo.now },
    { label: 'Trip started', at: t.startedAt, done: t.startedAt != null && t.startedAt <= repo.now },
    t.status === 'cancelled'
      ? { label: `Cancelled · ${t.cancelReason}`, at: t.endedAt, done: true, bad: true }
      : { label: 'Trip completed', at: t.status === 'completed' ? t.endedAt : null, done: t.status === 'completed' },
  ];
  const fareTotal = t.fare.base + t.fare.distance + t.fare.waiting - t.fare.discount;

  return (
    <div className="animate-fadein">
      <button onClick={() => go('trips')} className="mb-4 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-em">
        <ArrowLeft className="h-3.5 w-3.5" /> All trips
      </button>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-ink">{t.id}</h1>
            <Badge tone={bookingTone(t.status)}>{statusLabel[t.status]}</Badge>
            <DemoTag />
          </div>
          <p className="mt-1 text-sm text-ink-2">
            Trip {t.tripId} · customer {t.customerId} · booked {fmtDateTime(t.requestedAt)}
          </p>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title="Route" sub={`${t.pickup.label} → ${t.drop.label} · ${km(t.distanceKm)}${t.status === 'completed' ? '' : ' (planned)'}`}>
            <CityMap
              className="h-[360px]"
              lines={[{ pts: [[t.pickup.lat, t.pickup.lng], [t.drop.lat, t.drop.lng]], color: t.status === 'completed' ? '#00D084' : '#5E6E65', dashed: t.status !== 'completed' }]}
              points={[
                { lat: t.pickup.lat, lng: t.pickup.lng, color: '#60A5FA', tip: `Pickup · ${t.pickup.label}`, r: 7 },
                { lat: t.drop.lat, lng: t.drop.lng, color: '#00D084', tip: `Drop · ${t.drop.label}`, r: 7 },
              ]}
              fit={[
                [t.pickup.lat, t.pickup.lng],
                [t.drop.lat, t.drop.lng],
              ]}
            />
            <p className="mt-2 text-[11px] text-ink-2">Straight line between pickup and drop. The demo does not store the driven route.</p>
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            <Card title="Booking information">
              <DL
                cols={1}
                items={[
                  ['Pickup', `${t.pickup.label}, ${repo.zoneName(t.pickupZone)}`],
                  ['Destination', `${t.drop.label}, ${repo.zoneName(t.dropZone)}`],
                  ['Distance', km(t.distanceKm)],
                  ['Duration', t.durationMin ? mins(t.durationMin) : '—'],
                  ['Pickup wait', t.pickupWaitMin ? mins(t.pickupWaitMin) : '—'],
                  ['Assigned auto', v ? <LinkText to={`vehicle-${v.id}`}>{`${v.id} · ${v.registration}`}</LinkText> : '—'],
                  ['Assigned driver', d ? <LinkText to={`driver-${d.id}`}>{d.name}</LinkText> : '—'],
                ]}
              />
            </Card>
            <Card title="Booking timeline">
              <ol className="space-y-3">
                {steps.map((s) => (
                  <li key={s.label} className="flex items-start gap-3">
                    {s.bad ? <Ban className="mt-0.5 h-4 w-4 shrink-0 text-err" /> : s.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-em" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-ink-2/40" />}
                    <div>
                      <p className={cx('text-[13px]', s.done ? 'text-ink' : 'text-ink-2')}>{s.label}</p>
                      <p className="text-[11px] text-ink-2">{s.at && s.at <= repo.now ? fmtTime(s.at) : s.done ? '—' : 'pending'}</p>
                    </div>
                  </li>
                ))}
              </ol>
              {t.status === 'cancelled' && (
                <p className="mt-3 rounded-lg border border-line bg-bg-2/60 p-2.5 text-[11px] text-ink-2">
                  Cancel pressed by: <span className="text-ink">{partyLabel(t.cancelledBy)}</span>. This is who pressed the button, not necessarily who caused it — see call analysis below.
                </p>
              )}
            </Card>
          </div>
        </div>
        <div className="space-y-4">
          <Card title="Fare breakdown">
            {t.status === 'completed' ? (
              <div className="space-y-2 text-[13px]">
                {[
                  [`Base fare (first ${ASSUMPTIONS.baseKm} km)`, t.fare.base],
                  [`Distance (₹${ASSUMPTIONS.perKm}/km)`, t.fare.distance],
                  ['Waiting charge', t.fare.waiting],
                  ['Discount', -t.fare.discount],
                ].map(([k, val]) => (
                  <div key={k as string} className="flex justify-between">
                    <span className="text-ink-2">{k}</span>
                    <span className="tabular-nums text-ink">{inr(val as number)}</span>
                  </div>
                ))}
                {fareTotal < 30 && (
                  <div className="flex justify-between">
                    <span className="text-ink-2">Minimum fare adjustment</span>
                    <span className="tabular-nums text-ink">{inr(30 - fareTotal)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-line pt-2 font-semibold">
                  <span className="text-ink">Final fare</span>
                  <span className="tabular-nums text-em">{inr(t.finalFare)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-ink-2">Estimated at booking</span>
                  <span className="tabular-nums text-ink-2">{inr(t.estimatedFare)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-ink-2">Driver share / NURA share</span>
                  <span className="tabular-nums text-ink-2">
                    {inr(t.finalFare * ASSUMPTIONS.driverShare)} / {inr(t.finalFare * (1 - ASSUMPTIONS.driverShare))}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-[13px] text-ink-2">Estimated fare {inr(t.estimatedFare)}. No fare charged.</p>
            )}
          </Card>
          <Card title="Payment">
            <DL
              cols={1}
              items={[
                ['Method', t.payment.method],
                ['Status', <Badge key="s" tone={t.payment.status === 'Paid' ? 'green' : t.payment.status === 'Refunded' ? 'blue' : 'grey'}>{t.payment.status}</Badge>],
                ...(t.payment.refund ? ([['Refund', inr(t.payment.refund)]] as [string, string][]) : []),
              ]}
            />
          </Card>
          <Card title="Customer feedback">
            {t.rating ? (
              <div>
                <div className="flex gap-0.5">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Star key={i} className={cx('h-4 w-4', i <= t.rating! ? 'fill-warn text-warn' : 'text-ink-2/30')} />
                  ))}
                </div>
                {t.feedback && (
                  <p className="mt-2 flex gap-2 text-[13px] text-ink">
                    <MessageSquareQuote className="h-4 w-4 shrink-0 text-ink-2" />“{t.feedback}”
                  </p>
                )}
              </div>
            ) : (
              <p className="text-[13px] text-ink-2">No rating given.</p>
            )}
            {complaints.map((c) => (
              <p key={c.id} className="mt-3 rounded-lg border border-warn/20 bg-warn/[0.06] p-2.5 text-xs text-ink">
                Complaint {c.id}: {c.category} · {c.status}
              </p>
            ))}
          </Card>
          <Card title="Call recordings" sub="Visible to roles allowed to hear recordings">
            {!calls.length ? (
              <p className="text-[13px] text-ink-2">No analysed call linked to this booking.</p>
            ) : !can('playRecordings') ? (
              <p className="flex items-center gap-2 text-[13px] text-ink-2">
                <Lock className="h-4 w-4" /> Your role ({user.role}) cannot access call recordings.
              </p>
            ) : (
              calls.map((c) => (
                <button key={c.id} onClick={() => go(`call-${c.id}`)} className="flex w-full items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-left hover:border-em/40">
                  <FileAudio className="h-5 w-5 text-em" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] text-ink">
                      {c.id} · {c.rootCause}
                    </span>
                    <span className="block text-[11px] text-ink-2">
                      {c.recordingRef} · caused by {partyLabel(c.review.finalCause ?? c.causedBy)} · {c.review.status}
                    </span>
                  </span>
                </button>
              ))
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
