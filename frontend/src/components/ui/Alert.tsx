import { AlertTriangle, Info } from 'lucide-react';
import type { ReactNode } from 'react';

interface Props {
  tone?: 'error' | 'warning' | 'info';
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

const TONES = {
  error: 'border-danger/30 bg-danger-soft text-danger',
  warning: 'border-risk-high/40 bg-risk-high-soft text-risk-high-ink',
  info: 'border-accent/20 bg-accent-soft/70 text-accent-strong',
};

export function Alert({ tone = 'error', title, children, action }: Props) {
  const Icon = tone === 'info' ? Info : AlertTriangle;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex gap-2 border p-2.5 text-sm ${TONES[tone]}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-content">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-0.5 text-xs text-content-muted">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}
