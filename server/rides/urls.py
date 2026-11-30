from django.urls import path

from . import views

urlpatterns = [
    path("health", views.health),
    path("dev/users", views.dev_create_user),
    path("me/contacts", views.my_contacts),
    path("me/alerts", views.my_alerts),
    path("share/<str:token>", views.share_page),
    path("places/search", views.places_search),
    path("places/reverse", views.places_reverse),
    path("trips", views.trips),
    path("trips/search", views.search),
    path("trips/fuel-estimate", views.fuel_estimate),
    path("trips/mine", views.my_trips),
    path("trips/<uuid:trip_id>/requests", views.trip_requests),
    path("trips/<uuid:trip_id>/complete", views.complete_trip),
    path("trips/<uuid:trip_id>/cancel", views.cancel_trip),
    path("requests/mine", views.my_requests),
    path("requests/<uuid:request_id>/accept", views.accept),
    path("requests/<uuid:request_id>/decline", views.decline),
    path("requests/<uuid:request_id>/verify-otp", views.verify_otp),
    path("requests/<uuid:request_id>/cancel", views.cancel),
    path("requests/<uuid:request_id>/rate", views.rate),
]
