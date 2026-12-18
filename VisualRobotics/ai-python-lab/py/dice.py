"""AI & Python Level 2 Unit 4, Probability Lab: simulations with random numbers.

Stage 0: roll() -> a fair die. Stage 1: roll_two() -> the sum of two dice, and
most_common. Stage 2: estimate_pi(n) by throwing random darts at a square.
"""

from __future__ import annotations

import math
import random

from lab import CodeError, execute, namespace, user_function

STAGES = ["one die", "two dice", "pi"]


def whole(v, fn, lo, hi):
    if isinstance(v, bool) or not isinstance(v, int):
        shown = "nothing (None). Did you forget return?" if v is None else repr(v)[:30]
        raise CodeError(f"{fn} must return a whole number, but it returned {shown}. random.randint() gives whole numbers.")
    if not lo <= v <= hi:
        raise CodeError(f"{fn} returned {v}, but it should only give {lo} to {hi}.")
    return v


def run_stage(stage: int, code: str, seed: int) -> dict:
    random.seed(seed)
    ns = namespace(random=random)
    execute(code, ns)
    if stage == 0:
        fn = user_function(ns, "roll", "")
        n = 6000
        counts = [0] * 7
        for _ in range(n):
            counts[whole(fn(), "roll()", 1, 6)] += 1
        faces = counts[1:]
        fair = all(800 <= c <= 1200 for c in faces)
        ok = fair
        msg = (f"A fair die! Each face came up about 1,000 times out of 6,000, never exactly. That wobble is randomness." if ok else
               "Some faces never come up (or come up way too often). A fair die gives 1 to 6 equally: try random.randint(1, 6).")
        bars = [[str(i + 1), c] for i, c in enumerate(faces)]
        metrics = [["Rolls", f"{n:,}", None], ["Fewest of one face", str(min(faces)), min(faces) >= 800], ["Most of one face", str(max(faces)), max(faces) <= 1200]]
        return out(ok, msg, bars, metrics, expect=[1000] * 6)
    if stage == 1:
        fn = user_function(ns, "roll_two", "")
        n = 12000
        counts = [0] * 13
        for _ in range(n):
            counts[whole(fn(), "roll_two()", 2, 12)] += 1
        expect = [n * (6 - abs(7 - s)) / 36 for s in range(2, 13)]
        shape = all(abs(c - e) <= 0.2 * e + 40 for c, e in zip(counts[2:], expect))
        mc = ns.get("most_common")
        ok = shape and mc == 7
        if ok:
            msg = "7 wins! There are 6 ways to roll 7 (1+6, 2+5, 3+4, ...) but only 1 way to roll 2 or 12."
        elif not shape:
            msg = "Your sums don't look like two real dice. Roll two dice separately and add them. random.randint(2, 12) is NOT the same!"
        else:
            msg = "Your dice work! Now look at the chart and set most_common to the sum that came up most."
        bars = [[str(s), counts[s]] for s in range(2, 13)]
        metrics = [["Looks like two real dice", "", shape], ["most_common", repr(mc), mc == 7]]
        return out(ok, msg, bars, metrics, expect=[round(e) for e in expect])
    fn = user_function(ns, "estimate_pi", "n")
    vals = []
    for n in (20000, 20000):
        v = fn(n)
        if isinstance(v, bool) or not isinstance(v, (int, float)):
            raise CodeError("estimate_pi(n) must return a number. Did you forget return?")
        vals.append(float(v))
    err = max(abs(v - math.pi) for v in vals)
    ok = err < 0.06 and vals[0] != vals[1]
    if ok:
        msg = f"You found pi ≈ {vals[0]:.3f} by throwing random darts! The real value is 3.14159…"
    elif err >= 0.06:
        msg = f"Your estimate was {vals[0]:.3f}. Pi is about 3.14. Count darts where x*x + y*y <= 1, divide by n, then times 4."
    else:
        msg = "Your estimate is the same every run. Throw random darts with random.random()."
    rng = random.Random(seed)
    darts = [[round(rng.random(), 3), round(rng.random(), 3)] for _ in range(400)]
    metrics = [["Your estimate", f"{vals[0]:.4f}", ok], ["Real pi", f"{math.pi:.4f}", None]]
    return {"ok": ok, "msg": msg, "darts": darts, "estimate": round(vals[0], 4), "frames": [{"t": 0, "n": 0}, {"t": 2, "n": 400}], "metrics": metrics}


def out(ok, msg, bars, metrics, expect):
    return {"ok": ok, "msg": msg, "bars": bars, "expect": expect, "frames": [{"t": 0, "g": 0}, {"t": 1.5, "g": 1}], "metrics": metrics}
