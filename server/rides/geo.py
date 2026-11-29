"""Small geo helpers. Fine at city scale; swap for PostGIS queries later."""

import math

R = 6_371_000.0


def haversine(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Great-circle distance in metres between (lat, lng) points."""
    lat1, lng1 = map(math.radians, a)
    lat2, lng2 = map(math.radians, b)
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def approximate(lat: float, lng: float, grid_deg: float = 0.005) -> dict:
    """Snap a point to a ~500 m grid so it shows the area, not the doorstep."""
    snap = lambda v: round(round(v / grid_deg) * grid_deg, 4)  # noqa: E731
    return {"lat": snap(lat), "lng": snap(lng)}


def distance_to_line(lat: float, lng: float, line: list[list[float]]) -> float:
    """Shortest distance in metres from (lat, lng) to a [lng, lat] polyline (flat-earth approximation)."""
    if not line:
        return math.inf
    if len(line) == 1:
        return haversine((lat, lng), (line[0][1], line[0][0]))
    kx = math.cos(math.radians(lat)) * 111_320
    ky = 110_540
    best = math.inf
    for (x1, y1), (x2, y2) in zip(line, line[1:]):
        ax, ay = (x1 - lng) * kx, (y1 - lat) * ky
        bx, by = (x2 - lng) * kx, (y2 - lat) * ky
        dx, dy = bx - ax, by - ay
        len2 = dx * dx + dy * dy
        t = 0.0 if len2 == 0 else max(0.0, min(1.0, -(ax * dx + ay * dy) / len2))
        best = min(best, math.hypot(ax + t * dx, ay + t * dy))
    return best
