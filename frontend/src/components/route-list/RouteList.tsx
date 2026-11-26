import type { PlanResponse } from '../../shared/api/client';
import type { UnitSystem } from '../../shared/units';
import { Alert } from '../ui/Alert';
import { RouteCard } from './RouteCard';

interface Props {
  plan: PlanResponse;
  units: UnitSystem;
  selectedId: string | null;
  hoverId: string | null;
  activeCheckpoint: number | null;
  onSelect: (routeId: string) => void;
  onHover: (routeId: string | null) => void;
  onSelectCheckpoint: (routeId: string, index: number) => void;
}

/** Routes in recommendation order: the best choice is always first. */
export function RouteList({ plan, units, selectedId, hoverId, activeCheckpoint, onSelect, onHover, onSelectCheckpoint }: Props) {
  const rec = plan.recommendation;
  const byId = new Map(plan.routes.map((r) => [r.id, r]));
  const ordered = rec.order.map((id) => byId.get(id)!).filter(Boolean);
  return (
    <section aria-label="Route options" className="space-y-3">
      {rec.warning === 'ALL_ROUTES_NO_TRAVEL' && (
        <Alert tone="error" title="Every route has No-Travel weather">
          Strong wind or heavy rain or snow is on every route at this time. Consider leaving later.
        </Alert>
      )}
      {plan.notes.map((n) => {
        const cut = n.indexOf('. ');
        return cut > 0
          ? <Alert key={n} tone="info" title={n.slice(0, cut + 1)}>{n.slice(cut + 2)}</Alert>
          : <Alert key={n} tone="info" title={n} />;
      })}
      {ordered.map((r) => (
        <RouteCard
          key={r.id}
          route={r}
          units={units}
          recommended={r.id === rec.route_id}
          reason={r.id === rec.route_id ? rec.reason : undefined}
          selected={r.id === selectedId}
          highlighted={r.id === hoverId}
          activeCheckpoint={activeCheckpoint}
          onSelect={onSelect}
          onHover={onHover}
          onSelectCheckpoint={onSelectCheckpoint}
        />
      ))}
    </section>
  );
}
