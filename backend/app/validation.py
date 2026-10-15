import re
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from flask import request

from .errors import APIError


def integer(value, minimum=1, maximum=18446744073709551615):
    if isinstance(value, bool) or not isinstance(value, int) or not minimum <= value <= maximum:
        raise ValueError("must be an integer within the permitted range")
    return value


def text(value, maximum, nullable=False):
    if value is None and nullable:
        return None
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > maximum:
        raise ValueError("must be nonblank text within the permitted length")
    return value.strip()


def email(value):
    value = text(value, 254, True)
    if value is not None and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
        raise ValueError("must be an email address")
    return value


def money(value, maximum="9999999999999999.99"):
    if isinstance(value, bool) or not isinstance(value, (str, int)):
        raise ValueError("must be an exact decimal string, not a JSON float")
    try:
        result = Decimal(value)
        if not result.is_finite() or result <= 0 or result > Decimal(maximum) or result != result.quantize(Decimal("0.01")):
            raise ValueError("must be positive money with at most two decimal places")
        return result.quantize(Decimal("0.01"))
    except InvalidOperation as error:
        raise ValueError("invalid decimal amount") from error


def timestamp(value):
    if not isinstance(value, str):
        raise ValueError("must be an ISO local timestamp")
    result = datetime.fromisoformat(value)
    if result.tzinfo is not None or result.microsecond or not 1000 <= result.year <= 9999:
        raise ValueError("use whole-second local Europe/Istanbul timestamps without an offset")
    return result


def day(value):
    result = date.fromisoformat(value)
    if result.year < 1000:
        raise ValueError("date out of database range")
    return result


def choice(*values):
    def validate(value):
        if value not in values:
            raise ValueError("must be one of " + ", ".join(map(str, values)))
        return value
    return validate


def boolean(value):
    if not isinstance(value, bool):
        raise ValueError("must be a JSON boolean")
    return int(value)


_REQUEST_JSON = object()


def body(fields, required=(), defaults=None, partial=False, payload=_REQUEST_JSON):
    data = request.get_json() if payload is _REQUEST_JSON else payload
    if not isinstance(data, dict):
        raise APIError("JSON object required")
    unknown = set(data) - set(fields)
    if unknown:
        raise APIError("Unknown fields: " + ", ".join(sorted(unknown)))
    if partial and not data:
        raise APIError("At least one update field is required")
    if not partial:
        missing = set(required) - set(data)
        if missing:
            raise APIError("Missing fields: " + ", ".join(sorted(missing)))
        data = {**(defaults or {}), **data}
    result = {}
    for key, value in data.items():
        try:
            result[key] = fields[key](value)
        except (ValueError, TypeError, OverflowError) as error:
            raise APIError(f"{key}: {error}") from error
    return result


def page():
    try:
        limit = int(request.args.get("limit", "100"))
        offset = int(request.args.get("offset", "0"))
        if not 1 <= limit <= 500 or not 0 <= offset <= 1000000:
            raise ValueError()
        return limit, offset
    except ValueError as error:
        raise APIError("Invalid limit or offset") from error
