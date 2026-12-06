// Repository: the single place pages get data from.
// Today it reads the in-browser synthetic dataset. To connect real NURA systems, implement the same methods
// over HTTP (see services/README.md and server/index.ts) — pages do not need to change.

import { generate, type Dataset, type Shift } from '../data/generate';
import { ZONES, ZONE_BY_ID, ASSUMPTIONS, CHARGING_HUBS } from '../data/reference';
import type {
  AdminUser,
  AuditLog,
  BookingStatus,
  CallAnalysis,
  ChargingSession,
  Complaint,
  DateRange,
  Driver,
  MaintenanceTicket,
  OpsAlert,
  Party,
  Trip,
  Vehicle,
  VehicleLive,
  VehicleStatus,
} from '../types';
import { DAY, HOUR, dayStart, fmtDate, istHour } from '../utils/format';

const MIN = 60_000;

function lowerBound(arr: { requestedAt: number }[], t: number) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (arr[m].requestedAt < t) lo = m + 1;
    else hi = m;
  }
  return lo;
}

export interface Bucket {
  key: number; // bucket start ms
  requests: number;
  completed: number;
  cancelled: number;
  failed: number;
  gbv: number;
  km: number;
  waitSum: number;
  waitN: number;
  busyMin: number;
  refunds: number;
}
const emptyBucket = (key: number): Bucket => ({ key, requests: 0, completed: 0, cancelled: 0, failed: 0, gbv: 0, km: 0, waitSum: 0, waitN: 0, busyMin: 0, refunds: 0 });

export interface Summary extends Bucket {
  shiftMin: number;
  chargeKwh: number;
  chargeCost: number;
  maintCost: number;
  fixedCost: number;
  companyRevenue: number;
  driverPayout: number;
  opCost: number;
  utilisation: number; // 0–1
  avgWait: number;
  cancelRate: number; // of requests
  vehicleDays: number;
  ratingsSum: number;
  ratingsN: number;
}

export const ADMINS: AdminUser[] = [
  { id: 'U-01', name: 'Kaarthik V.', email: 'kaarthik@nura.example', role: 'Founder / Super Admin', lastActiveAt: 0, active: true },
  { id: 'U-02', name: 'Arjun M.', email: 'arjun@nura.example', role: 'Operations Manager', lastActiveAt: 0, active: true },
  { id: 'U-03', name: 'Nithya K.', email: 'nithya@nura.example', role: 'Fleet Manager', lastActiveAt: 0, active: true },
  { id: 'U-04', name: 'Rahul S.', email: 'rahul@nura.example', role: 'Finance Manager', lastActiveAt: 0, active: true },
  { id: 'U-05', name: 'Prakash T.', email: 'prakash@nura.example', role: 'Maintenance Manager', lastActiveAt: 0, active: true },
  { id: 'U-06', name: 'Priya S.', email: 'priya@nura.example', role: 'Customer Support', lastActiveAt: 0, active: true },
  { id: 'U-07', name: 'Divya R.', email: 'divya@nura.example', role: 'Customer Support', lastActiveAt: 0, active: true },
  { id: 'U-08', name: 'Hari P.', email: 'hari@nura.example', role: 'Read-only Analyst', lastActiveAt: 0, active: true },
  { id: 'U-09', name: 'Sneha L.', email: 'sneha@nura.example', role: 'Read-only Analyst', lastActiveAt: 0, active: false },
];

export class Repo {
  d: Dataset;
  now: number;
  vehiclesById = new Map<string, Vehicle>();
  driversById = new Map<string, Driver>();
  tripsByVehicle = new Map<string, Trip[]>();
  tripsByDriver = new Map<string, Trip[]>();
  tripsById = new Map<string, Trip>();
  chargingByVehicle = new Map<string, ChargingSession[]>();
  ticketsByVehicle = new Map<string, MaintenanceTicket[]>();
  shiftsByDriver = new Map<string, Shift[]>();
  shiftsByVehicle = new Map<string, Shift[]>();
  audit: AuditLog[] = [];
  readAlerts = new Set<string>();
  private cache = new Map<string, unknown>();
  version = 0;

  constructor(now = Date.now()) {
    this.now = now;
    this.d = generate(now);
    const d = this.d;
    for (const v of d.vehicles) this.vehiclesById.set(v.id, v);
    for (const dr of d.drivers) this.driversById.set(dr.id, dr);
    for (const t of d.trips) {
      this.tripsById.set(t.id, t);
      this.tripsById.set(t.tripId, t);
      if (t.vehicleId) push(this.tripsByVehicle, t.vehicleId, t);
      if (t.driverId) push(this.tripsByDriver, t.driverId, t);
    }
    for (const c of d.charging) push(this.chargingByVehicle, c.vehicleId, c);
    for (const t of d.tickets) push(this.ticketsByVehicle, t.vehicleId, t);
    for (const s of d.shifts) {
      push(this.shiftsByDriver, s.driverId, s);
      push(this.shiftsByVehicle, s.vehicleId, s);
    }
    for (const arr of d.soc.values()) arr.sort((a, b) => a.t - b.t);
    ADMINS.forEach((a, i) => (a.lastActiveAt = now - (i * 37 + 5) * MIN));
    this.seedAudit();
  }

