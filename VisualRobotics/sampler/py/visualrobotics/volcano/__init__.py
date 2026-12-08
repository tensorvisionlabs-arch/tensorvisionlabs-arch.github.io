"""Volcano Hill Climber: speed vs. torque (Tier 1 social demo module)."""

from .physics import (  # noqa: F401
    DEFAULT_ROBOT,
    GEAR_PRESETS,
    Robot,
    best_ratio,
    climb_outcome,
    gear_ratio,
    preset_ratio,
    robot_with,
    simulate_climb,
)
from .exercises import GENERATORS, TIERS, kinds_for_tier, make_exercise, make_set, tier_for_age  # noqa: F401
