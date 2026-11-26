import { Flag, ShieldCheck } from 'lucide-react';
import { memo, useMemo } from 'react';
import { Marker } from 'react-map-gl/maplibre';
import type { PlanResponse } from '../../shared/api/client';
import { formatDuration } from '../../shared/format';
import { labelPositions } from '../../shared/map/routeData';
import { riskInfo } from '../../shared/risk';
import { RouteLetter } from '../ui/RouteLetter';

interface Props {
  plan: PlanResponse;
  focusId: string | null;
  onSelect: (id: string) => void;
}

/** Route summaries on the map itself, plus start and destination pins. */
function RouteLabelsInner({ plan, focusId, onSelect }: Props) {
  const spots = useMemo(() => labelPositions(plan.routes), [plan.routes]);
  const first = plan.routes[0];
  const start = first.geometry[0];
  const end = first.geometry[first.geometry.length - 1];
  return (
    <>
      {plan.routes.map((r, i) => {
        const [lon, lat] = spots[i];
        const peak = riskInfo(r.summary.has_no_travel ? 4 : r.summary.peak_level);
        const focused = r.id === focusId;
        const best = r.id === plan.recommendation.route_id;
        return (
          <Marker key={r.id} longitude={lon} latitude={lat} anchor="center" className={focused ? 'z-30' : best ? 'z-20' : 'z-10'}>
            <button type="button" onClick={(e) => { e.stopPropagation(); onSelect(r.id); }}
              aria-label={`${r.name}, ${formatDuration(r.duration_s)}, ${peak.label} risk${best ? ', best choice' : ''}`}
              className={`glass flex items-center gap-2 py-1 pl-1 pr-2.5 text-sm font-semibold transition-transform ${
                focused ? 'scale-105 ring-2 ring-accent/50' : 'opacity-90 hover:opacity-100'}`}>
              <RouteLetter name={r.name} active={focused} />
              <span className="tabular-nums">{formatDuration(r.duration_s)}</span>
              <span className={`inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs ${peak.soft} ${peak.text}`}>
                <span className={`h-2 w-2 rounded-full ${peak.dot}`} aria-hidden="true" />{peak.label}
              </span>
              {best && <ShieldCheck className="h-4 w-4 text-accent" aria-label="Best choice" />}
            </button>
          </Marker>
        );
      })}
      <Marker longitude={start[0]} latitude={start[1]} anchor="center">
        <span title="Start" className="flex h-5 w-5 items-center justify-center rounded-full border-4 border-surface bg-accent shadow-glass" />
      </Marker>
      <Marker longitude={end[0]} latitude={end[1]} anchor="bottom">
        <span title="Destination" className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-surface bg-accent text-content-inverse shadow-glass">
          <Flag className="h-4 w-4" aria-hidden="true" />
        </span>
      </Marker>
    </>
  );
}

export const RouteLabels = memo(RouteLabelsInner);
