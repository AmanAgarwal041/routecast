/**
 * Browser-side weather fetch (ADR-002, revised 2026-11-26).
 *
 * Open-Meteo's free quota is per IP. On Render's free plan the server's outbound IP is shared
 * with other tenants and runs out, so the browser fetches the forecast with the visitor's own
 * quota and sends it to the server, which keeps every risk rule. The server says exactly what
 * to fetch (WEATHER_NEEDED); the parameters here match the server's own fetch, so both paths
 * parse identical data.
 */
import { ApiError, type SuppliedWeather, type WeatherRequest } from './client';

const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';
const BATCH = 100;

type Hourly = SuppliedWeather['locations'][number]['hourly'];

async function fetchBatch(points: number[][], req: WeatherRequest, signal?: AbortSignal): Promise<Hourly[]> {
  const params = new URLSearchParams({
    latitude: points.map((p) => p[0]).join(','),
    longitude: points.map((p) => p[1]).join(','),
    hourly: req.hourly,
    wind_speed_unit: 'mph',
    precipitation_unit: 'inch',
    timezone: 'GMT',
    timeformat: 'unixtime',
    start_date: req.start_date,
    end_date: req.end_date,
  });
  let resp: Response;
  try {
    resp = await fetch(`${OPEN_METEO}?${params}`, { signal });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError('WEATHER_UNAVAILABLE', "Can't reach the weather service. Check your connection and try again.", 0);
  }
  if (resp.status === 429) {
    throw new ApiError('RATE_LIMITED', 'The weather service is busy. Please wait a minute and try again.', 429);
  }
  if (!resp.ok) throw new ApiError('WEATHER_UNAVAILABLE', 'The weather service is unavailable right now. Please try again.', resp.status);
  const data = await resp.json();
  const items: { hourly: Hourly }[] = Array.isArray(data) ? data : [data];
  if (items.length !== points.length) {
    throw new ApiError('WEATHER_UNAVAILABLE', 'The weather service sent an incomplete answer. Please try again.', 502);
  }
  return items.map((i) => i.hourly);
}

/** Fetch every requested point (batches in parallel) in the shape the server accepts. */
export async function fetchForecast(req: WeatherRequest, signal?: AbortSignal): Promise<SuppliedWeather> {
  const batches: number[][][] = [];
  for (let i = 0; i < req.points.length; i += BATCH) batches.push(req.points.slice(i, i + BATCH));
  const results = await Promise.all(batches.map((b) => fetchBatch(b, req, signal)));
  return {
    start_date: req.start_date,
    end_date: req.end_date,
    locations: batches.flatMap((b, i) => b.map((p, j) => ({ lat: p[0], lon: p[1], hourly: results[i][j] }))),
  };
}

/**
 * Run an API call; if the server answers WEATHER_NEEDED, fetch that forecast here and repeat
 * the call with it. A second WEATHER_NEEDED (e.g. the UTC day rolled over in between) gets one
 * more round; after that the error surfaces.
 */
export async function withBrowserWeather<T>(
  call: (weather?: SuppliedWeather) => Promise<T>, signal?: AbortSignal,
): Promise<T> {
  let weather: SuppliedWeather | undefined;
  for (let round = 0; ; round++) {
    try {
      return await call(weather);
    } catch (err) {
      if (!(err instanceof ApiError) || err.code !== 'WEATHER_NEEDED') throw err;
      if (!err.weatherRequest || round >= 2) {
        throw new ApiError('WEATHER_UNAVAILABLE', 'The weather service is unavailable right now. Please try again.', 502);
      }
      const more = await fetchForecast(err.weatherRequest, signal);
      // Keep what we already sent (the server only asks for what is missing).
      weather = weather && weather.start_date === more.start_date && weather.end_date === more.end_date
        ? { ...more, locations: [...weather.locations, ...more.locations] }
        : more;
    }
  }
}