  private memo<T>(key: string, fn: () => T): T {
    const k = `${this.version}|${this.now}|${key}`;
    if (this.cache.has(k)) return this.cache.get(k) as T;
    const v = fn();
    if (this.cache.size > 400) this.cache.clear();
    this.cache.set(k, v);
    return v;
  }

  /** Move the simulated clock forward (Refresh button / live tick). */
  refresh(now = Date.now()) {
    this.now = Math.max(this.now, now);
    this.cache.clear();
  }
  bump() {
    this.version++;
    this.cache.clear();
  }

  // ---------------- Entities ----------------
  get vehicles() {
    return this.d.vehicles;
  }
  get drivers() {
    return this.d.drivers;
  }
  get zones() {
    return ZONES;
  }
  vehicle(id: string) {
    return this.vehiclesById.get(id);
  }
  driver(id: string | null | undefined) {
    return id ? this.driversById.get(id) : undefined;
  }
  zoneName(id: string) {
    return ZONE_BY_ID[id]?.name ?? id;
  }

  // ---------------- Trips as of "now" ----------------
  /** A trip as it looks at the current time (in-flight trips get a live status). */
  asOfNow(t: Trip): Trip {
    const n = this.now;
    if ((t.endedAt ?? 0) <= n) return t;
    let status: BookingStatus;
    if (t.status === 'failed') status = 'requested';
    else if (t.assignedAt == null || n < t.assignedAt) status = 'requested';
    else if (t.startedAt == null || n < t.startedAt) status = t.arrivedAt != null && n >= t.arrivedAt ? 'arriving' : 'assigned';
    else status = 'in_progress';
    return { ...t, status, finalFare: 0, cancelReason: undefined, cancelledBy: undefined, rating: undefined, feedback: undefined, payment: { ...t.payment, status: 'Pending' } };
  }

  /** All bookings requested up to now (sorted by time). */
  visibleTrips(): Trip[] {
    return this.memo('visible', () => {
      const all = this.d.trips;
      const end = lowerBound(all, this.now + 1);
      const out = all.slice(0, end);
      for (let i = out.length - 1; i >= 0 && i > out.length - 4000; i--) {
        const t = out[i];
        if ((t.endedAt ?? 0) > this.now) out[i] = this.asOfNow(t);
      }
      return out;
    });
  }
  tripsIn(from: number, to: number) {
    const v = this.visibleTrips();
    return v.slice(lowerBound(v, from), lowerBound(v, to));
  }
  trip(id: string) {
    const t = this.tripsById.get(id);
    if (!t || t.requestedAt > this.now) return undefined;
    return this.asOfNow(t);
  }
  vehicleTrips(id: string) {
    return (this.tripsByVehicle.get(id) ?? []).filter((t) => t.requestedAt <= this.now).map((t) => this.asOfNow(t));
  }
  driverTrips(id: string) {
    return (this.tripsByDriver.get(id) ?? []).filter((t) => t.requestedAt <= this.now).map((t) => this.asOfNow(t));
  }
  chargingFor(id: string) {
    return (this.chargingByVehicle.get(id) ?? []).filter((c) => c.startAt <= this.now).map((c) => (c.endAt && c.endAt > this.now ? { ...c, endAt: null } : c));
  }
  chargingIn(from: number, to: number) {
    return this.memo(`ch|${from}|${to}`, () =>
      this.d.charging.filter((c) => c.startAt >= from && c.startAt < to && c.startAt <= this.now).map((c) => (c.endAt && c.endAt > this.now ? { ...c, endAt: null } : c)),
    );
  }
  /** Tickets reported so far, plus services scheduled from the dashboard for a future date. */
  tickets() {
    return this.d.tickets.filter((t) => t.reportedAt <= this.now || t.scheduled);
  }
  ticketsFor(id: string) {
    return (this.ticketsByVehicle.get(id) ?? []).filter((t) => t.reportedAt <= this.now || t.scheduled);
  }
  /** A ticket that takes the auto off the road right now. */
  openTicket(id: string) {
    return (this.ticketsByVehicle.get(id) ?? []).find((t) => t.reportedAt <= this.now && (t.completedAt == null || t.completedAt > this.now));
  }
  shiftsFor(driverId: string) {
    return (this.shiftsByDriver.get(driverId) ?? []).filter((s) => s.start <= this.now);
  }
  vehicleShifts(id: string) {
    return (this.shiftsByVehicle.get(id) ?? []).filter((s) => s.start <= this.now);
  }
  complaints(): Complaint[] {
    return this.d.complaints.filter((c) => c.raisedAt <= this.now);
  }
  calls(): CallAnalysis[] {
    return this.d.calls.filter((c) => c.analysedAt <= this.now);
  }
  lastService(id: string) {
    return this.d.lastService.get(id) ?? 0;
  }
  nextServiceDue(id: string) {
    return this.lastService(id) + 90 * DAY;
  }

