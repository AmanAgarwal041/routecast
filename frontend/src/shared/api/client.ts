/**
 * Typed API client. Types come from the generated OpenAPI schema (B3): run `npm run gen:api`
 * after changing a backend serializer; never edit schema.d.ts by hand.
 */
import type { components } from './schema';

type S = components['schemas'];
export type PlanRequest = S['PlanRequest'];
export type PlanResponse = S['PlanResponse'];
export type Route = S['Route'];
export type Checkpoint = S['Checkpoint'];
export type Recommendation = S['Recommendation'];
export type HeatmapRequest = S['HeatmapRequest'];
export type HeatmapResponse = S['HeatmapResponse'];
export type Place = S['Place'];
export type Problem = S['Problem'];

/** Error carrying the server's stable code (B5) and field errors for the form. */
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
    public fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
  }
}

const NETWORK_MESSAGE = "Can't reach the server. Check your connection and try again.";

function flattenErrors(errors: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!errors || typeof errors !== 'object') return out;
  for (const [key, value] of Object.entries(errors as Record<string, unknown>)) {
    if (Array.isArray(value)) out[key] = value.map(String);
    else if (value && typeof value === 'object') {
      // Nested serializer errors (e.g. origin.lat) collapse onto the parent field.
      out[key] = Object.values(flattenErrors(value)).flat();
    } else if (value != null) out[key] = [String(value)];
  }
  return out;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(path, {
      ...init,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new ApiError('NETWORK', NETWORK_MESSAGE, 0);
  }
  if (resp.ok) return (await resp.json()) as T;
  let problem: Partial<Problem> = {};
  try {
    problem = await resp.json();
  } catch {
    /* non-JSON error page (e.g. proxy) - fall through to the generic message */
  }
  throw new ApiError(
    problem.code ?? 'INTERNAL_ERROR',
    problem.title ?? 'Something went wrong. Please try again.',
    resp.status,
    flattenErrors(problem.errors),
  );
}

export const api = {
  plan: (body: PlanRequest, signal?: AbortSignal) =>
    request<PlanResponse>('/api/v1/plan', { method: 'POST', body: JSON.stringify(body), signal }),
  heatmap: (body: HeatmapRequest, signal?: AbortSignal) =>
    request<HeatmapResponse>('/api/v1/heatmap', { method: 'POST', body: JSON.stringify(body), signal }),
  geocode: (q: string, signal?: AbortSignal) =>
    request<{ results: Place[] }>(`/api/v1/geocode?q=${encodeURIComponent(q)}`, { signal }),
  health: (signal?: AbortSignal) =>
    request<{ status: string; routing_configured: boolean }>('/api/v1/health', { signal }),
};
