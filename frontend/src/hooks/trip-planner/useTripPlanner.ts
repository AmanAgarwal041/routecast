/**
 * Page-level state for the trip planner (F9: no global store). Keeps the page component a
 * pure layout (F4) and holds the rules for what happens after each user action.
 */
import { useCallback, useMemo, useState } from 'react';
import { ApiError, type Place, type PlanRequest } from '../../shared/api/client';
import {
  convertDraftWeight, type DraftErrors, serverErrorsToDraft, toPlanRequest, type TripDraft, validateDraft,
} from '../../components/trip-form/tripDraft';
import type { CheckpointRef } from '../../components/route-map/RouteMap';
import { WEIGHT_DEFAULT, type UnitSystem } from '../../shared/units';
import { useHeatmap, usePlan } from './useTripData';
import { useUnits } from './useUnits';

const HOUR = 3600_000;
const floorHour = (d: Date) => new Date(Math.floor(d.getTime() / HOUR) * HOUR);

export function useTripPlanner() {
  const { units, setUnits, suggestForOrigin } = useUnits();
  const [draft, setDraft] = useState<TripDraft>(() => ({
    origin: null, destination: null, departureMode: 'now', departure: new Date(), weight: String(WEIGHT_DEFAULT[units]), interval: 25,
  }));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [editing, setEditing] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [activeCheckpoint, setActiveCheckpoint] = useState<CheckpointRef | null>(null);
  const [hourIndex, setHourIndex] = useState(0);
  const [lastRequest, setLastRequest] = useState<PlanRequest | null>(null);

  const plan = usePlan();
  const heat = useHeatmap(plan.data);

  const changeDraft = useCallback((patch: Partial<TripDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors((e) => {
      const next = { ...e, form: undefined };
      for (const k of Object.keys(patch)) delete next[k as keyof DraftErrors];
      return next;
    });
  }, []);

  const changeUnits = useCallback((next: UnitSystem) => {
    setDraft((d) => ({ ...d, weight: convertDraftWeight(d.weight, units, next) }));
    setUnits(next);
  }, [units, setUnits]);

  const pickOrigin = useCallback((p: Place) => {
    const next = suggestForOrigin(p.lat, p.lon);
    if (next === units) return;
    // Units flipped (e.g. an Australian origin): an untouched default becomes the new default,
    // a typed load is converted so it still means the same weight.
    setDraft((d) => ({
      ...d,
      weight: d.weight === String(WEIGHT_DEFAULT[units]) ? String(WEIGHT_DEFAULT[next])
        : convertDraftWeight(d.weight, units, next),
    }));
  }, [units, suggestForOrigin]);

  const run = useCallback((req: PlanRequest) => {
    setLastRequest(req);
    plan.mutate(req, {
      onSuccess: (data) => {
        setEditing(false);
        setSelectedId(data.recommendation.route_id);
        setActiveCheckpoint(null);
        // Start the weather slider at departure, so the map shows what the driver meets first.
        const h = Math.round((new Date(req.departure_time).getTime() - floorHour(new Date()).getTime()) / HOUR);
        setHourIndex(Math.max(0, Math.min(48, h)));
      },
      onError: (err) => {
        if (err instanceof ApiError && err.code === 'VALIDATION_ERROR') setErrors(serverErrorsToDraft(err.fieldErrors));
      },
    });
  }, [plan]);

  const submit = useCallback(() => {
    const found = validateDraft(draft, units);
    setErrors(found);
    if (Object.keys(found).length) return;
    run(toPlanRequest(draft, units));
  }, [draft, units, run]);

  const retry = useCallback(() => lastRequest && run(lastRequest), [lastRequest, run]);

  const selectCheckpoint = useCallback((routeId: string, index: number) => {
    setSelectedId(routeId);
    setActiveCheckpoint({ routeId, index });
  }, []);

  const hourTime = useMemo(() => {
    const hours = heat.data?.hours;
    return hours?.length ? new Date(hours[hourIndex]) : new Date(floorHour(new Date()).getTime() + hourIndex * HOUR);
  }, [heat.data, hourIndex]);

  // Wording for failures that are not field errors.
  const planError = plan.error instanceof ApiError && plan.error.code !== 'VALIDATION_ERROR' ? plan.error : null;

  return {
    units, changeUnits, draft, changeDraft, errors, submit, retry, pickOrigin,
    editing, setEditing, plan, planError, heat,
    selectedId, setSelectedId, hoverId, setHoverId, focusId: hoverId ?? selectedId,
    activeCheckpoint, setActiveCheckpoint, selectCheckpoint,
    hourIndex, setHourIndex, hourTime,
  };
}
