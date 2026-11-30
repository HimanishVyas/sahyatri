"""Post a trip -> search -> request to join -> accept/decline -> OTP at pickup."""

import secrets
from html import escape

from django.conf import settings
from django.db import transaction
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import exceptions, status
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from . import fares, notify, places, routing
from .errors import Conflict, Locked
from .geo import approximate, distance_to_line, haversine
from .models import EmergencyContact, JoinRequest, SafetyAlert, Trip, User
from .serializers import (
    ContactListSerializer,
    DevUserSerializer,
    FuelEstimateSerializer,
    JoinRequestCreateSerializer,
    OtpSerializer,
    RatingSerializer,
    SearchSerializer,
    TripCreateSerializer,
)

MAX_OTP_ATTEMPTS = 5


def now():
    return timezone.now()


def iso(dt):
    return dt.isoformat().replace("+00:00", "Z") if dt else None


# ---------- JSON views ----------


def public_profile(u: User) -> dict:
    """What other users may see about a person. No phone number, ever."""
    return {
        "id": str(u.id),
        "name": u.name,
        "photoUrl": u.photo_url or None,
        "verified": u.verified,
        "ratingAvg": u.rating_avg,
        "ratingCount": u.rating_count,
    }


def vehicle_json(t: Trip) -> dict:
    v = {"type": t.vehicle_type, "number": t.vehicle_number}
    if t.vehicle_model:
        v["model"] = t.vehicle_model
    return v


def place(lat, lng, label=""):
    p = {"lat": lat, "lng": lng}
    if label:
        p["label"] = label
    return p


def trip_json(t: Trip) -> dict:
    return {
        "id": str(t.id),
        "ownerId": str(t.owner_id),
        "vehicle": vehicle_json(t),
        "origin": place(t.origin_lat, t.origin_lng, t.origin_label),
        "destination": place(t.dest_lat, t.dest_lng, t.dest_label),
        "departAt": iso(t.depart_at),
        "seatsTotal": t.seats_total,
        "seatsFree": t.seats_free,
        "womenOnly": t.women_only,
        "fuelShare": t.fuel_share,
        "fuelShareCap": t.fuel_share_cap,
        "status": t.status,
        "route": {
            "distanceM": t.route_distance_m,
            "durationS": t.route_duration_s,
            "geometry": t.route_geometry,
            "source": t.route_source,
        },
        "createdAt": iso(t.created_at),
    }


def owner_view(r: JoinRequest) -> dict:
    revealed = r.status in (JoinRequest.Status.ACCEPTED, JoinRequest.Status.BOARDED)
    return {
        "id": str(r.id),
        "tripId": str(r.trip_id),
        "status": r.status,
        "rider": public_profile(r.rider),
        "pickup": place(r.pickup_lat, r.pickup_lng, r.pickup_label) if revealed else approximate(r.pickup_lat, r.pickup_lng),
        "pickupIsApproximate": not revealed,
        "rated": r.owner_rating_of_rider is not None,
        "contactsAlerted": r.safety_alerts.filter(user_id=r.trip.owner_id, kind=SafetyAlert.Kind.STARTED).count(),
        "createdAt": iso(r.created_at),
    }


def rider_view(r: JoinRequest) -> dict:
    t = r.trip
    out = {
        "id": str(r.id),
        "status": r.status,
        "pickup": place(r.pickup_lat, r.pickup_lng, r.pickup_label),
        "trip": {
            "id": str(t.id),
            "departAt": iso(t.depart_at),
            "status": t.status,
            "fuelShare": t.fuel_share,
            "destination": place(t.dest_lat, t.dest_lng, t.dest_label),
            "vehicle": vehicle_json(t),
            "owner": public_profile(t.owner),
            "route": {"distanceM": t.route_distance_m, "durationS": t.route_duration_s, "geometry": t.route_geometry},
        },
    }
    out["rated"] = r.rider_rating_of_owner is not None
    out["contactsAlerted"] = r.safety_alerts.filter(user_id=r.rider_id, kind=SafetyAlert.Kind.STARTED).count()
    if r.drop_lat is not None:
        out["drop"] = place(r.drop_lat, r.drop_lng, r.drop_label)
    if r.status == JoinRequest.Status.ACCEPTED:
        out["otp"] = r.otp
    return out


