/**
 * Server data for the trip planner, all through TanStack Query (F7):
 * plan (mutation), heatmap (query keyed by the plan), geocode (debounced, cached),
 * and the free-tier wake-up check.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, type PlanRequest, type PlanResponse } from '../../shared/api/client';
import { thinLine } from '../../shared/map/routeData';
import { useDebouncedValue } from '../shared/useDebouncedValue';

export function usePlan() {
  return useMutation({ mutationFn: (req: PlanRequest) => api.plan(req) });
}

export function useHeatmap(plan: PlanResponse | undefined) {
  const key = plan ? plan.routes.map((r) => `${r.id}:${r.duration_s}:${r.geometry.length}`).join('|') : '';
  return useQuery({
    queryKey: ['heatmap', key, plan?.load_weight_lb],
    enabled: Boolean(plan),
    queryFn: ({ signal }) =>
      api.heatmap({
        routes: plan!.routes.map((r) => thinLine(r.geometry)),
        load_weight_lb: plan!.load_weight_lb,
      }, signal),
    staleTime: 15 * 60_000,
    retry: 1,
  });
}

export function useGeocode(query: string) {
  const q = useDebouncedValue(query.trim(), 250);
  return useQuery({
    queryKey: ['geocode', q.toLowerCase()],
    enabled: q.length >= 3,
    queryFn: ({ signal }) => api.geocode(q, signal),
    staleTime: 24 * 3600_000,
    retry: 0,
  });
}

/** True while the server takes > 3 s to answer (Render free tier waking from sleep). */
export function useServerWaking(): boolean {
  const [slow, setSlow] = useState(false);
  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => api.health(signal),
    retry: 6,
    retryDelay: 3000,
    staleTime: Infinity,
  });
  useEffect(() => {
    if (health.isSuccess) return;
    const t = setTimeout(() => setSlow(true), 3000);
    return () => clearTimeout(t);
  }, [health.isSuccess]);
  return slow && !health.isSuccess;
}
