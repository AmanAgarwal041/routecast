/** Trip form values, validation and conversion to the API request (F4: logic out of views). */
import type { Place, PlanRequest } from '../../shared/api/client';
import { fmt, type UnitSystem, WEIGHT_LIMITS, weightFromLb, weightToLb } from '../../shared/units';

/** A preset is resolved when the trip is submitted, so "Now" never goes stale. */
export type DepartureMode = 'now' | 'in1h' | 'tomorrow6' | 'custom';

export interface TripDraft {
  origin: Place | null;
  destination: Place | null;
  departureMode: DepartureMode;
  /** Used only when departureMode is 'custom'. */
  departure: Date;
  /** In the current unit system (lb or kg), as typed. */
  weight: string;
  interval: 10 | 25 | 50;
}

export function resolveDeparture(d: Pick<TripDraft, 'departureMode' | 'departure'>, now = new Date()): Date {
  const t = new Date(now);
  t.setSeconds(0, 0);
  if (d.departureMode === 'now') return t;
  if (d.departureMode === 'in1h') return new Date(t.getTime() + 3600_000);
  if (d.departureMode === 'tomorrow6') {
    t.setDate(t.getDate() + 1);
    t.setHours(6, 0, 0, 0);
    return t;
  }
  return d.departure;
}

export type DraftErrors = Partial<Record<'origin' | 'destination' | 'departure' | 'weight' | 'form', string>>;

export function validateDraft(d: TripDraft, units: UnitSystem, now = new Date()): DraftErrors {
  const e: DraftErrors = {};
  if (!d.origin) e.origin = 'Choose where you start from the list.';
  if (!d.destination) e.destination = 'Choose where you are going from the list.';
  if (d.origin && d.destination && d.origin.lat === d.destination.lat && d.origin.lon === d.destination.lon) {
    e.destination = 'Destination is the same as the start.';
  }
  const dep = resolveDeparture(d, now);
  if (Number.isNaN(dep.getTime())) e.departure = 'Pick a departure time.';
  else if (dep.getTime() < now.getTime() - 3600_000) e.departure = "Departure can't be in the past.";
  else if (dep.getTime() > now.getTime() + 14 * 86400_000) e.departure = 'Pick a time within the next 14 days.';
  const w = Number(d.weight);
  const { min, max } = WEIGHT_LIMITS[units];
  if (!d.weight.trim() || Number.isNaN(w)) e.weight = 'Enter the load weight.';
  else if (w < min || w > max) {
    e.weight = `Enter between ${min.toLocaleString()} and ${max.toLocaleString()} ${fmt.weightUnit(units)}.`;
  }
  return e;
}

export function toPlanRequest(d: TripDraft, units: UnitSystem, now = new Date()): PlanRequest {
  return {
    origin: { lat: d.origin!.lat, lon: d.origin!.lon, label: d.origin!.label },
    destination: { lat: d.destination!.lat, lon: d.destination!.lon, label: d.destination!.label },
    departure_time: resolveDeparture(d, now).toISOString(),
    load_weight_lb: weightToLb(Number(d.weight), units),
    interval_miles: d.interval,
  };
}

/** Keep the typed weight meaning the same load when the unit system flips. */
export function convertDraftWeight(weight: string, from: UnitSystem, to: UnitSystem): string {
  const n = Number(weight);
  if (!weight.trim() || Number.isNaN(n) || from === to) return weight;
  return String(weightFromLb(weightToLb(n, from), to));
}

/** Map server field errors (VALIDATION_ERROR) onto form fields. */
export function serverErrorsToDraft(fieldErrors: Record<string, string[]>): DraftErrors {
  const map: Record<string, keyof DraftErrors> = {
    origin: 'origin', destination: 'destination', departure_time: 'departure',
    load_weight_lb: 'weight', non_field_errors: 'form',
  };
  const out: DraftErrors = {};
  for (const [k, msgs] of Object.entries(fieldErrors)) out[map[k] ?? 'form'] = msgs[0];
  return out;
}
