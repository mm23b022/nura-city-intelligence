# NURA City Intelligence

Internal fleet-management and operations dashboard for NURA Electric Mobility (Chennai).
For the founder, management and operations team. **Not** a customer app and **not** the driver app.

> **DEMO ENVIRONMENT — SYNTHETIC DATA.** Every number comes from a generated, fictional fleet.
> Nothing here is real NURA business performance. Zones and locations are illustrative.

## Run it locally

Needs Node.js 20 or newer.

```bash
npm install
npm run dev          # dashboard at http://localhost:5180
npm run api          # optional: sample REST API at http://localhost:8790/api/health
```

Other commands:

| Command | What it does |
|---|---|
| `npm run build` | Type-check and build to `dist/` |
| `npm run build:single` | Build one self-contained `dist-single/index.html` (used for the hosted demo) |
| `npm run typecheck` | Type-check only |

When you run locally with internet, the maps show real OpenStreetMap street tiles (dimmed).
Where remote images are blocked (the hosted demo), they fall back to a built-in, illustrative Chennai base map.

## What is inside

12 sections in the sidebar, plus detail pages:

1. **Overview** — fleet right now (7 status KPIs), trips for the selected period (5 KPIs with change vs previous period), 6 charts, alerts, top autos, recent bookings / cancellations / maintenance.
2. **Live Fleet Map** — every auto on a Chennai map, coloured by status, filters (status, zone, battery, search), click an auto for details and "View Vehicle Profile". Positions are simulated and move every 5 s.
3. **Vehicle Management** — searchable, sortable, paginated table or grid, CSV export. Each auto has a profile with 7 tabs: Overview, Trip history, Battery & energy, Maintenance, Location history, Performance, Activity timeline.
4. **Driver Management** — directory (phone masked) and driver profiles: trips, earnings, hours, idle time, ratings, complaints, cancellation analysis, AI call reviews, documents, previous autos. Includes a fair performance analysis against drivers in the same zone.
5. **Trips & Bookings** — all bookings with status / zone / cancellation reason / auto / driver filters; trip detail page with route map, timeline, fare breakdown, payment, feedback and linked call recordings (role-protected).
6. **Revenue & Finance** — gross booking value, NURA revenue and driver payouts kept separate; costs; daily/weekly/monthly charts; tables. Assumptions shown on the page.
7. **Battery & Charging** — state of charge (how full) and state of health (capacity left) kept separate; charging history.
8. **Maintenance & Service** — tickets (create, update status, service centre, notes, parts, cost), overdue/upcoming services with "Schedule", cost and downtime charts.
9. **Customer & Service Quality** — ratings, complaints, cancellations, and the **AI Call Analyzer** section: who *suggested* cancelling, who *pressed* cancel, and who *caused* it are separate. A person confirms or overrides every call. The AI never applies a penalty.
10. **AI Insights & Reports** — an assistant that can only answer through 10 query functions over the dashboard data, and shows the metric, date range, records and limitations behind each answer. 7 report types, downloadable as CSV or a printable page.
11. **Zone & Expansion Analytics** — zone map coloured by a chosen metric, zone table, comparison of 2–5 zones, demand vs supply, capacity gaps, and an expansion simulator (clearly labelled as an estimate).
12. **Settings** — profile, users, role permissions, API/data source status, notifications, security, audit log.

Global top bar: search (Auto ID, registration, driver name/ID, booking ID, trip ID, customer reference), date range (Today / 7 / 30 days / custom), refresh, notifications, profile (with a "preview as role" switch to demo role-based access).

## The demo data

`src/data/generate.ts` builds one consistent dataset from a fixed seed:

- 180 autos, 160 drivers (20 spare autos), 10 zones, ~6,400 customers
- 60 days of history: ~60,000 bookings, ~8,500 charging sessions, ~500 maintenance tickets, ~650 complaints, 46 AI call analyses
- Every trip references a real booking, auto and driver; charging and tickets reference real autos; revenue is summed from trips.
- Driver shifts are simulated minute by minute: trips depend on the hour of day, zone demand and supply, battery is drained by each trip and charged at hubs. So the same auto has the same driver and history on every page.

Dates are laid out relative to today (IST). Today's full schedule is generated up front and revealed as time passes.

### Demo assumptions (also shown on the Finance page)

| Assumption | Value |
|---|---|
| Driver share of fare | 65% (NURA keeps 35%, minus refunds) |
| Fare | ₹40 for the first 1.8 km + ₹18/km |
| Charging cost | ₹9.5 per kWh |
| Fixed cost | ₹135 per auto per day |
| Periodic service | every 90 days |
| Utilisation | time on bookings (incl. pickup) ÷ time on shift |

## How the code is organised

```
src/
  types/            data model (Vehicle, Driver, Trip, ChargingSession, MaintenanceTicket, CallAnalysis, …)
  data/             reference data (zones, models, hubs), generator, call templates, Chennai base-map shapes
  services/
    repo.ts         the repository: every page reads data only through this
    aiTools.ts      the AI assistant's query functions
    reports.ts      report builders (CSV + printable HTML)
    exporter.ts     file downloads (works hosted and locally)
  hooks/            app state (date range, role, toasts), hash router
  components/       layout, tables, charts, maps, shared UI
  pages/            one file per section and detail page
server/index.ts     sample REST API over the same repository
```

## Connecting real NURA systems

All pages read through `Repo` in `src/services/repo.ts`. To go live:

1. Put the real data in PostgreSQL (tables matching `src/types/index.ts`) or keep it in existing NURA services.
2. In `server/index.ts`, replace `new Repo()` with adapters that read from those sources, keeping the same response shapes. The endpoints (`/api/vehicles`, `/api/trips`, `/api/summary`, `/api/zones/stats`, `/api/alerts`, …) are already there.
3. In the frontend, make the repository load from the API instead of `generate()` (the methods stay the same).
4. Replace simulated positions with GPS/telematics, and the simulated battery with BMS data. Until then, keep the "simulated" labels.
5. Remove the demo banner only when every number comes from real data.

## AI assistant

- **Hosted on claude.ai:** it asks Claude (on the viewer's own Claude account, after they allow it). Claude can only call the 10 page functions in `aiTools.ts`.
- **Running locally:** it uses built-in, keyword-matched answers from the same functions. To use an LLM locally, add an endpoint in `server/` that calls your model with these functions as tools.

## Privacy and access

- Driver phone numbers are masked by default; revealing one is logged.
- Call transcripts and recordings are only visible to roles with call access.
- Exports are limited by role and logged in the audit log.
- Roles: Founder / Super Admin, Operations Manager, Fleet Manager, Finance Manager, Maintenance Manager, Customer Support, Read-only Analyst.
