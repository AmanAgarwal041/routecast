import { Info } from 'lucide-react';
import { useMemo } from 'react';
import { PanelHeader } from '../../components/app-shell/PanelHeader';
import { WeatherTimeline } from '../../components/heatmap/WeatherTimeline';
import { RouteList } from '../../components/route-list/RouteList';
import { MapLegend } from '../../components/route-map/MapLegend';
import { RouteMap } from '../../components/route-map/RouteMap';
import { TripForm } from '../../components/trip-form/TripForm';
import { TripSummary } from '../../components/trip-form/TripSummary';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { GlassPanel } from '../../components/ui/GlassPanel';
import { useMediaQuery } from '../../hooks/shared/useMediaQuery';
import { useServerWaking } from '../../hooks/trip-planner/useTripData';
import { useTripPlanner } from '../../hooks/trip-planner/useTripPlanner';

/**
 * One screen: the map fills the window; a glass panel (left on desktop, bottom sheet on
 * phones) holds the trip form and the route choices; the weather timeline docks over the map.
 */
export function TripPlannerPage() {
  const t = useTripPlanner();
  const waking = useServerWaking();
  const desktop = useMediaQuery('(min-width: 1024px)');
  const plan = t.plan.data;
  const showResults = Boolean(plan) && !t.editing;

  const padding = useMemo(() => (desktop
    ? { top: 48, bottom: 170, left: 500, right: 64 }
    : { top: 48, bottom: Math.round(window.innerHeight * 0.5) + 150, left: 24, right: 24 }), [desktop]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div className="absolute inset-0">
        <RouteMap
          plan={plan} heat={t.heat.data} hourIndex={t.hourIndex} hourTime={t.hourTime}
          focusId={t.focusId} activeCheckpoint={t.activeCheckpoint} units={t.units} padding={padding}
          onSelectRoute={t.setSelectedId} onHoverRoute={t.setHoverId} onSelectCheckpoint={t.setActiveCheckpoint}
        />
      </div>

      <div className="pointer-events-none absolute inset-0 flex flex-col gap-3 p-3 lg:flex-row lg:gap-4 lg:p-4">
        <aside className="glass pointer-events-auto order-last flex h-1/2 w-full flex-col overflow-hidden lg:order-first lg:h-auto lg:max-w-md">
          <PanelHeader units={t.units} onUnitsChange={t.changeUnits} />
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {showResults ? (
              <TripSummary draft={t.draft} units={t.units} onEdit={() => t.setEditing(true)} />
            ) : (
              <>
                <p className="flex gap-2 text-sm text-content-muted">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  We check wind, rain and snow for the time you will reach each part of the road, then pick the safest way.
                </p>
                <TripForm
                  draft={t.draft} units={t.units} errors={t.errors} loading={t.plan.isPending}
                  onChange={t.changeDraft} onOriginPicked={t.pickOrigin} onSubmit={t.submit}
                />
                {plan && (
                  <Button className="w-full" onClick={() => t.setEditing(false)}>Back to results</Button>
                )}
              </>
            )}
            {t.errors.form && <Alert title={t.errors.form} />}
            {t.planError && (
              <Alert title={t.planError.message}
                action={<Button onClick={t.retry} loading={t.plan.isPending}>Try again</Button>} />
            )}
            {showResults && plan && (
              <RouteList
                plan={plan} units={t.units} selectedId={t.selectedId} hoverId={t.hoverId}
                activeCheckpoint={t.activeCheckpoint?.routeId === t.selectedId ? t.activeCheckpoint.index : null}
                onSelect={t.setSelectedId} onHover={t.setHoverId} onSelectCheckpoint={t.selectCheckpoint}
              />
            )}
          </div>
        </aside>

        <div className="flex min-h-0 flex-1 flex-col justify-between gap-3">
          <div className="flex flex-col items-start gap-2">
            {waking && (
              <GlassPanel className="pointer-events-auto px-3 py-2 text-sm" role="status">
                Starting the server… the first visit can take up to a minute.
              </GlassPanel>
            )}
            <div className="pointer-events-auto hidden sm:block"><MapLegend /></div>
          </div>
          {plan && !t.editing && (
            <GlassPanel className="pointer-events-auto w-full p-3 lg:mx-auto lg:max-w-3xl">
              <WeatherTimeline
                heat={t.heat.data} loading={t.heat.isPending} failed={t.heat.isError}
                onRetry={() => t.heat.refetch()} hourIndex={t.hourIndex} onChange={t.setHourIndex}
              />
            </GlassPanel>
          )}
        </div>
      </div>
    </div>
  );
}
