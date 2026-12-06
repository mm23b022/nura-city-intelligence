// Sample REST API over the same data model the dashboard uses.
// It is a starting point for wiring in real NURA systems: replace `new Repo()` with
// adapters that read from PostgreSQL / the Driver App API, and keep these response shapes.
import express from 'express';
import { Repo, rangeFor } from '../src/services/repo';

const repo = new Repo(Date.now());
const app = express();
app.use((_, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  next();
});
setInterval(() => repo.refresh(Date.now()), 30_000);

app.get('/api/health', (_req, res) => res.json({ ok: true, source: 'synthetic demo dataset', vehicles: repo.vehicles.length, drivers: repo.drivers.length, now: repo.now }));
app.get('/api/zones', (_req, res) => res.json(repo.zones));
app.get('/api/vehicles', (_req, res) => res.json(repo.vehicles.map((v) => ({ ...v, live: repo.liveById(v.id), q: undefined }))));
app.get('/api/vehicles/:id', (req, res) => {
  const v = repo.vehicle(req.params.id);
  if (!v) return res.status(404).json({ error: 'not found' });
  res.json({ ...v, q: undefined, live: repo.liveById(v.id), lifetime: repo.lifetime(v.id), tickets: repo.ticketsFor(v.id), charging: repo.chargingFor(v.id).slice(-50) });
});
app.get('/api/vehicles/:id/trips', (req, res) => res.json(repo.vehicleTrips(req.params.id).slice(-500)));
app.get('/api/drivers', (_req, res) => res.json(repo.drivers.map((d) => ({ ...d, q: undefined }))));
app.get('/api/drivers/:id/trips', (req, res) => res.json(repo.driverTrips(req.params.id).slice(-500)));
app.get('/api/trips', (req, res) => {
  const r = rangeFor((req.query.range as any) ?? 'today', repo.now);
  const from = Number(req.query.from ?? r.from);
  const to = Number(req.query.to ?? r.to);
  const limit = Math.min(5000, Number(req.query.limit ?? 1000));
  res.json(repo.tripsIn(from, to).slice(-limit));
});
app.get('/api/trips/:id', (req, res) => {
  const t = repo.trip(req.params.id);
  t ? res.json(t) : res.status(404).json({ error: 'not found' });
});
app.get('/api/summary', (req, res) => {
  const r = rangeFor((req.query.range as any) ?? 'today', repo.now);
  res.json(repo.summary(r.from, r.to));
});
app.get('/api/zones/stats', (req, res) => {
  const r = rangeFor((req.query.range as any) ?? '7d', repo.now);
  res.json(repo.zoneStats(r.from, r.to).map(({ summary, ...z }) => z));
});
app.get('/api/alerts', (_req, res) => res.json(repo.alerts()));
app.get('/api/maintenance', (_req, res) => res.json(repo.tickets()));
app.get('/api/calls', (_req, res) => res.json(repo.calls()));

const port = Number(process.env.PORT ?? 8790);
app.listen(port, () => console.log(`NURA sample API on http://localhost:${port}/api/health`));
