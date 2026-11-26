import { RISK_KEYS, riskInfo } from '../../shared/risk';

/** What the map colours mean, in words as well as colour (S8). */
export function MapLegend() {
  return (
    <ul className="space-y-1.5 text-sm">
      {RISK_KEYS.map((_, level) => {
        const r = riskInfo(level);
        return (
          <li key={r.key} className="flex items-center gap-2">
            <span className={`h-2 w-5 rounded-full ${r.bg}`} aria-hidden="true" />
            <span className="w-20 font-medium">{r.label}</span>
            <span className="text-xs text-content-muted">{r.hint}</span>
          </li>
        );
      })}
      <li className="flex items-center gap-2 border-t hairline pt-1.5">
        <span className="ml-1 h-3 w-3 rounded-full border-2 border-surface bg-accent shadow-glass" aria-hidden="true" />
        <span className="text-xs text-content-muted">Your truck at the time on the weather slider</span>
      </li>
    </ul>
  );
}
