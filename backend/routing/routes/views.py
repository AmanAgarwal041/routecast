"""Thin HTTP layer (B1): parse -> validate -> call service -> shape response."""

from functools import lru_cache

import httpx
from django.conf import settings
from django.core.cache import cache
from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from ..providers.base import WeatherProvider
from ..providers.openmeteo import OpenMeteoClient
from ..providers.supplied import SuppliedWeather
from ..providers.tomtom import TomTomClient
from ..schemas.responses import (
    GeocodeResponseSerializer,
    HealthResponseSerializer,
    HeatmapResponseSerializer,
    PlanResponseSerializer,
    ProblemSerializer,
)
from ..schemas.serializers import (
    GeocodeQuerySerializer,
    HeatmapRequestSerializer,
    PlanRequestSerializer,
)
from ..services.heatmap_service import build_heatmap
from ..services.plan_service import PlanInput, plan_trip

TIMEOUT = httpx.Timeout(12.0, connect=5.0)


@lru_cache(maxsize=1)
def _http() -> httpx.Client:
    # One pooled client per process; thread-safe for the weather batch pool.
    return httpx.Client(timeout=TIMEOUT, headers={"User-Agent": "RouteCast/1.0"})


def routing_provider() -> TomTomClient:
    return TomTomClient(settings.TOMTOM_API_KEY, _http())


def weather_provider(supplied: dict | None = None) -> WeatherProvider:
    """Server fetches only with a paid key or WEATHER_SOURCE=server; otherwise the browser
    fetches the forecast and sends it back (ADR-002: shared free-tier IPs on Render)."""
    if settings.OPEN_METEO_API_KEY or settings.WEATHER_SOURCE == "server":
        return OpenMeteoClient(_http(), settings.OPEN_METEO_API_KEY)
    return SuppliedWeather(supplied)


class ThrottledView(APIView):
    throttle_classes = [ScopedRateThrottle]


class GeocodeView(ThrottledView):
    throttle_scope = "geocode"

    @extend_schema(parameters=[GeocodeQuerySerializer],
                   responses={200: GeocodeResponseSerializer, 400: ProblemSerializer, 502: ProblemSerializer})
    def get(self, request):
        q = GeocodeQuerySerializer(data=request.query_params)
        q.is_valid(raise_exception=True)
        query = q.validated_data["q"]
        key = f"geo:{query.lower()}"
        cached = cache.get(key)
        if cached is None:
            cached = [{"label": p.label, "lat": p.lat, "lon": p.lon}
                      for p in routing_provider().search(query)]
            cache.set(key, cached, 24 * 3600)
            source = "live"
        else:
            source = "cache"
        return Response({"results": cached}, headers={"X-Data-Source": source})


class PlanView(ThrottledView):
    throttle_scope = "plan"

    @extend_schema(request=PlanRequestSerializer, responses={
        200: PlanResponseSerializer, 400: ProblemSerializer, 422: ProblemSerializer,
        428: ProblemSerializer, 429: ProblemSerializer, 502: ProblemSerializer})
    def post(self, request):
        s = PlanRequestSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        inp = PlanInput(
            origin=(v["origin"]["lat"], v["origin"]["lon"]),
            destination=(v["destination"]["lat"], v["destination"]["lon"]),
            departure=v["departure_time"],
            load_lb=v["load_weight_lb"],
            interval_mi=int(v["interval_miles"]),
        )
        body, source = plan_trip(inp, routing_provider(), weather_provider(v.get("weather")))
        return Response(body, headers={"X-Data-Source": source})


class HeatmapView(ThrottledView):
    throttle_scope = "heatmap"

    @extend_schema(request=HeatmapRequestSerializer, responses={
        200: HeatmapResponseSerializer, 400: ProblemSerializer, 428: ProblemSerializer,
        429: ProblemSerializer, 502: ProblemSerializer})
    def post(self, request):
        s = HeatmapRequestSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        routes = [[(lat, lon) for lon, lat in line] for line in s.validated_data["routes"]]
        body, source = build_heatmap(routes, s.validated_data["load_weight_lb"],
                                     weather_provider(s.validated_data.get("weather")))
        return Response(body, headers={"X-Data-Source": source})


class HealthView(APIView):
    @extend_schema(responses=HealthResponseSerializer)
    def get(self, request):
        return Response({
            "status": "ok",
            "routing_configured": bool(settings.TOMTOM_API_KEY),
            "cache_backend": settings.CACHES["default"]["BACKEND"].rsplit(".", 1)[-1],
        }, headers={"X-Data-Source": "none"})
