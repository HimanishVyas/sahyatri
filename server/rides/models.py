import secrets
import uuid

from django.contrib.auth.models import AbstractUser
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class User(AbstractUser):
    """A person who offers or takes rides. Phone is never shown to other users."""

    class Gender(models.TextChoices):
        FEMALE = "female"
        MALE = "male"
        OTHER = "other"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=80)
    gender = models.CharField(max_length=6, choices=Gender.choices)
    phone = models.CharField(max_length=13)  # +91XXXXXXXXXX. Calls go through a masked number (TODO).
    photo_url = models.URLField(blank=True)
    # True once licence/RC (owners) or ID (riders) plus selfie are checked.
    # Verification is not built yet; dev users are created verified.
    verified = models.BooleanField(default=False)
    rating_avg = models.FloatField(null=True, blank=True)
    rating_count = models.PositiveIntegerField(default=0)


def new_token() -> str:
    return secrets.token_urlsafe(16)


class EmergencyContact(models.Model):
    """3 to 5 people who get a message whenever this user's trip starts and ends."""

    MIN, MAX = 3, 5
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="emergency_contacts")
    name = models.CharField(max_length=80)
    phone = models.CharField(max_length=13)  # +91XXXXXXXXXX
    relation = models.CharField(max_length=30, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


class Trip(models.Model):
    class Vehicle(models.TextChoices):
        CAR = "car"
        BIKE = "bike"

    class Status(models.TextChoices):
        OPEN = "open"
        IN_PROGRESS = "in_progress"
        COMPLETED = "completed"
        CANCELLED = "cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="trips")
    vehicle_type = models.CharField(max_length=4, choices=Vehicle.choices)
    vehicle_number = models.CharField(max_length=12)  # e.g. GJ01AB1234
    vehicle_model = models.CharField(max_length=60, blank=True)
    origin_lat = models.FloatField()
    origin_lng = models.FloatField()
    origin_label = models.CharField(max_length=120, blank=True)
    dest_lat = models.FloatField()
    dest_lng = models.FloatField()
    dest_label = models.CharField(max_length=120, blank=True)
    depart_at = models.DateTimeField(db_index=True)
    # Per-seat share of fuel cost in rupees, paid to the owner directly. Never above fuel_share_cap.
    fuel_share = models.PositiveIntegerField(default=0)
    fuel_share_cap = models.PositiveIntegerField(default=0)
    seats_total = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(6)])
    seats_free = models.PositiveSmallIntegerField()
    women_only = models.BooleanField(default=False)
    status = models.CharField(max_length=11, choices=Status.choices, default=Status.OPEN, db_index=True)
    # Route from OSRM: [lng, lat] pairs. Move to a PostGIS LineString when we add GeoDjango.
    route_geometry = models.JSONField()
    route_distance_m = models.FloatField()
    route_duration_s = models.FloatField()
    route_source = models.CharField(max_length=13)  # "osrm" or "straight-line"
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(vehicle_type="bike") | models.Q(seats_total=1), name="bike_has_one_seat"
            ),
        ]


class JoinRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending"
        ACCEPTED = "accepted"
        DECLINED = "declined"
        CANCELLED = "cancelled"
        BOARDED = "boarded"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name="requests")
    rider = models.ForeignKey(User, on_delete=models.CASCADE, related_name="join_requests")
    # Exact pickup. Only the rider sees it until the owner accepts.
    pickup_lat = models.FloatField()
    pickup_lng = models.FloatField()
    pickup_label = models.CharField(max_length=120, blank=True)
    # Where the rider gets off (defaults to the trip's destination). Sent to emergency contacts.
    drop_lat = models.FloatField(null=True, blank=True)
    drop_lng = models.FloatField(null=True, blank=True)
    drop_label = models.CharField(max_length=120, blank=True)
    # Secret for the public live-trip page that emergency contacts get a link to.
    share_token = models.CharField(max_length=32, unique=True, default=new_token, editable=False)
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.PENDING)
    # 4-digit code the rider tells the owner at pickup. Only the rider sees it.
    otp = models.CharField(max_length=4, blank=True)
    otp_attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    boarded_at = models.DateTimeField(null=True, blank=True)
    # 1-5 stars, given after the trip is completed.
    rider_rating_of_owner = models.PositiveSmallIntegerField(null=True, blank=True)
    owner_rating_of_rider = models.PositiveSmallIntegerField(null=True, blank=True)

    ACTIVE = (Status.PENDING, Status.ACCEPTED, Status.BOARDED)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["trip", "rider"],
                condition=models.Q(status__in=["pending", "accepted", "boarded"]),
                name="one_active_request_per_rider_per_trip",
            ),
        ]


class SafetyAlert(models.Model):
    """Every message sent to an emergency contact. Kept so users (and support) can see what went out."""

    class Kind(models.TextChoices):
        STARTED = "started"
        ENDED = "ended"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="safety_alerts")  # whose contacts
    request = models.ForeignKey(JoinRequest, on_delete=models.CASCADE, related_name="safety_alerts")
    kind = models.CharField(max_length=7, choices=Kind.choices)
    contact_name = models.CharField(max_length=80)
    phone = models.CharField(max_length=13)
    body = models.TextField()
    status = models.CharField(max_length=10)  # sent / logged / failed
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
