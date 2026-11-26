import type { HeatmapResponse, Route } from '../api/client';
import { heatColor, heatmapGeoJSON, heatRadius, worstByHour } from './heatmapData';
import { checkpointPoints, labelPositions, pointAlong, routeSegments, routesBounds, thinLine, truckPositions } from './routeData';

const t0 = Date.parse('2026-12-01T10:00:00Z');
const iso = (h: number) => new Date(t0 + h * 3600_000).toISOString();

function route(id: string): Route {
  return {
    id, name: id,
    geometry: [[0, 0], [0, 1], [0, 2]],
    distance_mi: 138, duration_s: 7200,
    departure_time: iso(0), arrival_time: iso(2),
    summary: {
      miles_by_level: { Low: 69, Moderate: 0, High: 69, Severe: 0, 'No Travel': 0 },
      unknown_mi: 0, avg_risk: 1, peak_level: 2, peak_label: 'High', has_no_travel: false,
    },
    checkpoints: [
      { index: 0, lat: 0, lon: 0, offset_mi: 0, eta: iso(0), weather: null, level: 0, level_label: 'Low', drivers: [], range: [0, 1] },
      { index: 1, lat: 1, lon: 0, offset_mi: 69, eta: iso(1), weather: null, level: 2, level_label: 'High', drivers: [], range: [1, 2] },
      { index: 2, lat: 2, lon: 0, offset_mi: 138, eta: iso(2), weather: null, level: null, level_label: 'Unknown', drivers: [], range: [2, 2] },
    ],
  };
}

describe('route features', () => {
  it('splits a route into risk-coloured segments by checkpoint ranges', () => {
    const fc = routeSegments([route('a'), route('b')], 'b');
    expect(fc.features).toHaveLength(4); // the destination owns no segment
    expect(fc.features[0].properties).toMatchObject({ routeId: 'a', risk: 'low', emphasis: 'other' });
    expect(fc.features[3].properties).toMatchObject({ routeId: 'b', risk: 'high', emphasis: 'focus' });
    expect(fc.features[3].properties.sort).toBeGreaterThan(fc.features[1].properties.sort);
  });

  it('marks unknown checkpoints', () => {
    expect(checkpointPoints([route('a')], null).features[2].properties.risk).toBe('unknown');
  });

  it('places the truck by checkpoint ETAs and hides it outside the trip', () => {
    const at = truckPositions([route('a')], new Date(t0 + 1.5 * 3600_000), 'a');
    expect(at.features[0].geometry.coordinates[1]).toBeCloseTo(1.5, 2);
    expect(truckPositions([route('a')], new Date(t0 - 60_000), null).features).toHaveLength(0);
    expect(truckPositions([route('a')], new Date(t0 + 3 * 3600_000), null).features).toHaveLength(0);
  });

  it('interpolates along a polyline and computes bounds', () => {
    expect(pointAlong([[0, 0], [0, 2]], 0.25)[1]).toBeCloseTo(0.5);
    expect(routesBounds([route('a')])).toEqual([[0, 0], [0, 2]]);
    expect(thinLine(Array.from({ length: 1000 }, (_, i) => [i, 0]), 10)).toHaveLength(10);
  });
});

it('places labels where routes differ, not where they overlap', () => {
  const a = route('a');
  const b = { ...route('b'), geometry: [[0, 0], [0, 1], [1, 1.5], [0, 2]] }; // shares [0,0]-[0,1] with a
  const [, pb] = labelPositions([a, b]);
  expect(pb[0]).toBeGreaterThan(0.3); // on b's own detour, away from a
});

describe('heatmap data', () => {
  const data: HeatmapResponse = {
    hours: [iso(0), iso(1)], spacing_km: 20, lat: [40, 41], lon: [-100, -101],
    risk: [[0, 3], [-1, 1]], wind_mph: [[1, 2], [null, 3]], rain_in_hr: [[0, 0], [null, 0]],
    snow_in_hr: [[0, 0], [null, 0]],
  };

  it('stores one property per hour so the slider only switches expressions', () => {
    const fc = heatmapGeoJSON(data);
    expect(fc.features[0].properties).toEqual({ r0: 0, r1: 3 });
    expect(fc.features[1].geometry.coordinates).toEqual([-101, 41]);
  });

  it('builds hour expressions and a zoom-exact radius', () => {
    const palette = { low: 'g', moderate: 'y', high: 'o', severe: 'r', 'no-travel': 'p', unknown: 'x', casing: 'w' };
    expect(heatColor(7, palette)[1]).toEqual(['get', 'r7']);
    const r = heatRadius(20, 0) as unknown as [string, unknown, unknown, number, number, number, number];
    expect(r[6] / r[4]).toBeCloseTo(2 ** 20);
  });

  it('finds the worst level per hour', () => {
    expect(worstByHour(data)).toEqual([0, 3]);
  });
});
