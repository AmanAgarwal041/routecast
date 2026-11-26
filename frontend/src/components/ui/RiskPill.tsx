import { riskInfo } from '../../shared/risk';

const SIZES = {
  xs: 'gap-1 px-1.5 py-px text-xs leading-4',
  sm: 'gap-1 px-1.5 py-0.5 text-xs',
  md: 'gap-1.5 px-2 py-1 text-sm',
} as const;

/** Level as a small pastel chip with dark ink text and a dot: never colour alone (S8). */
export function RiskPill({ level, size = 'sm', label }: { level: number | null | undefined; size?: keyof typeof SIZES; label?: string }) {
  const info = riskInfo(level);
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full font-semibold ${info.soft} ${info.text} ${SIZES[size]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${info.dot}`} aria-hidden="true" />
      {label ?? info.label}
    </span>
  );
}
