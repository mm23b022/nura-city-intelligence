import { useId } from 'react';
import { ChevronsLeft, ChevronsRight, LogOut, Settings } from 'lucide-react';
import { NAV } from './nav';
import { Avatar, cx } from '../common/ui';
import { go } from '../../hooks/useRoute';
import { useApp } from '../../hooks/useApp';

export function Logo({ collapsed }: { collapsed?: boolean }) {
  const gid = `lg${useId().replace(/:/g, '')}`;
  return (
    <div className="flex items-center gap-2.5">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden className="shrink-0">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#00D084" />
            <stop offset="1" stopColor="#00A86B" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="#0F2219" stroke="#1E4434" />
        <path d="M9 23V9.5l14 13V9" fill="none" stroke={`url(#${gid})`} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {!collapsed && (
        <div className="leading-none">
          <p className="text-[15px] font-bold tracking-[0.18em] text-ink">NURA</p>
          <p className="mt-1 text-[9.5px] font-semibold tracking-[0.16em] text-em/80">CITY INTELLIGENCE</p>
        </div>
      )}
    </div>
  );
}

export function Sidebar({ active, collapsed, onToggle, onNavigate, onLogout }: { active: string; collapsed: boolean; onToggle: () => void; onNavigate?: () => void; onLogout: () => void }) {
  const { user } = useApp();
  return (
    <nav aria-label="Main navigation" className={cx('flex h-full flex-col border-r border-line bg-bg-side transition-[width] duration-200', collapsed ? 'w-[72px]' : 'w-[252px]')}>
      <div className={cx('flex h-16 items-center border-b border-line', collapsed ? 'justify-center px-2' : 'justify-between px-4')}>
        <button onClick={() => go('overview')} aria-label="NURA home">
          <Logo collapsed={collapsed} />
        </button>
        {!collapsed && (
          <button onClick={onToggle} className="hidden h-7 w-7 place-items-center rounded-md text-ink-2 hover:bg-white/5 hover:text-ink lg:grid" aria-label="Collapse sidebar">
            <ChevronsLeft className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="no-scrollbar flex-1 overflow-y-auto px-3 py-3">
        {NAV.map((s, si) => (
          <div key={s.section} className={cx(si > 0 && 'mt-4 border-t border-line/60 pt-3')}>
            {!collapsed && <p className="mb-1.5 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-2/60">{s.section}</p>}
            <ul className="space-y-0.5">
              {s.items.map((it) => {
                const on = active === it.id;
                const Icon = it.icon;
                return (
                  <li key={it.id} className="group relative">
                    <a
                      href={`#${it.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        go(it.id);
                        onNavigate?.();
                      }}
                      aria-current={on ? 'page' : undefined}
                      className={cx(
                        'relative flex h-9 items-center gap-3 rounded-lg text-[13px] font-medium transition',
                        collapsed ? 'justify-center' : 'px-2.5',
                        on ? 'bg-em/[0.1] text-ink' : 'text-ink-2 hover:bg-white/[0.03] hover:text-ink',
                      )}
                    >
                      {on && <span className="absolute left-0 top-2 h-5 w-[3px] rounded-r bg-em" />}
                      <Icon className={cx('h-[17px] w-[17px] shrink-0', on ? 'text-em' : 'text-ink-2 group-hover:text-ink')} />
                      {!collapsed && <span className="truncate">{it.label}</span>}
                    </a>
                    {collapsed && (
                      <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md border border-line bg-[#0B110D] px-2.5 py-1.5 text-xs text-ink opacity-0 shadow-pop transition group-hover:opacity-100">{it.label}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line p-3">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <button onClick={onToggle} className="grid h-8 w-8 place-items-center rounded-md text-ink-2 hover:bg-white/5 hover:text-ink" aria-label="Expand sidebar">
              <ChevronsRight className="h-4 w-4" />
            </button>
            <Avatar name={user.name} size={30} />
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.02] p-2">
            <Avatar name={user.name} size={34} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-ink">{user.name}</p>
              <p className="truncate text-[11px] text-ink-2">{user.role}</p>
            </div>
            <button onClick={() => go('settings')} className="grid h-7 w-7 place-items-center rounded-md text-ink-2 hover:bg-white/5 hover:text-ink" aria-label="Settings" title="Settings">
              <Settings className="h-4 w-4" />
            </button>
            <button onClick={onLogout} className="grid h-7 w-7 place-items-center rounded-md text-ink-2 hover:bg-err/10 hover:text-err" aria-label="Log out" title="Log out">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
