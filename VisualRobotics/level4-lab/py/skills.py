"""Level 4 Autonomous Skills: the Unit 3 capstone.

Students bring together their own control functions, VEXcode IQ (2nd gen) style:

Stage 1: drive_pid(distance) and turn_to(target) on a robot with a tired
battery, so timed moves fall short. Tested on a drive, turn, drive, turn route.
Stage 2: lift_to(angle) for an arm carrying a cube. The arm is geared 1:5, so
arm angle = arm_motor.position(DEGREES) / 5. Gravity makes P alone sag, the
I term fixes it, and after a settle time the motor stops in HOLD mode so the
arm stays put. Tested on three lifts in a row.
Stage 3: the skills run. `from my_robot import drive_pid, turn_to, lift_to`
brings in the functions that passed Stages 1 and 2 (the page sends them in
lab.LIBRARY), and the student writes the mission: drive to the cube, lower the
arm, grab, lift, turn, drive up to the barrier, and drop the cube over it.

The arm model is the same one as Arm Lift PID: gravity pulls hardest when the
arm is level (cos of the angle), with friction in the joint.
"""

from __future__ import annotations

import math
import sys
import types

import lab
from iqbot import Bot, Motor, PERCENT, BRAKE, COAST, HOLD, _num
from lab import CodeError, Stop, FORWARD, REVERSE, DEGREES, TURNS, MSEC, SECONDS, execute, namespace, rnd, user_function

GEAR = 5             # arm motor turns 5 times for each arm turn (12-tooth to 60-tooth)
ARM_ACCEL = 60.0     # deg/s^2 per % power, as in Arm Lift PID
ARM_DAMP = 10.0      # 1/s friction in the joint
BRAKE_DAMP = 80.0    # BRAKE mode resists motion but doesn't hold against gravity
HOLD_EMPTY, HOLD_CUBE = 25.0, 50.0   # % power gravity takes at level, empty and with the cube
CLAW_SPEED = 300.0   # claw motor degrees per second at 100 %
REACH = 140.0        # mm from the robot's middle to the claw
CUBE = (500.0, 0.0)  # where the cube waits: 360 mm ahead of the claw at the start
BARRIER_Y = 250.0    # the barrier's near face, across the robot's path after the turn
GOAL_Y = (110.0, 148.0)  # robot middle between these when it drops the cube over the barrier
STAGES = [
    {"seconds": 20, "route": [("drive", 600), ("turn", 90), ("drive", 300), ("turn", 0)], "tol_mm": 15, "tol_deg": 2, "strength": (0.8, 0.77)},
    {"seconds": 12, "lifts": [30, 55, 80], "tol": 2, "overshoot": 8, "max_swing": 15},
    {"seconds": 25, "strength": (0.85, 0.82)},
]


class ArmMotor:
    """The arm's smart motor. position() counts motor degrees, so divide by GEAR for the arm angle."""

    def __init__(self, bot):
        self.bot = bot
        self.cmd = 0.0
        self.mode = BRAKE
        self.holding = True      # the run starts with the arm held where it is
        self.zero = 0.0
        self.stop_speed = 0.0    # how fast the arm was swinging when it was last stopped

    def spin(self, direction=FORWARD, velocity=50, units=PERCENT, *a, **k):
        self.bot.touch()
        if direction not in (FORWARD, REVERSE):
            raise CodeError("arm_motor.spin() starts with FORWARD or REVERSE.")
        p = max(-100.0, min(100.0, _num(velocity, "arm_motor.spin(FORWARD, velocity, PERCENT)")))
        self.cmd = p if direction == FORWARD else -p
        self.holding = False

    def stop(self, mode=None, *a, **k):
        self.bot.touch()
        m = mode or self.mode
        if m not in (BRAKE, COAST, HOLD):
            raise CodeError("arm_motor.stop() takes BRAKE, COAST or HOLD.")
        self.cmd = 0.0
        self.stopped_mode = m
        self.stop_speed = 0.0 if self.holding else abs(self.bot.arm_w)
        self.holding = m == HOLD
        if self.holding:
            self.bot.arm_w = 0.0

    def set_stopping(self, mode=BRAKE, *a, **k):
        if mode not in (BRAKE, COAST, HOLD):
            raise CodeError("set_stopping() takes BRAKE, COAST or HOLD.")
        self.mode = mode

    def position(self, units=DEGREES):
        self.bot.touch()
        deg = self.bot.arm_a * GEAR - self.zero
        if units == TURNS:
            return round(deg / 360, 4)
        if units == DEGREES:
            return round(deg + self.bot.rng.gauss(0, 0.3), 1)
        raise CodeError("position() takes DEGREES or TURNS.")

    def set_position(self, value=0, units=DEGREES):
        self.bot.touch()
        self.zero = self.bot.arm_a * GEAR - _num(value, "set_position()")

    def velocity(self, units=PERCENT):
        self.bot.touch()
        return round(self.bot.arm_w, 1)


