from rest_framework import exceptions
from rest_framework.views import exception_handler as drf_handler


class Conflict(exceptions.APIException):
    status_code = 409
    default_detail = "Conflict"


class Locked(exceptions.APIException):
    status_code = 423
    default_detail = "Locked"


def _flatten(detail, path=""):
    if isinstance(detail, dict):
        for k, v in detail.items():
            key = "" if k == "non_field_errors" else str(k)
            yield from _flatten(v, f"{path}.{key}".strip(".") if key else path)
    elif isinstance(detail, list):
        for v in detail:
            yield from _flatten(v, path)
    else:
        yield {"path": path, "message": str(detail)}


def exception_handler(exc, context):
    """Same error shape as before: {"error": "..."} or {"error": "Invalid input", "issues": [...]}."""
    response = drf_handler(exc, context)
    if response is None:
        return None
    if isinstance(exc, exceptions.ValidationError):
        response.data = {"error": "Invalid input", "issues": list(_flatten(exc.detail))}
    elif isinstance(exc, exceptions.ParseError):
        response.data = {"error": "Malformed JSON"}
    else:
        detail = getattr(exc, "detail", str(exc))
        response.data = {"error": str(detail)}
    return response
