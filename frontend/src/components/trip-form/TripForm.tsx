import { ArrowUpDown, Flag, Navigation, Weight } from 'lucide-react';
import type { FormEvent } from 'react';
import type { Place } from '../../shared/api/client';
import { fmt, INTERVALS, type UnitSystem } from '../../shared/units';
import { Button } from '../ui/Button';
import { Field, TextInput } from '../ui/Field';
import { SegmentedControl } from '../ui/SegmentedControl';
import { DepartureField } from './DepartureField';
import { PlaceAutocomplete } from './PlaceAutocomplete';
import type { DraftErrors, TripDraft } from './tripDraft';

interface Props {
  draft: TripDraft;
  units: UnitSystem;
  errors: DraftErrors;
  loading: boolean;
  onChange: (patch: Partial<TripDraft>) => void;
  onOriginPicked: (p: Place) => void;
  onSubmit: () => void;
}

export function TripForm({ draft, units, errors, loading, onChange, onOriginPicked, onSubmit }: Props) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-3" aria-label="Plan a trip">
      {/* One grouped box for the two places, like a chat composer: less chrome, one glance. */}
      <div className="relative border border-border/30 bg-surface shadow-raised-soft focus-within:border-focus">
        <PlaceAutocomplete
          id="origin" label="From" placeholder="City or address" inline
          icon={<Navigation className="h-3.5 w-3.5" aria-hidden="true" />}
          value={draft.origin} error={errors.origin} allowMyLocation
          onChange={(p) => {
            onChange({ origin: p });
            if (p) onOriginPicked(p);
          }}
        />
        <div className="border-t border-border/20" />
        <PlaceAutocomplete
          id="destination" label="To" placeholder="Where are you delivering?" inline
          icon={<Flag className="h-3.5 w-3.5" aria-hidden="true" />}
          value={draft.destination} error={errors.destination}
          onChange={(p) => onChange({ destination: p })}
        />
        <button type="button" aria-label="Swap start and destination" title="Swap"
          onClick={() => onChange({ origin: draft.destination, destination: draft.origin })}
          className="absolute right-9 top-1/2 z-10 flex h-6 w-6 -translate-y-1/2 items-center justify-center border border-border/30 bg-surface text-content-muted shadow-raised-soft hover:text-accent-strong">
          <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <DepartureField mode={draft.departureMode} value={draft.departure} error={errors.departure}
        onChange={(departureMode, custom) => onChange(custom ? { departureMode, departure: custom } : { departureMode })} />

      <div className="grid grid-cols-2 gap-2">
        <Field id="weight" label="Load (truck + cargo)" error={errors.weight}>
          <TextInput
            id="weight" inputMode="numeric" pattern="[0-9]*"
            leading={<Weight className="h-4 w-4" aria-hidden="true" />}
            trailing={<span className="text-xs font-semibold text-content-muted">{fmt.weightUnit(units)}</span>}
            value={draft.weight} invalid={Boolean(errors.weight)}
            aria-describedby={errors.weight ? 'weight-error' : undefined}
            onChange={(e) => onChange({ weight: e.target.value.replace(/[^\d]/g, '') })}
          />
        </Field>
        <SegmentedControl
          label="Check weather every"
          value={draft.interval}
          options={INTERVALS[units]}
          onChange={(interval) => onChange({ interval })}
        />
      </div>

      <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
        {loading ? 'Checking routes and weather…' : 'Find the safest route'}
      </Button>
    </form>
  );
}