class ClawMotor:
    """The claw's motor: spin FORWARD to close (90 degrees is closed), REVERSE to open."""

    def __init__(self, bot):
        self.bot = bot
        self.cmd = 0.0

    def spin(self, direction=FORWARD, velocity=50, units=PERCENT, *a, **k):
        self.bot.touch()
        p = max(0.0, min(100.0, _num(velocity, "claw_motor.spin()")))
        self.cmd = p if direction == FORWARD else -p

    def stop(self, *a, **k):
        self.bot.touch()
        self.cmd = 0.0

    def spin_for(self, direction=FORWARD, amount=90, units=DEGREES, velocity=60, *a, **k):
        self.bot.touch()
        amt = abs(_num(amount, "claw_motor.spin_for()"))
        if units not in (DEGREES, TURNS):
            raise CodeError("claw_motor.spin_for() takes DEGREES or TURNS.")
        if units == TURNS:
            amt *= 360
        b = self.bot
        goal = b.claw + amt if direction == FORWARD else b.claw - amt
        goal = max(0.0, min(90.0, goal))
        self.spin(direction, velocity)
        guard = 0
        while abs(b.claw - goal) > 1 and guard < 400:
            b.step(0.01)
            guard += 1
        self.cmd = 0.0

    def position(self, units=DEGREES):
        self.bot.touch()
        return round(self.bot.claw, 1)

    def set_stopping(self, *a, **k):
        pass


