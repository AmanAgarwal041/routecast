import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import type { PlanResponse } from '../../shared/api/client';
import { riskInfo } from '../../shared/risk';
import type { UnitSystem } from '../../shared/units';
import { Alert } from '../ui/Alert';
import { BlurFade } from '../ui/magic/BlurFade';
import { RouteLetter } from '../ui/RouteLetter';
import { RouteRow } from './RouteRow';

interface Props {
  plan: PlanResponse;
  units: UnitSystem;
  selectedId: string | null;
  hoverId: string | null;
  open: boolean;
  /** Without a toggle (phones), the list is always shown inline. */
  onToggle?: () => void;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

/** Route options, safest first, in a side drawer that folds to a strip of letters. */
export function RouteDrawer({ plan, units, selectedId, hoverId, open, onToggle, onSelect, onHover }: Props) {
  const rec = plan.recommendation;
  const byId = new Map(plan.routes.map((r) => [r.id, r]));
  const ordered = rec.order.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => Boolean(r));

  if (!open && onToggle) {
    return (
      <nav aria-label="Route options" className="flex flex-col items-center gap-2 p-2">
        <button type="button" onClick={onToggle} aria-label="Show routes" aria-expanded={false}
          className="flex h-8 w-8 items-center justify-center rounded-sm text-content-muted hover:bg-accent-soft hover:text-accent-strong">
          <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        {ordered.map((r) => {
          const peak = riskInfo(r.summary.has_no_travel ? 4 : r.summary.peak_level);
          return (
            <button key={r.id} type="button" onClick={() => onSelect(r.id)} aria-pressed={r.id === selectedId}
              onMouseEnter={() => onHover(r.id)} onMouseLeave={() => onHover(null)}
              aria-label={`${r.name}, ${peak.label}`} className="relative">
              <RouteLetter name={r.name} active={r.id === selectedId} />
              <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface ${peak.dot}`} aria-hidden="true" />
            </button>
          );
        })}
      </nav>
    );
  }

  return (
    <section aria-label="Route options" className="flex min-h-0 flex-col">
      <header className="flex items-center justify-between px-3 pb-1 pt-3">
        <h2 className="text-xs font-bold uppercase tracking-wide text-content-muted">
          {ordered.length} route{ordered.length === 1 ? '' : 's'} · safest first
        </h2>
        {onToggle && (
          <button type="button" onClick={onToggle} aria-label="Hide routes" aria-expanded
            className="flex h-7 w-7 items-center justify-center rounded-sm text-content-muted hover:bg-accent-soft hover:text-accent-strong">
            <ChevronsRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </header>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 pt-2">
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
        <p className="px-1 pt-1 text-xs text-content-muted">Hover a route to compare it on the left. Click to choose it.</p>
      </div>
    </section>
  );
}
