import { act, fireEvent, render, screen } from '@testing-library/react';
import type { HeatmapResponse } from '../../shared/api/client';
import { WeatherTimeline } from './WeatherTimeline';

const t0 = Date.parse('2026-12-01T10:00:00Z');
const heat: HeatmapResponse = {
  hours: Array.from({ length: 49 }, (_, h) => new Date(t0 + h * 3600_000).toISOString()),
  spacing_km: 20, lat: [40], lon: [-100], risk: [Array(49).fill(0)],
  wind_mph: [Array(49).fill(0)], rain_in_hr: [Array(49).fill(0)], snow_in_hr: [Array(49).fill(0)],
};

describe('WeatherTimeline', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('plays once to +48 h and stops; Play again starts from now', () => {
    const onChange = vi.fn();
    render(<WeatherTimeline heat={heat} loading={false} failed={false} onRetry={() => {}} hourIndex={40} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /play weather/i }));
    act(() => { vi.advanceTimersByTime(450 * 20); });
    expect(screen.getByRole('slider')).toHaveValue('48');
    expect(screen.getByRole('button', { name: /play weather/i })).toBeInTheDocument(); // stopped, not looping
    fireEvent.click(screen.getByRole('button', { name: /play weather/i }));
    expect(onChange).toHaveBeenLastCalledWith(0);
  });
});
