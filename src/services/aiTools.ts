// "Backend functions" the AI Operations Assistant may call. Each one queries the repository and returns
// the supporting metric, the records, the date range and its limitations, so answers are never made up.
import type { Repo } from './repo';
import { DAY, dayStart, fmtDate, inr, pct } from '../utils/format';
import { ASSUMPTIONS } from '../data/reference';

export interface ToolResult {
  tool: string;
  title: string;
  metric: string;
  dateRange: string;
  records: { id: string; label: string; value: string; link?: string }[];
  explanation: string;
  limitations: string;
}

const period = (repo: Repo, days: number) => {
  const to = repo.now;
  const from = days <= 1 ? dayStart(to) : dayStart(to) - (days - 1) * DAY;
  return { from, to, label: days <= 1 ? `Today (${fmtDate(to)})` : `${fmtDate(from)} – ${fmtDate(to)} (${days} days)` };
};
const clampDays = (x: unknown, d = 7) => Math.max(1, Math.min(30, Math.round(Number(x) || d)));
const SYN = 'Synthetic demo data for a fictional fleet; not real NURA results.';

export function buildTools(repo: Repo) {
  const t: Record<string, { description: string; schema?: object; run: (input: Record<string, unknown>) => ToolResult }> = {
    top_vehicles_by_revenue: {
      description: 'Autos ranked by gross booking value (fares from completed trips) over the last N days. Use for "highest revenue autos".',
      schema: { type: 'object', properties: { days: { type: 'number', description: '1 = today, 7 = this week, 30 = month' }, limit: { type: 'number' } } },
      run: (i) => {
        const p = period(repo, clampDays(i.days, 7));
        const rows = repo.vehicleLeaderboard(p.from, p.to).sort((a, b) => b.gbv - a.gbv).slice(0, Math.min(15, Number(i.limit) || 8));
        return { tool: 'top_vehicles_by_revenue', title: 'Highest-revenue autos', metric: 'Gross booking value (sum of final fares, completed trips)', dateRange: p.label, records: rows.map((r) => ({ id: r.vehicle.id, label: `${r.vehicle.id} · ${repo.driver(r.vehicle.driverId)?.name ?? 'no driver'} · ${r.trips} trips`, value: inr(r.gbv), link: `vehicle-${r.vehicle.id}` })), explanation: `Ranked ${repo.vehicles.length} autos by fares collected.`, limitations: `Revenue here is gross fares; NURA keeps ${Math.round((1 - ASSUMPTIONS.driverShare) * 100)}% (demo assumption). ${SYN}` };
      },
    },
    critical_battery: {
      description: 'Autos whose battery (state of charge) is low right now and that are not already charging. Use for "critical battery".',
      run: () => {
        const rows = repo.live().filter((l) => l.soc < 25 && l.status !== 'charging').sort((a, b) => a.soc - b.soc);
        return { tool: 'critical_battery', title: 'Autos with low battery now', metric: 'State of charge (%) — below 15% critical, below 25% low', dateRange: `Now (${fmtDate(repo.now)})`, records: rows.slice(0, 15).map((l) => ({ id: l.id, label: `${l.id} · ${l.status.replace('_', ' ')}`, value: `${Math.round(l.soc)}%`, link: `vehicle-${l.id}` })), explanation: rows.length ? `${rows.filter((r) => r.soc < 15).length} critical and ${rows.filter((r) => r.soc >= 15).length} low.` : 'No auto is below 25% right now.', limitations: `Battery levels are simulated, not live telemetry. ${SYN}` };
      },
    },
    driver_idle_time: {
      description: 'Drivers with the most idle hours (time on shift without a trip) over the last N days.',
      schema: { type: 'object', properties: { days: { type: 'number' }, limit: { type: 'number' } } },
      run: (i) => {
        const p = period(repo, clampDays(i.days, 7));
        const rows = repo.driverLeaderboard(p.from, p.to).filter((r) => r.hours > 0).sort((a, b) => b.idleHours - a.idleHours).slice(0, Math.min(15, Number(i.limit) || 8));
        return { tool: 'driver_idle_time', title: 'Drivers with the most idle time', metric: 'Idle hours = hours on shift − hours busy with a booking', dateRange: p.label, records: rows.map((r) => ({ id: r.driver.id, label: `${r.driver.name} · ${repo.zoneName(r.driver.zoneId)} · ${r.hours.toFixed(0)} h on shift`, value: `${r.idleHours.toFixed(1)} h idle`, link: `driver-${r.driver.id}` })), explanation: 'Idle time depends heavily on zone demand and shift timing, not only on the driver.', limitations: `Compare within the same zone before drawing conclusions. ${SYN}` };
      },
    },
    zone_cancellation_rates: {
      description: 'Cancellation rate by pickup zone over the last N days.',
      schema: { type: 'object', properties: { days: { type: 'number' } } },
      run: (i) => {
        const p = period(repo, clampDays(i.days, 7));
        const rows = repo.zoneStats(p.from, p.to).sort((a, b) => b.cancelRate - a.cancelRate);
        return { tool: 'zone_cancellation_rates', title: 'Cancellation rate by zone', metric: 'Cancelled bookings ÷ all bookings (by pickup zone)', dateRange: p.label, records: rows.map((z) => ({ id: z.zone.id, label: `${z.zone.name} · ${z.summary.cancelled} of ${z.requests}`, value: pct(z.cancelRate * 100, 1), link: 'zones' })), explanation: 'Cancellation includes both customer- and driver-pressed cancels.', limitations: `Who pressed cancel is not the same as who caused it; see call reviews. ${SYN}` };
      },
    },
    complaint_categories: {
      description: 'Most common customer complaint categories over the last N days.',
      schema: { type: 'object', properties: { days: { type: 'number' } } },
      run: (i) => {
        const p = period(repo, clampDays(i.days, 30));
        const m = new Map<string, number>();
        const c = repo.complaints().filter((x) => x.raisedAt >= p.from && x.raisedAt < p.to);
        c.forEach((x) => m.set(x.category, (m.get(x.category) ?? 0) + 1));
        const rows = [...m].sort((a, b) => b[1] - a[1]);
        return { tool: 'complaint_categories', title: 'Most common complaints', metric: 'Number of complaints by category', dateRange: p.label, records: rows.map(([k, n]) => ({ id: k, label: k, value: `${n} (${pct((n / Math.max(1, c.length)) * 100)})`, link: 'quality' })), explanation: `${c.length} complaints in total.`, limitations: `Complaints are linked to bookings; categories are assigned at intake. ${SYN}` };
      },
    },
    vehicles_needing_service: {
      description: 'Autos that need servicing: overdue 90-day services, services due in 14 days, and open repair tickets.',
      run: () => {
        const n = repo.now;
        const recs: ToolResult['records'] = [];
        for (const v of repo.vehicles) {
          const open = repo.openTicket(v.id);
          const due = repo.nextServiceDue(v.id);
          if (open) recs.push({ id: v.id, label: `${v.id} · ${open.category} (${open.status.toLowerCase()})`, value: open.priority, link: `vehicle-${v.id}` });
          else if (due < n) recs.push({ id: v.id, label: `${v.id} · periodic service overdue`, value: `${Math.floor((n - due) / DAY)} d late`, link: `vehicle-${v.id}` });
          else if (due < n + 14 * DAY) recs.push({ id: v.id, label: `${v.id} · periodic service due ${fmtDate(due)}`, value: `in ${Math.ceil((due - n) / DAY)} d`, link: `vehicle-${v.id}` });
        }
        const rank = (r: ToolResult['records'][number]) => (r.value.includes('late') ? 1 : r.value.startsWith('in') ? 2 : 0);
        recs.sort((a, b) => rank(a) - rank(b));
        return { tool: 'vehicles_needing_service', title: 'Autos that need servicing', metric: 'Open tickets, then overdue and upcoming 90-day services', dateRange: `Now (${fmtDate(n)})`, records: recs.slice(0, 20), explanation: `${recs.filter((r) => rank(r) === 0).length} in repair, ${recs.filter((r) => rank(r) === 1).length} overdue, ${recs.filter((r) => rank(r) === 2).length} due within 14 days.`, limitations: `Service interval is a demo assumption (90 days). ${SYN}` };
      },
    },
    undersupplied_zones: {
      description: 'Zones with too few available autos: share of ride requests not served (no auto found or cancelled for long ETA) and pickup time.',
      schema: { type: 'object', properties: { days: { type: 'number' } } },
      run: (i) => {
        const p = period(repo, clampDays(i.days, 7));
        const rows = repo.zoneStats(p.from, p.to).sort((a, b) => b.unfulfilled / Math.max(1, b.requests) - a.unfulfilled / Math.max(1, a.requests));
        return { tool: 'undersupplied_zones', title: 'Zones short of autos', metric: 'Unserved requests ÷ all requests, with average pickup time', dateRange: p.label, records: rows.map((z) => ({ id: z.zone.id, label: `${z.zone.name} · ${z.assigned} autos · pickup ${z.avgWait.toFixed(1)} min`, value: `${pct((z.unfulfilled / Math.max(1, z.requests)) * 100, 1)} unserved`, link: 'zones' })), explanation: 'Higher unserved share and longer pickup times suggest too few autos for the demand.', limitations: `Demand that never became a booking is not visible. ${SYN}` };
      },
    },
    utilisation_change: {
      description: 'How fleet utilisation changed: this period vs the previous period of the same length (days = 7 or 30).',
      schema: { type: 'object', properties: { days: { type: 'number' } } },
      run: (i) => {
        const d = clampDays(i.days, 30);
        const p = period(repo, d);
        const len = p.to - p.from;
        const prev = { from: p.from - d * DAY, to: p.from - d * DAY + len };
        const a = repo.summary(p.from, p.to);
        const b = repo.summary(prev.from, prev.to);
        return { tool: 'utilisation_change', title: 'Fleet utilisation change', metric: 'Utilisation = time on bookings ÷ time on shift', dateRange: `${p.label} vs previous ${d} days`, records: [{ id: 'cur', label: 'This period', value: pct(a.utilisation * 100, 1) }, { id: 'prev', label: 'Previous period', value: pct(b.utilisation * 100, 1) }, { id: 'trips', label: 'Completed trips (this vs previous)', value: `${a.completed} vs ${b.completed}` }, { id: 'hours', label: 'Shift hours (this vs previous)', value: `${Math.round(a.shiftMin / 60)} vs ${Math.round(b.shiftMin / 60)}` }], explanation: `Utilisation moved by ${((a.utilisation - b.utilisation) * 100).toFixed(1)} percentage points.`, limitations: `The current period may include a partly finished day. ${SYN}` };
      },
    },
    fleet_status_now: {
      description: 'Current count of autos by status (available, on trip, idle, charging, maintenance, offline).',
      run: () => {
        const c = repo.statusCounts();
        return { tool: 'fleet_status_now', title: 'Fleet status now', metric: 'Number of autos in each status', dateRange: `Now (${fmtDate(repo.now)})`, records: Object.entries(c).map(([k, v]) => ({ id: k, label: k.replace('_', ' '), value: String(v), link: 'fleet-map' })), explanation: `${repo.vehicles.length} registered autos.`, limitations: `Statuses are simulated from the demo schedule. ${SYN}` };
      },
    },
    revenue_summary: {
      description: 'Revenue summary for the last N days: gross booking value, NURA revenue, driver payouts, operating costs.',
      schema: { type: 'object', properties: { days: { type: 'number' } } },
      run: (i) => {
        const p = period(repo, clampDays(i.days, 7));
        const s = repo.summary(p.from, p.to);
        return { tool: 'revenue_summary', title: 'Revenue summary', metric: 'Fares and costs from trip, charging and maintenance records', dateRange: p.label, records: [{ id: 'gbv', label: 'Gross booking value', value: inr(s.gbv), link: 'finance' }, { id: 'rev', label: 'NURA revenue', value: inr(s.companyRevenue), link: 'finance' }, { id: 'drv', label: 'Driver payouts', value: inr(s.driverPayout), link: 'finance' }, { id: 'cost', label: 'Operating costs', value: inr(s.opCost), link: 'finance' }, { id: 'trips', label: 'Completed trips', value: String(s.completed), link: 'trips' }], explanation: `NURA revenue minus operating cost: ${inr(s.companyRevenue - s.opCost)}.`, limitations: `Driver share ${ASSUMPTIONS.driverShare * 100}% and cost rates are demo assumptions; GST excluded. ${SYN}` };
      },
    },
  };
  return t;
}

