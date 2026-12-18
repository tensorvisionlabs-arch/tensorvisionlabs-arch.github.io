"""Level 4 Tug of War: the Level 3 match, coded in Python.

force = 6 x gear / wheel radius        speed = 12 x wheel radius / gear (cm/s)
Win when your force beats the rival (without slipping) and you pull the flag
30 cm before the referee's time limit.
"""

from __future__ import annotations

from lab import FORWARD, REVERSE, SECONDS, MSEC, CodeError, execute, namespace, rnd

NEED = 30
STAGES = [
    {"rival": 5, "time": 5, "grip": None},
    {"rival": 5.5, "time": 3, "grip": None},
    {"rival": 8, "time": 4, "grip": 10},
]


class Robot:
    def __init__(self):
        self.gear = None
        self.wheel = None
        self.t = 0.0
        self.driving_since = None
        self.driven = []  # (start, end) seconds

    def set_gear_ratio(self, gear):
        if self.driven or self.driving_since is not None:
            raise CodeError("Set the gears before the robot starts driving.")
        if gear not in (1, 2, 3, 5):
            raise CodeError(f"Your kit has 1:1, 1:2, 1:3 and 1:5 gears, so the gear ratio must be 1, 2, 3 or 5 (not {gear!r}).")
        self.gear = gear

    def set_wheel_radius(self, radius):
        if self.driven or self.driving_since is not None:
            raise CodeError("Put the wheels on before the robot starts driving.")
        if radius not in (2, 3):
            raise CodeError(f"Your kit has small (2 cm) and large (3 cm) wheels, so the radius must be 2 or 3 (not {radius!r}).")
        self.wheel = radius

    def drive(self, direction=FORWARD):
        if direction != FORWARD:
            raise CodeError("Drive FORWARD to pull the flag toward you.")
        if self.gear is None or self.wheel is None:
            raise CodeError("Call set_gear_ratio() and set_wheel_radius() before you drive.")
        if self.driving_since is None:
            self.driving_since = self.t

    def stop(self):
        if self.driving_since is not None:
            self.driven.append((self.driving_since, self.t))
            self.driving_since = None

    def wait(self, amount, unit=SECONDS):
        if unit not in (SECONDS, MSEC):
            raise CodeError("wait() takes SECONDS or MSEC.")
        if not isinstance(amount, (int, float)) or amount < 0:
            raise CodeError("wait() needs a time of 0 or more.")
        self.t += amount / 1000 if unit == MSEC else amount
        if self.t > 600:
            raise CodeError("Your program waited more than 10 minutes. The match is long over!")


class Drivetrain:
    def __init__(self, robot):
        self.drive = robot.drive
        self.stop = robot.stop


def run_stage(stage: int, code: str, seed: int) -> dict:
    L = STAGES[stage]
    bot = Robot()
    ns = namespace(
        set_gear_ratio=bot.set_gear_ratio, set_wheel_radius=bot.set_wheel_radius,
        drivetrain=Drivetrain(bot), wait=bot.wait,
        FORWARD=FORWARD, REVERSE=REVERSE, SECONDS=SECONDS, MSEC=MSEC,
    )
    execute(code, ns)
    bot.stop()  # the robot stops when the program ends
    if bot.gear is None or bot.wheel is None:
        raise CodeError("Call set_gear_ratio() and set_wheel_radius() so the robot has gears and wheels.")
    F = 6 * bot.gear / bot.wheel
    v = 12 * bot.wheel / bot.gear
    driven = sum(max(0.0, min(e, L["time"]) - min(s, L["time"])) for s, e in bot.driven)
    slips = L["grip"] is not None and F > L["grip"]
    strong = not slips and F > L["rival"]
    pulled = min(NEED, v * driven) if strong else 0.0
    ok = strong and v * driven >= NEED - 1e-9
    info = {"force": rnd(F, 2), "speed": rnd(v, 2), "gear": bot.gear, "wheel": bot.wheel, "driven": rnd(driven, 2)}

    # keyframes: rope = cm pulled toward you, spin = wheel angle
    end = max(1.5, min(L["time"], max([e for _, e in bot.driven], default=0)) + 0.4)
    frames = []
    steps = 30
    for i in range(steps + 1):
        t = end * i / steps
        on = sum(max(0.0, min(e, t, L["time"]) - min(s, t, L["time"])) for s, e in bot.driven)
        if slips:
            frames.append({"t": t, "rope": 0, "spin": on * 12, "slip": 1 if on > 0 else 0})
        elif not strong:
            frames.append({"t": t, "rope": -min(8, on * 3), "spin": on * 2, "slip": 0})
        else:
            frames.append({"t": t, "rope": min(NEED, v * on), "spin": on * v / 2, "slip": 0})

    if ok:
        msg = f"You win! Force {info['force']} beats {L['rival']}, and {info['speed']} cm/s x {rnd(driven, 2)} s = {rnd(v * driven)} cm."
    elif slips:
        msg = f"Too much force! {info['force']} is over the grip of {L['grip']}, so the wheels spin in place."
    elif not strong:
        msg = f"Too weak! Your force {info['force']} doesn't beat {L['rival']}. More gear reduction or smaller wheels means more force."
    elif driven < 1e-9:
        msg = "The robot never drove. Use drivetrain.drive(FORWARD), wait(...), then drivetrain.stop()."
    elif any(e > L["time"] for _, e in bot.driven):
        msg = f"Strong enough, but the referee stopped you at {L['time']} s. You pulled {rnd(pulled)} of 30 cm. You need more speed."
    else:
        msg = f"Strong enough! But {info['speed']} cm/s x {rnd(driven, 2)} s = {rnd(v * driven)} cm, short of 30. Drive longer, or go faster."
    return {"ok": ok, "msg": msg, "frames": frames, "info": info}
