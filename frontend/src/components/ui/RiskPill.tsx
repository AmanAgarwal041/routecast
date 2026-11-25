import { riskInfo } from '../../shared/risk';

/** Level as colour + words, never colour alone (S8). */
export function RiskPill({ level, size = 'md' }: { level: number | null | undefined; size?: 'sm' | 'md' }) {
  const info = riskInfo(level);
  const pad = size === 'sm' ? 'px-1.5 py-0.5 text-xs' : 'px-2 py-1 text-sm';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-sm border hairline bg-surface/80 font-semibold ${pad}`}>
      <span className={`h-2.5 w-2.5 rounded-full ${info.dot}`} aria-hidden="true" />
      <span className={info.key === 'low' ? 'text-content' : info.text}>{info.label}</span>
    </span>
  );
}
