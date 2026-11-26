import { ShieldCheck } from 'lucide-react';
import { memo } from 'react';
import type { Route } from '../../shared/api/client';
import { formatClock, formatDuration } from '../../shared/format';
import { fmt, type UnitSystem } from '../../shared/units';
import { MagicCard } from '../ui/magic/MagicCard';
import { RiskPill } from '../ui/RiskPill';
import { RouteLetter } from '../ui/RouteLetter';
import { RiskBar } from './RiskBar';

interface Props {
  route: Route;
  units: UnitSystem;
  best: boolean;
  selected: boolean;
  previewing: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

/** One compact route option. Hover or focus previews it in the stats panel; click picks it. */
export const RouteRow = memo(function RouteRow({ route, units, best, selected, previewing, onSelect, onHover }: Props) {
  const s = route.summary;
  return (
    <MagicCard className={selected ? 'ring-1 ring-accent/40' : ''}>
    <button type="button" aria-pressed={selected}
      onClick={() => onSelect(route.id)}
      onMouseEnter={() => onHover(route.id)} onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(route.id)} onBlur={() => onHover(null)}
      className={`w-full px-3 py-2.5 text-left transition-colors ${
        selected ? 'bg-accent-soft/50' : previewing ? 'bg-accent-soft/25' : ''}`}>
      <div className="flex items-center gap-2">
        <RouteLetter name={route.name} active={selected} />
        <span className="flex-1 whitespace-nowrap text-sm font-bold">{route.name}</span>
        {best && (
          <span title="Safest route" className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-soft text-accent-strong">
            <ShieldCheck className="h-3 w-3" aria-label="Safest" />
          </span>
        )}
        <RiskPill level={s.has_no_travel ? 4 : s.peak_level} size="xs" />
      </div>
      <p className="mt-1.5 flex items-baseline justify-between gap-2 text-xs text-content-muted">
        <span><span className="text-sm font-bold text-content tabular-nums">{formatDuration(route.duration_s)}</span> · {fmt.distance(route.distance_mi, units)}</span>
        <span className="tabular-nums">Arr {formatClock(route.arrival_time)}</span>
      </p>
      <div className="mt-2"><RiskBar summary={s} units={units} compact /></div>
    </button>
    </MagicCard>
  );
});
