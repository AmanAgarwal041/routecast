/**
 * Corridor weather field (ADR-004). The GeoJSON is built ONCE per heatmap response with one
 * property per hour (r0..r48). Changing the hour only swaps which property the paint
 * expressions read: no data re-upload, no React render of the source, no network (AC-7).
 *
 * Rendering: soft (blurred) circles sized to the grid spacing so neighbours merge into a
 * continuous field. Unlike a density heatmap, colour maps exactly to the risk level.
 */
import type { ExpressionSpecification } from 'maplibre-gl';
import type { HeatmapResponse } from '../api/client';
import type { RiskPalette } from '../tokens';

export interface HeatPointProps {
  [hourKey: string]: number;
}

export function heatmapGeoJSON(data: HeatmapResponse) {
  return {
    type: 'FeatureCollection' as const,
    features: data.lat.map((lat, i) => {
      const props: HeatPointProps = {};
      data.risk[i].forEach((level, h) => {
        props[`r${h}`] = level;
      });
      return {
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [data.lon[i], lat] },
        properties: props,
      };
    }),
  };
}

const prop = (hour: number): ExpressionSpecification => ['get', `r${hour}`];

/** Colour for the hour; Low and Unknown are transparent so clear weather stays clear. */
export function heatColor(hour: number, palette: RiskPalette): ExpressionSpecification {
  return ['match', prop(hour),
    1, palette.moderate, 2, palette.high, 3, palette.severe, 4, palette['no-travel'],
    'rgba(0, 0, 0, 0)'];
}

export function heatOpacity(hour: number): ExpressionSpecification {
  // Tuned for pastel colours on the light basemap.
  return ['match', prop(hour), 1, 0.5, 2, 0.55, 3, 0.6, 4, 0.65, 0];
}

/**
 * Circle radius (px) that covers `spacingKm` on the ground at every zoom. Web-mercator pixel
 * size halves per zoom level, so an exponential(2) interpolation between z0 and z20 is exact.
 */
export function heatRadius(spacingKm: number, latitude: number): ExpressionSpecification {
  const metresPerPxZ0 = (40075016.686 * Math.cos((latitude * Math.PI) / 180)) / 512;
  const r0 = (spacingKm * 1000 * 1.1) / metresPerPxZ0; // >1: neighbours overlap into one field
  return ['interpolate', ['exponential', 2], ['zoom'], 0, r0, 20, r0 * 2 ** 20];
}

export function centerLatitude(data: HeatmapResponse): number {
  if (!data.lat.length) return 0;
  return (Math.min(...data.lat) + Math.max(...data.lat)) / 2;
}

/** Worst level anywhere in the corridor at each hour, for the slider's timeline strip. */
export function worstByHour(data: HeatmapResponse): number[] {
  const hours = data.hours.length;
  const worst = new Array<number>(hours).fill(-1);
  for (const row of data.risk) {
    for (let h = 0; h < hours; h++) if (row[h] > worst[h]) worst[h] = row[h];
  }
  return worst;
}
