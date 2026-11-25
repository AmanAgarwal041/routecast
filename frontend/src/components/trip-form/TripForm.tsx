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
    <form onSubmit={submit} noValidate className="space-y-4" aria-label="Plan a trip">
      <div className="flex gap-2">
        <div className="min-w-0 flex-1 space-y-3">
          <PlaceAutocomplete
            id="origin" label="From" placeholder="City or address"
            icon={<Navigation className="h-5 w-5" aria-hidden="true" />}
            value={draft.origin} error={errors.origin} allowMyLocation
            onChange={(p) => {
              onChange({ origin: p });
              if (p) onOriginPicked(p);
            }}
          />
          <PlaceAutocomplete
            id="destination" label="To" placeholder="Where are you delivering?"
            icon={<Flag className="h-5 w-5" aria-hidden="true" />}
            value={draft.destination} error={errors.destination}
            onChange={(p) => onChange({ destination: p })}
          />
        </div>
        <div className="flex items-center pt-6">
          <Button variant="ghost" size="icon" aria-label="Swap start and destination"
            icon={<ArrowUpDown className="h-5 w-5" />}
            onClick={() => onChange({ origin: draft.destination, destination: draft.origin })} />
        </div>
      </div>

      <DepartureField value={draft.departure} error={errors.departure}
        onChange={(departure) => onChange({ departure })} />

      <Field id="weight" label="Load weight (truck + cargo)" error={errors.weight}>
        <TextInput
          id="weight" inputMode="numeric" pattern="[0-9]*"
          leading={<Weight className="h-5 w-5" aria-hidden="true" />}
          trailing={<span className="text-base font-semibold text-content-muted">{fmt.weightUnit(units)}</span>}
          value={draft.weight} invalid={Boolean(errors.weight)}
          aria-describedby={errors.weight ? 'weight-error' : undefined}
          onChange={(e) => onChange({ weight: e.target.value.replace(/[^\d]/g, '') })}
        />
      </Field>

      <SegmentedControl
        label="Check the weather every"
        value={draft.interval}
        options={INTERVALS[units]}
        onChange={(interval) => onChange({ interval })}
      />

      <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
        {loading ? 'Checking routes and weather…' : 'Find the safest route'}
      </Button>
    </form>
  );
}
