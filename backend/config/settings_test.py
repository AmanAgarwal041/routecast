"""Settings for the test run: development mode, so a plain `pytest` works without a secret key.
Production still refuses to start without DJANGO_SECRET_KEY (config/settings.py)."""

import os

os.environ.setdefault("DJANGO_DEBUG", "true")

from .settings import *  # noqa: E402,F403
