"""
Safety messages to emergency contacts.

When a rider boards (the owner enters their 4-digit code), every emergency contact of
the rider AND of the owner gets a message: who they are travelling with, the vehicle,
pickup and drop, and a live trip link. When the owner ends the trip, they get another.

Sending is pluggable with SMS_BACKEND:
- "log" (default): nothing leaves the server. The message is written to the server log
  and saved as a SafetyAlert, which the app shows. Good for local testing.
- "twilio": sends real SMS with TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM.
  Any other Indian SMS gateway (MSG91, Fast2SMS, ...) can be added as another function
  below; DLT template registration is needed for transactional SMS in India.
"""

import base64
import json
import logging
import urllib.parse
import urllib.request

from django.conf import settings
from django.utils import timezone

from .models import EmergencyContact, JoinRequest, SafetyAlert, User

log = logging.getLogger(__name__)


def _send_log(phone: str, body: str) -> str:
    log.warning("SMS (not sent, SMS_BACKEND=log) to %s:\n%s", phone, body)
    return "logged"


def _send_twilio(phone: str, body: str) -> str:
    sid, token = settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN
    data = urllib.parse.urlencode({"To": phone, "From": settings.TWILIO_FROM, "Body": body}).encode()
    req = urllib.request.Request(f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json", data=data)
    req.add_header("Authorization", "Basic " + base64.b64encode(f"{sid}:{token}".encode()).decode())
    try:
        with urllib.request.urlopen(req, timeout=8) as res:
            json.load(res)
        return "sent"
    except Exception as err:  # noqa: BLE001 - never break the trip because SMS failed
        log.error("SMS to %s failed: %s", phone, err)
        return "failed"


BACKENDS = {"log": _send_log, "twilio": _send_twilio}


def _place(label: str, lat: float | None, lng: float | None) -> str:
    if label:
        return label
    return f"{lat:.5f},{lng:.5f}" if lat is not None else "not set"


def _local_time() -> str:
    return timezone.localtime().strftime("%-I:%M %p")


def _vehicle(r: JoinRequest) -> str:
    t = r.trip
    kind = "bike" if t.vehicle_type == "bike" else "car"
    model = f" ({t.vehicle_model})" if t.vehicle_model else ""
    return f"{kind} {t.vehicle_number}{model}"


def started_message(about: User, r: JoinRequest, link: str) -> str:
    t = r.trip
    pickup = _place(r.pickup_label, r.pickup_lat, r.pickup_lng)
    drop = _place(r.drop_label or t.dest_label, r.drop_lat if r.drop_lat is not None else t.dest_lat, r.drop_lng if r.drop_lng is not None else t.dest_lng)
    if about.id == r.rider_id:
        other, role = t.owner, "driven by"
    else:
        other, role = r.rider, "carrying"
    return (
        f"Sahyatri safety alert: {about.name} started a trip at {_local_time()}, {role} {other.name}"
        f"{' (verified)' if other.verified else ''}, in {_vehicle(r)}.\n"
        f"Pickup: {pickup}\nDrop: {drop}\n"
        f"Follow the trip: {link}\n"
        f"If something feels wrong, call {about.name.split()[0]} or 112."
    )


def ended_message(about: User, r: JoinRequest, link: str) -> str:
    return (
        f"Sahyatri: {about.name}'s trip in {_vehicle(r)} was marked ended at {_local_time()}.\n"
        f"Trip details: {link}"
    )


def alert_contacts(r: JoinRequest, kind: str, link: str) -> int:
    """Message the rider's and the owner's contacts. Returns how many messages were attempted."""
    send = BACKENDS.get(settings.SMS_BACKEND, _send_log)
    n = 0
    for about in (r.rider, r.trip.owner):
        body = started_message(about, r, link) if kind == SafetyAlert.Kind.STARTED else ended_message(about, r, link)
        for c in EmergencyContact.objects.filter(user=about):
            status = send(c.phone, body)
            SafetyAlert.objects.create(user=about, request=r, kind=kind, contact_name=c.name, phone=c.phone, body=body, status=status)
            n += 1
    return n
