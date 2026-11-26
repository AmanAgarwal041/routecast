import { CloudRain, CloudSnow, Database, MapPin, Weight, Wind } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Route } from '../../shared/api/client';
import { formatClock } from '../../shared/format';
import type { RouteStats } from '../../shared/routeStats';
import { fmt, INTERVALS, type UnitSystem } from '../../shared/units';

interface Props {
  route: Route;
  stats: RouteStats;
  units: UnitSystem;
  intervalMiles: number;
  loadLb: number;
}

function Item({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex gap-2 py-1.5">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-strong" aria-hidden="true" />
      <span className="min-w-0 text-xs leading-snug text-content-muted">{children}</span>
    </li>
  );
}

const B = ({ children }: { children: ReactNode }) => <b className="font-semibold text-content">{children}</b>;

/** How the numbers were reached, in plain words: what was checked, the extremes, the load. */
export function HowWeKnow({ route, stats, units, intervalMiles, loadLb }: Props) {
  const every = INTERVALS[units].find((i) => i.value === intervalMiles)?.label ?? `${intervalMiles} mi`;
  const where = (p: { offsetMi: number; eta: string }) => `${fmt.distance(p.offsetMi, units)} in, ${formatClock(p.eta)}`;
  return (
    <ul className="divide-y divide-border/10">
      <Item icon={MapPin}>
        Checked <B>{stats.stops} points</B>, every {every}, using the forecast for the hour the truck reaches each one.
        {stats.forecastStops < stats.stops && <> {stats.stops - stats.forecastStops} are past the forecast range ({fmt.distance(route.summary.unknown_mi, units)}).</>}
      </Item>
      <Item icon={Wind}>
        {stats.wind
          ? <>Strongest wind <B>{fmt.speed(stats.wind.value, units)}</B> (gusts {fmt.speed(stats.wind.gust, units)}), {where(stats.wind)}.</>
          : <>Calm wind all the way.</>}
      </Item>
      <Item icon={CloudRain}>
        {stats.rain ? <>Heaviest rain <B>{fmt.rate(stats.rain.value, units)}</B>, {where(stats.rain)}.</> : <>No rain expected.</>}
      </Item>
      <Item icon={CloudSnow}>
        {stats.snow ? <>Heaviest snow <B>{fmt.snow(stats.snow.value, units)}</B>, {where(stats.snow)}.</> : <>No snow expected.</>}
      </Item>
      <Item icon={Weight}>
        {stats.loadRaised > 0
          ? <>Your <B>{fmt.weight(loadLb, units)}</B> load raised the risk at <B>{stats.loadRaised} {stats.loadRaised === 1 ? 'point' : 'points'}</B> (strong wind is worse for heavy trucks).</>
          : <>Your {fmt.weight(loadLb, units)} load did not raise the risk anywhere.</>}
      </Item>
      <Item icon={Database}>Truck route by TomTom. Forecast by Open-Meteo, hourly.</Item>
    </ul>
  );
}
