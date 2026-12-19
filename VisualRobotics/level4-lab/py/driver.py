"""Level 4 Driver Control: read the IQ (2nd gen) Controller in Python.

A recorded driver holds the sticks the same way every run, and the student's
loop turns stick positions into motor power, VEXcode IQ style:
controller.axisA.position() goes from -100 to 100.

Controller axes (IQ 2nd gen): A = left stick up/down, B = left stick
left/right, C = right stick left/right, D = right stick up/down.

Stage 1: tank drive. Left stick (axisA) drives the left motor, right stick
(axisD) the right motor, read again every 20 ms inside a loop.
Stage 2: deadband. These sticks drift: at rest they read a few percent, so the
robot creeps at the pit stop. Ignore anything between -5 and 5, but keep the
driver's gentle 15% push.
Stage 3: split arcade with a cubic curve, curve(x) = x**3 / 10000. Full stick
is still 100%, but small and shaky stick moves turn into tiny powers, so the
driver can line up precisely.

The run always lasts the full match time: a driver control loop never ends.
"""

from __future__ import annotations

import math
import random

from iqbot import Bot
from lab import Stop, execute, namespace, rnd

# Recorded stick moves: (start s, end s, {axis: %}). Anything not listed rests at its drift.
STAGES = [
    {"seconds": 5.0, "mode": "tank", "drift": False, "tol_mm": 60, "tol_deg": 8,
     "moves": [(0.4, 2.2, {"A": 80, "D": 80}), (2.2, 2.75, {"A": 60, "D": -60}), (2.75, 4.2, {"A": 70, "D": 70})]},
    {"seconds": 7.0, "mode": "tank", "drift": True, "still": (2.6, 5.0), "creep": (5.0, 7.0), "max_still_mm": 5, "max_still_deg": 2, "min_creep": 20,
     "moves": [(0.5, 2.0, {"A": 70, "D": 70}), (5.0, 6.5, {"A": 15, "D": 15})]},
    {"seconds": 6.0, "mode": "arcade", "drift": True, "shake": (2.3, 4.3), "nudge": (4.3, 6.0), "max_wobble_mm": 10, "max_wobble_deg": 3,
     "nudge_mm": (20, 60), "top": 95,
     "moves": [(0.3, 2.3, {"A": 100}), (4.3, 5.3, {"A": 50})]},
]
SHAKE = 15  # % a nervous hand wobbles the sticks while lining up


class Axis:
    def __init__(self, pad, name):
        self.pad, self.name = pad, name

    def position(self, *a, **k):
        return self.pad.read(self.name)


class Controller:
    """The IQ (2nd gen) Controller, played by a recorded driver."""

    def __init__(self, bot, L, rng):
        self.bot, self.L = bot, L
        self.reads = 0
        self.drift = {k: (rng.uniform(2.5, 4.0) * rng.choice((-1, 1)) if L["drift"] else 0.0) for k in "ABCD"}
        if L["drift"]:  # left and right drift opposite ways, so a robot with no deadband creeps and turns
            self.drift["A"], self.drift["D"] = abs(self.drift["A"]), -abs(self.drift["D"])
            self.drift["C"] = abs(self.drift["C"])
        self.rng = rng
        self.shake = {}
        for k in "ABCD":
            setattr(self, f"axis{k}", Axis(self, k))
        for k in ("buttonEUp", "buttonEDown", "buttonFUp", "buttonFDown", "buttonL3", "buttonR3"):
            setattr(self, k, _Button())

    def stick(self, name, t):
        for t0, t1, vals in self.L["moves"]:
            if t0 <= t < t1 and name in vals:
                return float(vals[name])
        v = self.drift[name]
        sh = self.L.get("shake")
        if sh and sh[0] <= t < sh[1] and name in "AC":
            slot = (name, int(t * 10))  # the hand moves about 10 times a second
            if slot not in self.shake:
                self.shake[slot] = self.rng.uniform(-SHAKE, SHAKE)
            v += self.shake[slot]
        return v + self.rng.uniform(-0.5, 0.5) * (1 if self.L["drift"] else 0)

    def read(self, name):
        self.bot.touch()
        self.reads += 1
        return int(round(max(-100, min(100, self.stick(name, self.bot.t)))))


class _Button:
    def pressing(self):
        return False