# ---------- endpoints ----------


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def health(request):
    return Response({"ok": True})


@api_view(["GET"])
def places_search(request):
    """Place search for the "Where to?" box. ?q=text&lat=&lng= (lat/lng bias results nearby)."""
    q = request.query_params.get("q", "").strip()[:100]
    if len(q) < 2:
        return Response({"places": []})
    near = None
    try:
        near = (float(request.query_params["lat"]), float(request.query_params["lng"]))
    except (KeyError, ValueError):
        pass
    return Response({"places": places.search(q, near)})


@api_view(["GET"])
def places_reverse(request):
    """Name for a point picked on the map. ?lat=&lng="""
    try:
        lat, lng = float(request.query_params["lat"]), float(request.query_params["lng"])
    except (KeyError, ValueError):
        raise exceptions.ValidationError("lat and lng are required")
    return Response(places.reverse(lat, lng))


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def dev_create_user(request):
    if not settings.DEV_AUTH:
        raise Http404
    s = DevUserSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    user = User(name=d["name"], gender=d["gender"], phone=d["phone"], photo_url=d["photoUrl"], verified=True)
    user.username = str(user.id)
    user.set_unusable_password()
    user.save()
    return Response({**public_profile(user), "gender": user.gender}, status=status.HTTP_201_CREATED)


def need_contacts(user: User):
    if user.emergency_contacts.count() < EmergencyContact.MIN:
        raise exceptions.PermissionDenied(f"Add at least {EmergencyContact.MIN} emergency contacts first. They get your trip details when it starts.")


@api_view(["GET", "PUT"])
def my_contacts(request):
    """Your emergency contacts. PUT replaces the whole list (3 to 5)."""
    if request.method == "PUT":
        s = ContactListSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        with transaction.atomic():
            request.user.emergency_contacts.all().delete()
            for c in s.validated_data["contacts"]:
                EmergencyContact.objects.create(user=request.user, **c)
    contacts = [{"id": str(c.id), "name": c.name, "phone": c.phone, "relation": c.relation} for c in request.user.emergency_contacts.all()]
    return Response({"contacts": contacts, "min": EmergencyContact.MIN, "max": EmergencyContact.MAX})


@api_view(["GET"])
def my_alerts(request):
    """The last messages sent to your emergency contacts, so you can see exactly what they got."""
    alerts = request.user.safety_alerts.all()[:20]
    return Response(
        {
            "smsBackend": settings.SMS_BACKEND,
            "alerts": [
                {"kind": a.kind, "to": a.contact_name, "phone": a.phone, "body": a.body, "status": a.status, "at": iso(a.created_at), "requestId": str(a.request_id)}
                for a in alerts
            ],
        }
    )


def share_link(request, r: JoinRequest) -> str:
    return request.build_absolute_uri(f"/share/{r.share_token}")


@api_view(["POST"])
def trips(request):
    """1. Owner posts a trip."""
    owner: User = request.user
    need_contacts(owner)
    s = TripCreateSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    if d["womenOnly"] and owner.gender != User.Gender.FEMALE:
        raise exceptions.PermissionDenied("Only women owners can post women-only trips")
    if (d["departAt"] - now()).total_seconds() < -5 * 60:
        raise exceptions.ValidationError({"departAt": "departAt is in the past"})

    o, dst = d["origin"], d["destination"]
    route = routing.get_route((o["lat"], o["lng"]), (dst["lat"], dst["lng"]), d["vehicle"]["type"])
    cap = fares.suggested_share(route.distance_m, d["vehicle"]["type"], d["seats"])
    share = cap if d["fuelShare"] is None else d["fuelShare"]
    if share > cap:
        raise exceptions.ValidationError({"fuelShare": f"Fuel share can be at most ₹{cap} per seat: that is your fuel cost split with a full car. Sahyatri is for sharing costs, not earning."})
    trip = Trip.objects.create(
        owner=owner,
        vehicle_type=d["vehicle"]["type"],
        vehicle_number=d["vehicle"]["number"],
        vehicle_model=d["vehicle"]["model"],
        origin_lat=o["lat"],
        origin_lng=o["lng"],
        origin_label=o["label"],
        dest_lat=dst["lat"],
        dest_lng=dst["lng"],
        dest_label=dst["label"],
        depart_at=d["departAt"],
        seats_total=d["seats"],
        seats_free=d["seats"],
        women_only=d["womenOnly"],
        fuel_share=share,
        fuel_share_cap=cap,
        route_geometry=route.geometry,
        route_distance_m=route.distance_m,
        route_duration_s=route.duration_s,
        route_source=route.source,
    )
    return Response(trip_json(trip), status=status.HTTP_201_CREATED)


