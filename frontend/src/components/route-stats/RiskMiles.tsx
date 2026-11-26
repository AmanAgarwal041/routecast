import type { Route } from '../../shared/api/client';
import { riskInfoByLabel } from '../../shared/risk';
import { riskShares } from '../../shared/routeStats';
import { fmt, KM_PER_MI, type UnitSystem } from '../../shared/units';
import { NumberTicker } from '../ui/magic/NumberTicker';

// Literal class names so Tailwind keeps them.
const FILL: Record<string, string> = {
  low: 'fill-risk-low', moderate: 'fill-risk-moderate', high: 'fill-risk-high',
  severe: 'fill-risk-severe', 'no-travel': 'fill-risk-no-travel', unknown: 'fill-risk-unknown',
};

/**
 * How much of the drive is in each kind of weather, in words first: a one-line summary, then
 * one row per level that actually occurs (distance, share and what it means for the driver),
 * and the levels that never occur named in one line.
 */
export function RiskMiles({ summary, units }: { summary: Route['summary']; units: UnitSystem }) {
  const { rows, absent, total } = riskShares(summary);
  const k = units === 'metric' ? KM_PER_MI : 1;
  const unit = units === 'metric' ? 'km' : 'mi';
  const clear = rows.find((r) => r.label === 'Low');
  const worse = rows.filter((r) => r.label !== 'Low' && r.label !== 'Unknown');
  return (
    <div className="space-y-2">
      <p className="text-sm">
        {clear && clear.share >= 0.995 && !worse.length
          ? <><b>Clear weather</b> for the whole {fmt.distance(total, units)}.</>
          : <>
            <b>{Math.round((clear?.share ?? 0) * 100)}%</b> of the {fmt.distance(total, units)} is in clear weather
            {worse.length > 0 && <>; <b>{fmt.distance(worse.reduce((s, r) => s + r.miles, 0), units)}</b> needs extra care</>}.
          </>}
      </p>
      <ul className="space-y-1.5">
        {rows.map((r) => {
          const info = riskInfoByLabel(r.label);
          const pct = Math.round(r.share * 100);
          return (
            <li key={r.label} className="grid grid-cols-7 items-center gap-2 text-xs">
              <span className="col-span-3 flex min-w-0 items-center gap-1.5">
                <span className={`h-2 w-2 shrink-0 rounded-full ${info.dot}`} aria-hidden="true" />
                <span className="truncate"><b className={info.text}>{r.label === 'Low' ? 'Clear' : r.label}</b>
                  <span className="text-content-muted"> · {r.label === 'Unknown' ? 'beyond forecast' : info.hint.toLowerCase()}</span></span>
              </span>
              <span className="col-span-2 h-1.5 bg-surface-strong" aria-hidden="true">
                <svg className="block h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 1">
                  <rect width={Math.max(r.share * 100, 1)} height="1" className={FILL[info.key]} />
                </svg>
              </span>
              <span className="col-span-2 whitespace-nowrap text-right tabular-nums">
                <b><NumberTicker value={Math.round(r.miles * k)} /></b> {unit}
                <span className="text-content-muted"> · {pct < 1 ? '<1' : pct}%</span>
              </span>
            </li>
          );
        })}
      </ul>
      {absent.length > 0 && (
        <p className="text-xs text-content-muted">None: {absent.join(', ').replace('Low', 'clear')}.</p>
      )}
    </div>
  );
}
