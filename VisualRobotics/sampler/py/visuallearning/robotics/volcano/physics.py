"""Volcano Hill Climber physics: speed vs. torque on a ramp.

A small robot drives up a ramp. The player picks a gear ratio:

* "Rabbit" gears (ratio < 1) spin the wheels fast but give little push.
* "Turtle" gears (ratio > 1) are slow but push hard.

On a steep ramp, Rabbit gears can't push hard enough, so the robot stalls
and slides back. Turtle gears climb, just slowly.

Everything here is plain Python (standard library only) and returns plain
dicts and lists, so the same code runs in Colab, in the browser through
Pyodide, and inside the FastAPI server.

Units are SI: metres, seconds, kilograms, newtons, radians inside the maths.
Angles in the public API are in degrees because that is what kids see.
"""

from __future__ import annotations

import math
from dataclasses import asdict, dataclass, replace

G = 9.81  # gravity, m/s^2
MIN_CLIMB_SPEED_MS = 0.08  # slower than this and the robot never really gets up (it crawls, then gives up)

# Named gear presets used by the sampler buttons and exercises.
# ratio = driven teeth / driving teeth. Above 1 = more torque, less speed.
GEAR_PRESETS = {
    "rabbit": {"driving_teeth": 36, "driven_teeth": 12},  # 1:3 -> ratio 1/3
    "balanced": {"driving_teeth": 24, "driven_teeth": 24},  # 1:1
    "turtle": {"driving_teeth": 12, "driven_teeth": 36},  # 3:1 -> ratio 3
}


@dataclass(frozen=True)
class Robot:
    """A simple drive-train model, loosely based on a small classroom robot.

    The motor follows a straight-line torque-speed curve: full torque when
    stalled, zero torque at free speed.
    """

    mass_kg: float = 1.2
    wheel_radius_m: float = 0.032
    motors: int = 2
    # Tuned so each gear has a job: Rabbit wins up to about 7 degrees, Balanced wins from
    # about 8 to 25 degrees and stalls above that, and only Turtle climbs the steep (30°+) volcano.
    stall_torque_nm: float = 0.115  # per motor
    free_speed_rpm: float = 200.0  # per motor, unloaded
    gear_efficiency: float = 0.85
    rolling_resistance: float = 0.03  # rolling resistance coefficient
    tire_grip: float = 0.9  # friction coefficient between tire and ramp

    def to_dict(self) -> dict:
        return asdict(self)


DEFAULT_ROBOT = Robot()


def gear_ratio(driving_teeth: int, driven_teeth: int) -> float:
    """Return the torque multiplier of a gear pair (driven / driving)."""
    if driving_teeth <= 0 or driven_teeth <= 0:
        raise ValueError("Gear teeth must be positive whole numbers.")
    return driven_teeth / driving_teeth


def preset_ratio(name: str) -> float:
    """Gear ratio for a named preset ("rabbit", "balanced", "turtle")."""
    try:
        p = GEAR_PRESETS[name]
    except KeyError:
        raise ValueError(f"Unknown gear preset {name!r}. Try one of {sorted(GEAR_PRESETS)}.")
    return gear_ratio(p["driving_teeth"], p["driven_teeth"])


def _check_inputs(slope_deg: float, ratio: float) -> None:
    if not 0 <= slope_deg < 90:
        raise ValueError("Slope must be between 0 and 90 degrees.")
    if ratio <= 0:
        raise ValueError("Gear ratio must be positive.")


def uphill_resistance_n(slope_deg: float, robot: Robot = DEFAULT_ROBOT) -> float:
    """Force (N) needed to keep moving up the ramp: gravity plus rolling drag."""
    a = math.radians(slope_deg)
    weight = robot.mass_kg * G
    return weight * math.sin(a) + robot.rolling_resistance * weight * math.cos(a)


def max_grip_n(slope_deg: float, robot: Robot = DEFAULT_ROBOT) -> float:
    """Most force (N) the tires can push with before they slip."""
    a = math.radians(slope_deg)
    return robot.tire_grip * robot.mass_kg * G * math.cos(a)


def stall_push_n(ratio: float, robot: Robot = DEFAULT_ROBOT) -> float:
    """Push (N) at the wheels when the motors are stalled (their strongest)."""
    wheel_torque = robot.motors * robot.stall_torque_nm * ratio * robot.gear_efficiency
    return wheel_torque / robot.wheel_radius_m


def top_speed_ms(ratio: float, robot: Robot = DEFAULT_ROBOT) -> float:
    """Speed (m/s) on flat ground with no load: free speed through the gears."""
    wheel_rad_s = robot.free_speed_rpm * 2 * math.pi / 60 / ratio
    return wheel_rad_s * robot.wheel_radius_m


def drive_force_n(speed_ms: float, ratio: float, robot: Robot = DEFAULT_ROBOT) -> float:
    """Motor push (N) at a given forward speed, before tire grip limits it."""
    v_free = top_speed_ms(ratio, robot)
    frac = max(0.0, 1.0 - max(speed_ms, 0.0) / v_free)
    return stall_push_n(ratio, robot) * frac


