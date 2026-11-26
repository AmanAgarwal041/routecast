"""One error shape for every endpoint: RFC 9457 problem details with a stable code (B5, B15).

Upstream failures are logged where they happen (providers) with the error class only; the
response carries the code and a fixed, human-readable title, never upstream text.
"""

import logging

from rest_framework import exceptions
from rest_framework.response import Response

from .providers.base import ProviderError, WeatherNeeded
from .providers.openmeteo import HOURLY

log = logging.getLogger("routecast.errors")

TITLES = {
    "VALIDATION_ERROR": "Some trip details need fixing.",
    "NO_ROUTE": "No truck route was found between these places.",
    "ROUTING_UNAVAILABLE": "The routing service is unavailable right now. Please try again.",
    "WEATHER_UNAVAILABLE": "The weather service is unavailable right now. Please try again.",
    "RATE_LIMITED": "Too many requests. Please wait a moment and try again.",
    "WEATHER_NEEDED": "Fetch these forecasts from Open-Meteo and send them with the request.",
    "NOT_FOUND": "Not found.",
    "INTERNAL_ERROR": "Something went wrong on our side.",
}


def problem(code: str, status: int, errors: dict | None = None, headers: dict | None = None,
            extra: dict | None = None) -> Response:
    body = {
        "type": f"https://routecast.app/problems/{code.lower().replace('_', '-')}",
        "title": TITLES.get(code, code),
        "status": status,
        "code": code,
    }
    if errors:
        body["errors"] = errors
    if extra:
        body.update(extra)
    resp = Response(body, status=status, headers=headers, content_type="application/problem+json")
    return resp


def problem_details_handler(exc, context):
    if isinstance(exc, WeatherNeeded):
        # Step one of the browser weather exchange (ADR-002): exactly what to fetch, with the
        # same parameters the server would use, so both paths parse identical data.
        return problem("WEATHER_NEEDED", 428, extra={"weather_request": {
            "points": [[lat, lon] for lat, lon in exc.points],
            "start_date": exc.start_date,
            "end_date": exc.end_date,
            "hourly": HOURLY,
        }})
    if isinstance(exc, ProviderError):
        return problem(exc.code, exc.status)
    if isinstance(exc, exceptions.Throttled):
        wait = int(exc.wait or 60)
        return problem("RATE_LIMITED", 429, headers={"Retry-After": str(wait)})
    if isinstance(exc, exceptions.ValidationError):
        detail = exc.detail if isinstance(exc.detail, dict) else {"non_field_errors": exc.detail}
        return problem("VALIDATION_ERROR", 400, errors=detail)
    if isinstance(exc, exceptions.ParseError):
        return problem("VALIDATION_ERROR", 400, errors={"body": ["Malformed JSON."]})
    if isinstance(exc, exceptions.NotFound):
        return problem("NOT_FOUND", 404)
    if isinstance(exc, exceptions.APIException):
        return problem("INTERNAL_ERROR" if exc.status_code >= 500 else "VALIDATION_ERROR",
                       exc.status_code)
    log.error("unhandled error: %s", type(exc).__name__)
    return problem("INTERNAL_ERROR", 500)
