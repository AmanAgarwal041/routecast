import type { MapLayerMouseEvent, PaddingOptions } from 'maplibre-gl';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import Map, { AttributionControl, Layer, type MapRef, NavigationControl, Popup, Source } from 'react-map-gl/maplibre';
import { useMapTheme } from '../../hooks/trip-planner/useMapTheme';
import type { HeatmapResponse, PlanResponse } from '../../shared/api/client';
import { centerLatitude, heatColor, heatmapGeoJSON, heatOpacity, heatRadius } from '../../shared/map/heatmapData';
import { checkpointLayer, LAYER_IDS, routeCasingLayer, routeLineLayer, truckLayer } from '../../shared/map/layers';
import { checkpointPoints, routesBounds, routeSegments, truckPositions } from '../../shared/map/routeData';
import type { UnitSystem } from '../../shared/units';
import { CheckpointPopup } from './CheckpointPopup';
import { RouteLabels } from './RouteLabels';

export interface CheckpointRef {
  routeId: string;
  index: number;
}

interface Props {
  plan: PlanResponse | undefined;
  heat: HeatmapResponse | undefined;
  hourIndex: number;
  hourTime: Date;
  focusId: string | null;
  activeCheckpoint: CheckpointRef | null;
  units: UnitSystem;
  padding: PaddingOptions;
  onSelectRoute: (id: string) => void;
  onHoverRoute: (id: string | null) => void;
  onSelectCheckpoint: (ref: CheckpointRef | null) => void;
}

// Open-Meteo data is CC BY 4.0 and must be credited; routes come from TomTom.
const DATA_CREDITS = [
  '<a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a>',
  'Routing &copy; <a href="https://www.tomtom.com/" target="_blank" rel="noopener">TomTom</a>',
];

const INITIAL = {
  imperial: { longitude: -98, latitude: 39, zoom: 3.4 },
  metric: { longitude: 134, latitude: -27, zoom: 3.6 },
};

function RouteMapInner({
  plan, heat, hourIndex, hourTime, focusId, activeCheckpoint, units, padding,
  onSelectRoute, onHoverRoute, onSelectCheckpoint,
}: Props) {
  const mapRef = useRef<MapRef>(null);
  const { styleUrl, palette, accent } = useMapTheme();
  const [cursor, setCursor] = useState('');
  const routes = useMemo(() => plan?.routes ?? [], [plan]);

  const segments = useMemo(() => routeSegments(routes, focusId), [routes, focusId]);
  const points = useMemo(() => checkpointPoints(routes, focusId), [routes, focusId]);
  const trucks = useMemo(() => truckPositions(routes, hourTime, focusId), [routes, hourTime, focusId]);

  // Heat source is built once per response; the hour only changes paint (ADR-004, AC-7).
  const heatData = useMemo(() => (heat ? heatmapGeoJSON(heat) : null), [heat]);
  const heatPaint = useMemo(() => heat && ({
    'circle-radius': heatRadius(heat.spacing_km, centerLatitude(heat)),
    'circle-blur': 0.85,
    'circle-color': heatColor(0, palette),
    'circle-opacity': heatOpacity(0),
  }), [heat, palette]);

  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!map || !heat) return;
    const frame = requestAnimationFrame(() => {
      if (!map.getLayer(LAYER_IDS.heat)) return;
      map.setPaintProperty(LAYER_IDS.heat, 'circle-color', heatColor(hourIndex, palette));
      map.setPaintProperty(LAYER_IDS.heat, 'circle-opacity', heatOpacity(hourIndex));
    });
    return () => cancelAnimationFrame(frame);
  }, [hourIndex, heat, palette, heatPaint]);

  // Frame all routes whenever a new plan arrives.
  useEffect(() => {
    const bounds = plan && routesBounds(plan.routes);
    if (bounds) mapRef.current?.fitBounds(bounds, { padding, duration: 900, maxZoom: 11 });
  }, [plan]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = useMemo(() => {
    if (!activeCheckpoint) return null;
    const route = routes.find((r) => r.id === activeCheckpoint.routeId);
    const cp = route?.checkpoints[activeCheckpoint.index];
    return route && cp ? { route, cp } : null;
  }, [activeCheckpoint, routes]);

  // Bring a stop chosen from the list into view.
  useEffect(() => {
    if (active) mapRef.current?.easeTo({ center: [active.cp.lon, active.cp.lat], duration: 600, padding });
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  const onClick = (e: MapLayerMouseEvent) => {
    const f = e.features?.[0];
    if (!f) return onSelectCheckpoint(null);
    const routeId = String(f.properties.routeId);
    if (f.layer.id === LAYER_IDS.checkpoints) onSelectCheckpoint({ routeId, index: Number(f.properties.index) });
    else onSelectRoute(routeId);
  };

  return (
    <Map
      ref={mapRef}
      initialViewState={INITIAL[units]}
      mapStyle={styleUrl}
      cursor={cursor}
      interactiveLayerIds={plan ? [LAYER_IDS.checkpoints, LAYER_IDS.line] : []}
      onClick={onClick}
      onMouseMove={(e) => {
        const f = e.features?.[0];
        setCursor(f ? 'pointer' : '');
        onHoverRoute(f ? String(f.properties.routeId) : null);
      }}
      onMouseLeave={() => onHoverRoute(null)}
      attributionControl={false}
      dragRotate={false}
      touchPitch={false}
      reuseMaps
      onLoad={(e) => {
        // Start the credits collapsed behind the (i) button so they never cover the legend.
        e.target.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
      }}
    >
      <NavigationControl position="bottom-right" showCompass={false} />
      {/* Top-right keeps the credit clear of the docked timeline and panel. */}
      <AttributionControl position="bottom-right" compact customAttribution={DATA_CREDITS} />
      {heatData && heatPaint && (
        <Source id="heat" type="geojson" data={heatData}>
          <Layer id={LAYER_IDS.heat} type="circle" paint={heatPaint} />
        </Source>
      )}
      {plan && (
        <>
          <Source id="routes" type="geojson" data={segments}>
            <Layer {...routeCasingLayer(palette)} />
            <Layer {...routeLineLayer(palette)} />
          </Source>
          <Source id="checkpoints" type="geojson" data={points}>
            <Layer {...checkpointLayer(palette)} />
          </Source>
          <Source id="trucks" type="geojson" data={trucks}>
            <Layer {...truckLayer(palette, accent)} />
          </Source>
          <RouteLabels plan={plan} focusId={focusId} onSelect={onSelectRoute} />
        </>
      )}
      {active && (
        <Popup longitude={active.cp.lon} latitude={active.cp.lat} anchor="bottom" offset={14}
          closeButton={false} closeOnClick={false} onClose={() => onSelectCheckpoint(null)} maxWidth="none">
          <CheckpointPopup route={active.route} checkpoint={active.cp} units={units}
            onClose={() => onSelectCheckpoint(null)} />
        </Popup>
      )}
    </Map>
  );
}

export const RouteMap = memo(RouteMapInner);
