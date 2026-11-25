/**
 * Imperial/Metric presentation (SPEC-001 FR-11). The API is always imperial; conversion
 * happens only here, on the way in (form) and on the way out (display).
 */
export type UnitSystem = 'imperial' | 'metric';

export const LB_PER_KG = 2.20462;
export const KM_PER_MI = 1.609344;
export const MM_PER_IN = 25.4;

/** Checkpoint interval choices; metric shows rounded km that map onto the API's miles. */
export const INTERVALS: Record<UnitSystem, { value: 10 | 25 | 50; label: string }[]> = {
  imperial: [
    { value: 10, label: '10 mi' },
    { value: 25, label: '25 mi' },
    { value: 50, label: '50 mi' },
  ],
  metric: [
    { value: 10, label: '15 km' },
    { value: 25, label: '40 km' },
    { value: 50, label: '80 km' },
  ],
};

export const WEIGHT_DEFAULT: Record<UnitSystem, number> = { imperial: 35000, metric: 16000 };
export const WEIGHT_LIMITS: Record<UnitSystem, { min: number; max: number }> = {
  imperial: { min: 1000, max: 80000 },
  metric: { min: 454, max: 36287 },
};

export function weightToLb(value: number, units: UnitSystem): number {
  return units === 'metric' ? Math.round(value * LB_PER_KG) : Math.round(value);
}

export function weightFromLb(lb: number, units: UnitSystem): number {
  return units === 'metric' ? Math.round(lb / LB_PER_KG) : Math.round(lb);
}

const nf0 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

export const fmt = {
  weight: (lb: number, u: UnitSystem) =>
    u === 'metric' ? `${nf0.format(lb / LB_PER_KG)} kg` : `${nf0.format(lb)} lb`,
  distance: (mi: number, u: UnitSystem) =>
    u === 'metric' ? `${nf0.format(mi * KM_PER_MI)} km` : `${nf0.format(mi)} mi`,
  speed: (mph: number, u: UnitSystem) =>
    u === 'metric' ? `${nf0.format(mph * KM_PER_MI)} km/h` : `${nf0.format(mph)} mph`,
  rate: (inHr: number, u: UnitSystem) =>
    u === 'metric' ? `${nf1.format(inHr * MM_PER_IN)} mm/h` : `${inHr.toFixed(2)} in/h`,
  snow: (inHr: number, u: UnitSystem) =>
    u === 'metric' ? `${nf1.format(inHr * 2.54)} cm/h` : `${nf1.format(inHr)} in/h`,
  weightUnit: (u: UnitSystem) => (u === 'metric' ? 'kg' : 'lb'),
};

/** Metric is the natural default in Australia (browser locale or an Australian origin). */
export function defaultUnits(locale: string = navigator.language): UnitSystem {
  return /-AU$/i.test(locale) ? 'metric' : 'imperial';
}

export function isAustralia(lat: number, lon: number): boolean {
  return lat < -9 && lat > -45 && lon > 110 && lon < 155;
}
