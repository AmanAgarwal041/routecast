import { defaultUnits, fmt, INTERVALS, isAustralia, weightFromLb, weightToLb } from './units';

describe('units (AC-10)', () => {
  it('converts metric weight to the imperial API value', () => {
    expect(Math.abs(weightToLb(18200, 'metric') - 40124)).toBeLessThanOrEqual(1);
    expect(weightToLb(42000, 'imperial')).toBe(42000);
    expect(weightFromLb(40124, 'metric')).toBe(18200);
  });

  it('maps metric intervals onto the API miles', () => {
    expect(INTERVALS.metric.map((i) => i.value)).toEqual([10, 25, 50]);
    expect(INTERVALS.metric.map((i) => i.label)).toEqual(['15 km', '40 km', '80 km']);
  });

  it('formats readings in both systems', () => {
    expect(fmt.speed(40, 'metric')).toBe('64 km/h');
    expect(fmt.speed(40, 'imperial')).toBe('40 mph');
    expect(fmt.distance(100, 'metric')).toBe('161 km');
    expect(fmt.rate(0.25, 'metric')).toBe('6.4 mm/h');
  });

  it('defaults to metric in Australia', () => {
    expect(defaultUnits('en-AU')).toBe('metric');
    expect(defaultUnits('en-US')).toBe('imperial');
    expect(isAustralia(-33.87, 151.21)).toBe(true);
    expect(isAustralia(39.74, -104.99)).toBe(false);
  });
});
