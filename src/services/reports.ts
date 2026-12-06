// Report builders. Every figure comes from the repository; nothing is typed in by hand.
import type { Repo } from './repo';
import { DAY, dayStart, fmtDate, fmtDateTime, inr, pct, statusLabel } from '../utils/format';
import { ASSUMPTIONS } from '../data/reference';
import { partyLabel } from './repo';

export interface ReportTable {
  title: string;
  columns: string[];
  rows: (string | number)[][];
}
export interface Report {
  id: string;
  title: string;
  period: string;
  generatedAt: number;
  kpis: [string, string][];
  tables: ReportTable[];
  notes: string[];
}

export const REPORT_TYPES = [
  { id: 'daily', title: 'Daily operations report', desc: "Today's bookings, fleet status, alerts and top autos." },
  { id: 'weekly', title: 'Weekly fleet performance', desc: 'Trips, revenue and utilisation by auto for the last 7 days.' },
  { id: 'monthly', title: 'Monthly revenue report', desc: 'Revenue, payouts and costs by day for the last 30 days.' },
  { id: 'health', title: 'Vehicle health report', desc: 'Battery health, open tickets and overdue services.' },
  { id: 'drivers', title: 'Driver performance report', desc: 'Trips, hours, earnings and ratings by driver (30 days).' },
  { id: 'cancellations', title: 'Cancellation analysis', desc: 'Reasons, who pressed cancel and who caused it (AI + human review).' },
  { id: 'zones', title: 'Zone performance report', desc: 'Demand, supply, pickup times and revenue by zone (7 days).' },
] as const;

