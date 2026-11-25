import { fireEvent, render, screen, within } from '@testing-library/react';
import type { Route } from '../../shared/api/client';
import { RouteCard } from './RouteCard';

const route: Route = {
  id: 'r0', name: 'Route A', geometry: [[0, 0], [0, 1]], distance_mi: 100, duration_s: 5400,
  departure_time: '2026-12-01T10:00:00Z', arrival_time: '2026-12-01T11:30:00Z',
  summary: {
    miles_by_level: { Low: 60, Moderate: 0, High: 25, Severe: 15, 'No Travel': 0 },
    unknown_mi: 0, avg_risk: 1.2, peak_level: 3, peak_label: 'Severe', has_no_travel: false,
  },
  checkpoints: [
    { index: 0, lat: 0, lon: 0, offset_mi: 0, eta: '2026-12-01T10:00:00Z', weather: null, level: 0, level_label: 'Low', drivers: [], range: [0, 1] },
    { index: 1, lat: 1, lon: 0, offset_mi: 100, eta: '2026-12-01T11:30:00Z',
      weather: { wind_mph: 40, gust_mph: 50, rain_in_hr: 0, snow_in_hr: 0 }, level: 3, level_label: 'Severe',
      drivers: ['Wind 40 mph → High', 'Wind 40 mph + 42,000 lb load → Severe'], range: [1, 1] },
  ],
};

const noop = () => {};

describe('RouteCard (AC-6)', () => {
  it('shows verdict, time, distance, risk miles and the recommendation reason', () => {
    render(<RouteCard route={route} units="imperial" recommended reason="Fewest severe-weather miles."
      selected highlighted={false} activeCheckpoint={null} onSelect={noop} onHover={noop} onSelectCheckpoint={noop} />);
    expect(screen.getByText('Best choice')).toBeInTheDocument();
    expect(screen.getByText('Dangerous weather on the way')).toBeInTheDocument();
    expect(screen.getByText('1 h 30 min')).toBeInTheDocument();
    expect(screen.getByText('100 mi')).toBeInTheDocument();
    expect(screen.getByText('15 mi')).toBeInTheDocument(); // severe miles, in words next to the bar
    expect(screen.getByText('Fewest severe-weather miles.')).toBeInTheDocument();
  });

  it('lists weather stops with level words and the reason, in metric too', () => {
    const onSelectCheckpoint = vi.fn();
    render(<RouteCard route={route} units="metric" recommended={false} selected={false} highlighted={false}
      activeCheckpoint={null} onSelect={noop} onHover={noop} onSelectCheckpoint={onSelectCheckpoint} />);
    fireEvent.click(screen.getByRole('button', { name: /show weather stops \(2\)/i }));
    expect(screen.getByText('Severe')).toBeInTheDocument();
    expect(screen.getByText('Wind 40 mph + 42,000 lb load → Severe')).toBeInTheDocument();
    expect(screen.getByText('161 km')).toBeInTheDocument();
    const stops = screen.getByRole('list', { name: /weather stops on route a/i });
    fireEvent.click(within(stops).getByText('Arrive'));
    expect(onSelectCheckpoint).toHaveBeenCalledWith('r0', 1);
  });
});
