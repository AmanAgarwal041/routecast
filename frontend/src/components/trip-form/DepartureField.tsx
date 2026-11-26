import { Clock } from 'lucide-react';
import { useState } from 'react';
import { toLocalInputValue } from '../../shared/format';
import { Field, TextInput } from '../ui/Field';

interface Props {
  value: Date;
  onChange: (d: Date) => void;
  error?: string;
}

function presets(now = new Date()) {
  const tomorrow6 = new Date(now);
  tomorrow6.setDate(now.getDate() + 1);
  tomorrow6.setHours(6, 0, 0, 0);
  const inOneHour = new Date(now.getTime() + 3600_000);
  inOneHour.setSeconds(0, 0);
  const rightNow = new Date(now);
  rightNow.setSeconds(0, 0);
  return [
    { label: 'Now', date: rightNow },
    { label: 'In 1 hour', date: inOneHour },
    { label: 'Tomorrow 6 AM', date: tomorrow6 },
  ];
}

/** One-tap common departures, with an exact picker for anything else. */
export function DepartureField({ value, onChange, error }: Props) {
  const [chosen, setChosen] = useState<string | null>('Now');
  return (
    <Field id="departure" label="Leaving" error={error}>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {presets().map((p) => (
          <button key={p.label} type="button" aria-pressed={chosen === p.label}
            className={`h-9 rounded-sm border px-3 text-sm font-semibold transition-colors ${
              chosen === p.label ? 'border-accent/40 bg-accent-soft text-accent-strong' : 'hairline bg-surface text-content-muted hover:text-content'}`}
            onClick={() => { setChosen(p.label); onChange(p.date); }}>
            {p.label}
          </button>
        ))}
      </div>
      <TextInput
        id="departure"
        type="datetime-local"
        leading={<Clock className="h-5 w-5" aria-hidden="true" />}
        value={toLocalInputValue(value)}
        invalid={Boolean(error)}
        aria-describedby={error ? 'departure-error' : undefined}
        onChange={(e) => {
          const d = new Date(e.target.value);
          if (!Number.isNaN(d.getTime())) {
            setChosen(null);
            onChange(d);
          }
        }}
      />
    </Field>
  );
}
