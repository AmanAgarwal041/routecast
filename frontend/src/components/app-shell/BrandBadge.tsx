import { CloudSun } from 'lucide-react';
import type { UnitSystem } from '../../shared/units';
import { SegmentedControl } from '../ui/SegmentedControl';

/** Small floating brand mark with the units switch, top-right over the map. */
export function BrandBadge({ units, onUnitsChange }: { units: UnitSystem; onUnitsChange: (u: UnitSystem) => void }) {
  return (
    <div className="flex items-center gap-2 border border-border/30 bg-surface/95 p-1 shadow-panel backdrop-blur">
      <span className="flex h-6 w-6 items-center justify-center bg-accent text-content-inverse" title="RouteCast: safest route for your load and the weather">
        <CloudSun className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <h1 className="text-xs font-bold tracking-tight">RouteCast</h1>
      <div className="w-24">
        <SegmentedControl label="Units" hideLabel size="sm" value={units} onChange={onUnitsChange}
          options={[{ value: 'imperial', label: 'US' }, { value: 'metric', label: 'Metric' }]} />
      </div>
    </div>
  );
}
