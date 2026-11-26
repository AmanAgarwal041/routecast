"""TomTom truck routing + fuzzy search (ADR-001). Implements RoutingProvider/GeocodingProvider.

The API key is a query parameter, so request URLs must never be logged or surfaced: errors
are re-raised as ProviderError subclasses carrying only the exception class / status (X5).
"""

import logging
from datetime import UTC, datetime, timedelta
from urllib.parse import quote

import httpx
from django.core.cache import cache

from ..domain.geo import LatLon
from .base import NoRoute, Place, ProviderRoute, RoutingUnavailable, UpstreamRateLimited

log = logging.getLogger("routecast.tomtom")

BASE = "https://api.tomtom.com"
LB_TO_KG = 0.45359237
COUNTRIES = "US,CA,AU"
NO_ROUTE_MARKERS = ("NO_ROUTE_FOUND", "MAP_MATCHING_FAILURE", "CANNOT_RESTORE_BASEROUTE")
# TomTom truck routing takes ~3-5 s for long trips (measured 2026-11-26). Results are reused for
# identical trips so changing only the checkpoint interval, or re-planning, is instant (P7).
ROUTE_TTL_S = 10 * 60


class TomTomClient:
    def __init__(self, api_key: str, http: httpx.Client):
        self._key = api_key
        self._http = http

    def _get(self, path: str, params: dict, what: str) -> dict:
        if not self._key:
            log.error("tomtom %s failed: missing TOMTOM_API_KEY", what)
            raise RoutingUnavailable()
        try:
            resp = self._http.get(BASE + path, params={**params, "key": self._key})
        except httpx.HTTPError as exc:  # timeouts, DNS, connection resets
            log.error("tomtom %s failed: %s", what, type(exc).__name__)
            raise RoutingUnavailable() from None
        if resp.status_code == 200:
            return resp.json()
        body = resp.text[:500]
        log.error("tomtom %s failed: HTTP %s", what, resp.status_code)
        if resp.status_code == 429:
            raise UpstreamRateLimited()
        if resp.status_code == 400 and any(m in body for m in NO_ROUTE_MARKERS):
            raise NoRoute()
        raise RoutingUnavailable()

    def calculate_routes(self, origin: LatLon, destination: LatLon, departure: datetime,
                         weight_lb: float, via: LatLon | None = None) -> list[ProviderRoute]:
        stops = [origin, via, destination] if via else [origin, destination]
        locations = ":".join(f"{lat:.6f},{lon:.6f}" for lat, lon in stops)
        params = {
            "travelMode": "truck",
            "vehicleWeight": round(weight_lb * LB_TO_KG),
            "vehicleCommercial": "true",
            "routeType": "fastest",
            "traffic": "true",
            "instructionsType": "coded",
            "routeRepresentation": "polyline",
            # TomTom does not compute alternatives when waypoints are given.
            "maxAlternatives": 0 if via else 2,
        }
        # departAt must be in the future; a departure "now" (or up to 1 h ago) uses live time.
        if departure > datetime.now(UTC) + timedelta(minutes=1):
            params["departAt"] = departure.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
        # Departure is bucketed to 15 min for the cache key: traffic forecasts don't change faster.
        bucket = int(departure.timestamp() // 900)
        cache_key = f"tt:{locations}:{params['vehicleWeight']}:{bucket}:{params['maxAlternatives']}"
        cached = cache.get(cache_key)
        if cached is not None:
            return cached
        data = self._get(f"/routing/1/calculateRoute/{locations}/json", params, "route")
        routes = [self._parse_route(r) for r in data.get("routes", [])]
        if not routes:
            raise NoRoute()
        cache.set(cache_key, routes, ROUTE_TTL_S)
        return routes

    @staticmethod
    def _parse_route(r: dict) -> ProviderRoute:
        points: list[LatLon] = []
        for leg in r.get("legs", []):
            leg_pts = [(p["latitude"], p["longitude"]) for p in leg.get("points", [])]
            if points and leg_pts and leg_pts[0] == points[-1]:
                leg_pts = leg_pts[1:]
            points.extend(leg_pts)
        summary = r["summary"]
        marks = [
            (float(i["routeOffsetInMeters"]), float(i["travelTimeInSeconds"]))
            for i in r.get("guidance", {}).get("instructions", [])
            if "routeOffsetInMeters" in i and "travelTimeInSeconds" in i
        ]
        return ProviderRoute(points, float(summary["lengthInMeters"]),
                             float(summary["travelTimeInSeconds"]), marks)

    def search(self, query: str) -> list[Place]:
        params = {"limit": 8, "countrySet": COUNTRIES, "typeahead": "true", "language": "en-US"}
        data = self._get(f"/search/2/search/{quote(query, safe='')}.json", params, "search")
        places, seen = [], set()
        for res in data.get("results", []):
            addr = res.get("address", {}).get("freeformAddress", "")
            name = res.get("poi", {}).get("name")
            label = f"{name}, {addr}" if name else addr
            pos = res.get("position", {})
            if label and label not in seen and "lat" in pos:
                seen.add(label)
                places.append(Place(label, pos["lat"], pos["lon"]))
        return places
