from django.urls import path

from . import views

urlpatterns = [
    path("health", views.health),
    path("dev/users", views.dev_create_user),
    path("trips", views.trips),
    path("trips/search", views.search),
    path("trips/mine", views.my_trips),
    path("trips/<uuid:trip_id>/requests", views.trip_requests),
    path("requests/mine", views.my_requests),
    path("requests/<uuid:request_id>/accept", views.accept),
    path("requests/<uuid:request_id>/decline", views.decline),
    path("requests/<uuid:request_id>/verify-otp", views.verify_otp),
    path("requests/<uuid:request_id>/cancel", views.cancel),
]
