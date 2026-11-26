import { riskInfo } from '../../shared/risk';

/** Level as a pastel chip with dark ink text and a dot: never colour alone (S8). */
export function RiskPill({ level, size = 'md' }: { level: number | null | undefined; size?: 'sm' | 'md' }) {
  const info = riskInfo(level);
  const pad = size === 'sm' ? 'px-1.5 py-0.5 text-xs' : 'px-2 py-1 text-sm';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-sm font-semibold ${info.soft} ${info.text} ${pad}`}>
      <span className={`h-2 w-2 rounded-full ${info.dot}`} aria-hidden="true" />
      {info.label}
    </span>
  );
}
