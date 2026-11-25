import { ArrowRight, Pencil } from 'lucide-react';
import { formatClock } from '../../shared/format';
import { fmt, INTERVALS, type UnitSystem } from '../../shared/units';
import { Button } from '../ui/Button';
import type { TripDraft } from './tripDraft';

/** Compact recap shown above the results; "Change" reopens the form. */
export function TripSummary({ draft, units, onEdit }: { draft: TripDraft; units: UnitSystem; onEdit: () => void }) {
  const interval = INTERVALS[units].find((i) => i.value === draft.interval)?.label;
  return (
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-1.5 text-lg font-bold leading-tight">
          <span className="truncate">{draft.origin?.label.split(',')[0]}</span>
          <ArrowRight className="h-4 w-4 shrink-0 text-content-muted" aria-label="to" />
          <span className="truncate">{draft.destination?.label.split(',')[0]}</span>
        </p>
        <p className="mt-0.5 text-sm text-content-muted">
          Leaving {formatClock(draft.departure)} · {Number(draft.weight).toLocaleString()} {fmt.weightUnit(units)} · every {interval}
        </p>
      </div>
      <Button size="md" icon={<Pencil className="h-4 w-4" aria-hidden="true" />} onClick={onEdit}>Change</Button>
    </div>
  );
}
