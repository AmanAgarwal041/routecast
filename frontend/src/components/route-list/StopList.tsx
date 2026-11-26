import type { Route } from '../../shared/api/client';
import { formatClock } from '../../shared/format';
import { fmt, type UnitSystem } from '../../shared/units';
import { RiskPill } from '../ui/RiskPill';

interface Props {
  route: Route;
  units: UnitSystem;
  activeIndex: number | null;
  onSelect: (index: number) => void;
}

/** Every weather checkpoint as a readable list: distance, arrival time, level, why. */
export function StopList({ route, units, activeIndex, onSelect }: Props) {
  return (
    <ol className="divide-y divide-border/10 rounded border hairline bg-surface" aria-label={`Weather stops on ${route.name}`}>
      {route.checkpoints.map((cp, i) => {
        const last = i === route.checkpoints.length - 1;
        const where = i === 0 ? 'Start' : last ? 'Arrive' : fmt.distance(cp.offset_mi, units);
        return (
          <li key={cp.index}>
            <button type="button" onClick={() => onSelect(cp.index)} aria-current={activeIndex === cp.index || undefined}
              className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left transition-colors
                ${activeIndex === cp.index ? 'bg-accent-soft/70' : 'hover:bg-accent-soft/40'}`}>
              <span className="w-14 shrink-0 text-xs font-semibold tabular-nums">{where}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold tabular-nums">{formatClock(cp.eta)}</span>
                {cp.level != null && cp.level > 0 && (
                  <span className="block truncate text-xs text-content-muted">{cp.drivers[cp.drivers.length - 1]}</span>
                )}
              </span>
              <RiskPill level={cp.level} size="xs" />
            </button>
          </li>
        );
      })}
    </ol>
  );
}