@api_view(["GET"])
def fuel_estimate(request):
    """Before posting: the route's fuel cost and the suggested (and maximum) per-seat share."""
    s = FuelEstimateSerializer(data=request.query_params)
    s.is_valid(raise_exception=True)
    q = s.validated_data
    route = routing.get_route((q["fromLat"], q["fromLng"]), (q["toLat"], q["toLng"]), q["vehicle"])
    return Response(
        {
            "distanceM": route.distance_m,
            "durationS": route.duration_s,
            "fuelCost": round(fares.fuel_cost(route.distance_m, q["vehicle"])),
            "perKm": settings.FUEL_COST_PER_KM[q["vehicle"]],
            "suggestedPerSeat": fares.suggested_share(route.distance_m, q["vehicle"], q["seats"]),
        }
    )


@api_view(["GET"])
def search(request):
    """2. Rider searches for trips passing near their start and ending near their drop."""
    rider: User = request.user
    s = SearchSerializer(data=request.query_params)
    s.is_valid(raise_exception=True)
    q = s.validated_data
    radius_m = q["radiusKm"] * 1000

    qs = (
        Trip.objects.filter(status=Trip.Status.OPEN, seats_free__gt=0, depart_at__gt=now() - timezone.timedelta(minutes=15))
        .exclude(owner=rider)
        .select_related("owner")
        .order_by("depart_at")
    )
    if rider.gender != User.Gender.FEMALE:
        qs = qs.filter(women_only=False)
    if q["womenOnly"]:
        qs = qs.filter(women_only=True)

    results = []
    for t in qs:
        pickup_d = distance_to_line(q["fromLat"], q["fromLng"], t.route_geometry)
        if pickup_d > radius_m or haversine((q["toLat"], q["toLng"]), (t.dest_lat, t.dest_lng)) > radius_m * 2:
            continue
        results.append(
            {
                "id": str(t.id),
                "departAt": iso(t.depart_at),
                "seatsFree": t.seats_free,
                "womenOnly": t.women_only,
                "fuelShare": t.fuel_share,
                "vehicle": vehicle_json(t),
                "owner": public_profile(t.owner),
                "origin": approximate(t.origin_lat, t.origin_lng),
                "destination": place(t.dest_lat, t.dest_lng, t.dest_label),
                "route": {"distanceM": t.route_distance_m, "durationS": t.route_duration_s, "geometry": t.route_geometry},
                "pickupDistanceM": round(pickup_d),
            }
        )
    return Response({"trips": results})


@api_view(["GET"])
def my_trips(request):
    qs = Trip.objects.filter(owner=request.user).prefetch_related("requests__rider").order_by("-depart_at")
    return Response({"trips": [{**trip_json(t), "requests": [owner_view(r) for r in t.requests.all()]} for t in qs]})


@api_view(["GET", "POST"])
def trip_requests(request, trip_id):
    if request.method == "GET":
        trip = get_object_or_404(Trip, pk=trip_id)
        if trip.owner_id != request.user.id:
            raise exceptions.PermissionDenied("Not your trip")
        return Response({"requests": [owner_view(r) for r in trip.requests.select_related("rider")]})
    return _create_request(request, trip_id)