  /** Lifetime odometer and trip count (pre-history baseline + trips in the demo window). */
  lifetime(id: string) {
    const all = this.memo('lifetime', () => {
      const m = new Map<string, { km: number; trips: number }>();
      for (const v of this.d.vehicles) m.set(v.id, { km: v.baseOdometerKm, trips: v.baseLifetimeTrips });
      for (const t of this.visibleTrips()) {
        if (!t.vehicleId || t.status !== 'completed') continue;
        const r = m.get(t.vehicleId)!;
        r.km += t.distanceKm * 1.18; // + empty running to pickups
        r.trips++;
      }
      return m;
    });
    return all.get(id) ?? { km: 0, trips: 0 };
  }
  downtimeHours(id: string) {
    return this.ticketsFor(id).reduce((a, t) => a + (t.completedAt && t.completedAt <= this.now ? t.downtimeHours : (this.now - t.reportedAt) / HOUR), 0);
  }

  // ---------------- Live fleet state ----------------
  socAt(id: string, t = this.now) {
    const arr = this.d.soc.get(id);
    if (!arr || !arr.length) return 80;
    let lo = 0;
    let hi = arr.length - 1;
    if (t <= arr[0].t) return arr[0].soc;
    if (t >= arr[hi].t) return arr[hi].soc;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (arr[m].t <= t) lo = m;
      else hi = m;
    }
    const a = arr[lo];
    const b = arr[hi];
    return Math.round((a.soc + ((b.soc - a.soc) * (t - a.t)) / Math.max(1, b.t - a.t)) * 10) / 10;
  }
  socTrace(id: string, from: number, to = this.now) {
    return (this.d.soc.get(id) ?? []).filter((p) => p.t >= from && p.t <= to);
  }

  live(): VehicleLive[] {
    return this.memo('live', () => this.d.vehicles.map((v) => this.liveOne(v)));
  }
  liveById(id: string) {
    return this.live().find((l) => l.id === id)!;
  }

  private liveOne(v: Vehicle): VehicleLive {
    const n = this.now;
    const trips = this.tripsByVehicle.get(v.id) ?? [];
    // last trip requested before now
    let i = trips.length - 1;
    while (i >= 0 && trips[i].requestedAt > n) i--;
    const cur = i >= 0 && (trips[i].endedAt ?? 0) > n ? trips[i] : null;
    const prev = cur ? trips[i - 1] : i >= 0 ? trips[i] : null;
    const ch = (this.chargingByVehicle.get(v.id) ?? []).filter((c) => c.startAt <= n);
    const lastCh = ch[ch.length - 1];
    const charging = lastCh && (lastCh.endAt ?? Infinity) > n;
    const sh = (this.shiftsByVehicle.get(v.id) ?? []).filter((s) => s.start <= n);
    const shift = sh[sh.length - 1];
    const onShift = !!shift && shift.end >= n;
    const lastTripEnd = prev?.endedAt ?? 0;
    const lastActiveAt = Math.max(lastTripEnd, lastCh?.endAt && lastCh.endAt <= n ? lastCh.endAt : 0, shift ? Math.min(shift.end, n) : 0, v.commissionedAt);
    const z = ZONE_BY_ID[v.zoneId];
    let pos = prev ? (prev.status === 'completed' ? prev.drop : prev.pickup) : { lat: z.lat + jitter(v.id, 1), lng: z.lng + jitter(v.id, 2) };
    let status: VehicleStatus;
    if (this.openTicket(v.id)) {
      status = 'maintenance';
      pos = { lat: 13.0103 + jitter(v.id, 3) * 0.2, lng: 80.2125 + jitter(v.id, 4) * 0.2 }; // workshop area (illustrative)
    } else if (cur && cur.assignedAt != null && n >= cur.assignedAt) {
      status = 'on_trip';
      if (cur.startedAt && n >= cur.startedAt && cur.status === 'completed') pos = lerp(cur.pickup, cur.drop, (n - cur.startedAt) / Math.max(1, (cur.endedAt ?? n) - cur.startedAt));
      else pos = lerp(pos, cur.pickup, Math.min(1, (n - cur.assignedAt) / Math.max(1, ((cur.arrivedAt ?? cur.endedAt ?? n) as number) - cur.assignedAt)));
    } else if (charging) {
      status = 'charging';
      const hub = CHARGING_HUBS.find((h) => h.name === lastCh.location);
      const hz = ZONE_BY_ID[hub?.zoneId ?? v.zoneId];
      pos = { lat: hz.lat + jitter(v.id, 5) * 0.15, lng: hz.lng + jitter(v.id, 6) * 0.15 };
    } else if (onShift) {
      status = n - lastTripEnd > 35 * MIN && lastTripEnd > 0 ? 'idle' : 'available';
    } else status = 'offline';
    return { id: v.id, status, lat: pos.lat, lng: pos.lng, soc: this.socAt(v.id), updatedAt: status === 'offline' ? lastActiveAt : n - (hash(v.id) % 50) * 1000, tripId: cur && status === 'on_trip' ? cur.id : null, lastActiveAt: status === 'offline' || status === 'maintenance' ? lastActiveAt : n };
  }

  statusCounts() {
    return this.memo('counts', () => {
      const c: Record<VehicleStatus, number> = { available: 0, on_trip: 0, idle: 0, charging: 0, maintenance: 0, offline: 0 };
      for (const l of this.live()) c[l.status]++;
      return c;
    });
  }

  // ---------------- Aggregation ----------------
  /** Buckets of trip metrics between from and to. `size` in ms (HOUR or DAY). */
  buckets(from: number, to: number, size: number, filter?: (t: Trip) => boolean, filterKey = ''): Bucket[] {
    if (filter && !filterKey) filterKey = Math.random().toString(36); // unkeyed filters are not cached
    return this.memo(`b|${from}|${to}|${size}|${filterKey}`, () => {
      const base = size === DAY ? dayStart(from) : Math.floor(from / size) * size;
      const n = Math.max(1, Math.ceil((to - base) / size));
      const out = Array.from({ length: n }, (_, i) => emptyBucket(base + i * size));
      for (const t of this.tripsIn(from, to)) {
        if (filter && !filter(t)) continue;
        const b = out[Math.floor((t.requestedAt - base) / size)];
        if (!b) continue;
        addTrip(b, t);
      }
      return out;
    });
  }

  summary(from: number, to: number, opts: { vehicleId?: string; driverId?: string; zoneId?: string } = {}): Summary {
    return this.memo(`s|${from}|${to}|${opts.vehicleId}|${opts.driverId}|${opts.zoneId}`, () => {
      const b = emptyBucket(from);
      let ratingsSum = 0;
      let ratingsN = 0;
      const trips = opts.vehicleId ? this.vehicleTrips(opts.vehicleId).filter((t) => t.requestedAt >= from && t.requestedAt < to) : opts.driverId ? this.driverTrips(opts.driverId).filter((t) => t.requestedAt >= from && t.requestedAt < to) : this.tripsIn(from, to);
      for (const t of trips) {
        if (opts.zoneId && t.pickupZone !== opts.zoneId) continue;
        addTrip(b, t);
        if (t.rating) {
          ratingsSum += t.rating;
          ratingsN++;
        }
      }
      // shift minutes (capped at now)
      let shiftMin = 0;
      const vehiclesInZone = opts.zoneId ? new Set(this.d.vehicles.filter((v) => v.zoneId === opts.zoneId).map((v) => v.id)) : null;
      for (const s of this.d.shifts) {
        if (s.end < from || s.start >= to || s.start > this.now) continue;
        if (opts.vehicleId && s.vehicleId !== opts.vehicleId) continue;
        if (opts.driverId && s.driverId !== opts.driverId) continue;
        if (vehiclesInZone && !vehiclesInZone.has(s.vehicleId)) continue;
        shiftMin += shiftMinutes(s, from, to, this.now);
      }
      let chargeKwh = 0;
      let chargeCost = 0;
      for (const c of this.chargingIn(from, to)) {
        if (opts.vehicleId && c.vehicleId !== opts.vehicleId) continue;
        if (opts.driverId) {
          const dv = this.driver(opts.driverId)?.vehicleId;
          if (c.vehicleId !== dv) continue;
        }
        if (vehiclesInZone && !vehiclesInZone.has(c.vehicleId)) continue;
        const frac = c.endAt == null ? 0.5 : 1;
        chargeKwh += c.energyKwh * frac;
        chargeCost += c.cost * frac;
      }
      let maintCost = 0;
      for (const t of this.d.tickets) {
        if (t.completedAt == null || t.completedAt < from || t.completedAt >= to || t.completedAt > this.now) continue;
        if (opts.vehicleId && t.vehicleId !== opts.vehicleId) continue;
        if (vehiclesInZone && !vehiclesInZone.has(t.vehicleId)) continue;
        if (opts.driverId) continue;
        maintCost += t.cost;
      }
      const days = Math.max(0, (Math.min(to, this.now) - from) / DAY);
      const nVeh = opts.vehicleId ? 1 : vehiclesInZone ? vehiclesInZone.size : opts.driverId ? 0 : this.d.vehicles.length;
      const fixedCost = days * nVeh * ASSUMPTIONS.fixedCostPerVehicleDay;
      const companyRevenue = b.gbv * (1 - ASSUMPTIONS.driverShare) - b.refunds;
      const driverPayout = b.gbv * ASSUMPTIONS.driverShare;
      return {
        ...b,
        shiftMin,
        chargeKwh,
        chargeCost,
        maintCost,
        fixedCost,
        companyRevenue,
        driverPayout,
        opCost: chargeCost + maintCost + fixedCost,
        utilisation: shiftMin > 0 ? Math.min(1, b.busyMin / shiftMin) : 0,
        avgWait: b.waitN ? b.waitSum / b.waitN : 0,
        cancelRate: b.requests ? b.cancelled / b.requests : 0,
        vehicleDays: days * nVeh,
        ratingsSum,
        ratingsN,
      };
    });
  }

  /** Daily on-shift utilisation for the whole fleet (or one zone). */
  dailyUtilisation(from: number, to: number) {
    return this.memo(`du|${from}|${to}`, () => {
      const base = dayStart(from);
      const n = Math.ceil((to - base) / DAY);
      const shiftMin = new Array(n).fill(0);
      for (const s of this.d.shifts) {
        if (s.start < base || s.start >= to || s.start > this.now) continue;
        const k = Math.floor((s.day - base) / DAY);
        if (k >= 0 && k < n) shiftMin[k] += shiftMinutes(s, s.start, s.end, this.now);
      }
      const b = this.buckets(base, to, DAY);
      return b.map((x, i) => ({ key: x.key, utilisation: shiftMin[i] ? Math.min(1, x.busyMin / shiftMin[i]) : 0, activeAutos: 0 }));
    });
  }

  /** Per-vehicle leaderboard for a period. */
  vehicleLeaderboard(from: number, to: number) {
    return this.memo(`vl|${from}|${to}`, () => {
      const m = new Map<string, { trips: number; gbv: number; km: number; busy: number; cancelled: number; req: number }>();
      for (const t of this.tripsIn(from, to)) {
        if (!t.vehicleId) continue;
        const r = m.get(t.vehicleId) ?? { trips: 0, gbv: 0, km: 0, busy: 0, cancelled: 0, req: 0 };
        r.req++;
        if (t.status === 'completed') {
          r.trips++;
          r.gbv += t.finalFare;
          r.km += t.distanceKm;
        }
        if (t.status === 'cancelled') r.cancelled++;
        if (t.assignedAt && t.endedAt && (t.status === 'completed' || t.status === 'cancelled')) r.busy += (t.endedAt - t.assignedAt) / MIN;
        m.set(t.vehicleId, r);
      }
      const shiftMin = new Map<string, number>();
      for (const s of this.d.shifts) {
        if (s.end < from || s.start >= to || s.start > this.now) continue;
        shiftMin.set(s.vehicleId, (shiftMin.get(s.vehicleId) ?? 0) + shiftMinutes(s, from, to, this.now));
      }
      return this.d.vehicles.map((v) => {
        const r = m.get(v.id) ?? { trips: 0, gbv: 0, km: 0, busy: 0, cancelled: 0, req: 0 };
        const sm = shiftMin.get(v.id) ?? 0;
        return { vehicle: v, ...r, utilisation: sm ? Math.min(1, r.busy / sm) : 0, shiftMin: sm, cancelRate: r.req ? r.cancelled / r.req : 0 };
      });
    });
  }

  driverLeaderboard(from: number, to: number) {
    return this.memo(`dl|${from}|${to}`, () => {
      const m = new Map<string, { trips: number; gbv: number; ratingSum: number; ratingN: number; busy: number; cancelled: number; cancelledByDriver: number; req: number }>();
      for (const t of this.tripsIn(from, to)) {
        if (!t.driverId) continue;
        const r = m.get(t.driverId) ?? { trips: 0, gbv: 0, ratingSum: 0, ratingN: 0, busy: 0, cancelled: 0, cancelledByDriver: 0, req: 0 };
        r.req++;
        if (t.status === 'completed') {
          r.trips++;
          r.gbv += t.finalFare;
          if (t.rating) {
            r.ratingSum += t.rating;
            r.ratingN++;
          }
        }
        if (t.status === 'cancelled') {
          r.cancelled++;
          if (t.cancelledBy === 'driver') r.cancelledByDriver++;
        }
        if (t.assignedAt && t.endedAt && (t.status === 'completed' || t.status === 'cancelled')) r.busy += (t.endedAt - t.assignedAt) / MIN;
        m.set(t.driverId, r);
      }
      const shiftMin = new Map<string, number>();
      for (const s of this.d.shifts) {
        if (s.end < from || s.start >= to || s.start > this.now) continue;
        shiftMin.set(s.driverId, (shiftMin.get(s.driverId) ?? 0) + shiftMinutes(s, from, to, this.now));
      }
      return this.d.drivers.map((dr) => {
        const r = m.get(dr.id) ?? { trips: 0, gbv: 0, ratingSum: 0, ratingN: 0, busy: 0, cancelled: 0, cancelledByDriver: 0, req: 0 };
        const sm = shiftMin.get(dr.id) ?? 0;
        return {
          driver: dr,
          ...r,
          earnings: r.gbv * ASSUMPTIONS.driverShare,
          rating: r.ratingN ? r.ratingSum / r.ratingN : 0,
          hours: sm / 60,
          idleHours: Math.max(0, sm - r.busy) / 60,
          utilisation: sm ? Math.min(1, r.busy / sm) : 0,
          cancelRate: r.req ? r.cancelled / r.req : 0,
        };
      });
    });
  }

  /** Per-zone metrics for a period. */
  zoneStats(from: number, to: number) {
    return this.memo(`z|${from}|${to}`, () => {
      const live = this.live();
      const vz = new Map(this.d.vehicles.map((v) => [v.id, v.zoneId]));
      return ZONES.map((z) => {
        const s = this.summary(from, to, { zoneId: z.id });
        const autos = this.d.vehicles.filter((v) => v.zoneId === z.id);
        const lv = live.filter((l) => vz.get(l.id) === z.id);
        const longEta = this.tripsIn(from, to).filter((t) => t.pickupZone === z.id && t.status === 'cancelled' && t.cancelReason === 'Long pickup ETA').length;
        const areaKm2 = Math.PI * z.radiusKm * z.radiusKm;
        return {
          zone: z,
          assigned: autos.length,
          active: lv.filter((l) => l.status !== 'offline' && l.status !== 'maintenance').length,
          available: lv.filter((l) => l.status === 'available').length,
          onTrip: lv.filter((l) => l.status === 'on_trip').length,
          requests: s.requests,
          completed: s.completed,
          unfulfilled: s.failed + longEta,
          avgWait: s.avgWait,
          revenue: s.gbv,
          utilisation: s.utilisation,
          cancelRate: s.cancelRate,
          idleHours: Math.max(0, s.shiftMin - s.busyMin) / 60,
          density: autos.length / areaKm2,
          areaKm2,
          summary: s,
        };
      });
    });
  }

  // ---------------- Alerts ----------------
  alerts(): OpsAlert[] {
    return this.memo('alerts', () => {
      const n = this.now;
      const out: OpsAlert[] = [];
      const live = this.live();
      for (const l of live) {
        if (l.soc < 25 && l.status !== 'charging' && l.status !== 'maintenance' && l.status !== 'offline')
          out.push({ id: `bat-${l.id}`, severity: l.soc < 15 ? 'critical' : 'warning', kind: 'battery', title: `${l.id}: battery ${l.soc < 15 ? 'critically low' : 'low'} (${Math.round(l.soc)}%)`, detail: `Send to the nearest hub. Estimated range ${Math.round((this.vehicle(l.id)!.model.ratedRangeKm * l.soc) / 100)} km.`, at: n - (hash(l.id) % 20) * MIN, link: `vehicle-${l.id}` });
      }
      for (const v of this.d.vehicles) {
        const due = this.nextServiceDue(v.id);
        if (due < n && !this.openTicket(v.id))
          out.push({ id: `svc-${v.id}`, severity: 'warning', kind: 'maintenance', title: `${v.id}: periodic service overdue`, detail: `Due ${fmtDate(due)} (${Math.floor((n - due) / DAY)} days ago).`, at: due, link: `vehicle-${v.id}` });
        const l = live.find((x) => x.id === v.id)!;
        if (l.status === 'offline' && n - l.lastActiveAt > 36 * HOUR)
          out.push({ id: `idle-${v.id}`, severity: 'warning', kind: 'inactive', title: `${v.id}: inactive for ${Math.floor((n - l.lastActiveAt) / DAY)} days`, detail: v.driverId ? `Assigned driver ${this.driver(v.driverId)?.name} has no recent shift.` : 'No driver assigned (spare vehicle).', at: l.lastActiveAt, link: `vehicle-${v.id}` });
      }
      for (const t of this.d.tickets)
        if ((t.priority === 'Critical' || t.priority === 'High') && t.reportedAt <= n && (t.completedAt == null || t.completedAt > n))
          out.push({ id: `tkt-${t.id}`, severity: t.priority === 'Critical' ? 'critical' : 'warning', kind: 'maintenance', title: `${t.vehicleId}: ${t.category} (${t.status.toLowerCase()})`, detail: `${t.id} at ${t.serviceCentre}.`, at: t.reportedAt, link: `vehicle-${t.vehicleId}` });
      // Zone: cancellations and pickup time today vs last 7 days
      const today = dayStart(n);
      const zt = this.zoneStats(today, n);
      const z7 = this.zoneStats(today - 7 * DAY, today);
      zt.forEach((z, i) => {
        const base = z7[i];
        if (z.summary.cancelled >= 5 && z.cancelRate > base.cancelRate * 1.4)
          out.push({ id: `can-${z.zone.id}`, severity: 'warning', kind: 'cancellations', title: `${z.zone.name}: cancellations up`, detail: `${(z.cancelRate * 100).toFixed(1)}% today vs ${(base.cancelRate * 100).toFixed(1)}% 7-day average.`, at: n - 25 * MIN, link: 'zones' });
        if (z.summary.waitN >= 5 && (z.avgWait > base.avgWait * 1.25 || z.avgWait > 11))
          out.push({ id: `pick-${z.zone.id}`, severity: 'warning', kind: 'pickup', title: `${z.zone.name}: high pickup time`, detail: `${z.avgWait.toFixed(1)} min today vs ${base.avgWait.toFixed(1)} min 7-day average.`, at: n - 40 * MIN, link: 'zones' });
      });
      for (const dr of this.d.drivers) {
        if (dr.employment === 'On leave') out.push({ id: `drv-${dr.id}`, severity: 'info', kind: 'driver', title: `${dr.name} on leave`, detail: `${dr.vehicleId} is without a driver. Consider assigning a relief driver.`, at: today - 2 * DAY, link: `driver-${dr.id}` });
        const exp = dr.documents.find((x) => x.status === 'Expiring soon');
        if (exp) out.push({ id: `doc-${dr.id}`, severity: 'info', kind: 'driver', title: `${dr.name}: ${exp.name.toLowerCase()} expiring`, detail: `Valid till ${fmtDate(exp.validTill!)}.`, at: today - 1 * DAY, link: `driver-${dr.id}` });
      }
      const rank = { critical: 0, warning: 1, info: 2 };
      return out.sort((a, b) => rank[a.severity] - rank[b.severity] || b.at - a.at);
    });
  }

  // ---------------- Search ----------------
  search(q: string) {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return { vehicles: [], drivers: [], bookings: [], customers: [] as { id: string; trips: number }[] };
    const norm = (x: string) => x.toLowerCase().replace(/\s+/g, '');
    const sn = norm(s);
    const vehicles = this.d.vehicles.filter((v) => norm(v.id).includes(sn) || norm(v.registration).includes(sn) || (v.driverId && this.driver(v.driverId)!.name.toLowerCase().includes(s))).slice(0, 6);
    const drivers = this.d.drivers.filter((d) => d.name.toLowerCase().includes(s) || norm(d.id).includes(sn)).slice(0, 6);
    const bookings: Trip[] = [];
    const customers: { id: string; trips: number }[] = [];
    if (/^(bk|tr)?-?\d{2,}/.test(sn) || sn.startsWith('bk') || sn.startsWith('tr')) {
      const v = this.visibleTrips();
      for (let i = v.length - 1; i >= 0 && bookings.length < 6; i--) if (norm(v[i].id).includes(sn) || norm(v[i].tripId).includes(sn)) bookings.push(v[i]);
    }
    if (sn.startsWith('cus') || /^\d{5}$/.test(sn)) {
      const counts = new Map<string, number>();
      for (const t of this.visibleTrips()) if (norm(t.customerId).includes(sn)) counts.set(t.customerId, (counts.get(t.customerId) ?? 0) + 1);
      for (const [id, n] of [...counts].slice(0, 5)) customers.push({ id, trips: n });
    }
    return { vehicles, drivers, bookings, customers };
  }

  // ---------------- Mutations (kept in memory, written to the audit log) ----------------
  log(actor: string, action: string, target: string) {
    this.audit.unshift({ id: `AL-${9000 + this.audit.length}`, at: Date.now(), actor, action, target });
    this.bump();
  }
  createTicket(t: Omit<MaintenanceTicket, 'id'>, actor: string) {
    const id = `MT-${2401 + this.d.tickets.length}`;
    const ticket = { ...t, id };
    this.d.tickets.push(ticket);
    push(this.ticketsByVehicle, t.vehicleId, ticket);
    this.log(actor, 'Created maintenance ticket', `${id} · ${t.vehicleId}`);
    return ticket;
  }
  updateTicket(id: string, patch: Partial<MaintenanceTicket>, actor: string) {
    const t = this.d.tickets.find((x) => x.id === id);
    if (!t) return;
    Object.assign(t, patch);
    if (patch.status === 'Completed' && !t.completedAt) {
      t.completedAt = Date.now();
      t.downtimeHours = Math.round(((t.completedAt - t.reportedAt) / HOUR) * 10) / 10;
    }
    this.log(actor, `Updated ticket${patch.status ? ` → ${patch.status}` : ''}`, `${id} · ${t.vehicleId}`);
  }
  scheduleService(vehicleId: string, at: number, actor: string) {
    this.createTicket(
      { vehicleId, category: 'Periodic service', description: 'Scheduled 90-day service', reportedAt: at, priority: 'Low', serviceCentre: 'NURA Depot Workshop – Guindy', status: 'Open', estimatedCompletion: at + 8 * HOUR, completedAt: null, partsReplaced: [], cost: 0, downtimeHours: 0, notes: ['Scheduled from the dashboard.'], periodic: true, scheduled: true },
      actor,
    );
  }
  reviewCall(id: string, status: 'Confirmed' | 'Overridden', finalCause: Party | 'unknown', note: string, actor: string) {
    const c = this.d.calls.find((x) => x.id === id);
    if (!c) return;
    c.review = { status, reviewer: actor, at: Date.now(), finalCause, note };
    this.log(actor, `Call review: ${status.toLowerCase()} (cause: ${finalCause})`, id);
  }

  private seedAudit() {
    const acts: [string, string, string][] = [
      ['Arjun M.', 'Exported trips CSV', 'Trips & Bookings'],
      ['Nithya K.', 'Reassigned driver', 'NA-047 → DRV-1047'],
      ['Prakash T.', 'Closed maintenance ticket', 'MT-2870'],
      ['Priya S.', 'Call review: confirmed (cause: driver)', 'CA-1004'],
      ['Rahul S.', 'Viewed revenue report', 'Monthly revenue'],
      ['Kaarthik V.', 'Changed role', 'Hari P. → Read-only Analyst'],
      ['Arjun M.', 'Updated notification preferences', 'Battery alerts'],
      ['Divya R.', 'Played call recording', 'REC-…-1012'],
      ['Nithya K.', 'Edited vehicle zone', 'NA-112 → Porur'],
      ['Prakash T.', 'Created maintenance ticket', 'MT-2879'],
    ];
    acts.forEach(([a, b, c], i) => this.audit.push({ id: `AL-${8990 - i}`, at: this.now - (i * 2.7 + 0.4) * HOUR, actor: a, action: b, target: c }));
  }
}

