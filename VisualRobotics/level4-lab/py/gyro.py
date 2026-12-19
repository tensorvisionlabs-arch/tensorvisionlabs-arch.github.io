"""Level 4 Gyro Lab: the VEX IQ Brain's built-in inertial sensor in Python.

Stage 1: calibrate before you trust the heading (the robot was bumped at
power-on, so its gyro drifts until it's calibrated).
Stage 2: heading() wraps from 359.99 back to 0, rotation() keeps counting.
Spin exactly two full turns.
Stage 3: pitch tells you when the robot is on a ramp. Park on the top of a
ramp whose wheels slip a different amount every run.
"""

from __future__ import annotations

import contextlib
import io

from iqbot import Bot
from lab import Stop, execute, namespace, rnd

RAMP = (300, 600, 800, 1100, 15)  # flat until 300 mm, up to 600, top until 800, down to 1100
STAGES = [
    {"seconds": 10, "target": 90, "tol": 5},
    {"seconds": 14, "target": 720, "tol": 12},
    {"seconds": 15, "park": (650, 760)},
]


def play(stage: int, code: str, seed: int) -> dict:
    L = STAGES[stage]
    kw = {"time_limit": L["seconds"], "auto_calibrated": stage > 0}
    if stage == 2:
        import random
        kw.update(ramp=RAMP, slip=random.Random(seed * 31 + 7).uniform(0.62, 0.9))
    bot = Bot(seed, extra_frame=lambda b: {"g": rnd(b.inertial._reading(), 1)}, **kw)
    if stage == 0:
        bot.drift_rate *= 1.6
    ns = namespace(**bot.namespace())
    stopped = None
    try:
        execute(code, ns)
        bot.step(0.5)
    except Stop as s:
        stopped = str(s)
    bot.snap()
    res = {"frames": bot.frames, "info": {"true_rotation": rnd(bot.true_rot, 1), "x": rnd(bot.x)}}
    if stage == 2:
        res["scene"] = {"ramp": list(RAMP), "park": list(L["park"])}
    rows = [["Sensor says", f"{rnd(bot.inertial._reading() % 360 if stage == 0 else bot.inertial._reading(), 1)}°", None]]
    if stage < 2:
        rows.append(["Robot really turned", f"{rnd(bot.true_rot, 1)}°", abs(bot.true_rot - L["target"]) <= L["tol"]])
    else:
        rows = [["Wheel slip on the ramp", f"{round((1 - bot.slip) * 100)}% this run", None],
                ["Robot stopped at", f"{rnd(bot.x)} mm (top of the ramp is {L['park'][0]} to {L['park'][1]} mm)", L["park"][0] <= bot.x <= L["park"][1]]]
    res["metrics"] = rows
    if stopped:
        if stage == 1 and "Time" in stopped:
            stopped += " heading() only counts 0 to 359.99 and then starts again at 0, so it's never 720. rotation() keeps counting past 360."
        return {**res, "ok": False, "msg": stopped}
    if bot.left.cmd or bot.right.cmd:
        return {**res, "ok": False, "msg": "The motors are still running at the end. Stop the drivetrain when you're done."}

    if stage == 0:
        err = bot.true_rot - L["target"]
        if abs(err) <= L["tol"]:
            return {**res, "ok": True, "msg": f"Calibrated and on target: the robot turned {rnd(bot.true_rot)}°."}
        if bot.cal_start is None:
            return {**res, "ok": False, "msg": f"The sensor said 90° but the robot only turned {rnd(bot.true_rot)}°. The gyro drifts because it was never "
                    "calibrated. Call brain_inertial.calibrate() at the start, with the robot sitting still."}
        if bot.cal_moved:
            return {**res, "ok": False, "msg": "The robot moved while the gyro was calibrating, so it still drifts. "
                    "Wait with while brain_inertial.is_calibrating(): before you drive."}
        return {**res, "ok": False, "msg": f"The robot turned {rnd(bot.true_rot)}°. It needs to end between 85° and 95°."}

    if stage == 1:
        if abs(bot.true_rot - L["target"]) <= L["tol"]:
            return {**res, "ok": True, "msg": f"Two full spins: {rnd(bot.true_rot)}° of rotation, even though the heading went 0 to 359 twice."}
        return {**res, "ok": False, "msg": f"The robot spun {rnd(bot.true_rot)}°. It needs to stop at 720° (two full turns). Use brain_inertial.rotation()."}

    lo, hi = L["park"]
    if lo <= bot.x <= hi:
        return {**res, "ok": True, "msg": f"Parked on top at {rnd(bot.x)} mm, even with {round((1 - bot.slip) * 100)}% wheel slip."}
    if bot.x < RAMP[1]:
        return {**res, "ok": False, "msg": f"The robot stopped on the slope at {rnd(bot.x)} mm. The wheels slip on the ramp, so counting wheel turns "
                "comes up short. Watch the pitch instead: it's tilted on the ramp and level on top."}
    if bot.x > RAMP[2]:
        return {**res, "ok": False, "msg": f"The robot went over the top and down the other side ({rnd(bot.x)} mm)."}
    return {**res, "ok": False, "msg": f"Close! The robot is on top at {rnd(bot.x)} mm, but right at the edge. Drive a little further onto the middle."}


def run_stage(stage: int, code: str, seed: int) -> dict:
    out = play(stage, code, seed)
    if out["ok"] and stage == 2:
        for extra in (1, 2):
            with contextlib.redirect_stdout(io.StringIO()):
                check = play(stage, code, seed + extra * 7919)
            if not check["ok"]:
                slip = check["metrics"][0][1]
                out["ok"] = False
                out["msg"] = f"It worked this time! But on test run {extra + 1} (wheel slip {slip}) it failed: {check['msg']}"
                break
        else:
            out["msg"] += " It also passed 2 more runs with different slip."
    return out
