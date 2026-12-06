import type { ReactNode } from 'react';
import { DemoTag } from '../common/ui';

export function PageHeader({ title, subtitle, actions, meta, demo = true }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; meta?: ReactNode; demo?: boolean }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink sm:text-[26px]">{title}</h1>
          {demo && <DemoTag />}
        </div>
        {subtitle && <p className="mt-1 max-w-2xl text-[13px] text-ink-2">{subtitle}</p>}
        {meta && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-2">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