class SkillsBot(Bot):
    def __init__(self, seed, *, arm=40.0, carrying=False, barrier=False, **kw):
        self.barrier = barrier
        self.arm_a, self.arm_w, self.arm_applied = arm, 0.0, 0.0
        self.claw = 0.0
        self.carrying = carrying
        self.cube = None if carrying else list(CUBE)
        self.dropped = None
        self.events = []
        self.hit = None
        self.arm = ArmMotor(self)
        self.claw_motor = ClawMotor(self)
        super().__init__(seed, extra_frame=lambda b: {"a": rnd(b.arm_a), "c": rnd(b.claw), "k": 1 if b.carrying else 0,
                                                      "cx": rnd(b.cube[0]) if b.cube else 0, "cy": rnd(b.cube[1]) if b.cube else 0}, **kw)

    def claw_point(self):
        h = math.radians(self.true_rot)
        return self.x + math.cos(h) * REACH, self.y + math.sin(h) * REACH

    def _tick(self, dt):
        super()._tick(dt)
        # arm
        load = HOLD_CUBE if self.carrying else HOLD_EMPTY
        self.arm_applied += (self.arm.cmd - self.arm_applied) * min(1.0, dt / 0.03)
        if self.arm.holding:
            self.arm_w = 0.0
        else:
            stopped = getattr(self.arm, "stopped_mode", None) if self.arm.cmd == 0 else None
            damp = BRAKE_DAMP if stopped == BRAKE else ARM_DAMP
            acc = ARM_ACCEL * (self.arm_applied - load * math.cos(math.radians(self.arm_a))) - damp * self.arm_w
            self.arm_w += acc * dt
            self.arm_a += self.arm_w * dt
            if self.arm_a < 0:
                self.arm_a, self.arm_w = 0.0, max(0.0, self.arm_w)
            if self.arm_a > 120:
                self.arm_a, self.arm_w = 120.0, min(0.0, self.arm_w)
        # claw
        before = self.claw
        self.claw = max(0.0, min(90.0, self.claw + self.claw_motor.cmd / 100 * CLAW_SPEED * dt))
        px, py = self.claw_point()
        if before < 60 <= self.claw and not self.carrying:
            if self.cube and math.hypot(px - self.cube[0], py - self.cube[1]) <= 25 and self.arm_a <= 8:
                self.carrying, self.cube = True, None
                self.events.append(("grab", self.t))
            else:
                self.events.append(("miss", self.t, rnd(math.hypot(px - CUBE[0], py - CUBE[1])) if self.cube else 0, rnd(self.arm_a)))
        if before >= 30 > self.claw and self.carrying:
            self.carrying = False
            over = self.true_rot > 80 and GOAL_Y[0] <= self.y <= GOAL_Y[1] and self.arm_a >= 70
            self.dropped = {"x": self.x, "y": self.y, "a": self.arm_a, "rot": self.true_rot, "goal": over}
            self.cube = [px, BARRIER_Y + 80] if over else [px, py]
            self.events.append(("drop", self.t))
        # the barrier, in the robot's path once it has turned toward it
        if self.barrier and self.y > 30 and self.true_rot > 45:
            front = self.y + 100
            if front > BARRIER_Y:
                self.y = BARRIER_Y - 100
                self.snap()
                raise Stop("Bonk! The robot drove into the barrier. Stop the drive before the front reaches it.")
            if self.carrying and front > BARRIER_Y - 60 and self.arm_a < 65:
                self.hit = rnd(self.arm_a)
                self.snap()
                raise Stop(f"Thunk! The cube hit the barrier: the arm was only at {rnd(self.arm_a)}°. Lift it to 80° before you drive up to the barrier.")

    def namespace(self, **extra):
        ns = super().namespace(arm_motor=self.arm, claw_motor=self.claw_motor, **extra)
        return ns


def load_library(ns):
    """Make `import my_robot` work: each passed stage's code runs in its own module namespace."""
    lib = list(getattr(lab, "LIBRARY", []) or [])
    mod = types.ModuleType("my_robot")
    for i, src in enumerate(lib):
        if not src or not src.strip():
            continue
        g = dict(ns)
        g["__name__"] = f"my_robot_stage{i + 1}"
        try:
            exec(compile(src, f"<Stage {i + 1} code>", "exec"), g)
        except Exception as exc:
            raise CodeError(f"Your Stage {i + 1} code didn't load into my_robot: {type(exc).__name__}: {exc}") from None
        for k, v in g.items():
            if not k.startswith("__") and k not in ns:
                setattr(mod, k, v)
    return mod, lib


def chart_drive(bot, marks, L):
    tr = bot.trace[::3]
    end = max(1.0, round(bot.t + 0.5))
    return {"x": [0, end], "y": [-100, 700], "xlabel": "time (s)", "ylabel": "mm / °", "xstep": 2,
            "hlines": [{"y": 0, "label": "", "color": "#9aa7b8"}, {"y": 90, "label": "90°", "color": "#319B51"}],
            "vlines": [{"x": rnd(t, 2), "label": lab_, "color": "#9b51e0"} for t, lab_ in marks],
            "series": [{"name": "x (mm)", "color": "#196bd0", "width": 3, "data": [[t, rnd(x)] for t, x, y, r, pl, pr in tr]},
                       {"name": "y (mm)", "color": "#319B51", "width": 2, "data": [[t, rnd(y)] for t, x, y, r, pl, pr in tr]},
                       {"name": "rotation (°)", "color": "#e39b14", "width": 2, "data": [[t, rnd(r)] for t, x, y, r, pl, pr in tr]}]}


