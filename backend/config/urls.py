from django.conf import settings
from django.http import HttpResponse
from django.urls import path, re_path
from drf_spectacular.views import SpectacularAPIView

from routing.routes.views import GeocodeView, HealthView, HeatmapView, PlanView


def spa(request):
    """Every non-API path returns the SPA shell (WhiteNoise already served real files)."""
    index = settings.FRONTEND_DIST / "index.html"
    if index.exists():
        return HttpResponse(index.read_bytes(), content_type="text/html; charset=utf-8")
    return HttpResponse("Frontend not built. In development open http://localhost:5173 "
                        "(npm run dev in frontend/).", content_type="text/plain", status=404)


urlpatterns = [
    path("api/v1/geocode", GeocodeView.as_view()),
    path("api/v1/plan", PlanView.as_view()),
    path("api/v1/heatmap", HeatmapView.as_view()),
    path("api/v1/health", HealthView.as_view()),
    path("api/v1/schema/", SpectacularAPIView.as_view()),
    re_path(r"^(?!api/).*$", spa),
]
