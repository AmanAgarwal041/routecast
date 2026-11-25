import { ChevronDown, ShieldCheck } from 'lucide-react';
import { memo, useState } from 'react';
import type { Route } from '../../shared/api/client';
import { formatClock, formatDuration } from '../../shared/format';
import { riskInfo, routeVerdict } from '../../shared/risk';
import { fmt, type UnitSystem } from '../../shared/units';
import { RiskBar } from './RiskBar';
import { StopList } from './StopList';

interface Props {
  route: Route;
  units: UnitSystem;
  recommended: boolean;
  reason?: string;
  selected: boolean;
  highlighted: boolean;
  activeCheckpoint: number | null;
  onSelect: (routeId: string) => void;
  onHover: (routeId: string | null) => void;
  onSelectCheckpoint: (routeId: string, index: number) => void;
}

export const RouteCard = memo(function RouteCard({
  route, units, recommended, reason, selected, highlighted, activeCheckpoint, onSelect, onHover, onSelectCheckpoint,
}: Props) {
  const [showStops, setShowStops] = useState(false);
  const s = route.summary;
  const peak = riskInfo(s.has_no_travel ? 4 : s.peak_level);
  return (
    <article
      onMouseEnter={() => onHover(route.id)}
      onMouseLeave={() => onHover(null)}
      className={`rounded border bg-surface/70 transition-colors ${
        selected ? 'border-accent ring-1 ring-accent' : 'hairline hover:bg-surface/90'} ${highlighted ? 'bg-surface/90' : ''}`}
    >
      <button type="button" className="w-full p-4 text-left" aria-pressed={selected} onClick={() => onSelect(route.id)}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold">{route.name}</h3>
          {recommended && (
            <span className="inline-flex items-center gap-1 rounded-sm bg-accent px-2 py-1 text-xs font-bold uppercase tracking-wide text-content-inverse">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Best choice
            </span>
          )}
        </div>

        <p className={`mt-1 flex items-center gap-2 text-base font-semibold ${peak.key === 'low' ? 'text-content' : peak.text}`}>
          <span className={`h-3 w-3 shrink-0 rounded-full ${peak.dot}`} aria-hidden="true" />
          {routeVerdict(s.peak_level, s.has_no_travel)}
        </p>

        <dl className="mt-3 grid grid-cols-3 gap-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-content-muted">Drive</dt>
            <dd className="text-xl font-bold tabular-nums">{formatDuration(route.duration_s)}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-content-muted">Distance</dt>
            <dd className="text-xl font-bold tabular-nums">{fmt.distance(route.distance_mi, units)}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-content-muted">Arrive</dt>
            <dd className="text-xl font-bold tabular-nums">{formatClock(route.arrival_time)}</dd>
          </div>
        </dl>
      </button>

      <div className="space-y-3 px-4 pb-4">
        <RiskBar summary={s} units={units} />
        {recommended && reason && (
          <p className="rounded-sm border-l-2 border-accent bg-accent/10 px-3 py-2 text-sm">{reason}</p>
        )}
        <button type="button" aria-expanded={showStops} onClick={() => setShowStops((v) => !v)}
          className="flex w-full items-center justify-between rounded-sm py-1 text-sm font-semibold text-accent">
          {showStops ? 'Hide' : 'Show'} weather stops ({route.checkpoints.length})
          <ChevronDown className={`h-4 w-4 transition-transform ${showStops ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {showStops && (
          <StopList route={route} units={units}
            activeIndex={selected ? activeCheckpoint : null}
            onSelect={(i) => onSelectCheckpoint(route.id, i)} />
        )}
      </div>
    </article>
  );
});
