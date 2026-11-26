import type { Route } from '../../shared/api/client';
import { riskInfoByLabel } from '../../shared/risk';
import { fmt, type UnitSystem } from '../../shared/units';

const ORDER = ['Low', 'Moderate', 'High', 'Severe', 'No Travel'] as const;
// SVG fill classes from the risk tokens (S1).
const FILL: Record<string, string> = {
  Low: 'fill-risk-low', Moderate: 'fill-risk-moderate', High: 'fill-risk-high',
  Severe: 'fill-risk-severe', 'No Travel': 'fill-risk-no-travel', Unknown: 'fill-risk-unknown',
};

/** Share of the trip at each risk level, as a bar plus words (never colour alone, S8). */
export function RiskBar({ summary, units, compact = false }: { summary: Route['summary']; units: UnitSystem; compact?: boolean }) {
  const parts: { label: string; miles: number }[] = ORDER
    .map((label) => ({ label: label as string, miles: summary.miles_by_level[label] ?? 0 }))
    .concat(summary.unknown_mi > 0 ? [{ label: 'Unknown', miles: summary.unknown_mi }] : [])
    .filter((p) => p.miles > 0);
  const total = parts.reduce((s, p) => s + p.miles, 0) || 1;
  let x = 0;
  const worstFirst = [...parts].reverse();
  return (
    <div>
      <svg className={`${compact ? 'h-1.5' : 'h-2'} w-full overflow-hidden rounded-full`} role="img" preserveAspectRatio="none"
        aria-label={worstFirst.map((p) => `${p.label} ${fmt.distance(p.miles, units)}`).join(', ')}>
        {parts.map((p) => {
          const w = (p.miles / total) * 100;
          const rect = <rect key={p.label} x={`${x}%`} y="0" width={`${w}%`} height="100%" className={FILL[p.label]} />;
          x += w;
          return rect;
        })}
      </svg>
      {!compact && (
      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-content-muted">
        {worstFirst.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-1">
            <span className={`h-2 w-2 rounded-full ${riskInfoByLabel(p.label).dot}`} aria-hidden="true" />
            <span className="font-semibold text-content">{fmt.distance(p.miles, units)}</span> {p.label.toLowerCase()}
          </span>
        ))}
      </p>
      )}
    </div>
  );
}
