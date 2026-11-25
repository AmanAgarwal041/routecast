"""Request validation (SPEC-001 FR-10). Responses are plain dicts built by the services."""

from datetime import UTC, datetime, timedelta

from rest_framework import serializers

from ..domain.geo import KM_PER_MI, haversine_mi

# Supported regions (SPEC-001 A4). Origin and destination must share one.
REGIONS = {
    "north_america": (14.0, -170.0, 72.0, -50.0),  # US (incl. AK/HI) + Canada
    "australia": (-45.0, 110.0, -9.0, 155.0),
}


def region_of(lat: float, lon: float) -> str | None:
    for name, (s, w, n, e) in REGIONS.items():
        if s <= lat <= n and w <= lon <= e:
            return name
    return None


class PointSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)
    label = serializers.CharField(max_length=200, required=False, allow_blank=True)


class PlanRequestSerializer(serializers.Serializer):
    origin = PointSerializer()
    destination = PointSerializer()
    departure_time = serializers.DateTimeField()
    load_weight_lb = serializers.FloatField(min_value=1_000, max_value=80_000)
    interval_miles = serializers.ChoiceField(choices=[10, 25, 50])

    def validate_departure_time(self, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise serializers.ValidationError("Include a timezone offset.")
        now = datetime.now(UTC)
        if value < now - timedelta(hours=1):
            raise serializers.ValidationError("Departure can't be more than 1 hour in the past.")
        if value > now + timedelta(days=14):
            raise serializers.ValidationError("Departure must be within the next 14 days.")
        return value

    def validate(self, attrs: dict) -> dict:
        o, d = attrs["origin"], attrs["destination"]
        ro, rd = region_of(o["lat"], o["lon"]), region_of(d["lat"], d["lon"])
        if ro is None:
            raise serializers.ValidationError({"origin": "Only the US, Canada and Australia are supported."})
        if rd is None:
            raise serializers.ValidationError({"destination": "Only the US, Canada and Australia are supported."})
        if ro != rd:
            raise serializers.ValidationError(
                {"destination": "Origin and destination must be on the same continent."})
        if haversine_mi((o["lat"], o["lon"]), (d["lat"], d["lon"])) * KM_PER_MI < 1:
            raise serializers.ValidationError({"destination": "Destination is the same as the origin."})
        return attrs


class LineField(serializers.ListField):
    """[[lon, lat], ...] with 2..2000 points."""

    child = serializers.ListField(child=serializers.FloatField(), min_length=2, max_length=2)

    def __init__(self, **kwargs):
        super().__init__(min_length=2, max_length=2000, **kwargs)


class HeatmapRequestSerializer(serializers.Serializer):
    routes = serializers.ListField(child=LineField(), min_length=1, max_length=3)
    load_weight_lb = serializers.FloatField(min_value=1_000, max_value=80_000)

    def validate_routes(self, value: list) -> list:
        for line in value:
            for lon, lat in line:
                if not (-180 <= lon <= 180 and -90 <= lat <= 90):
                    raise serializers.ValidationError("Coordinates out of range.")
        return value


class GeocodeQuerySerializer(serializers.Serializer):
    q = serializers.CharField(min_length=3, max_length=100, trim_whitespace=True)
