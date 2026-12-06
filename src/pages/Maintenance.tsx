import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarClock, CalendarX, Clock, IndianRupee, Plus, Wrench, ClipboardList, Car } from 'lucide-react';
import { useApp } from '../hooks/useApp';
import { PageHeader } from '../components/layout/PageHeader';
import { Badge, Button, Card, Field, Kpi, LinkText, Modal, PageSkeleton, Select, inputCls, useDelayed, type Tone } from '../components/common/ui';
import { DataTable } from '../components/tables/DataTable';
import { ExportButton } from '../components/common/ExportButton';
import { ChartBox, TooltipBox, axisProps, gridProps, C } from '../components/charts/kit';
import { SERVICE_CENTRES } from '../data/reference';
import { DAY, HOUR, dayStart, fmtDate, fmtDateTime, fmtDay, hrs, inr, inrShort, num } from '../utils/format';
import { go } from '../hooks/useRoute';
import { sessionStore } from '../components/layout/TopBar';
import type { MaintenanceTicket, Priority, TicketStatus } from '../types';

const CATS = ['Periodic service', 'Brake service', 'Tyre replacement', 'Motor controller fault', 'Battery management system', 'Suspension', 'Electrical wiring', 'Body damage', 'Charger port'];
const statusTone = (s: TicketStatus): Tone => (s === 'Completed' ? 'green' : s === 'Awaiting parts' ? 'amber' : s === 'In progress' ? 'blue' : 'grey');
const prTone = (p: Priority): Tone => (p === 'Critical' ? 'red' : p === 'High' ? 'amber' : p === 'Medium' ? 'blue' : 'grey');

