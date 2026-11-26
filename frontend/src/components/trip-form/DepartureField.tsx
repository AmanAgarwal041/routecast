import { Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toLocalInputValue } from '../../shared/format';
import { Field, TextInput } from '../ui/Field';
import { type DepartureMode, resolveDeparture } from './tripDraft';

interface Props {
  mode: DepartureMode;
  value: Date;
  onChange: (mode: DepartureMode, custom?: Date) => void;
  error?: string;
}

const PRESETS: { mode: Exclude<DepartureMode, 'custom'>; label: string }[] = [
  { mode: 'now', label: 'Now' },
  { mode: 'in1h', label: 'In 1 hour' },
  { mode: 'tomorrow6', label: 'Tomorrow 6 AM' },
];

/**
 * One-tap common departures, with an exact picker for anything else. A preset is kept as a
 * choice (not a frozen time) and resolved on submit; the picker shows the live time it means.
 */
export function DepartureField({ mode, value, onChange, error }: Props) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (mode === 'custom') return;
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, [mode]);
  const shown = resolveDeparture({ departureMode: mode, departure: value }, now);
  return (
    <Field id="departure" label="Leaving" error={error}>
      <div className="mb-1.5 flex flex-wrap gap-1">
        {PRESETS.map((p) => (
          <button key={p.mode} type="button" aria-pressed={mode === p.mode}
            className={`markable h-6 border border-border/25 px-2 text-xs font-semibold transition-colors ${
              mode === p.mode ? 'bg-surface-strong text-content' : 'bg-surface text-content-muted hover:text-content'}`}
            onClick={() => { setNow(new Date()); onChange(p.mode); }}>
            {p.label}
          </button>
        ))}
      </div>
      <TextInput
        id="departure"
        type="datetime-local"
        leading={<Clock className="h-4 w-4" aria-hidden="true" />}
        value={toLocalInputValue(shown)}
        invalid={Boolean(error)}
        aria-describedby={error ? 'departure-error' : undefined}
        onChange={(e) => {
          const d = new Date(e.target.value);
          if (!Number.isNaN(d.getTime())) onChange('custom', d);
        }}
      />
    </Field>
  );
}
