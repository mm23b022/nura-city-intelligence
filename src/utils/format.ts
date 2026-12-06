// India-specific formatting: INR, Asia/Kolkata, DD MMM YYYY, km, +91.

export const TZ = 'Asia/Kolkata';
export const IST_OFFSET = 330 * 60 * 1000;
export const HOUR = 3600_000;
export const DAY = 24 * HOUR;

/** Start of the IST day containing `ms`. */
export const dayStart = (ms: number) => Math.floor((ms + IST_OFFSET) / DAY) * DAY - IST_OFFSET;
/** Hour of day (0–23) in IST. */
export const istHour = (ms: number) => Math.floor(((ms + IST_OFFSET) % DAY) / HOUR);

const dFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
const dShort = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: 'short' });
const tFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: true });
const wFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short' });

export const fmtDate = (ms: number) => dFmt.format(ms); // 06 Dec 2026
export const fmtDay = (ms: number) => dShort.format(ms); // 06 Dec
export const fmtTime = (ms: number) => tFmt.format(ms).replace(' am', ' AM').replace(' pm', ' PM');
export const fmtDateTime = (ms: number) => `${fmtDate(ms)}, ${fmtTime(ms)}`;
export const fmtWeekday = (ms: number) => wFmt.format(ms);

const inr0 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const num0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const num1 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

export const inr = (v: number) => inr0.format(Math.round(v));
/** Compact INR: ₹1.24 L, ₹3.4 Cr. */
export function inrShort(v: number) {
  const a = Math.abs(v);
  if (a >= 1e7) return `₹${(v / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `₹${(v / 1e5).toFixed(2)} L`;
  if (a >= 1e3) return `₹${(v / 1e3).toFixed(1)}K`;
  return inr(v);
}
export const num = (v: number) => num0.format(v);
export const num1f = (v: number) => num1.format(v);
export const km = (v: number) => `${v >= 100 ? num0.format(v) : num1.format(v)} km`;
export const pct = (v: number, d = 0) => `${v.toFixed(d)}%`;
export const mins = (v: number) => (v >= 60 ? `${Math.floor(v / 60)}h ${Math.round(v % 60)}m` : `${Math.round(v)} min`);
export const hrs = (v: number) => `${num1.format(v)} h`;

export function ago(ms: number, now = Date.now()) {
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

/** +91 98xxx xx321 */
export const maskPhone = (p: string) => p.replace(/^(\+91 \d{2})\d{3} \d{2}(\d{3})$/, '$1xxx xx$2');

export const statusLabel: Record<string, string> = {
  available: 'Available',
  on_trip: 'On trip',
  idle: 'Idle',
  charging: 'Charging',
  maintenance: 'Maintenance',
  offline: 'Offline',
  requested: 'Requested',
  assigned: 'Assigned',
  arriving: 'Driver arriving',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  failed: 'Failed',
};

export const changePct = (cur: number, prev: number) => (prev === 0 ? (cur === 0 ? 0 : 100) : ((cur - prev) / prev) * 100);

export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}
