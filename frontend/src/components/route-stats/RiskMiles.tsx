import type { Route } from '../../shared/api/client';
import { riskInfoByLabel } from '../../shared/risk';
import { KM_PER_MI, type UnitSystem } from '../../shared/units';
import { NumberTicker } from '../ui/magic/NumberTicker';
import { RiskBar } from '../route-list/RiskBar';

const LEVELS = ['Low', 'Moderate', 'High', 'Severe', 'No Travel'] as const;

/** Miles at each risk level as five small tiles over the share bar. */
export function RiskMiles({ summary, units }: { summary: Route['summary']; units: UnitSystem }) {
  const k = units === 'metric' ? KM_PER_MI : 1;
  return (
    <div>
      <RiskBar summary={summary} units={units} compact />
      <dl className="mt-2 grid grid-cols-5 gap-1">
        {LEVELS.map((label) => {
          const info = riskInfoByLabel(label);
          const miles = summary.miles_by_level[label] ?? 0;
          return (
            <div key={label} className={`rounded-sm px-0.5 py-1 text-center ${miles > 0 ? info.soft : 'bg-surface-strong/60'}`}>
              <dt className={`text-xs font-medium leading-tight tracking-tight ${miles > 0 ? info.text : 'text-content-muted'}`}>{label}</dt>
              <dd className={`text-sm font-bold ${miles > 0 ? info.text : 'text-content-muted'}`}>
                <NumberTicker value={Math.round(miles * k)} />
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="mt-1 text-right text-xs text-content-muted">{units === 'metric' ? 'km' : 'miles'} at each level</p>
    </div>
  );
}
