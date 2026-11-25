"""One log line per API call: method, path, data source, status, duration (B14).

No query string, body, coordinates or keys are logged (X5). Views set `request.data_source`
and the `X-Data-Source` header (live | cache | mixed | none).
"""

import logging
import time

log = logging.getLogger("routecast.request")


class RequestLogMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if not request.path.startswith("/api/"):
            return self.get_response(request)
        t0 = time.perf_counter()
        response = self.get_response(request)
        ms = (time.perf_counter() - t0) * 1000
        source = response.get("X-Data-Source", "none")
        log.info("%s %s source=%s status=%s duration_ms=%.0f",
                 request.method, request.path, source, response.status_code, ms)
        return response