def _create_request(request, trip_id):
    """3. Rider asks to join."""
    rider: User = request.user
    need_contacts(rider)
    s = JoinRequestCreateSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    p = s.validated_data["pickup"]
    dr = s.validated_data["drop"] or {}
    with transaction.atomic():
        trip = get_object_or_404(Trip.objects.select_for_update().select_related("owner"), pk=trip_id)
        if trip.owner_id == rider.id:
            raise exceptions.ValidationError("You cannot join your own trip")
        if trip.status != Trip.Status.OPEN:
            raise Conflict("Trip is not open")
        if trip.seats_free <= 0:
            raise Conflict("Trip is full")
        if trip.women_only and rider.gender != User.Gender.FEMALE:
            raise exceptions.PermissionDenied("This trip is women-only")
        if trip.requests.filter(rider=rider, status__in=JoinRequest.ACTIVE).exists():
            raise Conflict("You already asked to join this trip")
        jr = JoinRequest.objects.create(trip=trip, rider=rider, pickup_lat=p["lat"], pickup_lng=p["lng"], pickup_label=p["label"],
            drop_lat=dr.get("lat"), drop_lng=dr.get("lng"), drop_label=dr.get("label", ""),
        )
    return Response(rider_view(jr), status=status.HTTP_201_CREATED)


@api_view(["GET"])
def my_requests(request):
    qs = JoinRequest.objects.filter(rider=request.user).select_related("trip__owner").order_by("-created_at")
    return Response({"requests": [rider_view(r) for r in qs]})


def _owner_request(request, request_id) -> JoinRequest:
    """Lock the request and its trip for an owner action. Call inside transaction.atomic()."""
    jr = get_object_or_404(JoinRequest.objects.select_for_update().select_related("rider"), pk=request_id)
    jr.trip = Trip.objects.select_for_update().get(pk=jr.trip_id)
    if jr.trip.owner_id != request.user.id:
        raise exceptions.PermissionDenied("Not your trip")
    return jr


@api_view(["POST"])
@transaction.atomic
def accept(request, request_id):
    """4a. Owner accepts: takes a seat and creates the rider's pickup code."""
    jr = _owner_request(request, request_id)
    if jr.status != JoinRequest.Status.PENDING:
        raise Conflict(f"Request is {jr.status}")
    if jr.trip.seats_free <= 0:
        raise Conflict("No free seats left")
    jr.trip.seats_free -= 1
    jr.trip.save(update_fields=["seats_free"])
    jr.status = JoinRequest.Status.ACCEPTED
    jr.otp = f"{secrets.randbelow(10_000):04d}"
    jr.decided_at = now()
    jr.save()
    return Response(owner_view(jr))


@api_view(["POST"])
@transaction.atomic
def decline(request, request_id):
    """4b. Owner declines."""
    jr = _owner_request(request, request_id)
    if jr.status != JoinRequest.Status.PENDING:
        raise Conflict(f"Request is {jr.status}")
    jr.status = JoinRequest.Status.DECLINED
    jr.decided_at = now()
    jr.save()
    return Response(owner_view(jr))


@api_view(["POST"])
def verify_otp(request, request_id):
    """5. At pickup the rider reads out the code; the owner types it in. The trip starts only then."""
    s = OtpSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    with transaction.atomic():
        jr = _owner_request(request, request_id)
        if jr.status != JoinRequest.Status.ACCEPTED:
            raise Conflict(f"Request is {jr.status}")
        if jr.otp_attempts >= MAX_OTP_ATTEMPTS:
            raise Locked("Too many wrong codes. Ask the rider to check the vehicle number and contact support.")
        if not secrets.compare_digest(s.validated_data["otp"], jr.otp):
            jr.otp_attempts += 1
            jr.save(update_fields=["otp_attempts"])
            left = MAX_OTP_ATTEMPTS - jr.otp_attempts
            wrong = True
        else:
            wrong = False
            jr.status = JoinRequest.Status.BOARDED
            jr.boarded_at = now()
            jr.save()
            jr.trip.status = Trip.Status.IN_PROGRESS
            jr.trip.save(update_fields=["status"])
            # TODO: send trip-start SMS to emergency contacts from the rider's phone.
    # Raised outside the atomic block so the attempt counter is saved.
    if wrong:
        raise exceptions.ValidationError(f"Wrong code ({left} tries left)")
    # Trip started for this rider: tell both people's emergency contacts.
    notify.alert_contacts(jr, SafetyAlert.Kind.STARTED, share_link(request, jr))
    return Response(owner_view(jr))


