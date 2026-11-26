"""Django settings. Everything environment-specific comes from env vars (X5, ADR-003)."""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BASE_DIR.parent


def _load_dotenv() -> None:
    """Minimal .env loader for local dev (no extra dependency, B11). Real env vars win."""
    for path in (REPO_DIR / ".env", BASE_DIR / ".env"):
        if not path.exists():
            continue
        for line in path.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, _, value = line.partition("=")
                os.environ.setdefault(key.strip(), value.strip().strip("'\""))


_load_dotenv()


def env_list(name: str, default: str = "") -> list[str]:
    return [v.strip() for v in os.environ.get(name, default).split(",") if v.strip()]


DEBUG = os.environ.get("DJANGO_DEBUG", "false").lower() == "true"
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY") or (
    "dev-only-insecure-key" if DEBUG else None
)
if not SECRET_KEY:
    raise RuntimeError("DJANGO_SECRET_KEY must be set when DJANGO_DEBUG is not true")

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")
if render_host := os.environ.get("RENDER_EXTERNAL_HOSTNAME"):
    ALLOWED_HOSTS.append(render_host)
CSRF_TRUSTED_ORIGINS = env_list("DJANGO_CSRF_TRUSTED_ORIGINS")

TOMTOM_API_KEY = os.environ.get("TOMTOM_API_KEY", "")
# Optional: Open-Meteo paid tier (higher limits). Free tier needs no key (ADR-002).
OPEN_METEO_API_KEY = os.environ.get("OPEN_METEO_API_KEY", "")
# Who fetches the forecast (ADR-002): "client" (default; the browser, each visitor's own free
# quota, because Render's shared outbound IP exhausts Open-Meteo's per-IP free tier) or
# "server". A paid OPEN_METEO_API_KEY always makes the server fetch.
WEATHER_SOURCE = os.environ.get("WEATHER_SOURCE", "client").lower()

INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "rest_framework",
    "drf_spectacular",
    "routing",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    # Before WhiteNoise so the SPA HTML it serves also gets X-Frame-Options (the app is never framed).
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.middleware.gzip.GZipMiddleware",
    "routing.middleware.RequestLogMiddleware",
    "django.middleware.common.CommonMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

# No database: the service is stateless (SPEC-001 §9).
DATABASES: dict = {}

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": False,
        "OPTIONS": {},
    }
]

# Weather cache: per-process memory with explicit expiry (P7). Fine for a 30-minute forecast.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "TIMEOUT": 30 * 60,
        "OPTIONS": {"MAX_ENTRIES": 20_000},
    }
}

USE_TZ = True
TIME_ZONE = "UTC"

# Built SPA (frontend/dist) is served by WhiteNoise from the same origin (ADR-003).
FRONTEND_DIST = Path(os.environ.get("FRONTEND_DIST", REPO_DIR / "frontend" / "dist"))
STATIC_URL = "/static/"
STATIC_ROOT = None  # no Django static files; the SPA is served from WHITENOISE_ROOT
WHITENOISE_ROOT = FRONTEND_DIST if FRONTEND_DIST.exists() else None
WHITENOISE_INDEX_FILE = True
# Vite emits content-hashed names under /assets/, safe to cache forever.
WHITENOISE_IMMUTABLE_FILE_TEST = r"^/assets/.+-[A-Za-z0-9_-]{8,}\.\w+$"

DATA_UPLOAD_MAX_MEMORY_SIZE = 1024 * 1024  # 1 MB request cap (SPEC-001 §11)

REST_FRAMEWORK = {
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.AllowAny"],
    "UNAUTHENTICATED_USER": None,
    "EXCEPTION_HANDLER": "routing.errors.problem_details_handler",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_THROTTLE_RATES": {
        "plan": os.environ.get("THROTTLE_PLAN", "60/hour"),  # 2 requests per plan (weather exchange)
        "heatmap": os.environ.get("THROTTLE_HEATMAP", "60/hour"),
        "geocode": os.environ.get("THROTTLE_GEOCODE", "240/hour"),
    },
}

SPECTACULAR_SETTINGS = {
    "TITLE": "RouteCast API",
    "VERSION": "1.0.0",
    "DESCRIPTION": "Weather-aware truck routing (SPEC-001).",
    "SERVE_INCLUDE_SCHEMA": False,
}

if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = os.environ.get("DJANGO_SSL_REDIRECT", "true").lower() == "true"
    SECURE_REDIRECT_EXEMPT = [r"^api/v1/health$"]  # platform health probes use plain HTTP
    SECURE_HSTS_SECONDS = 60 * 60 * 24 * 30
    SECURE_CONTENT_TYPE_NOSNIFF = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"plain": {"format": "%(asctime)s %(levelname)s %(name)s %(message)s"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "plain"}},
    "loggers": {
        "routecast": {"handlers": ["console"], "level": "INFO", "propagate": False},
        # httpx logs full URLs at INFO, which would include the TomTom key (X5, AC-9).
        "httpx": {"handlers": ["console"], "level": "WARNING", "propagate": False},
        "httpcore": {"handlers": ["console"], "level": "WARNING", "propagate": False},
    },
}
