/**
 * GeoJSON builders for routes, checkpoints and the truck marker. Pure functions, tested.
 * Each checkpoint owns a slice of the route geometry (`range` from the API), so a route is
 * drawn as consecutive segments coloured by the risk the truck meets on that stretch.
 */
import type { Route } from '../api/client';
import { riskKey } from '../risk';

type Position = [number, number];
type Feature<G, P> = { type: 'Feature'; geometry: G; properties: P };
export type FC<G, P> = { type: 'FeatureCollection'; features: Feature<G, P>[] };
type Line = { type: 'LineString'; coordinates: Position[] };
type Pt = { type: 'Point'; coordinates: Position };

export type Emphasis = 'focus' | 'other';

export interface SegmentProps {
  routeId: string;
  risk: string;
  emphasis: Emphasis;
  sort: number;
}

export interface CheckpointProps {
  routeId: string;
  index: number;
  risk: string;
  emphasis: Emphasis;
  sort: number;
}

const toPos = (c: number[]): Position => [c[0], c[1]];

export function routeSegments(routes: Route[], focusId: string | null): FC<Line, SegmentProps> {
  const features: Feature<Line, SegmentProps>[] = [];
  for (const r of routes) {
    const emphasis: Emphasis = r.id === focusId ? 'focus' : 'other';
    for (const cp of r.checkpoints) {
      const [s, e] = cp.range;
      if (e <= s) continue;
      features.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: r.geometry.slice(s, e + 1).map(toPos) },
        // Focused route draws on top; within a route, worse weather draws on top.
        properties: {
          routeId: r.id, risk: riskKey(cp.level), emphasis,
          sort: (emphasis === 'focus' ? 100 : 0) + (cp.level ?? 0),
        },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

export function checkpointPoints(routes: Route[], focusId: string | null): FC<Pt, CheckpointProps> {
  const features: Feature<Pt, CheckpointProps>[] = [];
  for (const r of routes) {
    const emphasis: Emphasis = r.id === focusId ? 'focus' : 'other';
    for (const cp of r.checkpoints) {
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [cp.lon, cp.lat] },
        properties: {
          routeId: r.id, index: cp.index, risk: riskKey(cp.level), emphasis,
          sort: (emphasis === 'focus' ? 100 : 0) + (cp.level ?? 0),
        },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

function haversineMi(a: Position, b: Position): number {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 3958.7613 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Point at `fraction` (0..1) of the way along a [lon, lat] polyline. */
export function pointAlong(coords: number[][], fraction: number): Position {
  const pts = coords.map(toPos);
  if (pts.length === 1 || fraction <= 0) return pts[0];
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + haversineMi(pts[i - 1], pts[i]));
  const target = Math.min(1, fraction) * cum[cum.length - 1];
  let i = 1;
  while (i < cum.length - 1 && cum[i] < target) i++;
  const seg = cum[i] - cum[i - 1];
  const t = seg === 0 ? 0 : (target - cum[i - 1]) / seg;
  const a = pts[i - 1];
  const b = pts[i];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/**
 * Where each truck is at `when`, interpolating between checkpoint ETAs (the same timing the
 * weather was sampled with). Routes not under way at `when` have no marker.
 */
export function truckPositions(routes: Route[], when: Date, focusId: string | null): FC<Pt, { routeId: string; emphasis: Emphasis }> {
  const t = when.getTime();
  const features: Feature<Pt, { routeId: string; emphasis: Emphasis }>[] = [];
  for (const r of routes) {
    const cps = r.checkpoints;
    const etas = cps.map((c) => new Date(c.eta).getTime());
    if (cps.length < 2 || t < etas[0] || t > etas[etas.length - 1]) continue;
    let i = 1;
    while (i < etas.length - 1 && etas[i] < t) i++;
    const span = etas[i] - etas[i - 1];
    const f = span === 0 ? 0 : (t - etas[i - 1]) / span;
    const offset = cps[i - 1].offset_mi + f * (cps[i].offset_mi - cps[i - 1].offset_mi);
    const total = cps[cps.length - 1].offset_mi || 1;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: pointAlong(r.geometry, offset / total) },
      properties: { routeId: r.id, emphasis: r.id === focusId ? 'focus' : 'other' },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** [[west, south], [east, north]] around all routes. */
export function routesBounds(routes: Route[]): [[number, number], [number, number]] | null {
  let w = Infinity;
  let s = Infinity;
  let e = -Infinity;
  let n = -Infinity;
  for (const r of routes) {
    for (const [lon, lat] of r.geometry) {
      w = Math.min(w, lon);
      e = Math.max(e, lon);
      s = Math.min(s, lat);
      n = Math.max(n, lat);
    }
  }
  return Number.isFinite(w) ? [[w, s], [e, n]] : null;
}

/** Thin each route to <= maxPoints for the heatmap request (server caps at 2000). */
export function thinLine(coords: number[][], maxPoints = 600): number[][] {
  if (coords.length <= maxPoints) return coords;
  const step = (coords.length - 1) / (maxPoints - 1);
  return Array.from({ length: maxPoints }, (_, i) => coords[Math.round(i * step)]);
}

/**
 * Where to put each route's summary label: the point along the route (15-85%) that is farthest
 * from the other routes and from labels already placed. Alternatives often share long stretches,
 * so a fixed midpoint would stack labels on top of each other.
 */
export function labelPositions(routes: Route[]): Position[] {
  const sample = (coords: number[][], n = 200) =>
    coords.filter((_, i) => i % Math.max(1, Math.floor(coords.length / n)) === 0).map(toPos);
  const others = routes.map((r) => sample(r.geometry));
  const placed: Position[] = [];
  const dist = (a: Position, b: Position) => haversineMi(a, b);
  return routes.map((r, i) => {
    let best: Position = pointAlong(r.geometry, 0.5);
    let bestScore = -1;
    for (let f = 0.15; f <= 0.851; f += 0.05) {
      const p = pointAlong(r.geometry, f);
      let score = Infinity;
      others.forEach((pts, j) => {
        if (j !== i) for (const q of pts) score = Math.min(score, dist(p, q));
      });
      // Labels already placed count double, so two labels never sit on the same spot.
      for (const q of placed) score = Math.min(score, dist(p, q) / 2);
      if (score > bestScore) { bestScore = score; best = p; }
    }
    placed.push(best);
    return best;
  });
}
