"""Input validation. Field names are camelCase to match the app's JSON."""

import re

from rest_framework import serializers

from .models import Trip, User

PLATE = re.compile(r"^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$|^\d{2}BH\d{4}[A-Z]{1,2}$")


class PlaceSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lng = serializers.FloatField(min_value=-180, max_value=180)
    label = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")


class VehicleSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=Trip.Vehicle.choices)
    number = serializers.CharField(max_length=20)
    model = serializers.CharField(max_length=60, required=False, allow_blank=True, default="")

    def validate_number(self, value: str) -> str:
        value = re.sub(r"[\s-]", "", value).upper()
        if not PLATE.match(value):
            raise serializers.ValidationError("Not an Indian registration number")
        return value


class TripCreateSerializer(serializers.Serializer):
    vehicle = VehicleSerializer()
    origin = PlaceSerializer()
    destination = PlaceSerializer()
    departAt = serializers.DateTimeField()
    seats = serializers.IntegerField(min_value=1, max_value=6)
    womenOnly = serializers.BooleanField(default=False)
    # Per-seat fuel share in rupees. Left out = the suggested share.
    fuelShare = serializers.IntegerField(min_value=0, required=False, allow_null=True, default=None)

    def validate(self, data):
        if data["vehicle"]["type"] == Trip.Vehicle.BIKE and data["seats"] != 1:
            raise serializers.ValidationError({"seats": "A bike has exactly 1 free seat"})
        return data


class SearchSerializer(serializers.Serializer):
    fromLat = serializers.FloatField(min_value=-90, max_value=90)
    fromLng = serializers.FloatField(min_value=-180, max_value=180)
    toLat = serializers.FloatField(min_value=-90, max_value=90)
    toLng = serializers.FloatField(min_value=-180, max_value=180)
    radiusKm = serializers.FloatField(min_value=0.2, max_value=10, default=1.5)
    womenOnly = serializers.BooleanField(default=False)


class FuelEstimateSerializer(serializers.Serializer):
    fromLat = serializers.FloatField(min_value=-90, max_value=90)
    fromLng = serializers.FloatField(min_value=-180, max_value=180)
    toLat = serializers.FloatField(min_value=-90, max_value=90)
    toLng = serializers.FloatField(min_value=-180, max_value=180)
    vehicle = serializers.ChoiceField(choices=Trip.Vehicle.choices)
    seats = serializers.IntegerField(min_value=1, max_value=6)


class JoinRequestCreateSerializer(serializers.Serializer):
    pickup = PlaceSerializer()


class OtpSerializer(serializers.Serializer):
    otp = serializers.RegexField(r"^\d{4}$")


class DevUserSerializer(serializers.Serializer):
    name = serializers.CharField(min_length=1, max_length=80)
    gender = serializers.ChoiceField(choices=User.Gender.choices)
    phone = serializers.RegexField(r"^\+91\d{10}$", error_messages={"invalid": "Use +91 followed by 10 digits"})
    photoUrl = serializers.URLField(required=False, allow_blank=True, default="")


class RatingSerializer(serializers.Serializer):
    stars = serializers.IntegerField(min_value=1, max_value=5)
