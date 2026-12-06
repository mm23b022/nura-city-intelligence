// Deterministic synthetic dataset for a FICTIONAL Chennai electric-auto fleet.
// The fixed seed means the same vehicle always has the same driver, trips, charging and service history.
// Dates are laid out relative to "today" (IST). Today's full schedule is generated up front; the repository
// only shows what has happened up to the current time, so refreshing moves the demo forward consistently.

import type {
  CallAnalysis,
  CancelReason,
  ChargingSession,
  Complaint,
  ComplaintCategory,
  Customer,
  Driver,
  MaintenanceTicket,
  Party,
  PaymentMethod,
  Priority,
  TicketStatus,
  Trip,
  Vehicle,
} from '../types';
import { DAY, HOUR, dayStart, istHour } from '../utils/format';
import { Rng, clamp } from '../utils/rng';
import {
  ASSUMPTIONS,
  CHARGING_HUBS,
  DEMAND_BY_HOUR,
  FIRST_NAMES_F,
  FIRST_NAMES_M,
  INITIALS,
  MODELS,
  RTO,
  SERVICE_CENTRES,
  ZONES,
  ZONE_BY_ID,
} from './reference';
import { buildCallAnalysis } from './callTemplates';

const MIN = 60_000;
export const HISTORY_DAYS = 60;
export const N_VEHICLES = 180;
export const N_DRIVERS = 160;
const N_RETURNING = 3800;
const N_NEW_POOL = 2600;

export interface Shift {
  driverId: string;
  vehicleId: string;
  day: number;
  start: number;
  end: number;
  breakMin: number;
  /** When the break started (0 = no break taken). */
  breakAt: number;
  startSoc: number;
}

export interface SocPoint {
  t: number;
  soc: number;
}

