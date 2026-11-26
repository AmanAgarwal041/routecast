/**
 * Facts behind a route's verdict, derived from the API response only (no rules re-implemented):
 * how many stops were checked, the worst stop, the strongest wind/rain/snow and where they hit,
 * and how often the load weight raised the level.
 */
import type { Checkpoint, Route } from './api/client';

export interface Peak {
  value: number;
  offsetMi: number;
  eta: string;
}

export interface RouteStats {
  stops: number;
  forecastStops: number;
  worst: Checkpoint | null;
  wind: (Peak & { gust: number }) | null;
  rain: Peak | null;
  snow: Peak | null;
  loadRaised: number;
}

function peakOf(cps: Checkpoint[], pick: (c: Checkpoint) => number | undefined): Peak | null {
  let best: Peak | null = null;
  for (const c of cps) {
    const v = pick(c);
    if (v == null || v <= 0) continue;
    if (!best || v > best.value) best = { value: v, offsetMi: c.offset_mi, eta: c.eta };
  }
  return best;
}

export function routeStats(route: Route): RouteStats {
  const cps = route.checkpoints;
  const known = cps.filter((c) => c.level != null);
  // Worst level wins; on a tie the first one the driver reaches.
  const worst = known.reduce<Checkpoint | null>((w, c) => (!w || (c.level ?? 0) > (w.level ?? 0) ? c : w), null);
  const wind = peakOf(cps, (c) => c.weather?.wind_mph);
  const windCp = wind ? cps.find((c) => c.eta === wind.eta && c.weather?.wind_mph === wind.value) : undefined;
  return {
    stops: cps.length,
    forecastStops: known.length,
    worst: worst && (worst.level ?? 0) > 0 ? worst : null,
    wind: wind ? { ...wind, gust: windCp?.weather?.gust_mph ?? wind.value } : null,
    rain: peakOf(cps, (c) => c.weather?.rain_in_hr),
    snow: peakOf(cps, (c) => c.weather?.snow_in_hr),
    loadRaised: cps.filter((c) => c.drivers.some((d) => d.includes(' load → '))).length,
  };
}

/** Plain words for the ranking step that decided the recommendation. */
export const DECIDED_BY: Record<string, string> = {
  no_travel: 'It avoids No-Travel weather',
  no_travel_miles: 'Fewest No-Travel miles',
  severe_miles: 'Fewest severe-weather miles',
  high_miles: 'Fewest high-risk miles',
  avg_risk: 'Calmer weather overall',
  duration: 'Same weather, faster drive',
  only_route: 'Only truck route found',
  tie: 'Routes are equal',
};

const SHARE_LEVELS = ['Low', 'Moderate', 'High', 'Severe', 'No Travel'] as const;

export interface ShareRow {
  label: string;
  miles: number;
  share: number;
}

/** Distance per risk level that actually occurs (plus beyond-forecast), and the levels that don't. */
export function riskShares(summary: Route['summary']): { rows: ShareRow[]; absent: string[]; total: number } {
  const all = [
    ...SHARE_LEVELS.map((label) => ({ label: label as string, miles: summary.miles_by_level[label] ?? 0 })),
    { label: 'Unknown', miles: summary.unknown_mi },
  ];
  const total = all.reduce((s, r) => s + r.miles, 0);
  const rows = all.filter((r) => r.miles >= 0.05).map((r) => ({ ...r, share: total ? r.miles / total : 0 }));
  const absent = SHARE_LEVELS.filter((l) => (summary.miles_by_level[l] ?? 0) < 0.05);
  return { rows, absent, total };
}
