"""
Fuel-cost sharing, not fares.

The suggested share is the trip's fuel cost split equally between the owner and every
free seat, rounded up to the next ₹5. It is also the cap: an owner can ask less (or
nothing) but never more, so even a full car only covers its fuel and the owner
always pays their own part. That keeps it cost-sharing, not "hire or reward".
"""

import math

from django.conf import settings


def fuel_cost(distance_m: float, vehicle: str) -> float:
    """Rupees of fuel for the trip."""
    return distance_m / 1000 * settings.FUEL_COST_PER_KM[vehicle]


def suggested_share(distance_m: float, vehicle: str, seats: int) -> int:
    """Per-seat share in whole rupees: fuel cost / (seats + owner), rounded up to ₹5."""
    share = fuel_cost(distance_m, vehicle) / (seats + 1)
    return int(math.ceil(share / 5) * 5) if share > 0 else 0