def _own_trip(request, trip_id) -> Trip:
    trip = get_object_or_404(Trip.objects.select_for_update(), pk=trip_id)
    if trip.owner_id != request.user.id:
        raise exceptions.PermissionDenied("Not your trip")
    return trip


@api_view(["POST"])
@transaction.atomic
def complete_trip(request, trip_id):
    """6. Owner ends the trip after dropping everyone off."""
    trip = _own_trip(request, trip_id)
    if trip.status not in (Trip.Status.OPEN, Trip.Status.IN_PROGRESS):
        raise Conflict(f"Trip is {trip.status}")
    trip.status = Trip.Status.COMPLETED
    trip.save(update_fields=["status"])
    for jr in trip.requests.filter(status=JoinRequest.Status.BOARDED).select_related("rider", "trip__owner"):
        transaction.on_commit(lambda jr=jr: notify.alert_contacts(jr, SafetyAlert.Kind.ENDED, share_link(request, jr)))
    # Anyone who never boarded is released.
    trip.requests.filter(status__in=(JoinRequest.Status.PENDING, JoinRequest.Status.ACCEPTED)).update(status=JoinRequest.Status.CANCELLED, otp="")
    return Response(trip_json(trip))


@api_view(["POST"])
@transaction.atomic
def cancel_trip(request, trip_id):
    """Owner cancels a trip that hasn't started. Pending and accepted riders are released."""
    trip = _own_trip(request, trip_id)
    if trip.status != Trip.Status.OPEN:
        raise Conflict(f"Trip is {trip.status}")
    trip.status = Trip.Status.CANCELLED
    trip.save(update_fields=["status"])
    trip.requests.filter(status__in=(JoinRequest.Status.PENDING, JoinRequest.Status.ACCEPTED)).update(status=JoinRequest.Status.CANCELLED, otp="")
    return Response(trip_json(trip))


@api_view(["POST"])
@transaction.atomic
def cancel(request, request_id):
    """Rider withdraws. An accepted seat goes back to the trip."""
    jr = get_object_or_404(JoinRequest.objects.select_for_update().select_related("trip__owner"), pk=request_id)
    if jr.rider_id != request.user.id:
        raise exceptions.PermissionDenied("Not your request")
    if jr.status not in (JoinRequest.Status.PENDING, JoinRequest.Status.ACCEPTED):
        raise Conflict(f"Request is {jr.status}")
    if jr.status == JoinRequest.Status.ACCEPTED:
        Trip.objects.filter(pk=jr.trip_id).update(seats_free=jr.trip.seats_free + 1)
        jr.trip.refresh_from_db()
    jr.status = JoinRequest.Status.CANCELLED
    jr.otp = ""
    jr.save()
    return Response(rider_view(jr))


@api_view(["POST"])
@transaction.atomic
def rate(request, request_id):
    """7. After a completed trip, rider and owner rate each other once (1-5 stars)."""
    s = RatingSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    jr = get_object_or_404(JoinRequest.objects.select_for_update().select_related("trip", "rider", "trip__owner"), pk=request_id)
    if jr.status != JoinRequest.Status.BOARDED or jr.trip.status != Trip.Status.COMPLETED:
        raise Conflict("You can rate only after a completed trip")
    if request.user.id == jr.rider_id:
        field, rated = "rider_rating_of_owner", jr.trip.owner
    elif request.user.id == jr.trip.owner_id:
        field, rated = "owner_rating_of_rider", jr.rider
    else:
        raise exceptions.PermissionDenied("You were not on this trip")
    if getattr(jr, field) is not None:
        raise Conflict("Already rated")
    stars = s.validated_data["stars"]
    setattr(jr, field, stars)
    jr.save(update_fields=[field])
    rated = User.objects.select_for_update().get(pk=rated.pk)
    total = (rated.rating_avg or 0) * rated.rating_count + stars
    rated.rating_count += 1
    rated.rating_avg = total / rated.rating_count
    rated.save(update_fields=["rating_avg", "rating_count"])
    return Response({"ok": True})


