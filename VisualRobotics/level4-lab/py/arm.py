"""Level 4 Arm Lift: PID control of a robot arm against gravity.

The arm angle runs from 0 (level, resting on its stop) to 120 degrees (hard
stop past straight up). Gravity pulls hardest when the arm is level (cos of the angle). Every 20 ms the student's
control(angle) returns motor power from -100 to 100.
P gets close, I removes the sag gravity causes, D calms the overshoot.
"""

from __future__ import annotations

import math
import random

from lab import as_number, execute, namespace, rnd, user_function

DT = 0.02
ACCEL = 60.0      # deg/s^2 per % power
DAMP = 10.0        # 1/s friction in the joint
STAGES = [
    {"target": 45, "hold": 20, "seconds": 4, "tol": 5, "overshoot": None, "settle": None, "bump": None},
    {"target": 60, "hold": 45, "seconds": 5, "tol": 1, "overshoot": None, "settle": 4.0, "bump": None},
    {"target": 75, "hold": 35, "seconds": 6, "tol": 1, "overshoot": 4, "settle": 2.5, "bump": (3.5, 20)},
]


def simulate(L, control, seed):
    rng = random.Random(seed)
    a, w = 0.0, 0.0
    applied = 0.0  # the motor gets each command one tick late, like a real robot
    out = []
    for i in range(int(L["seconds"] / DT)):
        t = i * DT
        hold = L["hold"] + (L["bump"][1] if L["bump"] and t >= L["bump"][0] else 0)
        reading = a + rng.gauss(0, 0.1)
        u = max(-100.0, min(100.0, as_number(control(round(reading, 2)), "control(angle)")))
        acc = ACCEL * (applied - hold * math.cos(math.radians(a))) - DAMP * w
        w += acc * DT
        a += w * DT
        if a < 0:
            a, w = 0.0, max(0.0, w)
        if a > 120:
            a, w = 120.0, min(0.0, w)
        applied = u
        out.append((round(t + DT, 3), a, u, hold))
    return out


def run_stage(stage: int, code: str, seed: int) -> dict:
    L = STAGES[stage]
    ns = namespace(DT=DT, TARGET=L["target"])
    execute(code, ns)
    control = user_function(ns, "control", "angle")
    out = simulate(L, control, seed)
    tgt = L["target"]
    end_window = [a for t, a, _, _ in out if t > L["seconds"] - 0.5]
    final = sum(end_window) / len(end_window)
    pre_bump = [a for t, a, _, _ in out if not L["bump"] or t < L["bump"][0]]
    overshoot = max(0.0, max(a - tgt for a in pre_bump))
    settle = None
    for t, a, _, _ in reversed([o for o in out if not L["bump"] or o[0] < L["bump"][0]]):
        if abs(a - tgt) > L["tol"] * 2:
            break
        settle = t
    slammed = max(a for _, a, _, _ in out) >= 119.9
    sag = None
    if L["bump"]:
        sag = max(0.0, max(tgt - a for t, a, _, _ in out if t >= L["bump"][0]))
    metrics = [["Final angle", f"{rnd(final)}° (need {tgt - L['tol']} to {tgt + L['tol']})", abs(final - tgt) <= L["tol"]]]
    if L["overshoot"] is not None:
        metrics.append(["Overshoot", f"{rnd(overshoot)}° (need {L['overshoot']} or less)", overshoot <= L["overshoot"]])
    if L["settle"] is not None:
        metrics.append(["Settled by", (f"{rnd(settle, 2)} s" if settle is not None else "never") + f" (need {L['settle']:g} s or sooner)",
                        settle is not None and settle <= L["settle"]])
    if L["bump"]:
        metrics.append(["Dip when the extra weight lands", f"{rnd(sag)}°", None])
    chart = {
        "x": [0, L["seconds"]], "y": [0, 120], "xlabel": "time (s)", "ylabel": "arm angle (°)",
        "hlines": [{"y": tgt, "label": f"target {tgt}°", "color": "#319B51"}],
        "series": [{"name": "angle", "color": "#196bd0", "width": 3, "data": [[0, 0]] + [[t, rnd(a, 2)] for t, a, _, _ in out]}],
        "power": {"name": "motor power %", "color": "#e39b14", "data": [[t, rnd(u)] for t, _, u, _ in out]},
    }
    if L["bump"]:
        chart["vlines"] = [{"x": L["bump"][0], "label": "extra weight", "color": "#9b51e0"}]
    frames = [{"t": t, "a": rnd(a, 2), "u": rnd(u), "w": 1 if h > L["hold"] else 0} for t, a, u, h in out[::2]]
    res = {"frames": frames, "chart": chart, "metrics": metrics,
           "info": {"final": rnd(final, 2), "overshoot": rnd(overshoot, 2), "settle": settle, "sag": sag}}
    if slammed:
        return {**res, "ok": False, "msg": "Clang! The arm slammed into the hard stop at 120°. Use less power, or calm it down with a D term."}
    ok = all(m[2] is not False for m in metrics)
    err = final - tgt
    if ok:
        msg = f"Steady! The arm holds {rnd(final)}° against gravity."
    elif L["overshoot"] is not None and overshoot > L["overshoot"]:
        msg = f"The arm swung {rnd(overshoot)}° past the target. " + ("Add a D term to brake the swing." if stage == 2 else "Gravity sag is fixed by the I term, not a huge kP.")
    elif abs(err) > L["tol"] and err < 0:
        msg = f"The arm sags {rnd(-err)}° below the target. " + (
            "Gravity pulls it down: P alone needs an error to make power. Try a bigger kP." if stage == 0 else
            "P alone always leaves a little error. Add an I term that adds up the error over time.")
    elif abs(err) > L["tol"]:
        msg = f"The arm ends {rnd(err)}° above the target. Is the I term too strong?"
    else:
        msg = "Close, but it takes too long to settle. Tune kP and kD for a quicker lift."
    return {**res, "ok": ok, "msg": msg}
