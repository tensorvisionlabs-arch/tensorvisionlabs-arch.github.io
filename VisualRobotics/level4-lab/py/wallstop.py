"""Level 4 Wall Stop: feedback control with a distance sensor (P, then PD).

The robot starts 1000 mm from a wall and must stop at TARGET = 100 mm.
Every 20 ms the student's control(distance) returns motor power from -100 to
100 (positive drives toward the wall). The motor needs a moment to speed up
or slow down, and below 8% power it can't overcome friction.
"""

from __future__ import annotations

import random

from lab import as_number, execute, namespace, rnd, user_function

DT = 0.02
TARGET = 100
START = 1000
MAX_SPEED = 400.0  # mm/s at 100% power
DEADBAND = 8.0     # % power needed to move at all
STAGES = [
    {"lag": 0.12, "seconds": 6, "noise": 0.5, "tol": 40, "overshoot": None, "settle": None, "load": "empty"},
    {"lag": 0.12, "seconds": 6, "noise": 0.5, "tol": 5, "overshoot": 25, "settle": 4.0, "load": "empty"},
    {"lag": 0.35, "seconds": 6, "noise": 0.5, "tol": 5, "overshoot": 8, "settle": 4.0, "load": "egg"},
]
CRASH = 20  # mm: closer than this and the bumper hits the wall


def simulate(L, control, seed):
    rng = random.Random(seed)
    d, v = float(START), 0.0
    out = []
    crashed = None
    for i in range(int(L["seconds"] / DT)):
        t = i * DT
        reading = d + rng.gauss(0, L["noise"])
        u = max(-100.0, min(100.0, as_number(control(round(reading, 1)), "control(distance)")))
        target_v = 0.0 if abs(u) < DEADBAND else u / 100 * MAX_SPEED
        v += (target_v - v) * min(1.0, DT / L["lag"])
        d -= v * DT
        out.append((round(t + DT, 3), d, u))
        if d < CRASH:
            crashed = t + DT
            break
    return out, crashed


def measure(L, out):
    """overshoot past the target (mm), when it settled within tol, final error."""
    overshoot = max(0.0, max(TARGET - d for _, d, _ in out))
    final = out[-1][1] - TARGET
    settle = None
    for t, d, _ in reversed(out):
        if abs(d - TARGET) > L["tol"]:
            break
        settle = t
    return overshoot, settle, final


def run_stage(stage: int, code: str, seed: int) -> dict:
    L = STAGES[stage]
    ns = namespace(DT=DT, TARGET=TARGET)
    execute(code, ns)
    control = user_function(ns, "control", "distance")
    out, crashed = simulate(L, control, seed)
    overshoot, settle, final = measure(L, out)
    tail = [d for t, d, _ in out if t > out[-1][0] - 0.5]
    stopped = max(tail) - min(tail) <= 4
    chart = {
        "x": [0, L["seconds"]], "y": [0, START + 50], "xlabel": "time (s)", "ylabel": "distance (mm)",
        "hlines": [{"y": TARGET, "label": "target 100 mm", "color": "#319B51"}, {"y": CRASH, "label": "wall", "color": "#FF3131"}],
        "series": [{"name": "distance", "color": "#196bd0", "width": 3, "data": [[0, START]] + [[t, rnd(d)] for t, d, _ in out]}],
        "power": {"name": "motor power %", "color": "#e39b14", "data": [[t, rnd(u)] for t, _, u in out]},
    }
    if stage == 0:
        chart["y"] = [0, START + 50]
    metrics = [["Overshoot past 100 mm", f"{rnd(overshoot)} mm" + (f" (need {L['overshoot']} or less)" if L["overshoot"] is not None else ""),
                None if L["overshoot"] is None else overshoot <= L["overshoot"]]]
    metrics.append(["Final distance", f"{rnd(out[-1][1])} mm (need {TARGET - L['tol']} to {TARGET + L['tol']})", abs(final) <= L["tol"]])
    if L["settle"] is not None:
        metrics.append(["Settled by", (f"{rnd(settle, 2)} s" if settle is not None else "never") + f" (need {L['settle']:g} s or sooner)",
                        settle is not None and settle <= L["settle"]])
    frames = [{"t": t, "d": rnd(d), "u": rnd(u)} for t, d, u in out[::2]] + [{"t": out[-1][0], "d": rnd(out[-1][1]), "u": rnd(out[-1][2])}]
    res = {"frames": frames, "chart": chart, "metrics": metrics, "info": {"overshoot": rnd(overshoot, 2), "settle": settle, "final": rnd(out[-1][1], 2)}}
    if crashed is not None:
        return {**res, "ok": False, "msg": f"Bonk! The robot hit the wall at {rnd(crashed, 2)} s" + (" and the egg cracked." if L["load"] == "egg" else ".") +
                " Slow down sooner as the distance gets close to 100."}
    ok = abs(final) <= L["tol"] and stopped and all(m[2] is not False for m in metrics)
    if ok:
        msg = f"Parked! The robot stopped at {rnd(out[-1][1])} mm."
    elif not stopped:
        msg = "The robot is still moving when time runs out. Make the power drop to 0 near the target."
    elif L["overshoot"] is not None and overshoot > L["overshoot"]:
        msg = f"It went {rnd(overshoot)} mm past the target and had to back up." + (
            " A heavy robot needs to brake early: add a D term that pushes back when the distance is closing fast." if stage == 2 else " Try a smaller kP.")
    elif abs(final) > L["tol"]:
        msg = f"It stopped at {rnd(out[-1][1])} mm. " + ("Near the target the power gets too small to beat friction (8%). Try a bigger kP." if final > 0 else "That's too close.")
    else:
        msg = "It got there, but too slowly. Try a bigger kP so it moves faster when it's far away."
    return {**res, "ok": ok, "msg": msg}
