"""Routes from a self-hosted OSRM server (see /routing). No Google Maps."""

import json
import logging
import urllib.request
from dataclasses import dataclass

from django.conf import settings

from .geo import haversine

log = logging.getLogger(__name__)


@dataclass
class Route:
    distance_m: float
    duration_s: float
    geometry: list[list[float]]  # [lng, lat] pairs
    source: str  # "osrm" or "straight-line"


def straight_line(origin: tuple[float, float], dest: tuple[float, float]) -> Route:
    d = haversine(origin, dest)
    return Route(
        distance_m=d,
        duration_s=d / (25_000 / 3600),  # assume 25 km/h city traffic
        geometry=[[origin[1], origin[0]], [dest[1], dest[0]]],
        source="straight-line",
    )


def get_route(origin: tuple[float, float], dest: tuple[float, float], vehicle: str) -> Route:
    """
    Ask OSRM for a route between (lat, lng) points. Motorbikes use the car profile:
    OSRM's bicycle profile is for pedal cycles. If OSRM is down, fall back to a
    straight line so local development still works.
    """
    coords = f"{origin[1]},{origin[0]};{dest[1]},{dest[0]}"
    url = f"{settings.OSRM_URL.rstrip('/')}/route/v1/driving/{coords}?overview=full&geometries=geojson"
    try:
        with urllib.request.urlopen(url, timeout=5) as res:
            body = json.load(res)
        r = (body.get("routes") or [None])[0]
        if body.get("code") != "Ok" or not r:
            raise ValueError(f"OSRM code {body.get('code')}")
        return Route(r["distance"], r["duration"], r["geometry"]["coordinates"], "osrm")
    except Exception as err:  # noqa: BLE001 - any failure falls back
        log.warning("OSRM unavailable, using straight line: %s", err)
        return straight_line(origin, dest)
