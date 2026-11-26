"""Response shapes, declared once for the OpenAPI contract (B3).

The services build plain dicts; these serializers only document them so the frontend's
TypeScript types are generated from the schema instead of maintained by hand.
"""

from rest_framework import serializers


class WeatherSampleSerializer(serializers.Serializer):
    wind_mph = serializers.FloatField()
    gust_mph = serializers.FloatField()
    rain_in_hr = serializers.FloatField()
    snow_in_hr = serializers.FloatField()


class CheckpointSerializer(serializers.Serializer):
    index = serializers.IntegerField()
    lat = serializers.FloatField()
    lon = serializers.FloatField()
    offset_mi = serializers.FloatField()
    eta = serializers.DateTimeField()
    weather = WeatherSampleSerializer(allow_null=True)
    level = serializers.IntegerField(allow_null=True, help_text="0 Low .. 4 No Travel; null = unknown")
    level_label = serializers.CharField()
    drivers = serializers.ListField(child=serializers.CharField())
    range = serializers.ListField(child=serializers.IntegerField(), min_length=2, max_length=2,
                                  help_text="geometry vertex index range this checkpoint owns")


class RouteSummarySerializer(serializers.Serializer):
    miles_by_level = serializers.DictField(
        child=serializers.FloatField(), help_text="keys: Low, Moderate, High, Severe, No Travel")
    unknown_mi = serializers.FloatField()
    avg_risk = serializers.FloatField()
    peak_level = serializers.IntegerField()
    peak_label = serializers.CharField()
    has_no_travel = serializers.BooleanField()


class RouteSerializer(serializers.Serializer):
    id = serializers.CharField()
    name = serializers.CharField()
    geometry = serializers.ListField(child=serializers.ListField(child=serializers.FloatField()),
                                     help_text="[[lon, lat], ...]")
    distance_mi = serializers.FloatField()
    duration_s = serializers.IntegerField()
    departure_time = serializers.DateTimeField()
    arrival_time = serializers.DateTimeField()
    summary = RouteSummarySerializer()
    checkpoints = CheckpointSerializer(many=True)


class RecommendationSerializer(serializers.Serializer):
    route_id = serializers.CharField()
    decided_by = serializers.ChoiceField(choices=[
        "no_travel", "no_travel_miles", "severe_miles", "high_miles", "avg_risk", "duration",
        "tie", "only_route"])
    reason = serializers.CharField()
    warning = serializers.CharField(allow_null=True)
    order = serializers.ListField(child=serializers.CharField())


class PlanResponseSerializer(serializers.Serializer):
    routes = RouteSerializer(many=True)
    recommendation = RecommendationSerializer()
    load_weight_lb = serializers.FloatField()
    interval_miles = serializers.IntegerField()
    notes = serializers.ListField(child=serializers.CharField())


class HeatmapResponseSerializer(serializers.Serializer):
    hours = serializers.ListField(child=serializers.DateTimeField())
    spacing_km = serializers.FloatField()
    lat = serializers.ListField(child=serializers.FloatField())
    lon = serializers.ListField(child=serializers.FloatField())
    risk = serializers.ListField(child=serializers.ListField(child=serializers.IntegerField()),
                                 help_text="per point, 49 levels; -1 = unknown")
    wind_mph = serializers.ListField(child=serializers.ListField(
        child=serializers.FloatField(allow_null=True)))
    rain_in_hr = serializers.ListField(child=serializers.ListField(
        child=serializers.FloatField(allow_null=True)))
    snow_in_hr = serializers.ListField(child=serializers.ListField(
        child=serializers.FloatField(allow_null=True)))


class PlaceSerializer(serializers.Serializer):
    label = serializers.CharField()
    lat = serializers.FloatField()
    lon = serializers.FloatField()


class GeocodeResponseSerializer(serializers.Serializer):
    results = PlaceSerializer(many=True)


class HealthResponseSerializer(serializers.Serializer):
    status = serializers.CharField()
    routing_configured = serializers.BooleanField()
    cache_backend = serializers.CharField()


class WeatherRequestSerializer(serializers.Serializer):
    """What the browser must fetch from Open-Meteo (WEATHER_NEEDED, ADR-002)."""

    points = serializers.ListField(
        child=serializers.ListField(child=serializers.FloatField(), min_length=2, max_length=2))
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    hourly = serializers.CharField()


class ProblemSerializer(serializers.Serializer):
    type = serializers.CharField()
    title = serializers.CharField()
    status = serializers.IntegerField()
    code = serializers.ChoiceField(choices=[
        "VALIDATION_ERROR", "NO_ROUTE", "ROUTING_UNAVAILABLE", "WEATHER_UNAVAILABLE",
        "WEATHER_NEEDED", "RATE_LIMITED", "NOT_FOUND", "INTERNAL_ERROR"])
    errors = serializers.DictField(required=False)
    weather_request = WeatherRequestSerializer(required=False)