export function buildReport(repo: Repo, id: string): Report {
  const now = repo.now;
  const today = dayStart(now);
  const base = { id, generatedAt: now, notes: ['DEMO ENVIRONMENT — SYNTHETIC DATA. Figures are generated for a fictional fleet and are not NURA business results.'] };
  const span = (days: number) => ({ from: days === 1 ? today : today - (days - 1) * DAY, to: now, label: days === 1 ? fmtDate(now) : `${fmtDate(today - (days - 1) * DAY)} – ${fmtDate(now)}` });

  if (id === 'daily') {
    const p = span(1);
    const s = repo.summary(p.from, p.to);
    const c = repo.statusCounts();
    const alerts = repo.alerts().filter((a) => a.severity !== 'info');
    const top = repo.vehicleLeaderboard(p.from, p.to).sort((a, b) => b.gbv - a.gbv).slice(0, 10);
    return {
      ...base,
      title: 'Daily operations report',
      period: `${p.label} (up to ${fmtDateTime(now)})`,
      kpis: [
        ['Bookings', String(s.requests)],
        ['Completed', String(s.completed)],
        ['Cancelled', `${s.cancelled} (${pct(s.cancelRate * 100, 1)})`],
        ['Gross booking value', inr(s.gbv)],
        ['Average pickup time', `${s.avgWait.toFixed(1)} min`],
        ['Autos active now', String(repo.vehicles.length - c.offline - c.maintenance)],
        ['Autos under maintenance', String(c.maintenance)],
        ['Open alerts', String(alerts.length)],
      ],
      tables: [
        { title: 'Top autos today', columns: ['Auto', 'Driver', 'Trips', 'GBV', 'Utilisation'], rows: top.map((r) => [r.vehicle.id, repo.driver(r.vehicle.driverId)?.name ?? '', r.trips, inr(r.gbv), pct(r.utilisation * 100)]) },
        { title: 'Critical and warning alerts', columns: ['Severity', 'Alert', 'Detail'], rows: alerts.slice(0, 20).map((a) => [a.severity, a.title, a.detail]) },
        { title: 'Fleet status now', columns: ['Status', 'Autos'], rows: Object.entries(c).map(([k, v]) => [statusLabel[k], v]) },
      ],
    };
  }
  if (id === 'weekly') {
    const p = span(7);
    const s = repo.summary(p.from, p.to);
    const rows = repo.vehicleLeaderboard(p.from, p.to).sort((a, b) => b.gbv - a.gbv);
    return {
      ...base,
      title: 'Weekly fleet performance',
      period: p.label,
      kpis: [
        ['Completed trips', String(s.completed)],
        ['Gross booking value', inr(s.gbv)],
        ['Fleet utilisation', pct(s.utilisation * 100, 1)],
        ['Cancellation rate', pct(s.cancelRate * 100, 1)],
        ['Avg pickup', `${s.avgWait.toFixed(1)} min`],
        ['Km driven (trips)', Math.round(s.km).toLocaleString('en-IN')],
      ],
      tables: [{ title: 'By auto', columns: ['Auto', 'Zone', 'Driver', 'Trips', 'GBV', 'Km', 'Utilisation', 'Cancel %'], rows: rows.map((r) => [r.vehicle.id, repo.zoneName(r.vehicle.zoneId), repo.driver(r.vehicle.driverId)?.name ?? '', r.trips, Math.round(r.gbv), Math.round(r.km), pct(r.utilisation * 100), pct(r.cancelRate * 100, 1)]) }],
    };
  }
  if (id === 'monthly') {
    const p = span(30);
    const s = repo.summary(p.from, p.to);
    const days = Array.from({ length: 30 }, (_, i) => {
      const f = p.from + i * DAY;
      const d = repo.summary(f, Math.min(f + DAY, now));
      return [fmtDate(f), d.completed, Math.round(d.gbv), Math.round(d.companyRevenue), Math.round(d.driverPayout), Math.round(d.chargeCost), Math.round(d.maintCost), Math.round(d.fixedCost)];
    });
    return {
      ...base,
      title: 'Monthly revenue report',
      period: p.label,
      kpis: [
        ['Gross booking value', inr(s.gbv)],
        ['NURA revenue', inr(s.companyRevenue)],
        ['Driver payouts', inr(s.driverPayout)],
        ['Operating costs', inr(s.opCost)],
        ['Revenue − costs', inr(s.companyRevenue - s.opCost)],
        ['Revenue per km', `₹${(s.gbv / Math.max(1, s.km)).toFixed(1)}`],
      ],
      tables: [{ title: 'By day (₹)', columns: ['Day', 'Trips', 'GBV', 'NURA revenue', 'Driver payouts', 'Charging', 'Maintenance', 'Fixed'], rows: days }],
      notes: [...base.notes, `Assumptions: drivers keep ${ASSUMPTIONS.driverShare * 100}% of fares; charging ₹${ASSUMPTIONS.chargingCostPerKwh}/kWh; fixed ₹${ASSUMPTIONS.fixedCostPerVehicleDay}/auto/day; GST excluded.`],
    };
  }
  if (id === 'health') {
    const open = repo.tickets().filter((t) => t.reportedAt <= now && t.status !== 'Completed');
    const overdue = repo.vehicles.filter((v) => repo.nextServiceDue(v.id) < now && !repo.openTicket(v.id));
    const soh = repo.vehicles.slice().sort((a, b) => a.soh - b.soh);
    return {
      ...base,
      title: 'Vehicle health report',
      period: `As of ${fmtDateTime(now)}`,
      kpis: [
        ['Open tickets', String(open.length)],
        ['Overdue services', String(overdue.length)],
        ['Median battery health', `${soh[Math.floor(soh.length / 2)].soh}%`],
        ['Autos below 85% battery health', String(soh.filter((v) => v.soh < 85).length)],
      ],
      tables: [
        { title: 'Open maintenance tickets', columns: ['Ticket', 'Auto', 'Category', 'Priority', 'Status', 'Reported', 'Service centre'], rows: open.map((t) => [t.id, t.vehicleId, t.category, t.priority, t.status, fmtDate(t.reportedAt), t.serviceCentre]) },
        { title: 'Overdue periodic services', columns: ['Auto', 'Due', 'Days late'], rows: overdue.map((v) => [v.id, fmtDate(repo.nextServiceDue(v.id)), Math.floor((now - repo.nextServiceDue(v.id)) / DAY)]) },
        { title: 'Lowest battery health (state of health)', columns: ['Auto', 'Model', 'SoH', 'Commissioned'], rows: soh.slice(0, 20).map((v) => [v.id, v.model.name, `${v.soh}%`, fmtDate(v.commissionedAt)]) },
      ],
    };
  }
  if (id === 'drivers') {
    const p = span(30);
    const rows = repo.driverLeaderboard(p.from, p.to).sort((a, b) => b.trips - a.trips);
    return {
      ...base,
      title: 'Driver performance report',
      period: p.label,
      kpis: [
        ['Drivers', String(repo.drivers.length)],
        ['Average rating', (rows.filter((r) => r.rating).reduce((a, r) => a + r.rating, 0) / Math.max(1, rows.filter((r) => r.rating).length)).toFixed(2)],
        ['Total driver earnings', inr(rows.reduce((a, r) => a + r.earnings, 0))],
      ],
      tables: [{ title: 'By driver', columns: ['Driver', 'ID', 'Zone', 'Trips', 'Hours', 'Idle h', 'Earnings', 'Rating', 'Cancels pressed by driver'], rows: rows.map((r) => [r.driver.name, r.driver.id, repo.zoneName(r.driver.zoneId), r.trips, r.hours.toFixed(1), r.idleHours.toFixed(1), Math.round(r.earnings), r.rating ? r.rating.toFixed(2) : '', r.cancelledByDriver]) }],
      notes: [...base.notes, 'Fairness: compare drivers within the same zone and shift; do not judge on cancellation counts alone.'],
    };
  }
  if (id === 'cancellations') {
    const p = span(7);
    const trips = repo.tripsIn(p.from, p.to).filter((t) => t.status === 'cancelled');
    const m = new Map<string, { n: number; c: number; d: number }>();
    trips.forEach((t) => {
      const r = m.get(t.cancelReason!) ?? { n: 0, c: 0, d: 0 };
      r.n++;
      t.cancelledBy === 'customer' ? r.c++ : r.d++;
      m.set(t.cancelReason!, r);
    });
    const calls = repo.calls();
    return {
      ...base,
      title: 'Cancellation analysis',
      period: p.label,
      kpis: [
        ['Cancelled bookings', String(trips.length)],
        ['Pressed by customer', String(trips.filter((t) => t.cancelledBy === 'customer').length)],
        ['Pressed by driver', String(trips.filter((t) => t.cancelledBy === 'driver').length)],
        ['Calls reviewed by AI (14 d)', String(calls.length)],
        ['Awaiting human review', String(calls.filter((c) => c.review.status === 'Pending review').length)],
      ],
      tables: [
        { title: 'By reason', columns: ['Reason', 'Cancelled', 'Pressed by customer', 'Pressed by driver'], rows: [...m].sort((a, b) => b[1].n - a[1].n).map(([k, r]) => [k, r.n, r.c, r.d]) },
        { title: 'AI call reviews', columns: ['Call', 'Booking', 'Root cause', 'Suggested', 'Pressed', 'Caused by', 'Confidence', 'Review'], rows: calls.map((c) => [c.id, c.bookingId ?? '', c.rootCause, partyLabel(c.suggestedBy), partyLabel(c.cancelledBy), partyLabel(c.review.finalCause ?? c.causedBy), `${Math.round(c.confidence * 100)}%`, c.review.status]) },
      ],
      notes: [...base.notes, 'Who pressed cancel is not the same as who caused it. AI recommendations never apply penalties automatically.'],
    };
  }
  // zones
  const p = span(7);
  const z = repo.zoneStats(p.from, p.to);
  return {
    ...base,
    title: 'Zone performance report',
    period: p.label,
    kpis: [
      ['Zones', String(z.length)],
      ['Requests', String(z.reduce((a, x) => a + x.requests, 0))],
      ['Unserved requests', String(z.reduce((a, x) => a + x.unfulfilled, 0))],
    ],
    tables: [{ title: 'By zone', columns: ['Zone', 'Autos', 'Requests', 'Completed', 'Unserved', 'Pickup min', 'GBV', 'Utilisation', 'Cancel %'], rows: z.map((x) => [x.zone.name, x.assigned, x.requests, x.completed, x.unfulfilled, x.avgWait.toFixed(1), Math.round(x.revenue), pct(x.utilisation * 100), pct(x.cancelRate * 100, 1)]) }],
    notes: [...base.notes, 'Zones are illustrative demo areas, not confirmed NURA operating territories.'],
  };
}

