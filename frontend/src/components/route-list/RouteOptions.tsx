import type { PlanResponse } from '../../shared/api/client';
import type { UnitSystem } from '../../shared/units';
import { Alert } from '../ui/Alert';
import { BlurFade } from '../ui/magic/BlurFade';
import { RouteRow } from './RouteRow';

interface Props {
  plan: PlanResponse;
  units: UnitSystem;
  selectedId: string | null;
  hoverId: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

/** Route options, safest first. Hover or focus previews a route in the stats; click chooses it. */
export function RouteOptions({ plan, units, selectedId, hoverId, onSelect, onHover }: Props) {
  const rec = plan.recommendation;
  const byId = new Map(plan.routes.map((r) => [r.id, r]));
  const ordered = rec.order.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => Boolean(r));
  return (
    <div className="space-y-2" aria-label="Route options" role="group">
      {rec.warning === 'ALL_ROUTES_NO_TRAVEL' && (
        <Alert tone="error" title="Every route has No-Travel weather">Consider leaving later.</Alert>
      )}
      {ordered.map((r, i) => (
        <BlurFade key={r.id} delay={i * 0.06}>
          <RouteRow route={r} units={units} best={r.id === rec.route_id}
            selected={r.id === selectedId} previewing={r.id === hoverId}
            onSelect={onSelect} onHover={onHover} />
        </BlurFade>
      ))}
      <p className="text-xs text-content-muted">Hover a route to compare it. Click to choose it.</p>
    </div>
  );
}
