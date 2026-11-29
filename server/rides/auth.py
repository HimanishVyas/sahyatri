from django.conf import settings
from django.core.exceptions import ValidationError
from rest_framework import authentication, exceptions, permissions

from .models import User


class DevHeaderAuthentication(authentication.BaseAuthentication):
    """
    DEV-ONLY: the caller says who they are in the x-user-id header.
    Replace with phone-OTP login + sessions before any real pilot.
    """

    def authenticate(self, request):
        if not settings.DEV_AUTH:
            return None
        user_id = request.headers.get("x-user-id")
        if not user_id:
            return None
        try:
            user = User.objects.get(pk=user_id)
        except (User.DoesNotExist, ValidationError, ValueError):
            raise exceptions.AuthenticationFailed("Unknown user. Send x-user-id.")
        return (user, None)

    def authenticate_header(self, request):
        return "x-user-id"


class IsVerified(permissions.BasePermission):
    message = "Finish verification first."

    def has_permission(self, request, view):
        if not request.user:
            raise exceptions.NotAuthenticated("Unknown user. Send x-user-id.")
        return request.user.verified
