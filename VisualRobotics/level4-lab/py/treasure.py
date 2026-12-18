"""Level 4 Treasure Hunt: the Level 3 hunt, coded in Python.

The robot drives along a 900 mm lane. Its color sensor sees a cube when the
sensor is within 25 mm of the cube's middle (the cube is 50 mm wide), and the
claw only grabs a cube when the robot is within 12 mm of its middle.
After the robot turns right it drives "down", away from the lane, toward the goal.
"""

from __future__ import annotations

import contextlib
import io
import math
import random

from lab import (FORWARD, REVERSE, LEFT, RIGHT, MM, DEGREES, SECONDS, MSEC, RED, BLUE, YELLOW, NONE,
                 CodeError, Stop, execute, namespace, rnd)

LANE = 900
SEE, GRAB, GOAL_TOL = 25, 12, 30
STEP_SPEED, DRIVE_SPEED = 250.0, 100.0  # mm/s: drive_for() moves, and drive() cruising speed


def layout(stage: int, seed: int) -> dict:
    rng = random.Random(seed)
    if stage == 0:
        return {"cubes": [(300, RED)], "down": 300}
    if stage == 1:
        red = rng.choice(range(300, 801, 50))
        blue = rng.choice(range(100, red - 99, 50))
        return {"cubes": [(blue, BLUE), (red, RED)], "down": red // 2}
    red = rng.randint(320, 780)
    while red % 25 == 0:
        red = rng.randint(320, 780)
    yellow = rng.randint(120, red - 110)
    return {"cubes": [(yellow, YELLOW), (red, RED)], "down": 300}


class Bot:
    def __init__(self, scene):
        self.scene = scene
        self.cubes = [{"x": float(x), "y": 0.0, "col": col, "on_lane": True} for x, col in scene["cubes"]]
        self.x = self.y = self.h = self.t = 0.0
        self.v = 0.0
        self.closed = False
        self.carry = None
        self.drops = []
        self.spins = 0
        self.miss = None
        self.frames = []
        self.snap()

    def snap(self):
        self.frames.append({"t": rnd(self.t, 3), "x": rnd(self.x), "y": rnd(self.y), "h": rnd(self.h, 1),
                            "claw": 1 if self.closed else 0, "carry": -1 if self.carry is None else self.carry})

    def advance(self, dist):
        self.x += math.cos(math.radians(self.h)) * dist
        self.y += math.sin(math.radians(self.h)) * dist
        if self.carry is not None:
            self.cubes[self.carry]["x"], self.cubes[self.carry]["y"] = self.x, self.y
        if self.x > LANE + 40 or self.y > 520 or self.x < -60 or self.y < -60:
            self.snap()
            raise Stop("Oops! The robot drove off the table.")

    def tick_time(self, dt):
        self.t += dt
        if self.t > 60:
            self.snap()
            raise Stop("Time's up! The hunt lasts 60 seconds.")

    # --- drivetrain ---
    def drive_for(self, direction, amount, unit=MM, *a, **k):
        if direction not in (FORWARD, REVERSE):
            raise CodeError("drive_for() starts with FORWARD or REVERSE.")
        if unit != MM:
            raise CodeError("drive_for() takes MM as its unit here.")
        if not isinstance(amount, (int, float)) or isinstance(amount, bool) or amount < 0:
            raise CodeError(f"drive_for() needs a distance of 0 mm or more, not {amount!r}.")
        self.v = 0.0
        d = float(amount) * (1 if direction == FORWARD else -1)
        n = max(1, int(abs(d) // 5))
        for _ in range(n):
            self.advance(d / n)
            self.tick_time(abs(d) / n / STEP_SPEED)
        self.spins = 0
        self.snap()

    def turn_for(self, direction, amount, unit=DEGREES, *a, **k):
        if direction not in (LEFT, RIGHT) or unit != DEGREES:
            raise CodeError("turn_for() looks like turn_for(RIGHT, 90, DEGREES).")
        self.v = 0.0
        self.h += amount if direction == RIGHT else -amount
        self.tick_time(abs(amount) / 180)
        self.snap()

    def drive(self, direction=FORWARD, *a, **k):
        if direction not in (FORWARD, REVERSE):
            raise CodeError("drive() takes FORWARD or REVERSE.")
        self.v = DRIVE_SPEED * (1 if direction == FORWARD else -1)
        self.spins = 0
        self.snap()

    def stop(self, *a, **k):
        self.v = 0.0
        self.snap()

    def wait(self, amount, unit=SECONDS):
        if unit not in (SECONDS, MSEC):
            raise CodeError("wait() takes SECONDS or MSEC.")
        if not isinstance(amount, (int, float)) or isinstance(amount, bool) or amount < 0:
            raise CodeError("wait() needs a time of 0 or more.")
        total = amount / 1000 if unit == MSEC else float(amount)
        steps = max(1, int(total / 0.005))
        last = self.t
        for _ in range(steps):
            if self.v:
                self.advance(self.v * total / steps)
            self.tick_time(total / steps)
            if self.t - last >= 0.1:
                self.snap()
                last = self.t
        self.spins = 0
        self.snap()

    # --- sensor and claw ---
    def color(self):
        self.spins += 1
        if self.spins > 20000:
            self.snap()
            raise Stop("The loop checks the sensor over and over, but the robot isn't moving. Start driving, or drive a step inside the loop.")
        if abs(self.y) > 5 or abs(math.remainder(self.h, 360)) > 5:
            return NONE
        for c in self.cubes:
            if c["on_lane"] and abs(c["x"] - self.x) <= SEE:
                return c["col"]
        return NONE

    def close(self, *a, **k):
        self.closed = True
        if self.carry is None:
            for i, c in enumerate(self.cubes):
                if c["on_lane"] and abs(c["x"] - self.x) <= GRAB and abs(self.y) < 5:
                    self.carry = i
                    c["on_lane"] = False
                    break
            else:
                near = [abs(c["x"] - self.x) for c in self.cubes if c["on_lane"]] if abs(self.y) < 5 else []
                self.miss = min(near) if near else None
        self.tick_time(0.3)
        self.snap()

    def open(self, *a, **k):
        self.closed = False
        if self.carry is not None:
            c = self.cubes[self.carry]
            c["x"], c["y"] = self.x, self.y
            self.drops.append({"i": self.carry, "x": rnd(self.x), "y": rnd(self.y), "t": rnd(self.t + 0.15, 3)})
            self.carry = None
        self.tick_time(0.3)
        self.snap()


class Part:
    def __init__(self, **fns):
        self.__dict__.update(fns)


def run_stage(stage: int, code: str, seed: int) -> dict:
    out = play(stage, code, seed)
    if out["ok"] and stage > 0:
        # The cubes move every run, so test the code on two more layouts too.
        for extra in (1, 2):
            with contextlib.redirect_stdout(io.StringIO()):
                check = play(stage, code, seed + extra * 7919)
            if not check["ok"]:
                red = check["info"]["red_at_mm"]
                out["ok"] = False
                out["msg"] = (f"It worked this time! But on test run {extra + 1} the red cube was at {red} mm and the code failed: "
                              f"{check['msg']} Make it work for any spot.")
                break
        else:
            out["msg"] += " It also passed 2 more test runs with the cubes in new spots."
    return out


def play(stage: int, code: str, seed: int) -> dict:
    scene = layout(stage, seed)
    bot = Bot(scene)
    red_i = next(i for i, (_, col) in enumerate(scene["cubes"]) if col == RED)
    red_x = scene["cubes"][red_i][0]
    out = {"frames": bot.frames, "scene": {"cubes": [[x, c] for x, c in scene["cubes"]], "goal": [red_x, scene["down"]]}, "drops": bot.drops,
           "info": {"red_at_mm": red_x, "goal_down_mm": scene["down"]}}
    ns = namespace(
        drivetrain=Part(drive_for=bot.drive_for, turn_for=bot.turn_for, drive=bot.drive, stop=bot.stop),
        optical=Part(color=bot.color), claw=Part(open=bot.open, close=bot.close), wait=bot.wait,
        FORWARD=FORWARD, REVERSE=REVERSE, LEFT=LEFT, RIGHT=RIGHT, MM=MM, DEGREES=DEGREES, SECONDS=SECONDS, MSEC=MSEC,
        RED=RED, BLUE=BLUE, YELLOW=YELLOW, NONE=NONE,
    )
    try:
        execute(code, ns)
    except Stop as stop:
        return {**out, "ok": False, "msg": str(stop)}
    bot.snap()
    red_drop = next((d for d in bot.drops if d["i"] == red_i), None)
    wrong = next((d for d in bot.drops if d["i"] != red_i), None)
    if red_drop and abs(red_drop["x"] - red_x) <= GOAL_TOL and abs(red_drop["y"] - scene["down"]) <= GOAL_TOL:
        return {**out, "ok": True, "msg": f"Treasure delivered! The red cube was at {red_x} mm and the goal was {scene['down']} mm down."}
    if wrong:
        return {**out, "ok": False, "msg": f"That's a {scene['cubes'][wrong['i']][1]} cube! The loop stopped on the wrong color."}
    if red_drop:
        return {**out, "ok": False, "msg": f"Got the red cube, but it landed {round(red_drop['y'])} mm down. The goal is {scene['down']} mm down."}
    if bot.carry is not None:
        return {**out, "ok": False, "msg": "The robot is still holding the cube. Open the claw at the goal."}
    if bot.miss is not None and bot.miss <= SEE:
        return {**out, "ok": False, "msg": f"The claw closed {round(bot.miss)} mm from the cube's middle and only caught its edge. Get within {GRAB} mm."}
    if not any(f["claw"] for f in bot.frames):
        return {**out, "ok": False, "msg": "The claw never closed. Use claw.close() when the robot reaches the red cube."}
    return {**out, "ok": False, "msg": "The claw closed on thin air. Stop right at the red cube before you close the claw."}
