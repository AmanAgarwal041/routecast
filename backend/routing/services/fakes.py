"""In-memory providers for service and view tests (B16 protocols make these trivial)."""

from datetime import datetime

from ..domain.weather import HourlySeries
from ..providers.base import ProviderRoute
from ..providers.fixtures.synthetic import line
from ..providers.openmeteo import ceil_hour, floor_hour


def provider_route(a, b, time_s, bow=0.0, n=80):
    pts = line(a, b, n=n, bow=bow)
    from ..domain.geo import cumulative_mi
    length_m = cumulative_mi(pts)[-1] * 1609.344
    return ProviderRoute(pts, length_m, time_s, [(length_m / 2, time_s / 2)])


class FakeRouting:
    def __init__(self, primary, via_results=None, fail_via=False):
        self.primary = primary
        self.via_results = list(via_results or [])
        self.fail_via = fail_via
        self.calls = []

    def calculate_routes(self, origin, destination, departure, weight_lb, via=None):
        self.calls.append(via)
        if via is None:
            return list(self.primary)
        if self.fail_via:
            from ..providers.base import RoutingUnavailable
            raise RoutingUnavailable()
        return [self.via_results.pop(0)] if self.via_results else []


class FakeWeather:
    """Constant weather everywhere, or per-point via `fn(lat, lon) -> (wind, rain, snow)`."""

    def __init__(self, fn=None):
        self.fn = fn or (lambda lat, lon: (5.0, 0.0, 0.0))
        self.calls = 0

    def hourly(self, points, start: datetime, end: datetime):
        self.calls += 1
        s, e = int(floor_hour(start).timestamp()), int(ceil_hour(end).timestamp())
        epochs = list(range(s, e + 1, 3600))
        out = []
        for lat, lon in points:
            wind, rain, snow = self.fn(lat, lon)
            n = len(epochs)
            out.append(HourlySeries(epochs, [wind] * n, [wind + 5] * n, [rain] * n, [snow] * n))
        return out, "live"
