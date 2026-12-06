import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Repo, rangeFor } from '../services/repo';
import type { DateRange, Role } from '../types';
import { DAY } from '../utils/format';

interface Toast {
  id: number;
  text: string;
  tone: 'ok' | 'err' | 'info';
}

interface AppCtx {
  repo: Repo;
  /** Increments whenever data changes (refresh, edits) so pages recompute. */
  tick: number;
  range: DateRange;
  setPreset: (p: DateRange['preset'], custom?: { from: number; to: number }) => void;
  refresh: () => void;
  lastRefresh: number;
  refreshing: boolean;
  toast: (text: string, tone?: Toast['tone']) => void;
  toasts: Toast[];
  dismiss: (id: number) => void;
  user: { name: string; role: Role; email: string };
  setRole: (r: Role) => void;
  can: (perm: Permission) => boolean;
  changed: () => void;
}

export type Permission = 'viewContacts' | 'playRecordings' | 'editMaintenance' | 'reviewCalls' | 'export' | 'manageUsers' | 'viewFinance';

export const ROLE_PERMS: Record<Role, Permission[]> = {
  'Founder / Super Admin': ['viewContacts', 'playRecordings', 'editMaintenance', 'reviewCalls', 'export', 'manageUsers', 'viewFinance'],
  'Operations Manager': ['viewContacts', 'playRecordings', 'editMaintenance', 'reviewCalls', 'export', 'viewFinance'],
  'Fleet Manager': ['viewContacts', 'editMaintenance', 'export'],
  'Finance Manager': ['export', 'viewFinance'],
  'Maintenance Manager': ['editMaintenance', 'export'],
  'Customer Support': ['viewContacts', 'playRecordings', 'reviewCalls'],
  'Read-only Analyst': ['viewFinance'],
};

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ repo, children }: { repo: Repo; children: ReactNode }) {
  const [tick, setTick] = useState(0);
  const [range, setRange] = useState<DateRange>(() => rangeFor('today', repo.now));
  const [lastRefresh, setLast] = useState(repo.now);
  const [refreshing, setRefreshing] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [role, setRoleState] = useState<Role>(() => {
    try {
      return (localStorage.getItem('nura.role') as Role) || 'Founder / Super Admin';
    } catch {
      return 'Founder / Super Admin';
    }
  });

  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const refresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => {
      repo.refresh(Date.now());
      setRange((r) => (r.preset === 'custom' ? r : rangeFor(r.preset, repo.now)));
      setLast(repo.now);
      setTick((t) => t + 1);
      setRefreshing(false);
    }, 450);
  }, [repo]);

  // Auto-refresh the simulated live state every 30 s.
  useEffect(() => {
    const t = setInterval(() => {
      repo.refresh(Date.now());
      setRange((r) => (r.preset === 'custom' ? r : rangeFor(r.preset, repo.now)));
      setLast(repo.now);
      setTick((x) => x + 1);
    }, 30_000);
    return () => clearInterval(t);
  }, [repo]);

  const setPreset = useCallback(
    (p: DateRange['preset'], custom?: { from: number; to: number }) => {
      setRange(rangeFor(p, repo.now, custom));
    },
    [repo],
  );

  const setRole = (r: Role) => {
    setRoleState(r);
    try {
      localStorage.setItem('nura.role', r);
    } catch {
      /* storage unavailable */
    }
  };

  const value = useMemo<AppCtx>(
    () => ({
      repo,
      tick,
      range,
      setPreset,
      refresh,
      lastRefresh,
      refreshing,
      toast,
      toasts,
      dismiss: (id) => setToasts((t) => t.filter((x) => x.id !== id)),
      user: { name: 'Kaarthik V.', role, email: 'kaarthik@nura.example' },
      setRole,
      can: (p) => ROLE_PERMS[role].includes(p),
      changed: () => setTick((t) => t + 1),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [repo, tick, range, lastRefresh, refreshing, toasts, role],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}

export const rangeLabel = (r: DateRange) =>
  r.preset === 'today' ? 'Today' : r.preset === '7d' ? 'Last 7 days' : r.preset === '30d' ? 'Last 30 days' : `${Math.round((r.to - r.from) / DAY)} days`;
