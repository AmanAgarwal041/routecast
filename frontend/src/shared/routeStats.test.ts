import type { Route } from './api/client';
import { routeStats } from './routeStats';

const cp = (i: number, level: number | null, w: { wind_mph: number; gust_mph: number; rain_in_hr: number; snow_in_hr: number } | null, drivers: string[] = []) => ({
  index: i, lat: 0, lon: 0, offset_mi: i * 25, eta: `2026-12-01T1${i}:00:00Z`, weather: w, level,
  level_label: ['Low', 'Moderate', 'High', 'Severe', 'No Travel'][level ?? 0], drivers, range: [i, i + 1] as [number, number],
});

const route = {
  checkpoints: [
    cp(0, 0, { wind_mph: 10, gust_mph: 15, rain_in_hr: 0, snow_in_hr: 0 }),
    cp(1, 3, { wind_mph: 40, gust_mph: 52, rain_in_hr: 0.12, snow_in_hr: 0 },
      ['Wind 40 mph → High', 'Wind 40 mph + 42,000 lb load → Severe']),
    cp(2, 3, { wind_mph: 20, gust_mph: 30, rain_in_hr: 0, snow_in_hr: 0.6 }),
    cp(3, null, null),
  ],
} as unknown as Route;

describe('routeStats', () => {
  it('finds the worst stop, the extremes and where the load raised the level', () => {
    const s = routeStats(route);
    expect(s.stops).toBe(4);
    expect(s.forecastStops).toBe(3);
    expect(s.worst?.index).toBe(1); // first of the two Severe stops
    expect(s.wind).toMatchObject({ value: 40, gust: 52, offsetMi: 25 });
    expect(s.rain).toMatchObject({ value: 0.12, offsetMi: 25 });
    expect(s.snow).toMatchObject({ value: 0.6, offsetMi: 50 });
    expect(s.loadRaised).toBe(1);
  });

  it('reports no worst stop and no extremes on a calm, dry trip', () => {
    const calm = { checkpoints: [cp(0, 0, { wind_mph: 0, gust_mph: 0, rain_in_hr: 0, snow_in_hr: 0 })] } as unknown as Route;
    expect(routeStats(calm)).toMatchObject({ worst: null, wind: null, rain: null, snow: null, loadRaised: 0 });
  });
});