def climb_outcome(slope_deg: float, ratio: float, robot: Robot = DEFAULT_ROBOT) -> dict:
    """Predict what happens, without running a simulation.

    Returns a dict with:
      result: "climbs", "stalls" (not enough push, slides back) or
              "slips" (tires can't grip the slope, whatever the gears)
      speed_ms: steady climbing speed (0 unless it climbs)
      need_n, push_n, grip_n: the three forces, for graphs and explanations
      message: one kid-friendly sentence
    """
    _check_inputs(slope_deg, ratio)
    need = uphill_resistance_n(slope_deg, robot)
    push = stall_push_n(ratio, robot)
    grip = max_grip_n(slope_deg, robot)

    steady = top_speed_ms(ratio, robot) * (1.0 - need / push) if push > need else 0.0
    if grip <= need:
        result, speed = "slips", 0.0
        message = "Too steep! The tires can't grip, so it slides back in any gear."
    elif steady < MIN_CLIMB_SPEED_MS:
        result, speed = "stalls", 0.0
        message = "Not enough torque! The motors stall and the robot slides back. Try more Turtle."
    else:
        # Steady speed where motor push equals what the hill needs.
        result, speed = "climbs", steady
        message = "It climbs! " + (
            "Fast and strong." if speed > 0.25 else "Slow and steady, like a turtle."
        )

    return {
        "result": result,
        "speed_ms": speed,
        "need_n": need,
        "push_n": push,
        "grip_n": grip,
        "slope_deg": slope_deg,
        "ratio": ratio,
        "message": message,
    }


def best_ratio(slope_deg: float, ratios, robot: Robot = DEFAULT_ROBOT):
    """Of the given ratios, the one that climbs fastest, or None if none climb."""
    best, best_speed = None, 0.0
    for r in ratios:
        out = climb_outcome(slope_deg, r, robot)
        if out["result"] == "climbs" and out["speed_ms"] > best_speed:
            best, best_speed = r, out["speed_ms"]
    return best


def simulate_climb(
    slope_deg: float,
    ratio: float,
    ramp_length_m: float = 1.5,
    robot: Robot = DEFAULT_ROBOT,
    dt: float = 0.02,
    max_time_s: float = 30.0,
    start_speed_ms: float = 0.0,
) -> dict:
    """Step the robot up the ramp over time, for animation and graphs.

    The robot starts at the bottom, at rest or rolling in at start_speed_ms
    (a rolling start makes a stalled robot visibly roll up a little, then
    slide back, which reads better in an animation). Each step:
      push = motor force at this speed, capped by tire grip
      acceleration = (push - gravity - rolling drag) / mass
    If it is moving backwards the motors still push, but it slides.

    Returns {"frames": [{"t", "x", "v"}...], "result", "time_s", "outcome"}.
    "result" is "climbs" if it reached the top, else the predicted outcome.
    "x" is distance up the ramp in metres (never below 0: it stops at the base).
    """
    _check_inputs(slope_deg, ratio)
    if ramp_length_m <= 0:
        raise ValueError("Ramp length must be positive.")

    a = math.radians(slope_deg)
    weight = robot.mass_kg * G
    grip = max_grip_n(slope_deg, robot)
    roll = robot.rolling_resistance * weight * math.cos(a)

    t, x, v = 0.0, 0.0, float(start_speed_ms)
    frames = [{"t": 0.0, "x": 0.0, "v": v}]
    reached_top = False
    stuck_steps = 0
    f_stall = stall_push_n(ratio, robot)
    v_free = top_speed_ms(ratio, robot)
    m = robot.mass_kg
    while t < max_time_s:
        drag = roll if v >= 0 else -roll
        resist = weight * math.sin(a) + drag
        if drive_force_n(v, ratio, robot) >= grip:
            # Tires at their grip limit: constant push.
            v += (grip - resist) / m * dt
        else:
            # Motor push falls as speed rises. Solve that part implicitly so
            # strong (Turtle) gears don't make the step unstable.
            v_new = (v + dt / m * (f_stall - resist)) / (1 + dt * f_stall / (m * v_free))
            if v_new < 0:  # sliding back: the motor is past stall, push stays at stall
                v_new = v + (min(f_stall, grip) - resist) / m * dt
            v = v_new
        x += v * dt
        t += dt
        if x <= 0.0 and v < 0:
            x, v = 0.0, 0.0
            stuck_steps += 1
        if x >= ramp_length_m:
            x, reached_top = ramp_length_m, True
        frames.append({"t": round(t, 4), "x": x, "v": v})
        if reached_top or stuck_steps > 25:
            break

    outcome = climb_outcome(slope_deg, ratio, robot)
    return {
        "frames": frames,
        "result": "climbs" if reached_top else outcome["result"],
        "time_s": round(t, 2) if reached_top else None,
        "ramp_length_m": ramp_length_m,
        "outcome": outcome,
    }


def robot_with(**changes) -> Robot:
    """A copy of the default robot with some values changed, e.g. mass_kg=2."""
    return replace(DEFAULT_ROBOT, **changes)
