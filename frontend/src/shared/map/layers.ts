/**
 * MapLibre layer specs. Colours come from the token palette (S1); nothing here is hard-coded.
 * Emphasis: the focused route is thick and opaque with a casing (like navigation apps);
 * other routes stay visible but thinner and faded so the choice is obvious at a glance.
 */
import type { CircleLayerSpecification, ExpressionSpecification, LineLayerSpecification } from 'maplibre-gl';
import type { RiskPalette } from '../tokens';

const riskColor = (p: RiskPalette): ExpressionSpecification => ['match', ['get', 'risk'],
  'low', p.low, 'moderate', p.moderate, 'high', p.high, 'severe', p.severe,
  'no-travel', p['no-travel'], p.unknown];

const focused: ExpressionSpecification = ['==', ['get', 'emphasis'], 'focus'];

export const LAYER_IDS = {
  heat: 'heat-field',
  casing: 'route-casing',
  line: 'route-line',
  checkpoints: 'checkpoints',
  trucks: 'trucks',
} as const;

export function routeCasingLayer(p: RiskPalette): Omit<LineLayerSpecification, 'source'> {
  return {
    id: LAYER_IDS.casing,
    type: 'line',
    layout: { 'line-join': 'round', 'line-cap': 'round', 'line-sort-key': ['get', 'sort'] },
    paint: {
      'line-color': p.casing,
      'line-width': ['interpolate', ['linear'], ['zoom'], 4, ['case', focused, 9, 5], 12, ['case', focused, 15, 9]],
      'line-opacity': ['case', focused, 1, 0.6],
    },
  };
}

export function routeLineLayer(p: RiskPalette): Omit<LineLayerSpecification, 'source'> {
  return {
    id: LAYER_IDS.line,
    type: 'line',
    layout: { 'line-join': 'round', 'line-cap': 'round', 'line-sort-key': ['get', 'sort'] },
    paint: {
      'line-color': riskColor(p),
      'line-width': ['interpolate', ['linear'], ['zoom'], 4, ['case', focused, 5, 2.5], 12, ['case', focused, 10, 5]],
      'line-opacity': ['case', focused, 1, 0.45],
    },
  };
}

export function checkpointLayer(p: RiskPalette): Omit<CircleLayerSpecification, 'source'> {
  return {
    id: LAYER_IDS.checkpoints,
    type: 'circle',
    layout: { 'circle-sort-key': ['get', 'sort'] },
    paint: {
      'circle-color': riskColor(p),
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, ['case', focused, 5, 3], 12, ['case', focused, 9, 5]],
      'circle-stroke-color': p.casing,
      'circle-stroke-width': ['case', focused, 2, 1],
      'circle-opacity': ['case', focused, 1, 0.55],
      'circle-stroke-opacity': ['case', focused, 1, 0.55],
    },
  };
}

export function truckLayer(p: RiskPalette, accent: string): Omit<CircleLayerSpecification, 'source'> {
  return {
    id: LAYER_IDS.trucks,
    type: 'circle',
    paint: {
      'circle-color': accent,
      'circle-radius': ['case', focused, 9, 6],
      'circle-stroke-color': p.casing,
      'circle-stroke-width': 3,
      'circle-opacity': ['case', focused, 1, 0.6],
    },
  };
}
