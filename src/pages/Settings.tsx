import { useState } from 'react';
import { Check, KeyRound, Lock, Plug, PlugZap, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useApp, ROLE_PERMS, type Permission } from '../hooks/useApp';
import { PageHeader } from '../components/layout/PageHeader';
import { Avatar, Badge, Button, Card, DL, Field, Modal, Tabs, cx, inputCls } from '../components/common/ui';
import { DataTable } from '../components/tables/DataTable';
import { ADMINS } from '../services/repo';
import { ago, fmtDateTime } from '../utils/format';
import type { AdminUser, Role } from '../types';

type Tab = 'profile' | 'users' | 'roles' | 'integrations' | 'notifications' | 'security' | 'audit';
const PERM_LABEL: Record<Permission, string> = {
  viewContacts: 'See driver phone numbers',
  playRecordings: 'Open call transcripts & recordings',
  editMaintenance: 'Create & edit maintenance tickets',
  reviewCalls: 'Review AI call analyses',
  export: 'Export data (CSV / reports)',
  manageUsers: 'Manage users & roles',
  viewFinance: 'View revenue & finance',
};

function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={cx('relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-40', on ? 'bg-em' : 'bg-white/10')}>
      <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', on ? 'left-[22px]' : 'left-0.5')} />
    </button>
  );
}

