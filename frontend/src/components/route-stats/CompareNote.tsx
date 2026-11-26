import type { Route } from '../../shared/api/client';
import { formatDuration } from '../../shared/format';
import { fmt, type UnitSystem } from '../../shared/units';

/** How a non-recommended route compares with the safest one, in the ranking's own terms. */
export function CompareNote({ route, best, units }: { route: Route; best: Route; units: UnitSystem }) {
  const m = (r: Route, k: 'Severe' | 'High' | 'No Travel') => r.summary.miles_by_level[k] ?? 0;
  const parts: string[] = [];
  for (const k of ['No Travel', 'Severe', 'High'] as const) {
    const d = m(route, k) - m(best, k);
    if (Math.abs(d) >= 0.5) parts.push(`${d > 0 ? '+' : '−'}${fmt.distance(Math.abs(d), units)} ${k.toLowerCase()}`);
  }
  const dt = route.duration_s - best.duration_s;
  if (Math.abs(dt) >= 60) parts.push(`${dt > 0 ? '+' : '−'}${formatDuration(Math.abs(dt))} drive`);
  return (
    <p className="rounded-sm border hairline bg-surface-strong/70 px-3 py-2 text-xs text-content-muted">
      Compared with <b className="font-semibold text-content">{best.name}</b> (safest):{' '}
      <span className="font-semibold text-content">{parts.length ? parts.join(' · ') : 'about the same'}</span>
    </p>
  );
}
