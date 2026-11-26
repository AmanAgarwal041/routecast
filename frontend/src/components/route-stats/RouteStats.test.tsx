import { fireEvent, render, screen, within } from '@testing-library/react';
import type { PlanResponse, Route } from '../../shared/api/client';
import { RouteDrawer } from '../route-list/RouteDrawer';
import { RouteStats } from './RouteStats';

const mk = (id: string, name: string, severe: number, duration: number): Route => ({
  id, name, geometry: [[0, 0], [0, 1]], distance_mi: 100, duration_s: duration,
  departure_time: '2026-12-01T10:00:00Z', arrival_time: '2026-12-01T11:30:00Z',
  summary: {
    miles_by_level: { Low: 100 - severe - 25, Moderate: 0, High: 25, Severe: severe, 'No Travel': 0 },
    unknown_mi: 0, avg_risk: 1.2, peak_level: severe ? 3 : 2, peak_label: severe ? 'Severe' : 'High', has_no_travel: false,
  },
  checkpoints: [
    { index: 0, lat: 0, lon: 0, offset_mi: 0, eta: '2026-12-01T10:00:00Z', weather: null, level: 0, level_label: 'Low', drivers: [], range: [0, 1] },
    { index: 1, lat: 1, lon: 0, offset_mi: 100, eta: '2026-12-01T11:30:00Z',
      weather: { wind_mph: 40, gust_mph: 50, rain_in_hr: 0, snow_in_hr: 0 }, level: 3, level_label: 'Severe',
      drivers: ['Wind 40 mph → High', 'Wind 40 mph + 42,000 lb load → Severe'], range: [1, 1] },
  ],
});

const a = mk('r0', 'Route A', 0, 5400);
const b = mk('r1', 'Route B', 15, 4800);
const plan: PlanResponse = {
  routes: [a, b], load_weight_lb: 42000, interval_miles: 25, notes: [],
  recommendation: { route_id: 'r0', decided_by: 'severe_miles', reason: 'Fewest severe-weather miles: 0.0 mi vs 15.0 mi on Route B.', warning: null, order: ['r0', 'r1'] },
} as PlanResponse;
const noop = () => {};

describe('RouteStats (AC-6)', () => {
  it('shows the verdict, numbers, risk miles, the reason and how it was worked out', () => {
    render(<RouteStats plan={plan} route={a} previewing={false} units="imperial" activeCheckpoint={null} onSelectCheckpoint={noop} />);
    expect(screen.getByText('Safest route')).toBeInTheDocument();
    expect(screen.getByText('Risky weather on the way')).toBeInTheDocument();
    expect(screen.getByText('Fewest severe-weather miles')).toBeInTheDocument();
    expect(screen.getByText(plan.recommendation.reason)).toBeInTheDocument();
    expect(screen.getByText(/42,000 lb/)).toBeInTheDocument();
    expect(screen.getByText(/raised the risk at/)).toBeInTheDocument();
  });

  it('compares a previewed route with the safest one, in metric too', () => {
    render(<RouteStats plan={plan} route={b} previewing units="metric" activeCheckpoint={null} onSelectCheckpoint={noop} />);
    expect(screen.getByText('Comparing')).toBeInTheDocument();
    expect(screen.getByText('+24 km severe · −10 min drive')).toBeInTheDocument();
  });

  it('lists every weather check and selects one', () => {
    const onSelectCheckpoint = vi.fn();
    render(<RouteStats plan={plan} route={a} previewing={false} units="imperial" activeCheckpoint={null} onSelectCheckpoint={onSelectCheckpoint} />);
    fireEvent.click(screen.getByRole('button', { name: /show all weather checks \(2\)/i }));
    const stops = screen.getByRole('list', { name: /weather stops on route a/i });
    expect(within(stops).getByText('Wind 40 mph + 42,000 lb load → Severe')).toBeInTheDocument();
    fireEvent.click(within(stops).getByText('Arrive'));
    expect(onSelectCheckpoint).toHaveBeenCalledWith('r0', 1);
  });
});

describe('RouteDrawer', () => {
  it('lists routes safest first, previews on hover and folds to letters', () => {
    const onHover = vi.fn();
    const onToggle = vi.fn();
    const { rerender } = render(<RouteDrawer plan={plan} units="imperial" selectedId="r0" hoverId={null} open
      onToggle={onToggle} onSelect={noop} onHover={onHover} />);
    const rows = screen.getAllByRole('button', { pressed: undefined }).filter((el) => el.hasAttribute('aria-pressed'));
    expect(rows[0]).toHaveTextContent('Route A');
    expect(within(rows[0]).getByLabelText('Safest')).toBeInTheDocument();
    fireEvent.mouseEnter(rows[1]);
    expect(onHover).toHaveBeenCalledWith('r1');
    fireEvent.click(screen.getByRole('button', { name: 'Hide routes' }));
    expect(onToggle).toHaveBeenCalled();
    rerender(<RouteDrawer plan={plan} units="imperial" selectedId="r0" hoverId={null} open={false}
      onToggle={onToggle} onSelect={noop} onHover={onHover} />);
    expect(screen.getByRole('button', { name: 'Show routes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Route B, Severe' })).toBeInTheDocument();
  });
});
