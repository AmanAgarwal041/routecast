import { Info } from 'lucide-react';
import { useMemo } from 'react';
import { PanelHeader } from '../../components/app-shell/PanelHeader';
import { WeatherTimeline } from '../../components/heatmap/WeatherTimeline';
import { RouteDrawer } from '../../components/route-list/RouteDrawer';
import { MapLegend } from '../../components/route-map/MapLegend';
import { RouteMap } from '../../components/route-map/RouteMap';
import { RouteStats } from '../../components/route-stats/RouteStats';
import { TripForm } from '../../components/trip-form/TripForm';
import { TripSummary } from '../../components/trip-form/TripSummary';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { GlassPanel } from '../../components/ui/GlassPanel';
import { useMediaQuery } from '../../hooks/shared/useMediaQuery';
import { useStoredState } from '../../hooks/shared/useStoredState';
import { useServerWaking } from '../../hooks/trip-planner/useTripData';
import { useTripPlanner } from '../../hooks/trip-planner/useTripPlanner';

const DRAWER = ['open', 'closed'] as const;

/**
 * One screen over a full-window map:
 * - left panel: the trip form, which folds to one line once routes are found, then the stats
 *   of the route being looked at (hovered in the drawer, else the chosen one);
 * - right drawer: the route options, folding to a strip of letters;
 * - bottom: the weather timeline. Phones get one bottom sheet with everything stacked.
 */
export function TripPlannerPage() {
  const t = useTripPlanner();
  const waking = useServerWaking();
  const desktop = useMediaQuery('(min-width: 1024px)');
  const [drawer, setDrawer] = useStoredState('routecast.drawer', () => 'open', DRAWER);
  const plan = t.plan.data;
  const showResults = Boolean(plan) && !t.editing;
  const drawerOpen = drawer === 'open';
  const statsRoute = plan?.routes.find((r) => r.id === (t.hoverId ?? t.selectedId)) ?? plan?.routes[0];

  const padding = useMemo(() => (desktop
    ? { top: 48, bottom: 150, left: 430, right: showResults ? (drawerOpen ? 340 : 100) : 64 }
    : { top: 48, bottom: Math.round(window.innerHeight * 0.5) + 150, left: 24, right: 24 }), [desktop, showResults, drawerOpen]);

  const drawerProps = plan && {
    plan, units: t.units, selectedId: t.selectedId, hoverId: t.hoverId,
    onSelect: t.setSelectedId, onHover: t.setHoverId,
  };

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
        <aside className="glass pointer-events-auto order-last flex h-1/2 w-full flex-col overflow-hidden lg:order-first lg:h-auto lg:w-96 lg:shrink-0">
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
            {showResults && drawerProps && !desktop && (
              <div className="-mx-3"><RouteDrawer {...drawerProps} open /></div>
            )}
            {showResults && plan && statsRoute && (
              <RouteStats
                plan={plan} route={statsRoute} units={t.units}
                previewing={t.hoverId != null && t.hoverId !== t.selectedId}
                activeCheckpoint={t.activeCheckpoint?.routeId === statsRoute.id ? t.activeCheckpoint.index : null}
                onSelectCheckpoint={t.selectCheckpoint}
              />
            )}
            {showResults && plan && plan.notes.length > 0 && (
              <ul className="space-y-1 border-t hairline pt-3">
                {plan.notes.map((n) => (
                  <li key={n} className="flex gap-1.5 text-xs text-content-muted">
                    <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />{n}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col justify-between gap-3">
          <div className="flex flex-col items-start gap-2">
            {waking && (
              <GlassPanel className="pointer-events-auto px-3 py-2 text-sm" role="status">
                Starting the server… the first visit can take up to a minute.
              </GlassPanel>
            )}
            <div className="pointer-events-auto hidden sm:block"><MapLegend /></div>
          </div>
          {showResults && (
            <GlassPanel className="pointer-events-auto w-full p-3 lg:mx-auto lg:max-w-3xl">
              <WeatherTimeline
                heat={t.heat.data} loading={t.heat.isPending} failed={t.heat.isError}
                onRetry={() => t.heat.refetch()} hourIndex={t.hourIndex} onChange={t.setHourIndex}
              />
            </GlassPanel>
          )}
        </div>

        {showResults && drawerProps && desktop && (
          <aside className={`glass pointer-events-auto flex shrink-0 flex-col self-start overflow-hidden transition-all duration-300 lg:max-h-full ${
            drawerOpen ? 'w-72' : 'w-12'}`}>
            <RouteDrawer {...drawerProps} open={drawerOpen} onToggle={() => setDrawer(drawerOpen ? 'closed' : 'open')} />
          </aside>
        )}
      </div>
    </div>
  );
}
