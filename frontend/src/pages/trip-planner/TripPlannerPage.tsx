import { CloudRain, Info, Minus, PanelLeft, PanelRight, Plus, Scan, X } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MapRef } from 'react-map-gl/maplibre';
import { PanelHeader } from '../../components/app-shell/PanelHeader';
import { WeatherTimeline } from '../../components/heatmap/WeatherTimeline';
import { RouteOptions } from '../../components/route-list/RouteOptions';
import { MapLegend } from '../../components/route-map/MapLegend';
import { RouteMap } from '../../components/route-map/RouteMap';
import { RouteStats } from '../../components/route-stats/RouteStats';
import { TripForm } from '../../components/trip-form/TripForm';
import { TripSummary } from '../../components/trip-form/TripSummary';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { GlassPanel } from '../../components/ui/GlassPanel';
import { Dock, DockButton } from '../../components/ui/magic/Dock';
import { ResizableSidebar } from '../../components/ui/ResizableSidebar';
import { SidebarSection } from '../../components/ui/SidebarSection';
import { useMediaQuery } from '../../hooks/shared/useMediaQuery';
import { useServerWaking } from '../../hooks/trip-planner/useTripData';
import { useTripPlanner } from '../../hooks/trip-planner/useTripPlanner';
import { routesBounds } from '../../shared/map/routeData';

const icon = 'h-4 w-4';

/**
 * Docked layout, like a documentation site: a resizable trip sidebar on the left, the map in the
 * middle with a dock of map controls, and (once routes are found) a resizable sidebar on the
 * right with the route options, the weather timeline and the map key. Phones get the map with
 * one bottom sheet holding everything.
 */
