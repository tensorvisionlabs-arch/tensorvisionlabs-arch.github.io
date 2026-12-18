"""Level 4 Noisy Sensor: smooth a distance sensor's telemetry.

The robot drives toward a wall. Every 20 ms the distance sensor gives a
reading with noise (and in hunt 2, glitches). The student's smooth(reading)
is called once per reading and returns its best guess of the real distance.
Score: RMS error and worst error against the true distance.
"""

from __future__ import annotations

import math
import random

from lab import CodeError, as_number, execute, namespace, rnd, user_function

DT = 0.02
STAGES = [
    {"start": 800, "speed": 50, "noise": 8, "glitch": 0.0, "rms": 5.5, "worst": None},
    {"start": 800, "speed": 50, "noise": 8, "glitch": 0.05, "rms": 6.5, "worst": 30.0},
    {"start": 1700, "speed": 300, "noise": 8, "glitch": 0.0, "rms": 5.0, "worst": 20.0},
]
SECONDS = 5.0
WARMUP = 10  # readings not scored while the filter fills up


def readings(L: dict, seed: int):
    rng = random.Random(seed)
    n = int(SECONDS / DT)
    out = []
    last_glitch = -99
    for i in range(n):
        truth = L["start"] - L["speed"] * DT * i
        r = truth + rng.gauss(0, L["noise"])
        # glitches: a reading of 0 or 2000 mm, never two close together
        if L["glitch"] and i >= WARMUP and i - last_glitch > 6 and rng.random() < L["glitch"] * 1.5:
            r = rng.choice([0.0, 2000.0])
            last_glitch = i
        out.append((round(i * DT, 3), truth, round(r, 1)))
    return out


def stats(pairs):
    errs = [f - t for t, f in pairs]
    return math.sqrt(sum(e * e for e in errs) / len(errs)), max(abs(e) for e in errs)


def run_stage(stage: int, code: str, seed: int) -> dict:
    L = STAGES[stage]
    ns = namespace(DT=DT, SPEED=L["speed"])
    execute(code, ns)
    smooth = user_function(ns, "smooth", "reading")
    data = readings(L, seed)
    filt = [as_number(smooth(r), "smooth(reading)") for _, _, r in data]
    raw_rms, raw_worst = stats([(t, r) for (_, t, r) in data][WARMUP:])
    rms, worst = stats([(t, f) for (_, t, _), f in zip(data, filt)][WARMUP:])
    ok_rms = rms <= L["rms"]
    ok_worst = L["worst"] is None or worst <= L["worst"]
    lo = min(t for _, t, _ in data) - 70
    hi = max(t for _, t, _ in data) + 70
    chart = {
        "x": [0, SECONDS], "y": [lo, hi], "xlabel": "time (s)", "ylabel": "distance (mm)",
        "series": [
            {"name": "sensor readings", "color": "#9aa7b8", "dots": True, "data": [[t, r] for t, _, r in data]},
            {"name": "real distance", "color": "#319B51", "data": [[t, tr] for t, tr, _ in data[::5]] + [[data[-1][0], data[-1][1]]]},
            {"name": "your smooth()", "color": "#196bd0", "width": 3, "data": [[t, rnd(f)] for (t, _, _), f in zip(data, filt)]},
        ],
    }
    metrics = [
        ["Raw sensor error (RMS)", f"{rnd(raw_rms)} mm", None],
        ["Your error (RMS)", f"{rnd(rms)} mm (need {L['rms']} or less)", ok_rms],
    ]
    if L["worst"] is not None:
        metrics.append(["Your worst error", f"{rnd(worst)} mm (need {L['worst']:g} or less)", ok_worst])
    frames = [{"t": t, "d": rnd(tr), "f": rnd(f)} for (t, tr, _), f in list(zip(data, filt))[::5]]
    ok = ok_rms and ok_worst
    scored = [(t, f) for (_, t, _), f in zip(data, filt)][WARMUP:]
    bias = sum(f - t for t, f in scored) / len(scored)
    if ok:
        msg = f"Smooth! Your filter cut the error from {rnd(raw_rms)} mm to {rnd(rms)} mm."
    elif stage == 1 and not ok_worst and worst > 100:
        msg = f"Glitches! A reading of 0 or 2000 mm drags an average way off (worst error {rnd(worst)} mm). Try the median, or ignore readings that jump too far."
    elif abs(bias) > 5:
        msg = f"Your line lags behind the moving robot: on average it says {rnd(abs(bias))} mm {'too far' if bias > 0 else 'too close'}. Old readings are always a little late."
    elif rms > raw_rms * 0.98:
        msg = "Your line is as bumpy as the raw sensor. Remember a few readings and combine them."
    elif not ok_worst:
        msg = f"Smoother, but the worst error is {rnd(worst)} mm. You need {L['worst']:g} mm or less."
    else:
        msg = f"Closer! Error {rnd(rms)} mm, but you need {L['rms']} mm or less."
    return {"ok": ok, "msg": msg, "frames": frames, "chart": chart, "metrics": metrics, "info": {"rms": rnd(rms, 2), "worst": rnd(worst, 2)}}