/** Offline fallback: pick tools from keywords so the assistant still answers from data. */
export function routeQuestion(q: string): { tool: string; input: Record<string, unknown> }[] {
  const s = q.toLowerCase();
  const days = /today/.test(s) ? 1 : /month|30/.test(s) ? 30 : /week|7/.test(s) ? 7 : undefined;
  const out: { tool: string; input: Record<string, unknown> }[] = [];
  const add = (tool: string, d = days) => out.push({ tool, input: { days: d } });
  if (/revenue|earn|money|income|fare/.test(s) && /auto|vehicle|top|highest/.test(s)) add('top_vehicles_by_revenue', days ?? 7);
  else if (/revenue|profit|cost|finance/.test(s)) add('revenue_summary', days ?? 7);
  if (/battery|charge|soc/.test(s)) add('critical_battery');
  if (/idle/.test(s)) add('driver_idle_time', days ?? 7);
  if (/cancel/.test(s)) add('zone_cancellation_rates', days ?? 7);
  if (/complain/.test(s)) add('complaint_categories', days ?? 30);
  if (/servic|maint|repair/.test(s)) add('vehicles_needing_service');
  if (/too few|supply|short|undersupp|coverage|available autos/.test(s)) add('undersupplied_zones', days ?? 7);
  if (/utili/.test(s)) add('utilisation_change', days ?? 30);
  if (/status|how many autos|on trip|offline/.test(s) && !out.length) add('fleet_status_now');
  return out;
}

export { pct };