SHARE_STATUS = {
    "accepted": ("Waiting for pickup", "#B45309"),
    "boarded": ("On the trip now", "#3730A3"),
    "cancelled": ("Cancelled", "#64748B"),
    "declined": ("Cancelled", "#64748B"),
    "pending": ("Not started", "#64748B"),
}


def _osm(lat, lng) -> str:
    return f"https://www.openstreetmap.org/?mlat={lat}&mlon={lng}#map=16/{lat}/{lng}"


def share_page(request, token):
    """Public page for emergency contacts. The token is the only key; no phone numbers on it."""
    r = get_object_or_404(JoinRequest.objects.select_related("trip__owner", "rider"), share_token=token)
    t = r.trip
    if r.status == JoinRequest.Status.BOARDED and t.status == Trip.Status.COMPLETED:
        status_text, colour = "Trip ended", "#1E1B4B"
    else:
        status_text, colour = SHARE_STATUS.get(r.status, (r.status, "#64748B"))
    drop_lat = r.drop_lat if r.drop_lat is not None else t.dest_lat
    drop_lng = r.drop_lng if r.drop_lng is not None else t.dest_lng
    drop_label = r.drop_label or t.dest_label or "Drop point"
    started = timezone.localtime(r.boarded_at).strftime("%-I:%M %p, %d %b") if r.boarded_at else "not yet"
    route = "|".join(f"{lat},{lng}" for lng, lat in t.route_geometry[:: max(1, len(t.route_geometry) // 50)])
    e = escape
    html = f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<meta http-equiv="refresh" content="30"><title>Sahyatri trip: {e(r.rider.name)}</title>
<style>body{{font:16px/1.45 system-ui,sans-serif;margin:0;background:#EEF2FF;color:#0F172A}}
main{{max-width:480px;margin:0 auto;padding:20px}}.card{{background:#fff;border-radius:16px;padding:16px;margin:12px 0}}
.badge{{display:inline-block;color:#fff;border-radius:999px;padding:4px 12px;font-weight:700;background:{colour}}}
.plate{{display:inline-block;border:2px solid #0F172A;border-radius:6px;padding:2px 8px;font-weight:800;letter-spacing:1px}}
h1{{font-size:22px;margin:8px 0}}dt{{color:#64748B;font-size:13px;margin-top:10px}}dd{{margin:0;font-weight:600}}
a{{color:#3730A3}}.sos{{display:block;text-align:center;background:#DC2626;color:#fff;padding:14px;border-radius:14px;font-weight:700;text-decoration:none}}
small{{color:#64748B}}</style></head><body><main>
<div><strong>Sahyatri</strong> · safety link</div>
<div class="card"><span class="badge">{e(status_text)}</span>
<h1>{e(r.rider.name)} is riding with {e(t.owner.name)}</h1>
<span class="plate">{e(t.vehicle_number)}</span> {e("Bike" if t.vehicle_type == "bike" else "Car")}{e(" · " + t.vehicle_model) if t.vehicle_model else ""}
<dl><dt>Started</dt><dd>{e(started)}</dd>
<dt>Pickup</dt><dd><a href="{_osm(r.pickup_lat, r.pickup_lng)}">{e(r.pickup_label or "Pickup point")}</a></dd>
<dt>Drop</dt><dd><a href="{_osm(drop_lat, drop_lng)}">{e(drop_label)}</a></dd>
<dt>Driver's route</dt><dd>{t.route_distance_m / 1000:.1f} km, about {round(t.route_duration_s / 60)} min · <a href="https://www.openstreetmap.org/directions?route={e(route.split("|")[0])}%3B{e(route.split("|")[-1])}">open on map</a></dd></dl></div>
<a class="sos" href="tel:112">Worried? Call 112</a>
<p><small>This page refreshes every 30 seconds. Live location sharing is coming soon. You got this link because {e(r.rider.name.split()[0])} or {e(t.owner.name.split()[0])} added you as an emergency contact.</small></p>
</main></body></html>"""
    return HttpResponse(html)
