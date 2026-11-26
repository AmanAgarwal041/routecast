"""Checkpoint sampling and ETA model (SPEC-001 FR-2, FR-3, AC-2).

ETAs come from a piecewise-linear distance -> elapsed-time function built from the routing
provider's guidance points, so slow city stretches and fast interstate stretches are both
respected (a uniform-speed assumption would put the truck in the wrong forecast hour).
"""

from bisect import bisect_right
from dataclasses import dataclass
from datetime import datetime, timedelta

from .geo import LatLon, cumulative_mi, point_at


class TimeModel:
    """Elapsed seconds at a given offset (metres) along the provider's route."""

    def __init__(self, marks: list[tuple[float, float]], length_m: float, total_s: float):
        pts = sorted({(0.0, 0.0), (float(length_m), float(total_s)), *marks})
        # Keep only strictly increasing pairs; providers occasionally repeat an offset.
        self._off: list[float] = []
        self._sec: list[float] = []
        for off, sec in pts:
            if not (0 <= off <= length_m):
                continue
            if self._off and (off <= self._off[-1] or sec < self._sec[-1]):
                continue
            self._off.append(off)
            self._sec.append(sec)
        if self._off[-1] < length_m:
            self._off.append(float(length_m))
            self._sec.append(max(float(total_s), self._sec[-1]))
        self.length_m = float(length_m)

    def elapsed_s(self, offset_m: float) -> float:
        if offset_m <= 0:
            return 0.0
        if offset_m >= self._off[-1]:
            return self._sec[-1]
        i = bisect_right(self._off, offset_m) - 1
        span = self._off[i + 1] - self._off[i]
        t = (offset_m - self._off[i]) / span
        return self._sec[i] + (self._sec[i + 1] - self._sec[i]) * t


@dataclass(frozen=True)
class Checkpoint:
    index: int
    lat: float
    lon: float
    offset_mi: float
    # Stretch of road this checkpoint's weather stands for: half-way to each neighbour.
    # Centred (not "until the next checkpoint") so the destination also owns road and its
    # weather counts in the miles-per-level totals. The stretches tile the route exactly.
    start_mi: float
    end_mi: float
    eta: datetime

    @property
    def segment_mi(self) -> float:
        return self.end_mi - self.start_mi


def sample_checkpoints(
    points: list[LatLon],
    interval_mi: float,
    departure: datetime,
    time_model: TimeModel,
) -> list[Checkpoint]:
    """Checkpoints at 0, N, 2N, ... miles plus the destination.

    Our polyline length (haversine) and the provider's length differ slightly, so offsets are
    mapped proportionally onto the provider's metres before reading the time model.
    """
    cum = cumulative_mi(points)
    total = cum[-1]
    offsets = [k * interval_mi for k in range(int(total // interval_mi) + 1)]
    if total - offsets[-1] > 1e-6:
        offsets.append(total)

    scale = time_model.length_m / total if total > 0 else 0.0
    out = []
    for i, d in enumerate(offsets):
        lat, lon = point_at(points, cum, d)
        start = (offsets[i - 1] + d) / 2 if i > 0 else 0.0
        end = (d + offsets[i + 1]) / 2 if i + 1 < len(offsets) else total
        eta = departure + timedelta(seconds=time_model.elapsed_s(d * scale))
        out.append(Checkpoint(i, lat, lon, d, start, end, eta))
    return out