export function SettingsPage() {
  const { repo, user, can, toast, changed, tick } = useApp();
  const [tab, setTab] = useState<Tab>('profile');
  const [users, setUsers] = useState<AdminUser[]>(() => ADMINS.map((a) => ({ ...a })));
  const [invite, setInvite] = useState(false);
  const [inv, setInv] = useState({ name: '', email: '', role: 'Read-only Analyst' as Role });
  const [notif, setNotif] = useState({ battery: true, maintenance: true, cancellations: true, pickup: true, calls: true, digest: false, email: true, push: false });
  const [sec, setSec] = useState({ twofa: true, timeout: '30', mask: true, recordings: true });
  const [apiUrl, setApiUrl] = useState(() => {
    try {
      return localStorage.getItem('nura.apiUrl') ?? 'http://localhost:8790/api';
    } catch {
      return 'http://localhost:8790/api';
    }
  });
  const [apiState, setApiState] = useState<null | { ok: boolean; text: string }>(null);
  const manage = can('manageUsers');
  void tick;

  const audit = (action: string, target: string) => {
    repo.log(user.name, action, target);
    changed();
  };

  const testApi = async () => {
    setApiState(null);
    try {
      localStorage.setItem('nura.apiUrl', apiUrl);
    } catch {
      /* ignore */
    }
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(`${apiUrl.replace(/\/$/, '')}/health`, { signal: ctl.signal });
      clearTimeout(t);
      const j = await r.json();
      setApiState({ ok: r.ok, text: r.ok ? `Connected · ${j.vehicles ?? '?'} vehicles · ${j.source ?? ''}` : `HTTP ${r.status}` });
    } catch {
      setApiState({ ok: false, text: 'Could not reach the API. On the hosted demo, outside connections are blocked; run the app locally with `npm run api`.' });
    }
  };

  return (
    <div className="animate-fadein">
      <PageHeader title="Settings & Administration" subtitle="Users, roles, integrations, notifications, security and the audit log." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'profile', label: 'Profile' },
          { value: 'users', label: 'Users', count: users.length },
          { value: 'roles', label: 'Roles & permissions' },
          { value: 'integrations', label: 'API & data sources' },
          { value: 'notifications', label: 'Notifications' },
          { value: 'security', label: 'Security' },
          { value: 'audit', label: 'Audit log', count: repo.audit.length },
        ]}
      />
      <div className="mt-4">
        {tab === 'profile' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Admin profile">
              <div className="mb-4 flex items-center gap-4">
                <Avatar name={user.name} size={56} />
                <div>
                  <p className="text-base font-semibold text-ink">{user.name}</p>
                  <p className="text-xs text-ink-2">{user.email}</p>
                </div>
              </div>
              <DL
                items={[
                  ['Role', user.role],
                  ['Organisation', 'NURA Electric Mobility (demo)'],
                  ['Time zone', 'Asia/Kolkata (IST)'],
                  ['Currency & formats', 'INR (₹) · DD MMM YYYY · km'],
                ]}
              />
            </Card>
            <Card title="What your role can do" sub="Switch the preview role from the profile menu (top right)">
              <ul className="space-y-2">
                {(Object.keys(PERM_LABEL) as Permission[]).map((p) => (
                  <li key={p} className="flex items-center justify-between text-[13px]">
                    <span className="text-ink">{PERM_LABEL[p]}</span>
                    {can(p) ? <Check className="h-4 w-4 text-em" /> : <X className="h-4 w-4 text-ink-2/50" />}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        )}

        {tab === 'users' && (
          <Card
            title="User management"
            sub="Operations team access"
            pad={false}
            action={
              <Button size="sm" variant="primary" icon={UserPlus} onClick={() => (manage ? setInvite(true) : toast('Only a Super Admin can add users.', 'err'))}>
                Add user
              </Button>
            }
          >
            <div className="pt-2">
              <DataTable
                rows={users}
                rowKey={(u) => u.id}
                pageSize={12}
                columns={[
                  {
                    key: 'n',
                    header: 'User',
                    render: (u) => (
                      <span className="flex items-center gap-2.5">
                        <Avatar name={u.name} size={28} />
                        <span>
                          <span className="block font-medium text-ink">{u.name}</span>
                          <span className="block text-[11px] text-ink-2">{u.email}</span>
                        </span>
                      </span>
                    ),
                  },
                  {
                    key: 'r',
                    header: 'Role',
                    render: (u) => (
                      <select
                        disabled={!manage || u.id === 'U-01'}
                        value={u.role}
                        onChange={(e) => {
                          const role = e.target.value as Role;
                          setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, role } : x)));
                          audit('Changed role', `${u.name} → ${role}`);
                          toast(`${u.name} is now ${role}`);
                        }}
                        className="h-8 rounded-lg border border-line bg-card-up px-2 text-xs text-ink disabled:opacity-60"
                      >
                        {Object.keys(ROLE_PERMS).map((r) => (
                          <option key={r} className="bg-[#111914]">
                            {r}
                          </option>
                        ))}
                      </select>
                    ),
                  },
                  { key: 'l', header: 'Last active', render: (u) => <span className="text-ink-2">{u.lastActiveAt ? ago(u.lastActiveAt, repo.now) : 'Invited'}</span>, hideBelow: 'md' },
                  {
                    key: 'a',
                    header: 'Access',
                    render: (u) => (
                      <span className="flex items-center gap-2">
                        <Toggle
                          on={u.active}
                          disabled={!manage || u.id === 'U-01'}
                          label={`Access for ${u.name}`}
                          onChange={(v) => {
                            setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, active: v } : x)));
                            audit(v ? 'Enabled user' : 'Disabled user', u.name);
                          }}
                        />
                        <span className="text-xs text-ink-2">{u.active ? 'Active' : 'Disabled'}</span>
                      </span>
                    ),
                  },
                ]}
              />
            </div>
            {!manage && (
              <p className="flex items-center gap-1.5 px-5 pb-4 text-[11px] text-ink-2">
                <Lock className="h-3 w-3" /> Read only: your role cannot manage users.
              </p>
            )}
          </Card>
        )}

        {tab === 'roles' && (
          <Card title="Role-based permissions" sub="Sensitive customer data, contact details and recordings are protected by role" pad={false}>
            <div className="overflow-x-auto p-4 pt-2">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr>
                    <th className="pb-2 text-left font-medium text-ink-2">Permission</th>
                    {Object.keys(ROLE_PERMS).map((r) => (
                      <th key={r} className="px-2 pb-2 text-center text-[11px] font-medium text-ink-2">
                        {r.replace(' / Super Admin', ' / Admin')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(Object.keys(PERM_LABEL) as Permission[]).map((p) => (
                    <tr key={p} className="border-t border-line/60">
                      <td className="py-2.5 pr-3 text-ink">{PERM_LABEL[p]}</td>
                      {(Object.keys(ROLE_PERMS) as Role[]).map((r) => (
                        <td key={r} className="px-2 py-2.5 text-center">
                          {ROLE_PERMS[r].includes(p) ? <Check className="mx-auto h-4 w-4 text-em" /> : <span className="text-ink-2/40">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-[11px] text-ink-2">Data export permissions are the “Export data” row. Every export, phone reveal and call review is written to the audit log.</p>
            </div>
          </Card>
        )}

        {tab === 'integrations' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="API configuration status" sub="This demo is not connected to NURA's private systems">
              <ul className="divide-y divide-line/60">
                {[
                  ['NURA Driver App API', 'Trips, driver status, earnings', false],
                  ['GPS / telematics', 'Live vehicle positions and battery', false],
                  ['Charging hubs (OCPP)', 'Charging sessions and energy', false],
                  ['Payments gateway', 'UPI / wallet settlements, refunds', false],
                  ['Call recordings + AI Call Analyzer', 'Customer–driver call analysis', false],
                  ['Synthetic demo dataset', 'Built into this app', true],
                ].map(([n, d, ok]) => (
                  <li key={n as string} className="flex items-center justify-between gap-3 py-3">
                    <span className="flex items-start gap-3">
                      {ok ? <PlugZap className="mt-0.5 h-4 w-4 text-em" /> : <Plug className="mt-0.5 h-4 w-4 text-ink-2" />}
                      <span>
                        <span className="block text-[13px] text-ink">{n}</span>
                        <span className="block text-[11px] text-ink-2">{d}</span>
                      </span>
                    </span>
                    <Badge tone={ok ? 'green' : 'grey'}>{ok ? 'Active' : 'Not connected'}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title="Data source settings">
              <DL
                cols={1}
                items={[
                  ['Current source', 'In-browser synthetic dataset (seeded, consistent across pages)'],
                  ['History window', `${Math.round((repo.now - repo.d.start) / 86400000)} days`],
                  ['Records', `${repo.vehicles.length} autos · ${repo.drivers.length} drivers · ${repo.visibleTrips().length.toLocaleString('en-IN')} bookings · ${repo.d.charging.length.toLocaleString('en-IN')} charging sessions · ${repo.d.tickets.length} tickets`],
                ]}
              />
              <div className="mt-4">
                <Field label="Sample REST API base URL" hint="Run `npm run api` locally to start a sample API that serves the same data model.">
                  <input className={inputCls} value={apiUrl} onChange={(e) => setApiUrl(e.target.value)} />
                </Field>
                <div className="mt-2 flex items-center gap-2">
                  <Button size="sm" onClick={testApi}>
                    Test connection
                  </Button>
                  {apiState && <span className={cx('text-xs', apiState.ok ? 'text-em' : 'text-warn')}>{apiState.text}</span>}
                </div>
              </div>
            </Card>
          </div>
        )}

        {tab === 'notifications' && (
          <Card title="Notification preferences">
            <div className="grid gap-x-10 gap-y-1 md:grid-cols-2">
              {(
                [
                  ['battery', 'Low and critical battery'],
                  ['maintenance', 'Maintenance tickets and overdue services'],
                  ['cancellations', 'Cancellation spikes by zone'],
                  ['pickup', 'High pickup times'],
                  ['calls', 'Calls waiting for human review'],
                  ['digest', 'Daily operations digest (8 AM)'],
                  ['email', 'Send by email'],
                  ['push', 'Send as mobile push'],
                ] as [keyof typeof notif, string][]
              ).map(([k, l]) => (
                <div key={k} className="flex items-center justify-between border-b border-line/60 py-3">
                  <span className="text-[13px] text-ink">{l}</span>
                  <Toggle
                    on={notif[k]}
                    label={l}
                    onChange={(v) => {
                      setNotif((n) => ({ ...n, [k]: v }));
                      audit('Updated notification preference', `${l}: ${v ? 'on' : 'off'}`);
                    }}
                  />
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-ink-2">In this demo, preferences are kept for this session only; no emails or push messages are sent.</p>
          </Card>
        )}

        {tab === 'security' && (
          <Card title="Security settings" sub="Demo controls; changes are written to the audit log">
            <div className="space-y-1">
              {[
                ['twofa', 'Require two-step verification for all admins', ShieldCheck],
                ['mask', 'Mask phone numbers by default', Lock],
                ['recordings', 'Restrict call recordings to approved roles', KeyRound],
              ].map(([k, l, Icon]: any) => (
                <div key={k} className="flex items-center justify-between border-b border-line/60 py-3">
                  <span className="flex items-center gap-2.5 text-[13px] text-ink">
                    <Icon className="h-4 w-4 text-ink-2" /> {l}
                  </span>
                  <Toggle
                    on={(sec as any)[k]}
                    label={l}
                    onChange={(v) => {
                      setSec((s) => ({ ...s, [k]: v }));
                      audit('Changed security setting', `${l}: ${v ? 'on' : 'off'}`);
                      toast('Security setting updated');
                    }}
                  />
                </div>
              ))}
              <div className="flex items-center justify-between py-3">
                <span className="text-[13px] text-ink">Sign out after inactivity</span>
                <select
                  value={sec.timeout}
                  onChange={(e) => {
                    setSec((s) => ({ ...s, timeout: e.target.value }));
                    audit('Changed session timeout', `${e.target.value} min`);
                  }}
                  className="h-8 rounded-lg border border-line bg-card-up px-2 text-xs text-ink"
                >
                  {['15', '30', '60', '240'].map((m) => (
                    <option key={m} value={m} className="bg-[#111914]">
                      {m} minutes
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </Card>
        )}

        {tab === 'audit' && (
          <Card title="Audit log" sub="Who did what, and when" pad={false}>
            <div className="pt-2">
              <DataTable
                rows={repo.audit}
                rowKey={(a) => a.id}
                pageSize={15}
                searchable
                searchText={(a) => `${a.actor} ${a.action} ${a.target}`}
                searchPlaceholder="Search the audit log"
                columns={[
                  { key: 'at', header: 'Time', render: (a) => fmtDateTime(a.at), sort: (a) => a.at },
                  { key: 'u', header: 'User', render: (a) => a.actor, sort: (a) => a.actor },
                  { key: 'a', header: 'Action', render: (a) => a.action },
                  { key: 't', header: 'Target', render: (a) => <span className="text-ink-2">{a.target}</span> },
                ]}
              />
            </div>
          </Card>
        )}
      </div>

      <Modal
        open={invite}
        onClose={() => setInvite(false)}
        title="Add user"
        footer={
          <>
            <Button variant="ghost" onClick={() => setInvite(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (!inv.name.trim() || !/^\S+@\S+\.\S+$/.test(inv.email)) return toast('Enter a name and a valid email.', 'err');
                setUsers((u) => [...u, { id: `U-${10 + u.length}`, name: inv.name.trim(), email: inv.email.trim(), role: inv.role, lastActiveAt: 0, active: true }]);
                audit('Invited user', `${inv.name} (${inv.role})`);
                toast(`${inv.name} added as ${inv.role}. (Demo: no email is sent.)`);
                setInvite(false);
                setInv({ name: '', email: '', role: 'Read-only Analyst' });
              }}
            >
              Add user
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Name">
            <input className={inputCls} value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} />
          </Field>
          <Field label="Email">
            <input className={inputCls} type="email" value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} />
          </Field>
          <Field label="Role">
            <select className={inputCls} value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value as Role })}>
              {Object.keys(ROLE_PERMS).map((r) => (
                <option key={r} className="bg-[#111914]">
                  {r}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Modal>
    </div>
  );
}