export function TripPlannerPage() {
  const t = useTripPlanner();
  const waking = useServerWaking();
  const desktop = useMediaQuery('(min-width: 1024px)');
  const mapRef = useRef<MapRef>(null);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [showHeat, setShowHeat] = useState(true);
  const plan = t.plan.data;
  const showResults = Boolean(plan) && !t.editing;
  const statsRoute = plan?.routes.find((r) => r.id === (t.hoverId ?? t.selectedId)) ?? plan?.routes[0];

  const padding = useMemo(() => (desktop
    ? { top: 56, bottom: 96, left: 56, right: 56 }
    : { top: 80, bottom: Math.round(window.innerHeight * 0.5) + 24, left: 24, right: 24 }), [desktop]);

  const fit = useCallback(() => {
    const b = plan && routesBounds(plan.routes);
    if (b) mapRef.current?.fitBounds(b, { padding, duration: 700, maxZoom: 11 });
  }, [plan, padding]);

  // Frame the routes when a plan arrives or a sidebar opens or closes, after the map has taken
  // its new size (sidebars mount in the same commit, so wait a frame).
  const rightShown = showResults && rightOpen;
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      mapRef.current?.resize();
      fit();
    });
    return () => cancelAnimationFrame(id);
  }, [fit, leftOpen, rightShown]);

  const routes = plan && (
    <RouteOptions plan={plan} units={t.units} selectedId={t.selectedId} hoverId={t.hoverId}
      onSelect={t.setSelectedId} onHover={t.setHoverId} />
  );
  const timeline = (
    <WeatherTimeline heat={t.heat.data} loading={t.heat.isPending} failed={t.heat.isError}
      onRetry={() => t.heat.refetch()} hourIndex={t.hourIndex} onChange={t.setHourIndex} />
  );

  const tripPanel: ReactNode = (
    <div className="space-y-4 p-4">
      {showResults ? (
        <TripSummary draft={t.draft} units={t.units} onEdit={() => t.setEditing(true)} />
      ) : (
        <>
          <p className="flex gap-2 text-sm text-content-muted">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            We check wind, rain and snow for the time you will reach each part of the road, then pick the safest way.
          </p>
          <TripForm draft={t.draft} units={t.units} errors={t.errors} loading={t.plan.isPending}
            onChange={t.changeDraft} onOriginPicked={t.pickOrigin} onSubmit={t.submit} />
          {plan && <Button className="w-full" onClick={() => t.setEditing(false)}>Back to results</Button>}
        </>
      )}
      {t.errors.form && <Alert title={t.errors.form} />}
      {t.planError && (
        <Alert title={t.planError.message}
          action={<Button onClick={t.retry} loading={t.plan.isPending}>Try again</Button>} />
      )}
      {showResults && !desktop && routes}
      {showResults && !desktop && <div className="rounded-sm border hairline p-3">{timeline}</div>}
      {showResults && plan && statsRoute && (
        <RouteStats plan={plan} route={statsRoute} units={t.units}
          previewing={t.hoverId != null && t.hoverId !== t.selectedId}
          activeCheckpoint={t.activeCheckpoint?.routeId === statsRoute.id ? t.activeCheckpoint.index : null}
          onSelectCheckpoint={t.selectCheckpoint} />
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
  );

  const dock = (
    <Dock label="Map controls">
      {desktop && (
        <DockButton label={leftOpen ? 'Hide trip panel' : 'Show trip panel'} active={leftOpen} onClick={() => setLeftOpen((v) => !v)}>
          <PanelLeft className={icon} aria-hidden="true" />
        </DockButton>
      )}
      <DockButton label="Zoom in" onClick={() => mapRef.current?.zoomIn()}><Plus className={icon} aria-hidden="true" /></DockButton>
      <DockButton label="Zoom out" onClick={() => mapRef.current?.zoomOut()}><Minus className={icon} aria-hidden="true" /></DockButton>
      <DockButton label="Show all routes" disabled={!plan} onClick={fit}><Scan className={icon} aria-hidden="true" /></DockButton>
      <DockButton label={showHeat ? 'Hide weather layer' : 'Show weather layer'} active={showHeat} disabled={!t.heat.data}
        onClick={() => setShowHeat((v) => !v)}>
        <CloudRain className={icon} aria-hidden="true" />
      </DockButton>
      {desktop && (
        <DockButton label={rightOpen ? 'Hide routes panel' : 'Show routes panel'} active={showResults && rightOpen}
          disabled={!showResults} onClick={() => setRightOpen((v) => !v)}>
          <PanelRight className={icon} aria-hidden="true" />
        </DockButton>
      )}
    </Dock>
  );

  const map = (
    <RouteMap
      plan={plan} heat={t.heat.data} hourIndex={t.hourIndex} hourTime={t.hourTime}
      focusId={t.focusId} activeCheckpoint={t.activeCheckpoint} units={t.units} padding={padding}
      mapRef={mapRef} showHeat={showHeat}
      onSelectRoute={t.setSelectedId} onHoverRoute={t.setHoverId} onSelectCheckpoint={t.setActiveCheckpoint}
    />
  );
  const banner = waking && (
    <GlassPanel className="pointer-events-auto px-3 py-2 text-sm" role="status">
      Starting the server… the first visit can take up to a minute.
    </GlassPanel>
  );

  if (!desktop) {
    return (
      <div className="relative h-full w-full overflow-hidden">
        <div className="absolute inset-0">{map}</div>
        <div className="pointer-events-none absolute inset-x-0 top-3 flex flex-col items-center gap-2 px-3">
          <div className="pointer-events-auto">{dock}</div>
          {banner}
        </div>
        <aside className="absolute inset-x-0 bottom-0 flex h-1/2 flex-col overflow-hidden rounded-t border-t hairline bg-surface shadow-glass">
          <PanelHeader units={t.units} onUnitsChange={t.changeUnits} />
          <div className="flex-1 overflow-y-auto">{tripPanel}</div>
        </aside>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full overflow-hidden">
      {leftOpen && (
        <ResizableSidebar side="left" label="Trip panel" storageKey="routecast.left.w" initial={360} min={320} max={560}>
          <PanelHeader units={t.units} onUnitsChange={t.changeUnits} />
          <div className="flex-1 overflow-y-auto">{tripPanel}</div>
        </ResizableSidebar>
      )}

      <main className="relative min-w-0 flex-1">
        <div className="absolute inset-0">{map}</div>
        <div className="pointer-events-none absolute left-4 top-4">{banner}</div>
        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
          <div className="pointer-events-auto">{dock}</div>
        </div>
      </main>

      {showResults && rightOpen && plan && (
        <ResizableSidebar side="right" label="Routes panel" storageKey="routecast.right.w" initial={300} min={280} max={480}>
          <header className="flex h-16 shrink-0 items-center justify-between border-b hairline px-4">
            <div>
              <h2 className="text-sm font-bold">{plan.routes.length} route{plan.routes.length === 1 ? '' : 's'} found</h2>
              <p className="text-xs text-content-muted">Safest first</p>
            </div>
            <button type="button" onClick={() => setRightOpen(false)} aria-label="Close routes panel"
              className="flex h-8 w-8 items-center justify-center rounded-sm text-content-muted hover:bg-accent-soft hover:text-accent-strong">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto">
            <SidebarSection title="Routes">{routes}</SidebarSection>
            <SidebarSection title="Weather over the next 48 h">{timeline}</SidebarSection>
            <SidebarSection title="Map key">
              <MapLegend />
            </SidebarSection>
          </div>
        </ResizableSidebar>
      )}
    </div>
  );
}