export function MaintenancePage() {
  const { repo, tick, changed, can, user, toast } = useApp();
  const ready = useDelayed();
  const [status, setStatus] = useState<'all' | 'open' | TicketStatus>('open');
  const [prio, setPrio] = useState<'all' | Priority>('all');
  const [cat, setCat] = useState('all');
  const [edit, setEdit] = useState<MaintenanceTicket | null>(null);
  const [create, setCreate] = useState<string | null>(() => sessionStore.peek('maint.new') ?? null);
  useEffect(() => {
    sessionStore.take('maint.new');
  }, []);
  const canEdit = can('editMaintenance');

  const data = useMemo(() => {
    const all = repo.tickets().slice().reverse();
    const open = all.filter((t) => t.status !== 'Completed');
    const now = repo.now;
    const from30 = dayStart(now) - 29 * DAY;
    const done30 = all.filter((t) => t.completedAt && t.completedAt >= from30 && t.completedAt <= now);
    const due = repo.vehicles.map((v) => ({ v, due: repo.nextServiceDue(v.id), scheduled: repo.ticketsFor(v.id).some((t) => t.periodic && t.status !== 'Completed') }));
    const overdue = due.filter((x) => x.due < now && !x.scheduled);
    const upcoming = due.filter((x) => x.due >= now && x.due < now + 14 * DAY && !x.scheduled);
    const weeks = Array.from({ length: 12 }, (_, i) => {
      const f = dayStart(now) - (7 * (12 - i) - 1) * DAY;
      const c = all.filter((t) => t.completedAt && t.completedAt >= f && t.completedAt < f + 7 * DAY).reduce((a, t) => a + t.cost, 0);
      return { label: fmtDay(f), cost: c };
    });
    const byCat = new Map<string, number>();
    const byVehDown = new Map<string, number>();
    const byVehN = new Map<string, number>();
    for (const t of all) {
      if (t.reportedAt < now - 120 * DAY) continue;
      if (!t.periodic) byCat.set(t.category, (byCat.get(t.category) ?? 0) + 1);
      byVehDown.set(t.vehicleId, (byVehDown.get(t.vehicleId) ?? 0) + (t.completedAt ? t.downtimeHours : (now - t.reportedAt) / HOUR));
      byVehN.set(t.vehicleId, (byVehN.get(t.vehicleId) ?? 0) + 1);
    }
    const top = (m: Map<string, number>, n = 12) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => ({ name: k, value: Math.round(v * 10) / 10 }));
    return {
      all,
      open,
      underRepair: new Set(open.filter((t) => t.status !== 'Open').map((t) => t.vehicleId)).size,
      overdue,
      upcoming,
      avgDown: done30.length ? done30.reduce((a, t) => a + t.downtimeHours, 0) / done30.length : 0,
      cost30: done30.reduce((a, t) => a + t.cost, 0),
      requests30: all.filter((t) => t.reportedAt >= from30).length,
      weeks,
      cats: top(byCat, 10),
      down: top(byVehDown),
      freq: top(byVehN),
    };
  }, [repo, tick]);

  const rows = data.all.filter((t) => {
    if (status === 'open' && t.status === 'Completed') return false;
    if (status !== 'all' && status !== 'open' && t.status !== status) return false;
    if (prio !== 'all' && t.priority !== prio) return false;
    if (cat !== 'all' && t.category !== cat) return false;
    return true;
  });

  if (!ready) return <PageSkeleton />;
  const schedule = (vid: string) => {
    if (!canEdit) return toast('Your role cannot schedule services.', 'err');
    repo.scheduleService(vid, dayStart(repo.now) + DAY + 9 * HOUR, user.name);
    changed();
    toast(`Service scheduled for ${vid} tomorrow 9:00 AM at NURA Depot Workshop – Guindy`);
  };

  return (
    <div className="animate-fadein">
      <PageHeader
        title="Maintenance & Service"
        subtitle="Repair tickets, periodic services and downtime across the fleet."
        actions={
          <>
            <ExportButton
              filename="nura-maintenance-tickets.csv"
              rows={() =>
                rows.map((t) => ({ ticket: t.id, auto_id: t.vehicleId, category: t.category, reported: fmtDateTime(t.reportedAt), priority: t.priority, service_centre: t.serviceCentre, status: t.status, estimated_completion: fmtDateTime(t.estimatedCompletion), actual_completion: t.completedAt ? fmtDateTime(t.completedAt) : '', parts: t.partsReplaced.join('; '), cost_inr: t.cost, downtime_h: t.downtimeHours }))
              }
            />
            <Button variant="primary" size="sm" icon={Plus} onClick={() => (canEdit ? setCreate('') : toast('Your role cannot create tickets.', 'err'))}>
              Create ticket
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Maintenance requests (30 d)" value={num(data.requests30)} icon={ClipboardList} hint={`${data.open.length} open now`} />
        <Kpi label="Vehicles under repair" value={num(data.underRepair)} icon={Car} accent />
        <Kpi label="Upcoming services (14 d)" value={num(data.upcoming.length)} icon={CalendarClock} />
        <Kpi label="Overdue services" value={num(data.overdue.length)} icon={CalendarX} hint="90-day schedule" />
        <Kpi label="Average downtime" value={hrs(data.avgDown)} icon={Clock} hint="completed, 30 d" />
        <Kpi label="Maintenance costs (30 d)" value={inrShort(data.cost30)} icon={IndianRupee} />
      </div>

      <Card title="Tickets" pad={false} className="mt-4" sub="Click a ticket to update status, assign a service centre, add notes, parts and cost">
        <div className="flex flex-wrap items-center gap-2 p-4 pb-3 pt-3">
          <Select
            label="Status"
            value={status}
            onChange={setStatus}
            className="w-44"
            options={[
              { value: 'open', label: 'Open tickets' },
              { value: 'all', label: 'All tickets' },
              ...(['Open', 'In progress', 'Awaiting parts', 'Completed'] as TicketStatus[]).map((s) => ({ value: s, label: s })),
            ]}
          />
          <Select label="Priority" value={prio} onChange={setPrio} className="w-36" options={[{ value: 'all', label: 'Any priority' }, ...(['Critical', 'High', 'Medium', 'Low'] as Priority[]).map((p) => ({ value: p, label: p }))]} />
          <Select label="Category" value={cat} onChange={setCat} className="w-52" options={[{ value: 'all', label: 'All categories' }, ...CATS.map((c) => ({ value: c, label: c }))]} />
          <span className="ml-auto text-xs text-ink-2">{rows.length} tickets</span>
        </div>
        <DataTable
          rows={rows}
          rowKey={(t) => t.id}
          onRowClick={(t) => setEdit(t)}
          pageSize={12}
          resetKey={`${status}${prio}${cat}`}
          searchable
          searchText={(t) => `${t.id} ${t.vehicleId} ${t.category} ${t.serviceCentre}`}
          searchPlaceholder="Search ticket, auto, category"
          columns={[
            { key: 'id', header: 'Ticket ID', render: (t) => <span className="font-medium">{t.id}</span>, sort: (t) => t.reportedAt },
            { key: 'v', header: 'Auto ID', render: (t) => <LinkText to={`vehicle-${t.vehicleId}`}>{t.vehicleId}</LinkText>, sort: (t) => t.vehicleId },
            { key: 'c', header: 'Issue category', render: (t) => t.category, sort: (t) => t.category },
            { key: 'r', header: 'Reported', render: (t) => fmtDate(t.reportedAt), sort: (t) => t.reportedAt },
            { key: 'p', header: 'Priority', render: (t) => <Badge tone={prTone(t.priority)}>{t.priority}</Badge>, sort: (t) => ['Low', 'Medium', 'High', 'Critical'].indexOf(t.priority) },
            { key: 'sc', header: 'Service centre', render: (t) => t.serviceCentre, hideBelow: 'lg' },
            { key: 's', header: 'Status', render: (t) => <Badge tone={statusTone(t.status)}>{t.status}</Badge>, sort: (t) => t.status },
            { key: 'e', header: 'Est. completion', render: (t) => fmtDate(t.estimatedCompletion), hideBelow: 'md' },
            { key: 'a', header: 'Actual completion', render: (t) => (t.completedAt ? fmtDate(t.completedAt) : '—'), hideBelow: 'md', sort: (t) => t.completedAt ?? 0 },
          ]}
        />
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Overdue and upcoming services" sub="Periodic service every 90 days" pad={false}>
          <ul className="max-h-[300px] divide-y divide-line/60 overflow-y-auto px-2 pb-2">
            {[...data.overdue.map((x) => ({ ...x, od: true })), ...data.upcoming.map((x) => ({ ...x, od: false }))].map((x) => (
              <li key={x.v.id} className="flex items-center justify-between gap-3 px-2 py-2.5">
                <span className="min-w-0">
                  <LinkText to={`vehicle-${x.v.id}`}>{x.v.id}</LinkText>
                  <span className="block text-[11px] text-ink-2">
                    Due {fmtDate(x.due)} · {repo.zoneName(x.v.zoneId)}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <Badge tone={x.od ? 'red' : 'amber'}>{x.od ? `Overdue ${Math.floor((repo.now - x.due) / DAY)} d` : `In ${Math.ceil((x.due - repo.now) / DAY)} d`}</Badge>
                  <Button size="sm" onClick={() => schedule(x.v.id)}>
                    Schedule
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Maintenance cost trend" sub="Completed ticket costs per week, last 12 weeks">
          <ChartBox height={260}>
            <BarChart data={data.weeks} margin={{ top: 6, right: 8, left: -4, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis {...axisProps} tickFormatter={inrShort} width={56} />
              <Tooltip content={<TooltipBox fmt={(x: number) => inr(x)} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Bar dataKey="cost" name="Cost" fill={C.warn} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartBox>
        </Card>
        {[
          { t: 'Most common repair categories', s: 'Repair tickets, last 120 days (excl. periodic service)', d: data.cats, color: C.em2, w: 150, unit: '' },
          { t: 'Vehicle downtime', s: 'Hours off the road, last 120 days · top 12', d: data.down, color: C.err, w: 52, unit: ' h' },
          { t: 'Maintenance frequency by vehicle', s: 'Tickets per auto, last 120 days · top 12', d: data.freq, color: C.info, w: 52, unit: '' },
        ].map((g) => (
          <Card key={g.t} title={g.t} sub={g.s}>
            <ChartBox height={280}>
              <BarChart data={g.d} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} onClick={(e: any) => e?.activeLabel?.startsWith?.('NA-') && go(`vehicle-${e.activeLabel}`)}>
                <XAxis type="number" {...axisProps} />
                <YAxis type="category" dataKey="name" {...axisProps} width={g.w} tick={{ fill: C.axis, fontSize: 10.5 }} />
                <Tooltip content={<TooltipBox fmt={(x: number) => `${x}${g.unit}`} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="value" name={g.t.includes('downtime') ? 'Downtime' : 'Tickets'} fill={g.color} radius={[0, 3, 3, 0]} cursor="pointer" />
              </BarChart>
            </ChartBox>
          </Card>
        ))}
      </div>

      {edit && <TicketModal ticket={edit} onClose={() => setEdit(null)} canEdit={canEdit} />}
      {create !== null && <CreateModal initialVehicle={create} onClose={() => setCreate(null)} />}
    </div>
  );
}

function TicketModal({ ticket, onClose, canEdit }: { ticket: MaintenanceTicket; onClose: () => void; canEdit: boolean }) {
  const { repo, user, changed, toast } = useApp();
  const [status, setStatus] = useState<TicketStatus>(ticket.status);
  const [centre, setCentre] = useState(ticket.serviceCentre);
  const [note, setNote] = useState('');
  const [parts, setParts] = useState(ticket.partsReplaced.join(', '));
  const [cost, setCost] = useState(String(ticket.cost || ''));
  const save = () => {
    const c = Number(cost.replace(/[^\d.]/g, ''));
    if (cost && (!isFinite(c) || c < 0)) return toast('Enter a valid cost in rupees.', 'err');
    repo.updateTicket(ticket.id, { status, serviceCentre: centre, partsReplaced: parts.split(',').map((s) => s.trim()).filter(Boolean), cost: c || 0, notes: note.trim() ? [...ticket.notes, `${user.name}: ${note.trim()}`] : ticket.notes }, user.name);
    changed();
    toast(`${ticket.id} updated`);
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`${ticket.id} · ${ticket.vehicleId} · ${ticket.category}`}
      wide
      footer={
        canEdit ? (
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" onClick={save}>
              Save changes
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>Close (read only for your role)</Button>
        )
      }
    >
      <p className="mb-4 text-[13px] text-ink-2">
        {ticket.description} · reported {fmtDateTime(ticket.reportedAt)} · priority {ticket.priority}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Status">
          <select disabled={!canEdit} className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as TicketStatus)}>
            {(['Open', 'In progress', 'Awaiting parts', 'Completed'] as TicketStatus[]).map((s) => (
              <option key={s} className="bg-[#111914]">
                {s}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Service centre">
          <select disabled={!canEdit} className={inputCls} value={centre} onChange={(e) => setCentre(e.target.value)}>
            {SERVICE_CENTRES.map((s) => (
              <option key={s} className="bg-[#111914]">
                {s}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Parts replaced" hint="Separate with commas">
          <input disabled={!canEdit} className={inputCls} value={parts} onChange={(e) => setParts(e.target.value)} placeholder="e.g. Brake shoes, Brake cable" />
        </Field>
        <Field label="Service cost (₹)">
          <input disabled={!canEdit} inputMode="numeric" className={inputCls} value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0" />
        </Field>
      </div>
      <Field label="Add repair note">
        <textarea disabled={!canEdit} className={`${inputCls} mt-0 h-20 py-2`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was done, what is pending…" />
      </Field>
      {ticket.notes.length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-[11px] font-medium text-ink-2">Notes</p>
          <ul className="space-y-1 text-xs text-ink">
            {ticket.notes.map((n, i) => (
              <li key={i}>· {n}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 text-[11px] text-ink-2">
        Estimated completion {fmtDateTime(ticket.estimatedCompletion)}
        {ticket.completedAt ? ` · completed ${fmtDateTime(ticket.completedAt)} · downtime ${hrs(ticket.downtimeHours)}` : ''}
      </p>
    </Modal>
  );
}

function CreateModal({ initialVehicle, onClose }: { initialVehicle: string; onClose: () => void }) {
  const { repo, user, changed, toast } = useApp();
  const [vid, setVid] = useState(initialVehicle || '');
  const [category, setCategory] = useState(CATS[1]);
  const [priority, setPriority] = useState<Priority>('Medium');
  const [centre, setCentre] = useState(SERVICE_CENTRES[0]);
  const [desc, setDesc] = useState('');
  const submit = () => {
    const v = repo.vehicle(vid.trim().toUpperCase());
    if (!v) return toast('Enter a valid Auto ID, for example NA-042.', 'err');
    if (!desc.trim()) return toast('Describe the issue.', 'err');
    const t = repo.createTicket(
      { vehicleId: v.id, category, description: desc.trim(), reportedAt: Date.now(), priority, serviceCentre: centre, status: 'Open', estimatedCompletion: Date.now() + (priority === 'Critical' ? 24 : 48) * HOUR, completedAt: null, partsReplaced: [], cost: 0, downtimeHours: 0, notes: [`Created by ${user.name}`], periodic: category === 'Periodic service' },
      user.name,
    );
    repo.refresh(Date.now());
    changed();
    toast(`${t.id} created for ${v.id}. The auto now shows as under maintenance.`);
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Create maintenance ticket"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" icon={Wrench} onClick={submit}>
            Create ticket
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Auto ID">
          <input className={inputCls} value={vid} onChange={(e) => setVid(e.target.value)} placeholder="NA-042" list="auto-ids" autoFocus={!initialVehicle} />
          <datalist id="auto-ids">
            {repo.vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.registration}
              </option>
            ))}
          </datalist>
        </Field>
        <Field label="Issue category">
          <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATS.map((c) => (
              <option key={c} className="bg-[#111914]">
                {c}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Priority">
          <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            {(['Low', 'Medium', 'High', 'Critical'] as Priority[]).map((p) => (
              <option key={p} className="bg-[#111914]">
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Service centre">
          <select className={inputCls} value={centre} onChange={(e) => setCentre(e.target.value)}>
            {SERVICE_CENTRES.map((s) => (
              <option key={s} className="bg-[#111914]">
                {s}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="mt-3">
        <Field label="Description">
          <textarea className={`${inputCls} h-20 py-2`} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What is wrong with the auto?" />
        </Field>
      </div>
    </Modal>
  );
}