export function reportCsv(r: Report) {
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [esc(r.title), esc(r.period), ''];
  r.kpis.forEach(([k, v]) => lines.push(`${esc(k)},${esc(v)}`));
  for (const t of r.tables) {
    lines.push('', esc(t.title), t.columns.map(esc).join(','));
    t.rows.forEach((row) => lines.push(row.map(esc).join(',')));
  }
  lines.push('', ...r.notes.map(esc));
  return lines.join('\n');
}

export function reportHtml(r: Report) {
  const e = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  return `<!DOCTYPE html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(r.title)}</title>
<style>body{font:13px/1.5 Inter,system-ui,sans-serif;color:#111;margin:32px;max-width:1000px}h1{font-size:22px;margin:0}h2{font-size:15px;margin:24px 0 8px}
.meta{color:#555;margin:4px 0 16px}.demo{display:inline-block;border:1px solid #c79a1e;color:#8a6a10;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:600;letter-spacing:.05em}
.k{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px}.k div{border:1px solid #ddd;border-radius:8px;padding:8px 10px}.k b{display:block;font-size:16px}
table{border-collapse:collapse;width:100%;font-size:12px}th,td{border-bottom:1px solid #e3e3e3;padding:5px 6px;text-align:left}th{background:#f4f6f5}td:not(:first-child){font-variant-numeric:tabular-nums}
.notes{margin-top:24px;color:#555;font-size:11px}@media print{body{margin:12mm}}</style></head><body>
<span class="demo">DEMO ENVIRONMENT — SYNTHETIC DATA</span><h1>NURA City Intelligence · ${e(r.title)}</h1><p class="meta">${e(r.period)} · generated ${e(fmtDateTime(r.generatedAt))} IST</p>
<div class="k">${r.kpis.map(([k, v]) => `<div>${e(k)}<b>${e(v)}</b></div>`).join('')}</div>
${r.tables.map((t) => `<h2>${e(t.title)}</h2><table><thead><tr>${t.columns.map((c) => `<th>${e(c)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((row) => `<tr>${row.map((c) => `<td>${e(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('')}
<div class="notes">${r.notes.map((n) => `<p>${e(n)}</p>`).join('')}</div></body></html>`;
}