/** Minutes worked in a shift inside [from, to], capped at now, minus the break only once it has happened. */
export function shiftMinutes(s: Shift, from: number, to: number, now: number) {
  const a = Math.max(s.start, from);
  const b = Math.min(s.end, to, now);
  if (b <= a) return 0;
  const brk = s.breakAt && s.breakAt + s.breakMin * MIN <= b && s.breakAt >= a ? s.breakMin : 0;
  return Math.max(0, (b - a) / MIN - brk);
}

function push<K, V>(m: Map<K, V[]>, k: K, v: V) {
  const a = m.get(k);
  if (a) a.push(v);
  else m.set(k, [v]);
}
function addTrip(b: Bucket, t: Trip) {
  b.requests++;
  if (t.status === 'completed') {
    b.completed++;
    b.gbv += t.finalFare;
    b.km += t.distanceKm;
    b.waitSum += t.pickupWaitMin;
    b.waitN++;
    b.refunds += t.payment.refund;
  } else if (t.status === 'cancelled') b.cancelled++;
  else if (t.status === 'failed') b.failed++;
  if (t.assignedAt && t.endedAt && (t.status === 'completed' || t.status === 'cancelled')) b.busyMin += (t.endedAt - t.assignedAt) / MIN;
}
function lerp(a: { lat: number; lng: number }, b: { lat: number; lng: number }, f: number) {
  const k = Math.max(0, Math.min(1, f));
  return { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k };
}
function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function jitter(s: string, k: number) {
  return (((hash(s + k) % 1000) / 1000) - 0.5) * 0.02;
}

export const partyLabel = (p: Party | 'unknown' | undefined) => (p === 'customer' ? 'Customer' : p === 'driver' ? 'Driver' : p === 'system' ? 'System' : p === 'neither' ? 'Neither' : 'Unknown');
export { istHour };

/** Resolve a preset into a concrete range (IST days). */
export function rangeFor(preset: DateRange['preset'], now: number, custom?: { from: number; to: number }): DateRange {
  const t = dayStart(now);
  if (preset === 'today') return { preset, from: t, to: now };
  if (preset === '7d') return { preset, from: t - 6 * DAY, to: now };
  if (preset === '30d') return { preset, from: t - 29 * DAY, to: now };
  return { preset, from: custom?.from ?? t - 6 * DAY, to: Math.min(custom?.to ?? now, now) };
}
/** The previous equivalent period (same length, ending where this one starts; "today" compares to yesterday up to the same time). */
export function prevRange(r: DateRange): { from: number; to: number } {
  const len = r.to - r.from;
  return { from: r.from - (r.preset === 'today' ? DAY : Math.ceil(len / DAY) * DAY), to: r.from - (r.preset === 'today' ? DAY : Math.ceil(len / DAY) * DAY) + len };
}
