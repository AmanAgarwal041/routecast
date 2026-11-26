import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface Props {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
  sub?: ReactNode;
  className?: string;
}

/** Small labelled number: icon + caption on top, value below, optional one-line note. */
export function StatTile({ icon: Icon, label, children, sub, className = '' }: Props) {
  return (
    <div className={`rounded-sm border hairline bg-surface px-2.5 py-2 ${className}`}>
      <dt className="flex items-center gap-1 text-xs font-medium text-content-muted">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />{label}
      </dt>
      <dd className="mt-0.5 text-base font-bold leading-tight tabular-nums">{children}</dd>
      {sub && <dd className="mt-0.5 text-xs leading-snug text-content-muted">{sub}</dd>}
    </div>
  );
}
