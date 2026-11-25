import { useCallback } from 'react';
import { defaultUnits, isAustralia, type UnitSystem } from '../../shared/units';
import { useStoredState } from '../shared/useStoredState';

const ALLOWED = ['imperial', 'metric'] as const;

/**
 * Unit preference: remembered once chosen; otherwise follows the browser locale and switches
 * to metric when an Australian origin is picked (SPEC-001 §5).
 */
export function useUnits() {
  const [units, set, explicit] = useStoredState<UnitSystem>('routecast.units', () => defaultUnits(), ALLOWED);
  /** Returns the unit system now in effect (unchanged if the user chose one explicitly). */
  const suggestForOrigin = useCallback((lat: number, lon: number): UnitSystem => {
    if (explicit) return units;
    const next = isAustralia(lat, lon) ? 'metric' : defaultUnits();
    set(next, false);
    return next;
  }, [explicit, set, units]);
  return { units, setUnits: set, suggestForOrigin };
}
