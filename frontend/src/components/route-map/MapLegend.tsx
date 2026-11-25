import { Layers } from 'lucide-react';
import { useState } from 'react';
import { RISK_KEYS, riskInfo } from '../../shared/risk';
import { GlassPanel } from '../ui/GlassPanel';

/** What the colours mean, collapsible so it never hides the road. */
export function MapLegend() {
  const [open, setOpen] = useState(true);
  return (
    <GlassPanel className="p-2 text-sm">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1.5 px-1 font-semibold">
        <Layers className="h-4 w-4" aria-hidden="true" /> Weather risk
      </button>
      {open && (
        <ul className="mt-1.5 space-y-1 px-1">
          {RISK_KEYS.map((_, level) => {
            const r = riskInfo(level);
            return (
              <li key={r.key} className="flex items-center gap-2">
                <span className={`h-2.5 w-5 rounded-sm ${r.bg}`} aria-hidden="true" />
                <span className="font-medium">{r.label}</span>
                <span className="text-xs text-content-muted">{r.hint}</span>
              </li>
            );
          })}
          <li className="flex items-center gap-2 border-t hairline pt-1.5">
            <span className="h-3 w-3 rounded-full border-2 border-surface bg-accent" aria-hidden="true" />
            <span className="text-xs text-content-muted">Your truck at the chosen time</span>
          </li>
        </ul>
      )}
    </GlassPanel>
  );
}