def run_stage(stage: int, code: str, seed: int) -> dict:
    L = STAGES[stage]
    if stage == 1:
        return _lift_stage(L, code, seed)
    bot = SkillsBot(seed, time_limit=L["seconds"], auto_calibrated=True, deadband=5, lag=0.14, strength=L["strength"], barrier=stage == 2)
    arm_trace = []
    orig = bot._tick

    def tick(dt):
        orig(dt)
        if not arm_trace or bot.t - arm_trace[-1][0] >= 0.06:
            arm_trace.append((rnd(bot.t, 2), bot.arm_a))
    bot._tick = tick
    ns = namespace(**bot.namespace(GEAR=GEAR))
    marks, rows, stopped = [], [], None
    if stage == 2:
        mod, lib = load_library(ns)
        saved = sys.modules.get("my_robot")
        sys.modules["my_robot"] = mod
    try:
        if stage == 0:
            execute(code, ns)
            drive_pid = user_function(ns, "drive_pid", "distance")
            turn_to = user_function(ns, "turn_to", "target")
            for kind, val in L["route"]:
                t0 = bot.t
                if kind == "drive":
                    sx, sy, sh = bot.x, bot.y, math.radians(bot.true_rot)
                    drive_pid(val)
                    bot.step(0.3)
                    # judged along the way the robot was facing when the drive started
                    dx, dy = bot.x - sx, bot.y - sy
                    along, side = dx * math.cos(sh) + dy * math.sin(sh), -dx * math.sin(sh) + dy * math.cos(sh)
                    off = math.hypot(along - val, side)
                    rows.append([f"drive_pid({val})", f"{rnd(off)} mm off, took {rnd(bot.t - 0.3 - t0, 2)} s", off <= L["tol_mm"], off])
                else:
                    turn_to(val)
                    bot.step(0.3)
                    off = abs(bot.true_rot - val)
                    rows.append([f"turn_to({val})", f"ended {rnd(bot.true_rot)}°, took {rnd(bot.t - 0.3 - t0, 2)} s", off <= L["tol_deg"], off])
                marks.append((bot.t - 0.3, rows[-1][0]))
        else:
            if "my_robot" in code and not lib:
                raise CodeError("my_robot is empty. Pass Stages 1 and 2 first: my_robot holds the drive_pid(), turn_to() and lift_to() that passed there.")
            execute(code, ns)
        bot.step(0.5)
    except Stop as s:
        stopped = str(s)
    except ImportError as exc:
        raise CodeError(f"{exc}. my_robot has: {', '.join(sorted(k for k in vars(mod) if not k.startswith('_'))) or 'nothing yet'}.") from None
    finally:
        if stage == 2:
            if saved is None:
                sys.modules.pop("my_robot", None)
            else:
                sys.modules["my_robot"] = saved
    bot.snap()
    res = {"frames": bot.frames, "chart": chart_drive(bot, marks, L), "info": {"x": rnd(bot.x), "y": rnd(bot.y), "rot": rnd(bot.true_rot), "t": rnd(bot.t, 2)}}

    if stage == 0:
        res["metrics"] = [r[:3] for r in rows] or [["drive_pid()", "didn't finish", False]]
        if stopped:
            if "Time" in stopped:
                stopped = (f"Time's up after {len(rows)} of 4 moves. A move that never ends is usually waiting for an error that P alone can't close "
                           "(this robot needs 5% power to move), or a settle check that's too strict.")
            return {**res, "ok": False, "msg": stopped}
        for r in rows:
            if not r[2]:
                if r[0].startswith("drive"):
                    return {**res, "ok": False, "msg": f"{r[0]} ended {rnd(r[3])} mm from where it should. The battery is tired today, so timed moves fall short. "
                            "Use the wheel positions: drive until (target - distance driven) is small."}
                return {**res, "ok": False, "msg": f"{r[0]} ended {rnd(r[3])}° off. Use the gyro: turn until target - brain_inertial.rotation() is small, "
                        "and settle before you return."}
        return {**res, "ok": True, "msg": "Sensor-driven moves! Every drive and turn landed on target, even with a tired battery."}

    # the skills run
    d = bot.dropped
    grabbed = any(e[0] == "grab" for e in bot.events)
    miss = next((e for e in bot.events if e[0] == "miss"), None)
    res["metrics"] = [["Grabbed the cube", "yes" if grabbed else "no", grabbed],
                      ["Cube over the barrier", "yes" if d and d["goal"] else "no", bool(d and d["goal"])],
                      ["Skills run time", f"{rnd(bot.t - 0.5, 1)} s (need {L['seconds'] - 1} or less)", bool(d and d["goal"])]]
    res["arm"] = [[t, rnd(a)] for t, a in arm_trace]
    if stopped:
        if "Time" in stopped:
            stopped = (f"Time's up! A skills run lasts {L['seconds'] - 1} seconds. " +
                       ("Something never finished: check that each function settles and returns." if grabbed else "The robot never got the cube."))
        return {**res, "ok": False, "msg": stopped}
    if d and d["goal"]:
        return {**res, "ok": True, "msg": f"Skills run complete in {rnd(bot.t - 0.5, 1)} s: drive, grab, lift, turn, drive and drop, all from your own functions."}
    if not grabbed:
        if miss and miss[3] > 8:
            return {**res, "ok": False, "msg": f"The claw closed with the arm at {miss[3]}°, above the cube. Lower the arm with lift_to(0) before you grab."}
        if miss:
            return {**res, "ok": False, "msg": f"The claw closed {miss[2]} mm from the cube. The cube is {int(CUBE[0])} mm ahead of the claw: drive_pid({int(CUBE[0])}) first."}
        return {**res, "ok": False, "msg": "The claw never closed on the cube. Close it with claw_motor.spin_for(FORWARD, 90, DEGREES)."}
    if bot.carrying:
        return {**res, "ok": False, "msg": "The robot is still holding the cube. Open the claw at the barrier: claw_motor.spin_for(REVERSE, 90, DEGREES)."}
    if d:
        if d["rot"] < 80:
            return {**res, "ok": False, "msg": "The cube was dropped before the robot turned toward the barrier. Use turn_to(90) after the lift."}
        if d["a"] < 70:
            return {**res, "ok": False, "msg": f"The arm was at {rnd(d['a'])}° when the claw opened, so the cube fell on this side. Keep it at 80°."}
        return {**res, "ok": False, "msg": f"The cube was dropped with the robot {rnd(BARRIER_Y - 100 - d['y'])} mm from the barrier. Drive up close: drive_pid(130) or so."}
    return {**res, "ok": False, "msg": "The mission isn't finished yet."}


