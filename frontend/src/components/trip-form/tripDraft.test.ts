import {
  resolveDeparture, convertDraftWeight, serverErrorsToDraft, toPlanRequest, type TripDraft, validateDraft } from './tripDraft';

const now = new Date('2026-12-01T10:00:00Z');
const draft = (over: Partial<TripDraft> = {}): TripDraft => ({
  origin: { label: 'Sydney NSW', lat: -33.87, lon: 151.21 },
  destination: { label: 'Melbourne VIC', lat: -37.81, lon: 144.96 },
  departureMode: 'custom', departure: new Date('2026-12-01T12:00:00Z'), weight: '18200', interval: 25, ...over,
});

describe('trip draft', () => {
  it('validates required fields, time window and weight limits per unit', () => {
    expect(validateDraft(draft(), 'metric', now)).toEqual({});
    const e = validateDraft(draft({ origin: null, weight: '90000', departure: new Date('2026-11-01T00:00:00Z') }), 'metric', now);
    expect(Object.keys(e).sort()).toEqual(['departure', 'origin', 'weight']);
    expect(validateDraft(draft({ weight: '90000' }), 'imperial', now).weight).toMatch(/80,000 lb/);
  });

  it('sends imperial to the API (AC-10)', () => {
    const req = toPlanRequest(draft(), 'metric');
    expect(Math.abs(req.load_weight_lb - 40124)).toBeLessThanOrEqual(1);
    expect(req.interval_miles).toBe(25);
    expect(req.departure_time).toBe('2026-12-01T12:00:00.000Z');
  });

  it('keeps the same load when units flip and maps server errors', () => {
    expect(convertDraftWeight('40000', 'imperial', 'metric')).toBe('18144');
    expect(serverErrorsToDraft({ load_weight_lb: ['too big'], departure_time: ['bad'] }))
      .toEqual({ weight: 'too big', departure: 'bad' });
  });
});

describe('resolveDeparture', () => {
  const now = new Date(2026, 10, 26, 18, 17, 42);
  const base = { departure: new Date(2026, 11, 3, 9, 30) };
  it('resolves presets against the submit time, not the time they were clicked', () => {
    expect(resolveDeparture({ ...base, departureMode: 'now' }, now)).toEqual(new Date(2026, 10, 26, 18, 17));
    expect(resolveDeparture({ ...base, departureMode: 'in1h' }, now)).toEqual(new Date(2026, 10, 26, 19, 17));
    expect(resolveDeparture({ ...base, departureMode: 'tomorrow6' }, now)).toEqual(new Date(2026, 10, 27, 6, 0));
    expect(resolveDeparture({ ...base, departureMode: 'custom' }, now)).toEqual(base.departure);
  });

  it('a "Now" trip planned long after the page opened is not rejected as in the past', () => {
    const later = new Date(2026, 10, 26, 22, 0);
    const d = { origin: null, destination: null, departureMode: 'now' as const, departure: new Date(2026, 10, 26, 18, 0), weight: '35000', interval: 25 as const };
    expect(validateDraft(d, 'imperial', later).departure).toBeUndefined();
  });
});
