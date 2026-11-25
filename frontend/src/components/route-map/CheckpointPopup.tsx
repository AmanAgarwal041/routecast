import { CloudRain, Snowflake, Wind, X } from 'lucide-react';
import type { Checkpoint, Route } from '../../shared/api/client';
import { formatClock } from '../../shared/format';
import { riskInfo } from '../../shared/risk';
import { fmt, type UnitSystem } from '../../shared/units';
import { RiskPill } from '../ui/RiskPill';

interface Props {
  route: Route;
  checkpoint: Checkpoint;
  units: UnitSystem;
  onClose: () => void;
}

/** What the driver meets at this stop, in big plain words. */
export function CheckpointPopup({ route, checkpoint: cp, units, onClose }: Props) {
  const last = cp.index === route.checkpoints.length - 1;
  const where = cp.index === 0 ? 'Start' : last ? 'Destination' : `${fmt.distance(cp.offset_mi, units)} in`;
  const w = cp.weather;
  return (
    <div className="glass w-72 p-3 text-content">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-content-muted">{route.name} · {where}</p>
          <p className="text-2xl font-bold tabular-nums">{formatClock(cp.eta)}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-sm p-1 text-content-muted hover:bg-content/5">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <RiskPill level={cp.level} />
        <span className="text-sm text-content-muted">{riskInfo(cp.level).hint}</span>
      </div>
      {w ? (
        <dl className="mt-3 grid grid-cols-3 gap-2 border-t hairline pt-3 text-center">
          <div>
            <dt className="flex items-center justify-center gap-1 text-xs text-content-muted"><Wind className="h-3.5 w-3.5" aria-hidden="true" />Wind</dt>
            <dd className="font-bold tabular-nums">{fmt.speed(w.wind_mph, units)}</dd>
            <dd className="text-xs text-content-muted">gusts {fmt.speed(w.gust_mph, units)}</dd>
          </div>
          <div>
            <dt className="flex items-center justify-center gap-1 text-xs text-content-muted"><CloudRain className="h-3.5 w-3.5" aria-hidden="true" />Rain</dt>
            <dd className="font-bold tabular-nums">{fmt.rate(w.rain_in_hr, units)}</dd>
          </div>
          <div>
            <dt className="flex items-center justify-center gap-1 text-xs text-content-muted"><Snowflake className="h-3.5 w-3.5" aria-hidden="true" />Snow</dt>
            <dd className="font-bold tabular-nums">{fmt.snow(w.snow_in_hr, units)}</dd>
          </div>
        </dl>
      ) : null}
      {cp.drivers.length > 0 && (
        <ul className="mt-3 space-y-1 border-t hairline pt-2 text-sm">
          {cp.drivers.map((d) => <li key={d}>{d}</li>)}
        </ul>
      )}
    </div>
  );
}
