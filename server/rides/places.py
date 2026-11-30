"""
Place search for the app's "Where to?" box, from OpenStreetMap data.

Uses Photon (https://photon.komoot.io, free, no key), which can also be self-hosted
(set PHOTON_URL). If Photon can't be reached, a small built-in list of well-known
Ahmedabad places is searched instead, so local development works offline.
"""

import json
import logging
import urllib.parse
import urllib.request

from django.conf import settings

from .geo import haversine

log = logging.getLogger(__name__)

UA = "Sahyatri/0.1 (open-source carpool app; self-hosted dev server)"

# Fallback for offline development. (name, area, lat, lng)
BUILT_IN = [
    ("Ahmedabad Railway Station", "Kalupur, Ahmedabad", 23.0258, 72.6009),
    ("Sardar Vallabhbhai Patel Airport", "Hansol, Ahmedabad", 23.0734, 72.6266),
    ("IIM Ahmedabad", "Vastrapur, Ahmedabad", 23.0329, 72.5293),
    ("ISKCON Cross Road", "SG Highway, Ahmedabad", 23.0270, 72.5070),
    ("Prahlad Nagar Garden", "Prahlad Nagar, Ahmedabad", 23.0120, 72.5100),
    ("Sabarmati Riverfront", "Ellis Bridge, Ahmedabad", 23.0300, 72.5770),
    ("Sabarmati Ashram", "Ashram Road, Ahmedabad", 23.0607, 72.5807),
    ("Kankaria Lake", "Maninagar, Ahmedabad", 23.0063, 72.6017),
    ("Gujarat University", "Navrangpura, Ahmedabad", 23.0365, 72.5466),
    ("CG Road", "Navrangpura, Ahmedabad", 23.0293, 72.5590),
    ("Law Garden", "Ellis Bridge, Ahmedabad", 23.0251, 72.5604),
    ("Alpha One Mall", "Vastrapur, Ahmedabad", 23.0400, 72.5310),
    ("Thaltej Cross Road", "Thaltej, Ahmedabad", 23.0500, 72.5110),
    ("Bopal Cross Road", "Bopal, Ahmedabad", 23.0330, 72.4640),
    ("GIFT City", "Gandhinagar", 23.1600, 72.6840),
    ("Infocity", "Gandhinagar", 23.1930, 72.6340),
    ("Maninagar Railway Station", "Maninagar, Ahmedabad", 22.9960, 72.6030),
    ("Gota Cross Road", "Gota, Ahmedabad", 23.1010, 72.5420),
    ("Satellite Road", "Satellite, Ahmedabad", 23.0270, 72.5260),
    ("Science City", "Sola, Ahmedabad", 23.0790, 72.4950),
]


def _built_in(q: str, near: tuple[float, float] | None, limit: int) -> list[dict]:
    words = q.lower().split()
    hits = [p for p in BUILT_IN if all(w in f"{p[0]} {p[1]}".lower() for w in words)]
    if near:
        hits.sort(key=lambda p: haversine(near, (p[2], p[3])))
    return [{"name": n, "address": a, "lat": lat, "lng": lng} for n, a, lat, lng in hits[:limit]]


def _photon(path: str, params: dict) -> list[dict]:
    url = f"{settings.PHOTON_URL.rstrip('/')}/{path}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=4) as res:
        body = json.load(res)
    out = []
    for f in body.get("features", []):
        p = f.get("properties", {})
        lng, lat = f["geometry"]["coordinates"]
        name = p.get("name") or " ".join(x for x in (p.get("housenumber"), p.get("street")) if x) or p.get("city") or "Unnamed place"
        area = ", ".join(dict.fromkeys(x for x in (p.get("street") if p.get("name") else None, p.get("district"), p.get("city"), p.get("state")) if x))
        out.append({"name": name, "address": area, "lat": lat, "lng": lng})
    return out


def search(q: str, near: tuple[float, float] | None, limit: int = 8) -> list[dict]:
    params = {"q": q, "limit": limit, "lang": "en"}
    if near:
        params.update(lat=near[0], lon=near[1])
    if settings.PHOTON_URL:
        try:
            # Bias to India so "Station" doesn't find Berlin.
            hits = [h for h in _photon("api/", params) if 6 < h["lat"] < 37 and 68 < h["lng"] < 98]
            if hits:
                return hits
        except Exception as err:  # noqa: BLE001 - any failure falls back
            log.warning("Photon unavailable, using built-in places: %s", err)
    return _built_in(q, near, limit)


def reverse(lat: float, lng: float) -> dict:
    """Name for a point picked on the map."""
    if settings.PHOTON_URL:
        try:
            hits = _photon("reverse", {"lat": lat, "lon": lng, "limit": 1, "lang": "en"})
            if hits:
                return {**hits[0], "lat": lat, "lng": lng}
        except Exception as err:  # noqa: BLE001
            log.warning("Photon reverse unavailable: %s", err)
    near = min(BUILT_IN, key=lambda p: haversine((lat, lng), (p[2], p[3])))
    if haversine((lat, lng), (near[2], near[3])) < 600:
        return {"name": f"Near {near[0]}", "address": near[1], "lat": lat, "lng": lng}
    return {"name": "Pinned location", "address": f"{lat:.4f}, {lng:.4f}", "lat": lat, "lng": lng}