def drive_reference(L, seed):
    """Where a correct tank drive ends, with this driver: the parking spot the driver was aiming for."""
    bot = Bot(seed, time_limit=L["seconds"] + 1, auto_calibrated=True, deadband=0.5)
    pad = Controller(bot, L, random.Random(seed))
    while bot.t < L["seconds"] - 1e-9:
        bot.left.cmd, bot.right.cmd = pad.stick("A", bot.t), pad.stick("D", bot.t)
        bot.step(0.02)
    return bot


def run_stage(stage: int, code: str, seed: int) -> dict:
    L = STAGES[stage]
    pad_holder = {}
    stick_keys = ("A", "D") if L["mode"] == "tank" else ("A", "C")

    def extra(b):
        p = pad_holder.get("pad")
        return {"ja": rnd(p.stick(stick_keys[0], b.t)) if p else 0, "jb": rnd(p.stick(stick_keys[1], b.t)) if p else 0}

    bot = Bot(seed, time_limit=L["seconds"], auto_calibrated=True, deadband=0.5, frame_every=0.04, extra_frame=extra)
    pad = Controller(bot, L, random.Random(seed))
    pad_holder["pad"] = pad
    sticks = []  # (t, first stick, left motor power)
    orig_tick = bot._tick

    def tick(dt):
        orig_tick(dt)
        if not sticks or bot.t - sticks[-1][0] >= 0.02 - 1e-9:
            sticks.append((rnd(bot.t, 3), pad.stick(stick_keys[0], bot.t), bot.left.cmd, bot.right.cmd))
    bot._tick = tick

    ns = namespace(**bot.namespace(controller=pad, Controller=lambda *a, **k: pad))
    stopped = None
    try:
        execute(code, ns)
        ended_early = bot.t
        if bot.t < L["seconds"]:
            bot.left.cmd = bot.right.cmd = 0.0  # the program ended, so the motors stop
            bot.step(L["seconds"] - bot.t - 0.001)
    except Stop as s:
        ended_early = None
        if not str(s).startswith("Time's up"):
            stopped = str(s)
    bot.snap()

    tr = bot.trace
    chart = {"x": [0, L["seconds"]], "y": [-100, 100], "xlabel": "time (s)", "ylabel": "%", "xstep": 1,
             "hlines": [{"y": 0, "label": "", "color": "#9aa7b8"}],
             "series": [{"name": f"axis{stick_keys[0]} (left stick)", "color": "#9b51e0", "width": 2, "data": [[t, rnd(s)] for t, s, _, _ in sticks[::2]]},
                        {"name": "left motor power", "color": "#196bd0", "width": 3, "data": [[t, rnd(pl)] for t, _, pl, _ in sticks[::2]]}]}
    if L.get("drift"):
        chart["hlines"] += [{"y": 5, "label": "+5", "color": "#e39b14"}, {"y": -5, "label": "-5", "color": "#e39b14"}]
    res = {"frames": bot.frames, "chart": chart, "info": {"x": rnd(bot.x), "y": rnd(bot.y), "rot": rnd(bot.true_rot), "reads": pad.reads}}
    if stopped:
        return {**res, "ok": False, "msg": stopped}
    if pad.reads < 20:
        when = f"{rnd(ended_early, 1)} s" if ended_early is not None else "the start"
        return {**res, "ok": False, "msg": f"Your program read the sticks only {pad.reads} times and was over at {when}, while the driver kept driving. "
                "Driver control is a loop: put the reading and the spinning inside while True:, with wait(20, MSEC) at the end."}

    def window(t0, t1):
        pts = [(x, y, r) for t, x, y, r, pl, pr in tr if t0 <= t <= t1]
        path = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:]))
        turn = (max(p[2] for p in pts) - min(p[2] for p in pts)) if pts else 0.0
        return path, turn, pts

    if stage == 0:
        ref = drive_reference(L, seed)
        res["goal"] = {"x": rnd(ref.x), "y": rnd(ref.y), "h": rnd(ref.true_rot)}
        off = math.hypot(bot.x - ref.x, bot.y - ref.y)
        dh = bot.true_rot - ref.true_rot
        res["metrics"] = [["Parked in the box", f"{rnd(off)} mm from the middle (need {L['tol_mm']} or less)", off <= L["tol_mm"]],
                          ["Facing", f"{rnd(bot.true_rot)}° (the driver aimed for {rnd(ref.true_rot)}°)", abs(dh) <= L["tol_deg"]]]
        if all(m[2] for m in res["metrics"]):
            return {**res, "ok": True, "msg": "Tank drive works! Each stick drives its own side, read fresh 50 times a second."}
        if abs(bot.true_rot) < 5 and abs(ref.true_rot) > 30:
            return {**res, "ok": False, "msg": "The driver turned, but the robot only drove straight. Is the right motor reading the right stick (axisD)?"}
        if bot.x < 50:
            return {**res, "ok": False, "msg": "The robot hardly moved. Spin each motor with its stick's position as the power."}
        return {**res, "ok": False, "msg": f"The robot ended {rnd(off)} mm from where the driver was aiming. Check which stick goes to which motor, and the direction."}

    if stage == 1:
        s0, s1 = L["still"]
        path, turn, _ = window(s0, s1)
        c0, c1 = L["creep"]
        start = next((x for t, x, y, r, pl, pr in tr if t >= c0), bot.x)
        creep = bot.x - start
        res["pit"] = rnd(next((x for t, x, y, r, pl, pr in tr if t >= s0), bot.x))
        res["metrics"] = [["Crept at the pit stop (hands off)", f"{rnd(path)} mm and {rnd(turn)}° (need {L['max_still_mm']} mm and {L['max_still_deg']}° or less)",
                           path <= L["max_still_mm"] and turn <= L["max_still_deg"]],
                          ["The gentle 15% push moved", f"{rnd(creep)} mm (need {L['min_creep']} or more)", creep >= L["min_creep"]]]
        if all(m[2] for m in res["metrics"]):
            return {**res, "ok": True, "msg": f"Rock steady at the pit stop, and the gentle push still crept {rnd(creep)} mm. That's a good deadband."}
        if path > L["max_still_mm"] or turn > L["max_still_deg"]:
            return {**res, "ok": False, "msg": f"Hands off the sticks, but the robot crept {rnd(path)} mm and turned {rnd(turn)}°. These sticks rest at about "
                    f"{rnd(pad.drift['A'])}% and {rnd(pad.drift['D'])}%, not 0. Make deadband() return 0 when abs(value) < 5."}
        return {**res, "ok": False, "msg": f"The driver pushed the sticks to 15%, but the robot only moved {rnd(creep)} mm. The deadband is too wide: "
                "it throws away real moves, not only drift. Keep it small, like 5."}

    sh0, sh1 = L["shake"]
    path, turn, _ = window(sh0 + 0.5, sh1)
    n0, n1 = L["nudge"]
    pts = [(x, y) for t, x, y, r, pl, pr in tr if n0 <= t <= n1]
    nudge = math.hypot(pts[-1][0] - pts[0][0], pts[-1][1] - pts[0][1]) if len(pts) > 1 else 0.0
    top = max((abs(pl) for t, s, pl, pr in sticks), default=0.0)
    lo, hi = L["nudge_mm"]
    if pts:
        res["slot"] = [rnd(pts[0][0] + lo), rnd(pts[0][0] + hi)]
    res["metrics"] = [["Top speed in the sprint", f"{rnd(top)}% (need {L['top']} or more)", top >= L["top"]],
                      ["Wobble while lining up", f"{rnd(path)} mm and {rnd(turn)}° (need {L['max_wobble_mm']} mm and {L['max_wobble_deg']}° or less)",
                       path <= L["max_wobble_mm"] and turn <= L["max_wobble_deg"]],
                      ["Half-stick nudge into the slot", f"{rnd(nudge)} mm (need {lo} to {hi})", lo <= nudge <= hi]]
    if all(m[2] for m in res["metrics"]):
        return {**res, "ok": True, "msg": "Full speed when you need it, fine control when you don't. That's why competition drivers use a curve."}
    if top < L["top"]:
        return {**res, "ok": False, "msg": f"The sprint only reached {rnd(top)}% power. Scaling every stick down loses top speed. A cubic curve keeps 100 → 100."}
    if path > L["max_wobble_mm"] or turn > L["max_wobble_deg"]:
        return {**res, "ok": False, "msg": f"The driver's hands shook while lining up and the robot wobbled {rnd(path)} mm and {rnd(turn)}°. "
                "With a straight line, a 15% wobble is 15% power. A cubic curve turns 15% into about 0.3%."}
    if nudge > hi:
        return {**res, "ok": False, "msg": f"The half-stick nudge shot {rnd(nudge)} mm, past the slot. Half stick should be a gentle push: 50**3 / 10000 is 12.5%."}
    return {**res, "ok": False, "msg": f"The half-stick nudge only moved {rnd(nudge)} mm. The curve is too flat in the middle (or the deadband is too wide)."}
