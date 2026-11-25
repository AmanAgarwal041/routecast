import { AlertTriangle, Info } from 'lucide-react';
import type { ReactNode } from 'react';

interface Props {
  tone?: 'error' | 'warning' | 'info';
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

const TONES = {
  error: 'border-danger/40 text-danger',
  warning: 'border-risk-high/50 text-risk-high',
  info: 'hairline text-accent',
};

export function Alert({ tone = 'error', title, children, action }: Props) {
  const Icon = tone === 'info' ? Info : AlertTriangle;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex gap-3 rounded border bg-surface/90 p-3 ${TONES[tone]}`}
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-content">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-0.5 text-sm text-content-muted">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}
