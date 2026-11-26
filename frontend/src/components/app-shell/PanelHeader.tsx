import { CloudSun } from 'lucide-react';
import type { UnitSystem } from '../../shared/units';
import { SegmentedControl } from '../ui/SegmentedControl';

interface Props {
  units: UnitSystem;
  onUnitsChange: (u: UnitSystem) => void;
}

export function PanelHeader({ units, onUnitsChange }: Props) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b hairline px-4">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded bg-accent text-content-inverse">
          <CloudSun className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-lg font-bold leading-none">RouteCast</h1>
          <p className="text-xs text-content-muted">Safest route for your load and the weather</p>
        </div>
      </div>
      <div className="w-32">
        <SegmentedControl label="Units" hideLabel size="sm" value={units} onChange={onUnitsChange}
          options={[{ value: 'imperial', label: 'US' }, { value: 'metric', label: 'Metric' }]} />
      </div>
    </header>
  );
}
