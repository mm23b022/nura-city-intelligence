import { useEffect, useState } from 'react';
import { CheckCircle2, Info, LogIn, XCircle, X } from 'lucide-react';
import { Repo } from './services/repo';
import { AppProvider, useApp } from './hooks/useApp';
import { useRoute, type Route } from './hooks/useRoute';
import { Sidebar, Logo } from './components/layout/Sidebar';
import { TopBar, type Crumb } from './components/layout/TopBar';
import { PAGE_LABEL, PARENT } from './components/layout/nav';
import { Button, cx } from './components/common/ui';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { Overview } from './pages/Overview';
import { FleetMapPage } from './pages/FleetMap';
import { VehiclesPage } from './pages/Vehicles';
import { VehicleProfile } from './pages/VehicleProfile';
import { DriversPage } from './pages/Drivers';
import { DriverProfile } from './pages/DriverProfile';
import { TripsPage } from './pages/Trips';
import { TripDetail } from './pages/TripDetail';
import { FinancePage } from './pages/Finance';
import { BatteryPage } from './pages/Battery';
import { MaintenancePage } from './pages/Maintenance';
import { QualityPage } from './pages/Quality';
import { AIPage } from './pages/AIInsights';
import { ZonesPage } from './pages/Zones';
import { SettingsPage } from './pages/Settings';
import { CallDetailPage } from './pages/CallDetail';

export default function App() {
  const [repo, setRepo] = useState<Repo | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    // Let the splash paint, then build the demo dataset.
    const t = setTimeout(() => {
      try {
        setRepo(new Repo(Date.now()));
      } catch (e) {
        setErr(String(e));
      }
    }, 60);
    return () => clearTimeout(t);
  }, []);
  if (err)
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <p className="text-sm font-semibold text-err">Could not load the demo data.</p>
          <p className="mt-1 text-xs text-ink-2">{err}</p>
          <Button className="mt-4" onClick={() => location.reload()}>
            Try again
          </Button>
        </div>
      </div>
    );
  if (!repo)
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="flex flex-col items-center gap-4">
          <Logo />
          <div className="h-1 w-48 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full w-1/3 animate-shimmer rounded-full bg-[linear-gradient(90deg,transparent,#00D084,transparent)] bg-[length:200px_100%]" />
          </div>
          <p className="text-xs text-ink-2">Preparing the Chennai fleet dataset…</p>
        </div>
      </div>
    );
  return (
    <AppProvider repo={repo}>
      <Shell />
    </AppProvider>
  );
}

function crumbsFor(r: Route, repo: Repo): Crumb[] {
  const home: Crumb = { label: 'NURA', to: 'overview' };
  if ('id' in r) {
    const parent = PARENT[r.page];
    const label =
      r.page === 'vehicle' ? `${r.id}${repo.vehicle(r.id) ? ` · ${repo.vehicle(r.id)!.registration}` : ''}` : r.page === 'driver' ? repo.driver(r.id)?.name ?? r.id : r.page === 'trip' ? r.id : r.id;
    return [home, { label: PAGE_LABEL[parent], to: parent }, { label }];
  }
  return [home, { label: PAGE_LABEL[r.page] ?? 'Overview' }];
}

function Shell() {
  const route = useRoute();
  const { repo, toasts, dismiss, user } = useApp();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('nura.sidebar') === '1';
    } catch {
      return false;
    }
  });
  const [drawer, setDrawer] = useState(false);
  const [loggedOut, setLoggedOut] = useState(false);
  const active = 'id' in route ? PARENT[route.page] : route.page;
  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem('nura.sidebar', c ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !c;
    });
  };
  useEffect(() => {
    document.title = `${crumbsFor(route, repo).slice(-1)[0].label} · NURA City Intelligence`;
  }, [route, repo]);

  if (loggedOut)
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="w-full max-w-sm rounded-2xl border border-line bg-card p-8 text-center shadow-card">
          <div className="flex justify-center">
            <Logo />
          </div>
          <p className="mt-6 text-sm font-semibold text-ink">You have been signed out</p>
          <p className="mt-1 text-xs text-ink-2">This is a demo, so there is no real account. Sign back in to continue.</p>
          <Button variant="primary" icon={LogIn} className="mt-6 w-full" onClick={() => setLoggedOut(false)}>
            Sign in as {user.name}
          </Button>
        </div>
      </div>
    );

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="hidden shrink-0 lg:block">
        <Sidebar active={active} collapsed={collapsed} onToggle={toggle} onLogout={() => setLoggedOut(true)} />
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-[900] lg:hidden" onClick={() => setDrawer(false)}>
          <div className="absolute inset-0 bg-black/60" />
          <div className="absolute inset-y-0 left-0 animate-fadein" onClick={(e) => e.stopPropagation()}>
            <Sidebar active={active} collapsed={false} onToggle={() => setDrawer(false)} onNavigate={() => setDrawer(false)} onLogout={() => setLoggedOut(true)} />
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-7 shrink-0 items-center justify-center gap-2 border-b border-warn/10 bg-warn/[0.05] px-3 text-[10.5px] font-semibold tracking-[0.08em] text-warn/85">
          DEMO ENVIRONMENT — SYNTHETIC DATA
          <span className="hidden font-normal normal-case tracking-normal text-ink-2 md:inline">· Fictional Chennai fleet. Not NURA business results.</span>
        </div>
        <div id="main-scroll" className="relative flex-1 overflow-y-auto overflow-x-hidden">
          <TopBar crumbs={crumbsFor(route, repo)} onMenu={() => setDrawer(true)} onLogout={() => setLoggedOut(true)} />
          <main className="mx-auto w-full max-w-[1600px] px-4 pb-16 pt-6 lg:px-6" key={'id' in route ? `${route.page}-${route.id}` : route.page}>
            <ErrorBoundary resetKey={'id' in route ? `${route.page}-${route.id}` : route.page}>
              <Page route={route} />
            </ErrorBoundary>
          </main>
        </div>
      </div>
      <div className="fixed bottom-4 right-4 z-[1100] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={cx('flex animate-fadein items-start gap-2.5 rounded-xl border bg-[#0D140F] px-3.5 py-3 text-[13px] shadow-pop', t.tone === 'err' ? 'border-err/30' : t.tone === 'info' ? 'border-info/30' : 'border-em/30')}>
            {t.tone === 'err' ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-err" /> : t.tone === 'info' ? <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-em" />}
            <span className="flex-1 text-ink">{t.text}</span>
            <button onClick={() => dismiss(t.id)} className="text-ink-2 hover:text-ink" aria-label="Dismiss">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Page({ route }: { route: Route }) {
  switch (route.page) {
    case 'overview':
      return <Overview />;
    case 'fleet-map':
      return <FleetMapPage />;
    case 'vehicles':
      return <VehiclesPage />;
    case 'vehicle':
      return <VehicleProfile id={route.id} />;
    case 'drivers':
      return <DriversPage />;
    case 'driver':
      return <DriverProfile id={route.id} />;
    case 'trips':
      return <TripsPage />;
    case 'trip':
      return <TripDetail id={route.id} />;
    case 'finance':
      return <FinancePage />;
    case 'battery':
      return <BatteryPage />;
    case 'maintenance':
      return <MaintenancePage />;
    case 'quality':
      return <QualityPage />;
    case 'call':
      return <CallDetailPage id={route.id} />;
    case 'ai':
      return <AIPage />;
    case 'zones':
      return <ZonesPage />;
    case 'settings':
      return <SettingsPage />;
  }
}
