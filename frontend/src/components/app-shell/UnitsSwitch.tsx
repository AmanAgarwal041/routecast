import { useId } from 'react';
import type { UnitSystem } from '../../shared/units';
import { Switch } from '../ui/Switch';

/** "US units ○ Metric" as one switch, at the top of the trip panel. */
export function UnitsSwitch({ units, onChange }: { units: UnitSystem; onChange: (u: UnitSystem) => void }) {
  const id = useId();
  const metric = units === 'metric';
  return (
    <div className="flex items-center justify-between gap-3">
      <span id={id} className="text-xs font-medium text-content-muted">Units</span>
      <div className="flex items-center gap-2 text-xs">
        <span className={metric ? 'text-content-muted' : 'font-semibold text-content'} aria-hidden="true">mi · lb</span>
        <Switch checked={metric} onCheckedChange={(on) => onChange(on ? 'metric' : 'imperial')}
          aria-label="Metric units (km and kg)" />
        <span className={metric ? 'font-semibold text-content' : 'text-content-muted'} aria-hidden="true">km · kg</span>
      </div>
    </div>
  );
}
