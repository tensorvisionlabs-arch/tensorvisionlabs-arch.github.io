"""Level 4 Precise Driving: the Level 3 course, coded in Python.

The field is a 6 x 6 grid. x grows to the right, y grows down, heading 0 is up.
Courses 2 and 3 count distance in wheel turns: one turn rolls pi x wheel diameter.
"""

from __future__ import annotations

import math

from lab import FORWARD, REVERSE, LEFT, RIGHT, MM, TURNS, DEGREES, CodeError, Stop, execute, namespace, rnd

G = 6
STAGES = [
    {"cell": 200, "wheel": None, "start": (0, 5), "goal": (2, 2), "rocks": []},
    {"cell": 200, "wheel": 64, "start": (0, 5), "goal": (3, 1), "rocks": []},
    {"cell": 250, "wheel": 80, "start": (0, 5), "goal": (3, 2), "rocks": [(0, 3), (0, 2), (1, 2), (2, 4), (3, 4), (3, 3)]},
]
SPEED = 300.0   # mm per second, for the animation clock
TURN_RATE = 180.0  # degrees per second
HALF = 70.0     # half the robot's width, for hitting rocks


class Bot:
    def __init__(self, L):
        self.L = L
        c = L["cell"]
        self.x, self.y = (L["start"][0] + 0.5) * c, (L["start"][1] + 0.5) * c
        self.h = 0.0
        self.t = 0.0
        self.hit = False
        self.frames = [self.frame()]

    def frame(self):
        return {"t": rnd(self.t, 3), "x": rnd(self.x), "y": rnd(self.y), "h": rnd(self.h, 2), "hit": 1 if self.hit else 0}

    def mm(self, amount, unit):
        L = self.L
        if not isinstance(amount, (int, float)) or isinstance(amount, bool):
            raise CodeError(f"drive_for() needs a number for the distance, not {amount!r}.")
        if unit == MM:
            if L["wheel"]:
                raise CodeError("On this course the motors only count wheel TURNS. Convert mm to turns with your mm_to_turns() function.")
            return float(amount)
        if unit == TURNS:
            if not L["wheel"]:
                raise CodeError("This course doesn't tell you the wheel size, so drive in MM.")
            return float(amount) * math.pi * L["wheel"]
        raise CodeError("drive_for() takes MM or TURNS as its unit.")

    def drive_for(self, direction, amount, unit=MM, *args, **kwargs):
        if direction not in (FORWARD, REVERSE):
            raise CodeError("drive_for() starts with FORWARD or REVERSE.")
        if self.hit:
            return
        d = self.mm(amount, unit) * (1 if direction == FORWARD else -1)
        n = max(1, int(abs(d) // 5))
        sx, sy = math.sin(math.radians(self.h)) * d / n, -math.cos(math.radians(self.h)) * d / n
        for _ in range(n):
            self.x += sx
            self.y += sy
            self.t += abs(d) / n / SPEED
            self.check()
            if self.hit:
                break
        self.frames.append(self.frame())

    def turn_for(self, direction, amount, unit=DEGREES, *args, **kwargs):
        if direction not in (LEFT, RIGHT):
            raise CodeError("turn_for() starts with LEFT or RIGHT.")
        if unit != DEGREES:
            raise CodeError("turn_for() takes DEGREES as its unit.")
        if not isinstance(amount, (int, float)) or isinstance(amount, bool):
            raise CodeError(f"turn_for() needs a number of degrees, not {amount!r}.")
        if self.hit:
            return
        self.h += amount if direction == RIGHT else -amount
        self.t += abs(amount) / TURN_RATE
        self.frames.append(self.frame())

    def check(self):
        L, c = self.L, self.L["cell"]
        gx, gy = (L["goal"][0] + 0.5) * c, (L["goal"][1] + 0.5) * c
        if math.hypot(self.x - gx, self.y - gy) <= 0.25 * c:
            self.hit = True
            return
        if not (-40 <= self.x <= G * c + 40 and -40 <= self.y <= G * c + 40):
            self.frames.append(self.frame())
            raise Stop("The robot drove off the field!")
        for rx, ry in L["rocks"]:
            if rx * c - HALF < self.x < (rx + 1) * c + HALF and ry * c - HALF < self.y < (ry + 1) * c + HALF:
                self.frames.append(self.frame())
                raise Stop("Crunch! The robot bumped into a rock.")


class Drivetrain:
    def __init__(self, bot):
        self.drive_for = bot.drive_for
        self.turn_for = bot.turn_for


def check_function(ns, wheel):
    fn = ns.get("mm_to_turns")
    if not callable(fn):
        raise CodeError("This course needs a function called mm_to_turns(mm). Did you delete or rename it?")
    want = 1000 / (math.pi * wheel)
    got = fn(1000)
    if not isinstance(got, (int, float)) or isinstance(got, bool):
        raise CodeError(f"mm_to_turns(1000) should give a number of turns, but it gave {got!r}. Did you forget return?")
    if abs(got - want) > want * 0.005:
        return f"Your mm_to_turns(1000) gives {rnd(got, 3)} turns, but a {wheel} mm wheel needs {rnd(want, 3)}. One turn rolls pi x {wheel} mm."
    return None


def run_stage(stage: int, code: str, seed: int) -> dict:
    L = STAGES[stage]
    bot = Bot(L)
    ns = namespace(drivetrain=Drivetrain(bot), FORWARD=FORWARD, REVERSE=REVERSE, LEFT=LEFT, RIGHT=RIGHT, MM=MM, TURNS=TURNS, DEGREES=DEGREES)
    info = {}
    try:
        execute(code, ns)
    except Stop as stop:
        return {"ok": False, "msg": str(stop), "frames": bot.frames}
    if L["wheel"]:
        problem = check_function(ns, L["wheel"])
        if problem:
            return {"ok": False, "msg": problem, "frames": bot.frames}
        info["turns_per_1000mm"] = rnd(ns["mm_to_turns"](1000), 3)
    c = L["cell"]
    if bot.hit:
        return {"ok": True, "msg": "Crash! Right on the cube.", "frames": bot.frames, "info": info}
    off = math.hypot(bot.x - (L["goal"][0] + 0.5) * c, bot.y - (L["goal"][1] + 0.5) * c)
    return {"ok": False, "msg": f"Missed by about {round(off)} mm. Each square is {c} mm. Check each distance and turn.", "frames": bot.frames, "info": info}
