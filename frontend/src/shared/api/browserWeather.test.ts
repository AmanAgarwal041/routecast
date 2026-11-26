import { api } from './client';

const weatherRequest = {
  points: [[39.75, -105], [41.9, -87.65]], start_date: '2026-12-01', end_date: '2026-12-01',
  hourly: 'wind_speed_10m,wind_gusts_10m,rain,showers,snowfall',
};
const hourly = { time: [1], wind_speed_10m: [5], wind_gusts_10m: [9], rain: [0], showers: [0], snowfall: [0] };
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
const req = {
  origin: { lat: 39.7, lon: -104.9, label: 'a' }, destination: { lat: 41.8, lon: -87.6, label: 'b' },
  departure_time: '2026-12-01T10:00:00Z', load_weight_lb: 35000, interval_miles: 25 as const,
};

describe('browser weather exchange (ADR-002)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('fetches what the server asks for from Open-Meteo, then repeats the call with it', async () => {
    const calls: string[] = [];
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      calls.push(url);
      if (url.startsWith('https://api.open-meteo.com')) return json(200, [{ hourly }, { hourly }]);
      const body = JSON.parse(String(init?.body));
      return body.weather
        ? json(200, { routes: [], recommendation: {}, notes: [], load_weight_lb: 35000, interval_miles: 25, got: body.weather })
        : json(428, { code: 'WEATHER_NEEDED', title: 'x', status: 428, type: 't', weather_request: weatherRequest });
    });
    const res = await api.plan(req) as unknown as { got: { locations: { lat: number; hourly: unknown }[] } };
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const om = new URL(calls[1]);
    expect(om.searchParams.get('latitude')).toBe('39.75,41.9');
    expect(om.searchParams.get('wind_speed_unit')).toBe('mph');
    expect(om.searchParams.get('precipitation_unit')).toBe('inch');
    expect(om.searchParams.get('timeformat')).toBe('unixtime');
    expect(om.searchParams.get('start_date')).toBe('2026-12-01');
    expect(res.got.locations.map((l) => l.lat)).toEqual([39.75, 41.9]);
    expect(res.got.locations[0].hourly).toEqual(hourly);
  });

  it("reports Open-Meteo's own rate limit as RATE_LIMITED", async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => (String(input).startsWith('https://api.open-meteo.com')
      ? json(429, { error: true })
      : json(428, { code: 'WEATHER_NEEDED', title: 'x', status: 428, type: 't', weather_request: weatherRequest })));
    await expect(api.plan(req)).rejects.toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('never shows the internal WEATHER_NEEDED wording if the server keeps asking', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => (String(input).startsWith('https://api.open-meteo.com')
      ? json(200, [{ hourly }, { hourly }])
      : json(428, { code: 'WEATHER_NEEDED', title: 'x', status: 428, type: 't', weather_request: weatherRequest })));
    await expect(api.plan(req)).rejects.toMatchObject({ code: 'WEATHER_UNAVAILABLE' });
  });
});