def _lift_stage(L, code, seed):
    bot = SkillsBot(seed, time_limit=L["seconds"], arm=0.0, carrying=True, auto_calibrated=True)
    bot.arm.holding = False
    ns = namespace(**bot.namespace(GEAR=GEAR))
    trace, results, stopped = [], [], None
    orig = bot._tick

    def tick(dt):
        orig(dt)
        if not trace or bot.t - trace[-1][0] >= 0.02 - 1e-9:
            trace.append((rnd(bot.t, 3), bot.arm_a, bot.arm.cmd))
    bot._tick = tick
    marks = []
    try:
        execute(code, ns)
        lift_to = user_function(ns, "lift_to", "angle")
        for tg in L["lifts"]:
            t0, before = bot.t, bot.arm_a
            bot.arm.stop_speed = 0.0
            lift_to(tg)
            at_ret, w_ret = bot.arm_a, max(bot.arm.stop_speed, 0.0 if bot.arm.holding else abs(bot.arm_w))
            seg = [a for t, a, u in trace if t >= t0]
            past = max(0.0, max(((a - tg) if tg > before else (tg - a)) for a in seg)) if seg else 0.0
            bot.step(1.0)
            results.append({"target": tg, "ret": at_ret, "swing": abs(w_ret), "after": bot.arm_a, "past": past, "time": bot.t - 1.0 - t0})
            marks.append((bot.t - 1.0, f"returned ({tg}°)"))
    except Stop as s:
        stopped = str(s)
    bot.snap()
    end = max(1.0, round(bot.t + 0.5))
    chart = {"x": [0, end], "y": [0, 120], "xlabel": "time (s)", "ylabel": "arm angle (°)", "xstep": 1 if end <= 8 else 2,
             "hlines": [{"y": tg, "label": f"{tg}°", "color": "#319B51"} for tg in L["lifts"]],
             "vlines": [{"x": rnd(t, 2), "label": m, "color": "#9b51e0"} for t, m in marks],
             "series": [{"name": "arm angle", "color": "#196bd0", "width": 3, "data": [[t, rnd(a, 2)] for t, a, u in trace[::2]]}],
             "power": {"name": "arm motor power %", "color": "#e39b14", "data": [[t, rnd(u)] for t, a, u in trace[::2]]}}
    res = {"frames": bot.frames, "chart": chart, "info": {"angle": rnd(bot.arm_a, 2)}}
    rows = []
    for r in results:
        good = abs(r["after"] - r["target"]) <= L["tol"] and r["past"] <= L["overshoot"] and r["swing"] <= L["max_swing"]
        rows.append([f"lift_to({r['target']})", f"held {rnd(r['after'])}°, swung {rnd(r['past'])}° past, took {rnd(r['time'], 2)} s", good])
    res["metrics"] = rows or [["lift_to()", "didn't finish", False]]
    if stopped:
        if "Time" in stopped:
            tg = L["lifts"][len(results)] if len(results) < len(L["lifts"]) else L["lifts"][-1]
            sag = tg - bot.arm_a
            if sag > L["tol"] and abs(bot.arm_w) < 5:
                stopped = (f"lift_to({tg}) never finished: the arm is stuck {rnd(sag)}° low. Gravity and the cube pull it down, and P alone needs an error "
                           "to make power. Add an I term that adds up the error until it beats gravity.")
            else:
                stopped += " The arm never settled. Add a D term to calm the swing, and cap the I term."
        if results:
            stopped = f"{len(results)} of 3 lifts done. " + stopped
        return {**res, "ok": False, "msg": stopped}
    for r in results:
        if r["swing"] > L["max_swing"]:
            return {**res, "ok": False, "msg": f"lift_to({r['target']}) returned while the arm was still swinging at {rnd(r['swing'])}°/s. "
                    "Wait until the error has stayed small for a settle time (like 200 ms) before you stop."}
        if r["past"] > L["overshoot"]:
            return {**res, "ok": False, "msg": f"lift_to({r['target']}) swung {rnd(r['past'])}° past the target, and the cube nearly flew off. Add D, or a smaller kP."}
        if abs(r["after"] - r["target"]) > L["tol"]:
            if abs(r["ret"] - r["target"]) <= L["tol"]:
                return {**res, "ok": False, "msg": f"lift_to({r['target']}) got there, then the arm drooped to {rnd(r['after'])}° once it returned. "
                        "Stop the motor in HOLD mode: arm_motor.stop(HOLD) keeps it where it is."}
            return {**res, "ok": False, "msg": f"lift_to({r['target']}) ended at {rnd(r['after'])}°. It needs to be within {L['tol']}°."}
    return {**res, "ok": True, "msg": "Three lifts with a cube, each settled and held. lift_to() is ready for the skills run."}
