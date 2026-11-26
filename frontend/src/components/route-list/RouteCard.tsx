import { ChevronDown, Clock, Flag, Route as RouteIcon, ShieldCheck } from 'lucide-react';
import { memo, useState } from 'react';
import type { Route } from '../../shared/api/client';
import { formatClock, formatDuration } from '../../shared/format';
import { riskInfo, routeVerdict } from '../../shared/risk';
import { fmt, type UnitSystem } from '../../shared/units';
import { RouteLetter } from '../ui/RouteLetter';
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
      className={`rounded border bg-surface transition-shadow ${
        selected ? 'border-accent/50 shadow-glass ring-2 ring-accent-soft' : 'hairline hover:shadow-glass'} ${
        highlighted && !selected ? 'shadow-glass' : ''}`}
    >
      <button type="button" className="w-full p-4 text-left" aria-pressed={selected} onClick={() => onSelect(route.id)}>
        <div className="flex items-center gap-2.5">
          <RouteLetter name={route.name} active={selected} />
          <h3 className="flex-1 text-base font-bold">{route.name}</h3>
          {recommended && (
            <span className="inline-flex items-center gap-1 rounded-sm bg-accent-soft px-2 py-1 text-xs font-bold uppercase tracking-wide text-accent-strong">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Best choice
            </span>
          )}
        </div>

        <p className={`mt-3 inline-flex items-center gap-2 rounded-sm px-2.5 py-1.5 text-sm font-semibold ${peak.soft} ${peak.text}`}>
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${peak.dot}`} aria-hidden="true" />
          {routeVerdict(s.peak_level, s.has_no_travel)}
        </p>

        <dl className="mt-3 grid grid-cols-3 divide-x divide-border/10 rounded-sm bg-surface-strong py-2">
          {[
            { icon: Clock, label: 'Drive', value: formatDuration(route.duration_s) },
            { icon: RouteIcon, label: 'Distance', value: fmt.distance(route.distance_mi, units) },
            { icon: Flag, label: 'Arrive', value: formatClock(route.arrival_time) },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="px-3">
              <dt className="flex items-center gap-1 text-xs font-semibold text-content-muted">
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />{label}
              </dt>
              <dd className="mt-0.5 text-lg font-bold tabular-nums leading-tight">{value}</dd>
            </div>
          ))}
        </dl>
      </button>

      <div className="space-y-3 px-4 pb-4">
        <RiskBar summary={s} units={units} />
        {recommended && reason && (
          <p className="rounded-sm border-l-2 border-accent bg-accent-soft/60 px-3 py-2 text-sm text-content">{reason}</p>
        )}
        <button type="button" aria-expanded={showStops} onClick={() => setShowStops((v) => !v)}
          className="flex w-full items-center justify-between rounded-sm px-1 py-1 text-sm font-semibold text-accent hover:bg-accent-soft/50">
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
