"""Synthetic provider payloads in the real response shapes (T5: no recorded customer data).

Shapes follow TomTom Routing v1 `calculateRoute` and Open-Meteo `/v1/forecast` (multi-location
returns a JSON list). Not recorded from live calls; live acceptance is reported separately (T4).
"""

DENVER = (39.7392, -104.9903)
CHICAGO = (41.8781, -87.6298)


def line(a, b, n=60, bow=0.0):
    """n+1 points from a to b with an optional sideways bow (degrees latitude at midpoint)."""
    pts = []
    for i in range(n + 1):
        t = i / n
        pts.append((a[0] + (b[0] - a[0]) * t + bow * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t))
    return pts


def tomtom_route(points, length_m, time_s, legs=1):
    per = max(1, len(points) // legs)
    leg_list = []
    for k in range(legs):
        chunk = points[k * per: (k + 1) * per + 1] if k < legs - 1 else points[k * per:]
        leg_list.append({"points": [{"latitude": la, "longitude": lo} for la, lo in chunk]})
    return {
        "summary": {"lengthInMeters": length_m, "travelTimeInSeconds": time_s},
        "legs": leg_list,
        "guidance": {"instructions": [
            {"routeOffsetInMeters": 0, "travelTimeInSeconds": 0},
            {"routeOffsetInMeters": length_m // 2, "travelTimeInSeconds": int(time_s * 0.55)},
            {"routeOffsetInMeters": length_m, "travelTimeInSeconds": time_s},
        ]},
    }


def tomtom_response(*routes):
    return {"formatVersion": "0.0.12", "routes": list(routes)}


def openmeteo_item(epochs, wind=10.0, gust=15.0, rain=0.0, showers=0.0, snow=0.0):
    n = len(epochs)
    return {"hourly": {
        "time": epochs,
        "wind_speed_10m": [wind] * n,
        "wind_gusts_10m": [gust] * n,
        "rain": [rain] * n,
        "showers": [showers] * n,
        "snowfall": [snow] * n,
    }}
