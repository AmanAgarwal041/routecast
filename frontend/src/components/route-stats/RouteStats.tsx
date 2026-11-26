import { ChevronDown, Clock, Eye, Flag, MapPin, Route as RouteIcon, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { PlanResponse, Route } from '../../shared/api/client';
import { formatClock } from '../../shared/format';
import { riskInfo, routeVerdict } from '../../shared/risk';
import { DECIDED_BY, routeStats } from '../../shared/routeStats';
import { KM_PER_MI, type UnitSystem } from '../../shared/units';
import { StopList } from '../route-list/StopList';
import { BlurFade } from '../ui/magic/BlurFade';
import { NumberTicker } from '../ui/magic/NumberTicker';
import { RouteLetter } from '../ui/RouteLetter';
import { StatTile } from '../ui/StatTile';
import { CompareNote } from './CompareNote';
import { HowWeKnow } from './HowWeKnow';
import { RiskMiles } from './RiskMiles';

interface Props {
  plan: PlanResponse;
  route: Route;
  /** True while the driver hovers a route that is not the chosen one. */
  previewing: boolean;
  units: UnitSystem;
  activeCheckpoint: number | null;
  onSelectCheckpoint: (routeId: string, index: number) => void;
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h3 className="text-xs font-bold uppercase tracking-wide text-content-muted">{title}</h3>
    {children}
  </section>
);

/** Everything about one route: headline numbers, risk miles, why, and how it was worked out. */
export function RouteStats({ plan, route, previewing, units, activeCheckpoint, onSelectCheckpoint }: Props) {
  const [showStops, setShowStops] = useState(false);
  const stats = useMemo(() => routeStats(route), [route]);
  const rec = plan.recommendation;
  const isBest = route.id === rec.route_id;
  const best = plan.routes.find((r) => r.id === rec.route_id) ?? route;
  const s = route.summary;
  const verdict = riskInfo(s.has_no_travel ? 4 : s.peak_level);
  const totalMin = Math.round(route.duration_s / 60);
  const dist = Math.round(route.distance_mi * (units === 'metric' ? KM_PER_MI : 1));

  return (
    <div className="space-y-3.5" aria-live="polite">
      <BlurFade key={route.id} className="space-y-3">
        <div className="flex items-center gap-2">
          <RouteLetter name={route.name} active />
          <h2 className="text-base font-bold">{route.name}</h2>
          {isBest ? (
            <span className="inline-flex items-center gap-1 bg-duck px-1.5 py-0.5 text-xs font-semibold text-content">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />Safest route
            </span>
          ) : previewing ? (
            <span className="inline-flex items-center gap-1 border hairline bg-surface-strong px-1.5 py-0.5 text-xs font-semibold text-content-muted">
              <Eye className="h-3 w-3" aria-hidden="true" />Comparing
            </span>
          ) : null}
        </div>
        <p className={`flex items-center gap-2 border border-current/10 px-2.5 py-1.5 text-sm font-semibold ${verdict.soft} ${verdict.text}`}>
          <span className={`h-2 w-2 shrink-0 rounded-full ${verdict.dot}`} aria-hidden="true" />
          {routeVerdict(s.peak_level, s.has_no_travel)}
        </p>
      </BlurFade>

      <dl className="grid grid-cols-2 gap-2">
        <StatTile icon={Clock} label="Drive time" sub="Non-stop, with traffic">
          {totalMin >= 60 && <><NumberTicker value={Math.floor(totalMin / 60)} /> h </>}
          <NumberTicker value={totalMin % 60} /> min
        </StatTile>
        <StatTile icon={RouteIcon} label="Distance" sub={`${s.peak_label} at worst`}>
          <NumberTicker value={dist} /> {units === 'metric' ? 'km' : 'mi'}
        </StatTile>
        <StatTile icon={Flag} label="Arrive" sub={`Leave ${formatClock(route.departure_time)}`}>
          {formatClock(route.arrival_time)}
        </StatTile>
        <StatTile icon={MapPin} label="Weather checks"
          sub={stats.worst ? `Worst: ${stats.worst.level_label}, ${formatClock(stats.worst.eta)}` : 'All clear'}>
          <NumberTicker value={stats.stops} /> points
        </StatTile>
      </dl>

      <Section title="Distance by weather risk">
        <RiskMiles summary={s} units={units} />
      </Section>

      <Section title={isBest ? 'Why this route' : 'Against the safest'}>
        {isBest ? (
          <div className="rounded-sm border-l-2 border-accent-strong bg-duck-light/60 px-3 py-2">
            <p className="text-xs font-bold text-accent-strong">{DECIDED_BY[rec.decided_by] ?? 'Recommended'}</p>
            <p className="mt-0.5 text-xs text-content">{rec.reason}</p>
          </div>
        ) : (
          <CompareNote route={route} best={best} units={units} />
        )}
      </Section>

      <Section title="How we worked it out">
        <HowWeKnow route={route} stats={stats} units={units} intervalMiles={plan.interval_miles} loadLb={plan.load_weight_lb} />
      </Section>

      <div>
        <button type="button" aria-expanded={showStops} onClick={() => setShowStops((v) => !v)}
          className="flex w-full items-center justify-between rounded-sm px-1 py-1 text-xs font-semibold text-accent-strong hover:bg-surface-strong">
          {showStops ? 'Hide' : 'Show'} all weather checks ({route.checkpoints.length})
          <ChevronDown className={`h-4 w-4 transition-transform ${showStops ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {showStops && (
          <div className="mt-2">
            <StopList route={route} units={units} activeIndex={activeCheckpoint}
              onSelect={(i) => onSelectCheckpoint(route.id, i)} />
          </div>
        )}
      </div>
    </div>
  );
}
