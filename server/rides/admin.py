from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import JoinRequest, Trip, User


@admin.register(User)
class SahyatriUserAdmin(UserAdmin):
    list_display = ("name", "gender", "verified", "rating_avg", "date_joined")
    list_filter = ("verified", "gender")
    fieldsets = UserAdmin.fieldsets + (("Sahyatri", {"fields": ("name", "gender", "phone", "photo_url", "verified")}),)


@admin.register(Trip)
class TripAdmin(admin.ModelAdmin):
    list_display = ("id", "owner", "vehicle_type", "vehicle_number", "depart_at", "seats_free", "status", "women_only")
    list_filter = ("status", "vehicle_type", "women_only")


@admin.register(JoinRequest)
class JoinRequestAdmin(admin.ModelAdmin):
    list_display = ("id", "trip", "rider", "status", "created_at")
    list_filter = ("status",)
    exclude = ("otp",)
