import { ArrowRight, Pencil } from 'lucide-react';
import { formatClock } from '../../shared/format';
import { fmt, INTERVALS, type UnitSystem } from '../../shared/units';
import type { TripDraft } from './tripDraft';

/** The trip form folded into one line once routes are found; tap to change it. */
export function TripSummary({ draft, departure, units, onEdit }: {
  draft: TripDraft; departure: string; units: UnitSystem; onEdit: () => void;
}) {
  const interval = INTERVALS[units].find((i) => i.value === draft.interval)?.label;
  return (
    <button type="button" onClick={onEdit} aria-label="Change trip"
      className="markable group flex w-full items-center gap-2 border border-border/25 bg-surface px-3 py-2 text-left hover:bg-accent-soft/40">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm font-bold">
          <span className="truncate">{draft.origin?.label.split(',')[0]}</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-content-muted" aria-label="to" />
          <span className="truncate">{draft.destination?.label.split(',')[0]}</span>
        </p>
        <p className="truncate text-xs text-content-muted">
          {formatClock(departure)} · {Number(draft.weight).toLocaleString()} {fmt.weightUnit(units)} · every {interval}
        </p>
      </div>
      <span className="inline-flex items-center gap-1 border border-accent-strong/40 bg-accent px-2 py-0.5 text-content shadow-raised text-xs font-semibold text-accent-strong">
        <Pencil className="h-3 w-3" aria-hidden="true" />Edit
      </span>
    </button>
  );
}
