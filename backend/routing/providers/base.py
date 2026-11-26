"""Provider contracts (B16): each external API is reachable only through these narrow
interfaces, so services cannot call anything else on the vendor and tests can swap fakes.
"""

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

from ..domain.geo import LatLon
from ..domain.weather import HourlySeries


@dataclass(frozen=True)
class ProviderRoute:
    points: list[LatLon]
    length_m: float
    travel_time_s: float
    time_marks: list[tuple[float, float]]  # (offset metres, elapsed seconds) from guidance


@dataclass(frozen=True)
class Place:
    label: str
    lat: float
    lon: float


class ProviderError(Exception):
    """Base for upstream failures. `code` is the stable API code (B5, B15)."""

    code = "UPSTREAM_ERROR"
    status = 502


class RoutingUnavailable(ProviderError):
    code = "ROUTING_UNAVAILABLE"


class NoRoute(ProviderError):
    code = "NO_ROUTE"
    status = 422


class WeatherUnavailable(ProviderError):
    code = "WEATHER_UNAVAILABLE"


class UpstreamRateLimited(ProviderError):
    code = "RATE_LIMITED"
    status = 429


class WeatherNeeded(ProviderError):
    """The browser must fetch these forecasts from Open-Meteo and send them back (ADR-002 rev.).

    Not a failure: step one of the two-step weather exchange. The response tells the client
    exactly which snapped points and UTC dates to fetch.
    """

    code = "WEATHER_NEEDED"
    status = 428

    def __init__(self, points: list[LatLon], start_date: str, end_date: str):
        super().__init__()
        self.points = points
        self.start_date = start_date
        self.end_date = end_date


class RoutingProvider(Protocol):
    def calculate_routes(self, origin: LatLon, destination: LatLon, departure: datetime,
                         weight_lb: float, via: LatLon | None = None) -> list[ProviderRoute]: ...


class GeocodingProvider(Protocol):
    def search(self, query: str) -> list[Place]: ...


class WeatherProvider(Protocol):
    def hourly(self, points: list[LatLon], start: datetime, end: datetime
               ) -> tuple[list[HourlySeries], str]:
        """Series per point (same order) and the data source: live | cache | mixed (B14)."""
        ...