export interface Dataset {
  generatedAt: number;
  today: number;
  start: number;
  vehicles: Vehicle[];
  drivers: Driver[];
  customers: Customer[];
  trips: Trip[]; // sorted by requestedAt; includes today's planned trips (filtered by time in the repository)
  shifts: Shift[];
  charging: ChargingSession[];
  tickets: MaintenanceTicket[];
  complaints: Complaint[];
  calls: CallAnalysis[];
  /** SOC trace per vehicle (every event), for the battery trend charts. */
  soc: Map<string, SocPoint[]>;
  /** Last service date per vehicle (periodic service). */
  lastService: Map<string, number>;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
export { haversineKm };

function pointIn(rng: Rng, zoneId: string) {
  const z = ZONE_BY_ID[zoneId];
  const r = Math.sqrt(rng.next()) * z.radiusKm;
  const a = rng.next() * Math.PI * 2;
  return { lat: z.lat + (r * Math.sin(a)) / 111, lng: z.lng + (r * Math.cos(a)) / (111 * Math.cos((z.lat * Math.PI) / 180)) };
}

function nearestHub(zoneId: string) {
  const z = ZONE_BY_ID[zoneId];
  let best = CHARGING_HUBS[0];
  let bd = Infinity;
  for (const h of CHARGING_HUBS) {
    const hz = ZONE_BY_ID[h.zoneId];
    const d = haversineKm(z, hz);
    if (d < bd) {
      bd = d;
      best = h;
    }
  }
  return best;
}

const REASONS: CancelReason[] = [
  'Customer changed plans',
  'Long pickup ETA',
  'Driver asked extra fare',
  'Driver refused destination',
  'Wrong pickup location',
  'Customer not reachable',
  'Vehicle issue',
  'Road blocked',
  'Booked by mistake',
];
const REASON_W = [24, 18, 8, 9, 10, 11, 5, 4, 11];

function whoPressedCancel(rng: Rng, r: CancelReason): Party {
  switch (r) {
    case 'Customer changed plans':
    case 'Long pickup ETA':
    case 'Booked by mistake':
      return 'customer';
    case 'Driver asked extra fare':
      return rng.chance(0.75) ? 'customer' : 'driver';
    case 'Driver refused destination':
      return rng.chance(0.55) ? 'driver' : 'customer';
    case 'Wrong pickup location':
      return rng.chance(0.5) ? 'customer' : 'driver';
    case 'Customer not reachable':
    case 'Vehicle issue':
    case 'Road blocked':
      return 'driver';
  }
}

const REPAIRS: { cat: string; desc: string; parts: string[]; cost: [number, number]; hours: [number, number]; pr: Priority[] }[] = [
  { cat: 'Brake service', desc: 'Brake shoe wear reported by driver', parts: ['Brake shoes', 'Brake cable'], cost: [900, 2200], hours: [4, 10], pr: ['Medium', 'High'] },
  { cat: 'Tyre replacement', desc: 'Rear tyre puncture / tread worn', parts: ['Rear tyre', 'Tube'], cost: [1400, 2800], hours: [2, 6], pr: ['Low', 'Medium'] },
  { cat: 'Motor controller fault', desc: 'Controller error code, vehicle not accelerating', parts: ['Motor controller'], cost: [6500, 14000], hours: [24, 72], pr: ['High', 'Critical'] },
  { cat: 'Battery management system', desc: 'BMS warning, sudden SOC drop', parts: ['BMS module', 'Cell connector'], cost: [4500, 11000], hours: [18, 60], pr: ['High', 'Critical'] },
  { cat: 'Suspension', desc: 'Noise from front suspension over speed breakers', parts: ['Front shock absorber', 'Bush kit'], cost: [1600, 3800], hours: [5, 14], pr: ['Low', 'Medium'] },
  { cat: 'Electrical wiring', desc: 'Headlamp / indicator not working', parts: ['Wiring harness', 'Indicator relay'], cost: [500, 1800], hours: [2, 6], pr: ['Low', 'Medium'] },
  { cat: 'Body damage', desc: 'Minor collision damage to side panel', parts: ['Side panel', 'Paint'], cost: [2500, 7500], hours: [10, 40], pr: ['Medium'] },
  { cat: 'Charger port', desc: 'Charging gun not locking / intermittent charging', parts: ['Charging inlet'], cost: [1800, 4200], hours: [4, 16], pr: ['Medium', 'High'] },
];

const FEEDBACK: Record<number, string[]> = {
  5: ['Very polite driver, smooth ride.', 'Clean auto and quick pickup.', 'Driver knew the route well.', 'Great ride, on time.'],
  4: ['Good ride.', 'Slight delay at pickup but fine.', 'Comfortable ride.', 'Okay overall.'],
  3: ['Pickup took long.', 'Driver took a longer route.', 'Auto was not very clean.'],
  2: ['Driver was on the phone while driving.', 'Waited too long for pickup.', 'Driver asked to pay extra.'],
  1: ['Driver was rude.', 'Asked for extra money, very bad experience.', 'Unsafe driving.'],
};

export function generate(now: number): Dataset {
  const rng = new Rng(20261206);
  const today = dayStart(now);
  const start = today - HISTORY_DAYS * DAY;

  // ---------- Vehicles ----------
  const vehicles: Vehicle[] = [];
  const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ';
  const colors = ['Emerald green', 'Teal', 'Pearl white', 'Yellow-green'];
  for (let i = 0; i < N_VEHICLES; i++) {
    const zone = rng.weighted(ZONES, ZONES.map((z) => z.supply));
    const model = rng.weighted(MODELS, [0.35, 0.25, 0.22, 0.18]);
    const daysIn = rng.int(110, 820);
    const before = Math.max(0, daysIn - HISTORY_DAYS);
    vehicles.push({
      id: `NA-${String(i + 1).padStart(3, '0')}`,
      registration: `TN ${rng.pick(RTO)} ${rng.pick([...letters])}${rng.pick([...letters])} ${rng.int(1000, 9999)}`,
      model,
      zoneId: zone.id,
      driverId: null,
      commissionedAt: today - daysIn * DAY,
      baseOdometerKm: Math.round(before * rng.range(68, 92)),
      baseLifetimeTrips: Math.round(before * rng.range(8.2, 10.5) * 0.86),
      soh: Math.round(clamp(100 - (daysIn / 365) * rng.range(2.6, 5.2) - rng.range(0, 2.2), 79, 99.5) * 10) / 10,
      color: rng.pick(colors),
      q: clamp(rng.normal(1, 0.14), 0.68, 1.32),
    });
  }

  // ---------- Drivers (first N_DRIVERS vehicles get a driver; the rest are spares) ----------
  const drivers: Driver[] = [];
  const usedNames = new Set<string>();
  for (let i = 0; i < N_DRIVERS; i++) {
    const v = vehicles[i];
    const female = rng.chance(0.07);
    let name = '';
    do name = `${rng.pick(INITIALS)}. ${female ? rng.pick(FIRST_NAMES_F) : rng.pick(FIRST_NAMES_M)}`;
    while (usedNames.has(name));
    usedNames.add(name);
    const joinedAt = Math.max(v.commissionedAt - rng.int(0, 60) * DAY, today - rng.int(40, 900) * DAY);
    const tenure = (today - joinedAt) / DAY;
    const shiftType = rng.weighted(['m', 'a', 'n'], [0.5, 0.35, 0.15]);
    const shiftStart = shiftType === 'm' ? rng.int(6, 8) : shiftType === 'a' ? rng.int(12, 14) : rng.int(20, 21);
    const prev: string[] = [];
    if (rng.chance(0.25)) prev.push(vehicles[rng.int(N_DRIVERS, N_VEHICLES - 1)].id);
    const employment = i % 31 === 7 ? 'On leave' : tenure < 90 ? 'Probation' : 'Active';
    const lic = today + rng.int(120, 1800) * DAY;
    const badge = rng.chance(0.08) ? today + rng.int(5, 28) * DAY : today + rng.int(60, 700) * DAY;
    drivers.push({
      id: `DRV-${1001 + i}`,
      name,
      phone: `+91 ${rng.pick(['98', '94', '99', '97', '90', '87', '63'])}${rng.int(100, 999)} ${rng.int(10, 99)}${rng.int(100, 999)}`,
      zoneId: v.zoneId,
      vehicleId: v.id,
      previousVehicleIds: prev,
      joinedAt,
      employment,
      languages: ['Tamil', ...(rng.chance(0.6) ? ['English'] : []), ...(rng.chance(0.15) ? ['Hindi'] : []), ...(rng.chance(0.08) ? ['Telugu'] : [])],
      documents: [
        { name: 'Driving licence (3W transport)', status: 'Verified', validTill: lic },
        { name: 'Auto driver badge', status: badge - today < 30 * DAY ? 'Expiring soon' : 'Verified', validTill: badge },
        { name: 'Police verification', status: rng.chance(0.05) || tenure < 30 ? 'Pending' : 'Verified' },
        { name: 'Aadhaar e-KYC', status: 'Verified' },
      ],
      shiftStart,
      shiftHours: rng.int(9, 11),
      q: clamp(rng.normal(1, 0.12), 0.72, 1.25),
    });
    v.driverId = drivers[i].id;
  }

  // ---------- Maintenance tickets ----------
  const tickets: MaintenanceTicket[] = [];
  const lastService = new Map<string, number>();
  const down = new Map<string, [number, number][]>();
  let tId = 2401;
  const addDown = (vid: string, a: number, b: number) => {
    const arr = down.get(vid) ?? [];
    arr.push([a, b]);
    down.set(vid, arr);
  };
  const openVehicleIdx = new Set<number>();
  while (openVehicleIdx.size < 12) openVehicleIdx.add(rng.int(0, N_VEHICLES - 1));

  for (let i = 0; i < N_VEHICLES; i++) {
    const v = vehicles[i];
    // Periodic service every ~90 days
    const last = today - rng.int(3, 100) * DAY + rng.int(9, 16) * HOUR;
    lastService.set(v.id, last);
    for (let s = last; s > Math.max(v.commissionedAt, start - 120 * DAY); s -= rng.int(84, 96) * DAY) {
      const hours = rng.range(4, 8);
      tickets.push({
        id: '',
        vehicleId: v.id,
        category: 'Periodic service',
        description: 'Scheduled 90-day service: brakes, tyres, battery health check, software update',
        reportedAt: s,
        priority: 'Low',
        serviceCentre: SERVICE_CENTRES[v.zoneId === 'tambaram' || v.zoneId === 'porur' ? 3 : rng.int(0, 1)],
        status: 'Completed',
        estimatedCompletion: s + 8 * HOUR,
        completedAt: s + hours * HOUR,
        partsReplaced: rng.chance(0.5) ? ['Brake fluid', 'Air filter'] : ['Gear oil'],
        cost: rng.int(1600, 3400),
        downtimeHours: Math.round(hours * 10) / 10,
        notes: ['Battery health check done.', 'Software updated to latest version.'],
        periodic: true,
      });
      addDown(v.id, s, s + hours * HOUR);
    }
    // Repairs over the last 120 days
    const nRepairs = rng.poisson(0.85);
    for (let k = 0; k < nRepairs; k++) {
      const r = rng.pick(REPAIRS);
      const at = today - rng.int(1, 120) * DAY + rng.int(7, 20) * HOUR;
      if (at > now - 2 * DAY) continue;
      const hours = rng.range(r.hours[0], r.hours[1]);
      tickets.push({
        id: '',
        vehicleId: v.id,
        category: r.cat,
        description: r.desc,
        reportedAt: at,
        priority: rng.pick(r.pr),
        serviceCentre: rng.pick(SERVICE_CENTRES),
        status: 'Completed',
        estimatedCompletion: at + r.hours[1] * HOUR,
        completedAt: at + hours * HOUR,
        partsReplaced: r.parts.slice(0, rng.int(1, r.parts.length)),
        cost: rng.int(r.cost[0], r.cost[1]),
        downtimeHours: Math.round(hours * 10) / 10,
        notes: ['Issue diagnosed and fixed.', 'Test drive OK.'],
        periodic: false,
      });
      addDown(v.id, at, at + hours * HOUR);
    }
    // Open tickets right now
    if (openVehicleIdx.has(i)) {
      const r = rng.pick(REPAIRS);
      const at = now - rng.range(3, 80) * HOUR;
      const status: TicketStatus = rng.weighted(['Open', 'In progress', 'Awaiting parts'], [0.2, 0.5, 0.3]);
      tickets.push({
        id: '',
        vehicleId: v.id,
        category: r.cat,
        description: r.desc,
        reportedAt: at,
        priority: rng.pick(r.pr),
        serviceCentre: rng.pick(SERVICE_CENTRES),
        status,
        estimatedCompletion: now + rng.range(4, 60) * HOUR,
        completedAt: null,
        partsReplaced: [],
        cost: 0,
        downtimeHours: 0,
        notes: status === 'Awaiting parts' ? ['Part ordered from OEM.'] : status === 'In progress' ? ['Diagnosis in progress.'] : [],
        periodic: false,
      });
      addDown(v.id, at, Infinity);
    }
  }
  tickets.sort((a, b) => a.reportedAt - b.reportedAt);
  tickets.forEach((t) => (t.id = `MT-${tId++}`));

  // ---------- Customers ----------
  const customers: Customer[] = [];
  for (let i = 0; i < N_RETURNING + N_NEW_POOL; i++)
    customers.push({ id: `CUS-${10001 + i}`, firstTripAt: i < N_RETURNING ? start - rng.int(1, 500) * DAY : Infinity });
  const pickCustomer = () => (rng.chance(0.86) ? Math.floor(N_RETURNING * Math.pow(rng.next(), 1.9)) : N_RETURNING + rng.int(0, N_NEW_POOL - 1));

  // ---------- Trips, shifts, charging (simulated driver by driver, day by day) ----------
  const trips: Trip[] = [];
  const shifts: Shift[] = [];
  const charging: ChargingSession[] = [];
  const soc = new Map<string, SocPoint[]>();
  const socCarry = new Map<string, number>();
  const traceFrom = start + (HISTORY_DAYS - 30) * DAY; // keep 30 days of SOC trace

  const isDown = (vid: string, a: number, b: number) => (down.get(vid) ?? []).some(([s, e]) => s < b && e > a);
  const pushSoc = (vid: string, t: number, s: number) => {
    if (t < traceFrom) return;
    const arr = soc.get(vid) ?? [];
    arr.push({ t, soc: Math.round(s * 10) / 10 });
    soc.set(vid, arr);
  };

  let seq = 0;
  const dayCounter = new Map<number, number>();
  const bookingId = (t: number) => {
    const d = dayStart(t);
    const n = (dayCounter.get(d) ?? 0) + 1;
    dayCounter.set(d, n);
    const dt = new Date(d + 6 * HOUR); // safe inside the IST day
    const s = `${String(dt.getUTCFullYear()).slice(2)}${String(dt.getUTCMonth() + 1).padStart(2, '0')}${String(dt.getUTCDate()).padStart(2, '0')}`;
    return `${s}-${String(n).padStart(4, '0')}`;
  };

  for (let d = 0; d <= HISTORY_DAYS; d++) {
    const day = start + d * DAY;
    const dow = new Date(day + 6 * HOUR).getUTCDay();
    const dowF = dow === 0 ? 0.9 : dow === 6 ? 1.08 : 1;
    // Occasional demand dips/spikes (rain, festivals) so trends are not flat
    const dayF = dowF * (1 + 0.08 * Math.sin(d / 4.3)) * (rng.chance(0.05) ? 0.8 : 1);

    for (const drv of drivers) {
      const v = vehicles.find((x) => x.id === drv.vehicleId)!;
      if (drv.employment === 'On leave' && day >= today - 10 * DAY) continue;
      if (!rng.chance(0.83)) continue; // weekly off / leave
      const s0 = day + (drv.shiftStart + rng.range(-0.4, 0.6)) * HOUR;
      let e0 = s0 + (drv.shiftHours + rng.range(-1, 0.8)) * HOUR;
      if (isDown(v.id, s0, s0 + HOUR)) continue;
      for (const [a] of down.get(v.id) ?? []) if (a > s0 && a < e0) e0 = a;
      if (e0 - s0 < 2 * HOUR) continue;

      const range = v.model.ratedRangeKm * (v.soh / 100);
      let s = socCarry.get(v.id) ?? rng.range(88, 100);
      const startSoc = s;
      let t = s0 + rng.range(4, 18) * MIN;
      let zoneId = v.zoneId;
      let breakTaken = false;
      let breakMin = 0;
      let breakStart = 0;
      const lowLimit = rng.range(6, 22); // some drivers run the battery lower than others before charging
      pushSoc(v.id, s0, s);

      while (t < e0 - 15 * MIN) {
        // Mid-shift charging when low
        if (s < lowLimit) {
          const hub = nearestHub(zoneId);
          const cs = t + rng.range(6, 14) * MIN;
          const target = rng.range(82, 96);
          const dur = ((target - s) / rng.range(0.85, 1.1)) * MIN;
          const kwh = ((target - s) / 100) * v.model.batteryKwh * (v.soh / 100) * (1 + ASSUMPTIONS.efficiencyLoss);
          charging.push({ id: '', vehicleId: v.id, location: hub.name, startAt: cs, endAt: cs + dur, startSoc: Math.round(s), endSoc: Math.round(target), energyKwh: Math.round(kwh * 100) / 100, cost: Math.round(kwh * ASSUMPTIONS.chargingCostPerKwh) });
          pushSoc(v.id, cs, s);
          s = target;
          t = cs + dur;
          pushSoc(v.id, t, s);
          zoneId = hub.zoneId;
          continue;
        }
        if (!breakTaken && t > s0 + (e0 - s0) * 0.45) {
          breakMin = rng.range(30, 50);
          breakTaken = true;
          breakStart = t;
          // Opportunity charging over the break at the nearest hub
          if (s < 60 && rng.chance(0.55)) {
            const hub = nearestHub(zoneId);
            const cs = t + rng.range(5, 12) * MIN;
            const dur = rng.range(45, 75) * MIN;
            const target = Math.min(98, s + (dur / MIN) * rng.range(0.85, 1.05));
            const kwh = ((target - s) / 100) * v.model.batteryKwh * (v.soh / 100) * (1 + ASSUMPTIONS.efficiencyLoss);
            charging.push({ id: '', vehicleId: v.id, location: hub.name, startAt: cs, endAt: cs + dur, startSoc: Math.round(s), endSoc: Math.round(target), energyKwh: Math.round(kwh * 100) / 100, cost: Math.round(kwh * ASSUMPTIONS.chargingCostPerKwh) });
            pushSoc(v.id, cs, s);
            s = target;
            t = cs + dur;
            pushSoc(v.id, t, s);
            zoneId = hub.zoneId;
            breakMin = 0; // break spent charging (counted as charging, not idle)
          } else t += breakMin * MIN;
          continue;
        }
        const z = ZONE_BY_ID[zoneId];
        const h = istHour(t);
        const supplyPressure = Math.pow(z.demand / z.supply, 0.35);
        const rate = 1.95 * DEMAND_BY_HOUR[h] * v.q * drv.q * supplyPressure * dayF;
        const gap = Math.min(150, (-Math.log(1 - rng.next()) * 60) / Math.max(rate, 0.08));
        t += gap * MIN;
        if (t >= e0 - 10 * MIN) break;

        // ---- a booking for this auto ----
        const requestedAt = t;
        const assignedAt = t + rng.range(0.2, 1.2) * MIN;
        const waitBase = 3.5 + 5 * Math.max(0, z.demand / z.supply - 0.85);
        const wait = clamp(waitBase + -Math.log(1 - rng.next()) * 2.6 + (DEMAND_BY_HOUR[h] > 1.2 ? 1.5 : 0), 1.5, 28);
        const arrivedAt = assignedAt + wait * MIN;
        const pickup = pointIn(rng, zoneId);
        const dropZone = rng.chance(0.5)
          ? zoneId
          : rng.weighted(
              ZONES.map((x) => x.id),
              ZONES.map((x) => (x.id === zoneId ? 0 : x.demand / (1 + haversineKm(z, x) / 4))),
            );
        const drop = pointIn(rng, dropZone);
        const distanceKm = Math.round((haversineKm(pickup, drop) * 1.32 + 0.7) * 10) / 10;
        const fareFor = (dist: number) => ASSUMPTIONS.baseFare + Math.max(0, dist - ASSUMPTIONS.baseKm) * ASSUMPTIONS.perKm;
        const estimatedFare = Math.round(fareFor(distanceKm * rng.range(0.94, 1.06)));
        const id = bookingId(requestedAt);
        const cust = customers[pickCustomer()];
        const method: PaymentMethod = rng.weighted(['UPI', 'Cash', 'Wallet'], [0.66, 0.29, 0.05]);
        const pLabel = rng.pick(ZONE_BY_ID[zoneId].landmarks);
        const dLabel = rng.pick(ZONE_BY_ID[dropZone].landmarks);
        seq++;

        const cancelP = 0.095 + (wait > 10 ? 0.06 : 0) + (drv.q < 0.85 ? 0.025 : 0);
        if (rng.chance(cancelP)) {
          let reason = rng.weighted(REASONS, REASON_W);
          if (wait > 10 && rng.chance(0.5)) reason = 'Long pickup ETA';
          const beforeArrival = reason === 'Long pickup ETA' || reason === 'Customer changed plans' || reason === 'Booked by mistake' || reason === 'Road blocked';
          const cancelAt = beforeArrival ? assignedAt + wait * rng.range(0.3, 0.9) * MIN : arrivedAt + rng.range(1, 8) * MIN;
          trips.push({
            id: `BK-${id}`,
            tripId: `TR-${id}`,
            customerId: cust.id,
            vehicleId: v.id,
            driverId: drv.id,
            requestedAt,
            assignedAt,
            arrivedAt: beforeArrival ? null : arrivedAt,
            startedAt: null,
            endedAt: cancelAt,
            pickupZone: zoneId,
            dropZone,
            pickup: { ...pickup, label: pLabel },
            drop: { ...drop, label: dLabel },
            distanceKm,
            durationMin: 0,
            pickupWaitMin: Math.round(((beforeArrival ? cancelAt : arrivedAt) - assignedAt) / MIN * 10) / 10,
            estimatedFare,
            finalFare: 0,
            fare: { base: 0, distance: 0, waiting: 0, discount: 0 },
            status: 'cancelled',
            cancelReason: reason,
            cancelledBy: whoPressedCancel(rng, reason),
            payment: { method, status: 'Not charged', refund: 0 },
          });
          s -= ((wait * 0.25) / range) * 100;
          t = cancelAt + rng.range(1, 4) * MIN;
          continue;
        }

        const startedAt = arrivedAt + rng.range(0.5, 3) * MIN;
        const traffic = DEMAND_BY_HOUR[h] > 1.15 ? rng.range(1.3, 1.9) : rng.range(0.85, 1.25);
        const durationMin = Math.round((distanceKm * 2.5 * traffic + rng.range(1, 4)) * 10) / 10;
        const endedAt = startedAt + durationMin * MIN;
        const base = ASSUMPTIONS.baseFare;
        const distFare = Math.round(Math.max(0, distanceKm - ASSUMPTIONS.baseKm) * ASSUMPTIONS.perKm);
        const waiting = rng.chance(0.1) ? rng.int(5, 20) : 0;
        const discount = rng.chance(0.09) ? rng.pick([10, 20, 30]) : 0;
        const finalFare = Math.max(30, base + distFare + waiting - discount);
        let rating: number | undefined;
        let feedback: string | undefined;
        if (rng.chance(0.56)) {
          rating = Math.round(clamp(rng.normal(4.25 + (drv.q - 1) * 1.8 - (wait > 12 ? 0.6 : 0), 0.75), 1, 5));
          if (rng.chance(0.4)) feedback = rng.pick(FEEDBACK[rating]);
        }
        trips.push({
          id: `BK-${id}`,
          tripId: `TR-${id}`,
          customerId: cust.id,
          vehicleId: v.id,
          driverId: drv.id,
          requestedAt,
          assignedAt,
          arrivedAt,
          startedAt,
          endedAt,
          pickupZone: zoneId,
          dropZone,
          pickup: { ...pickup, label: pLabel },
          drop: { ...drop, label: dLabel },
          distanceKm,
          durationMin,
          pickupWaitMin: Math.round(wait * 10) / 10,
          estimatedFare,
          finalFare,
          fare: { base, distance: distFare, waiting, discount },
          status: 'completed',
          payment: { method, status: method === 'Cash' || rng.chance(0.985) ? 'Paid' : 'Pending', refund: 0 },
          rating,
          feedback,
        });
        s -= ((distanceKm + wait * 0.25) / range) * 100 * rng.range(0.95, 1.12);
        pushSoc(v.id, endedAt, s);
        zoneId = rng.chance(0.62) ? dropZone : v.zoneId;
        t = endedAt + rng.range(1, 4) * MIN;
      }

      shifts.push({ driverId: drv.id, vehicleId: v.id, day, start: s0, end: e0, breakMin, breakAt: breakStart, startSoc });
      // Overnight / end-of-shift charge at the home hub (skipped if the battery is still nearly full)
      // ~6% of nights the charge is cut short (charger fault / late return) — next shift starts low
      const target = rng.chance(0.06) ? rng.range(28, 48) : rng.range(94, 100);
      pushSoc(v.id, e0, s);
      if (s < target - 4) {
        const hub = nearestHub(v.zoneId);
        const cs = e0 + rng.range(15, 35) * MIN;
        const dur = ((target - s) / rng.range(0.7, 0.9)) * MIN;
        const kwh = ((target - s) / 100) * v.model.batteryKwh * (v.soh / 100) * (1 + ASSUMPTIONS.efficiencyLoss);
        charging.push({ id: '', vehicleId: v.id, location: hub.name, startAt: cs, endAt: cs + dur, startSoc: Math.round(s), endSoc: Math.round(target), energyKwh: Math.round(kwh * 100) / 100, cost: Math.round(kwh * ASSUMPTIONS.chargingCostPerKwh) });
        pushSoc(v.id, cs, s);
        pushSoc(v.id, cs + dur, target);
        socCarry.set(v.id, target);
      } else socCarry.set(v.id, s);
    }

    // Failed requests (no auto nearby) — more where supply is short of demand
    for (const z of ZONES) {
      const pressure = Math.max(0, z.demand / z.supply - 0.8);
      for (let h = 0; h < 24; h++) {
        const n = rng.poisson(DEMAND_BY_HOUR[h] * pressure * 0.55 * dayF);
        for (let k = 0; k < n; k++) {
          const requestedAt = day + (h + rng.next()) * HOUR;
          const id = bookingId(requestedAt);
          const pickup = pointIn(rng, z.id);
          const dz = rng.pick(ZONES).id;
          const drop = pointIn(rng, dz);
          const dist = Math.round((haversineKm(pickup, drop) * 1.32 + 0.7) * 10) / 10;
          trips.push({
            id: `BK-${id}`,
            tripId: `TR-${id}`,
            customerId: customers[pickCustomer()].id,
            vehicleId: null,
            driverId: null,
            requestedAt,
            assignedAt: null,
            arrivedAt: null,
            startedAt: null,
            endedAt: requestedAt + rng.range(2, 4) * MIN,
            pickupZone: z.id,
            dropZone: dz,
            pickup: { ...pickup, label: rng.pick(z.landmarks) },
            drop: { ...drop, label: rng.pick(ZONE_BY_ID[dz].landmarks) },
            distanceKm: dist,
            durationMin: 0,
            pickupWaitMin: 0,
            estimatedFare: Math.round(ASSUMPTIONS.baseFare + Math.max(0, dist - ASSUMPTIONS.baseKm) * ASSUMPTIONS.perKm),
            finalFare: 0,
            fare: { base: 0, distance: 0, waiting: 0, discount: 0 },
            status: 'failed',
            payment: { method: 'UPI', status: 'Not charged', refund: 0 },
          });
        }
      }
    }
  }
  void seq;
  trips.sort((a, b) => a.requestedAt - b.requestedAt);
  charging.sort((a, b) => a.startAt - b.startAt);
  charging.forEach((c, i) => (c.id = `CH-${String(i + 1).padStart(5, '0')}`));

  // First trip for new customers
  for (const tr of trips) {
    const c = customers[Number(tr.customerId.slice(4)) - 10001];
    if (tr.requestedAt < c.firstTripAt) c.firstTripAt = tr.requestedAt;
  }

  // ---------- Complaints & refunds ----------
  const complaints: Complaint[] = [];
  let cNo = 5001;
  for (const tr of trips) {
    if (tr.requestedAt > now) break;
    let cat: ComplaintCategory | null = null;
    let against: Complaint['against'] = 'driver';
    if (tr.status === 'completed') {
      const p = tr.rating && tr.rating <= 2 ? 0.4 : 0.011;
      if (rng.chance(p)) {
        cat = rng.weighted<ComplaintCategory>(['Fare dispute', 'Rude behaviour', 'Vehicle condition', 'Route deviation', 'Payment issue', 'Safety concern'], [30, 18, 14, 18, 14, 6]);
        against = cat === 'Vehicle condition' || cat === 'Payment issue' ? 'service' : 'driver';
      }
    } else if (tr.status === 'cancelled' && rng.chance(0.09)) {
      if (tr.cancelReason === 'Driver asked extra fare') cat = 'Fare dispute';
      else if (tr.cancelReason === 'Long pickup ETA') {
        cat = 'Long wait time';
        against = 'service';
      } else if (tr.cancelReason === 'Customer not reachable') {
        cat = 'Customer no-show';
        against = 'customer';
      } else if (tr.cancelReason === 'Driver refused destination') cat = 'Driver no-show';
    }
    if (!cat) continue;
    const refundRequested = (cat === 'Fare dispute' || cat === 'Payment issue') && tr.status === 'completed' && rng.chance(0.55);
    const resolved = tr.requestedAt < now - 2 * DAY || rng.chance(0.4);
    complaints.push({
      id: `CMP-${cNo++}`,
      bookingId: tr.id,
      vehicleId: tr.vehicleId,
      driverId: tr.driverId,
      customerId: tr.customerId,
      raisedAt: (tr.endedAt ?? tr.requestedAt) + rng.range(10, 300) * MIN,
      category: cat,
      against,
      status: resolved ? 'Resolved' : 'Open',
      refundRequested,
    });
    if (refundRequested && resolved && rng.chance(0.7)) {
      tr.payment = { ...tr.payment, status: 'Refunded', refund: Math.round(tr.finalFare * rng.pick([0.2, 0.3, 0.5, 1])) };
    }
  }

  // ---------- AI call analyses (linked to recent cancellations) ----------
  const calls: CallAnalysis[] = [];
  const recentCancels = trips.filter((t) => t.status === 'cancelled' && t.requestedAt > now - 14 * DAY && t.requestedAt < now - 30 * MIN);
  const picked = new Set<number>();
  while (picked.size < Math.min(46, recentCancels.length)) picked.add(rng.int(0, recentCancels.length - 1));
  let callNo = 1001;
  for (const idx of [...picked].sort((a, b) => a - b)) {
    const tr = recentCancels[idx];
    const drv = drivers.find((x) => x.id === tr.driverId)!;
    calls.push(buildCallAnalysis(rng, `CA-${callNo++}`, tr, drv, now, calls.length));
  }

  return { generatedAt: now, today, start, vehicles, drivers, customers, trips, shifts, charging, tickets, complaints, calls, soc, lastService };
}
