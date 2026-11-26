import { RISK_KEYS, riskInfo } from '../../shared/risk';

/** What the map colours mean, as one compact strip that sits with the map controls (S8: words + colour). */
export function MapLegend() {
  return (
    <div role="group" aria-label="Weather risk key"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border border-border/30 bg-surface/95 px-2.5 py-1.5 text-xs shadow-panel backdrop-blur">
      <span className="font-semibold text-content-muted">Weather risk</span>
      {RISK_KEYS.map((_, level) => {
        const r = riskInfo(level);
        return (
          <span key={r.key} className="inline-flex items-center gap-1" title={r.hint}>
            <span className={`h-2 w-3 ${r.bg}`} aria-hidden="true" />
            <span className="font-medium">{r.label}</span>
          </span>
        );
      })}
      <span className="inline-flex items-center gap-1 border-l border-border/20 pl-3 text-content-muted">
        <span className="h-2.5 w-2.5 rounded-full border-2 border-surface bg-accent-strong ring-1 ring-accent-strong/30" aria-hidden="true" />
        Truck at slider time
      </span>
    </div>
  );
}
