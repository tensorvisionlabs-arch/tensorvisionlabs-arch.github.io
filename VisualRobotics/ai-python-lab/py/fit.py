"""AI & Python Level 3 Units 3-4, Price Predictor: lines of best fit, training
with gradient descent, and training vs. testing.

Pizza price from the number of toppings. Stage 0: pick m and b by hand.
Stage 1: let the computer learn m and b by stepping downhill (gradient descent).
Stage 2: write mse() and pick the curve that does best on TEST data, not the
one that memorizes the training data.

Stages 0 and 2 use the same data every run so students can tinker; stage 1
gets new pizzas every run.
"""

from __future__ import annotations

import math
import random

from lab import as_number, execute, namespace, user_function

STAGES = ["by hand", "gradient descent", "train vs test"]
DEGREES = list(range(1, 9))


def pizzas(seed: int, m: float, b: float, n: int = 14):
    rng = random.Random(seed)
    xs = [rng.randint(0, 10) for _ in range(n)]
    return [(x, round(m * x + b + rng.gauss(0, 0.8), 2)) for x in xs]


def best_line(data):
    n = len(data)
    mx = sum(x for x, _ in data) / n
    my = sum(y for _, y in data) / n
    sxx = sum((x - mx) ** 2 for x, _ in data)
    m = sum((x - mx) * (y - my) for x, y in data) / sxx
    return m, my - m * mx


def line_mse(data, m, b):
    return sum((m * x + b - y) ** 2 for x, y in data) / len(data)


def curve_data():
    rng = random.Random(11)
    def truth(x):
        return 6 + 1.6 * x - 0.11 * x * x
    pts = [(round(rng.uniform(0, 10), 2), 0.0) for _ in range(24)]
    pts = [(x, round(truth(x) + rng.gauss(0, 0.9), 2)) for x, _ in pts]
    return pts[:12], pts[12:]


def polyfit(points, degree):
    """Least squares on x scaled to -1..1, solved with Gaussian elimination."""
    k = degree + 1
    A = [[0.0] * (k + 1) for _ in range(k)]
    for x, y in points:
        s = (x - 5) / 5
        powers = [s ** i for i in range(k)]
        for i in range(k):
            for j in range(k):
                A[i][j] += powers[i] * powers[j]
            A[i][k] += powers[i] * y
    for i in range(k):
        A[i][i] += 1e-9
    for c in range(k):
        p = max(range(c, k), key=lambda r: abs(A[r][c]))
        A[c], A[p] = A[p], A[c]
        for r in range(k):
            if r != c:
                f = A[r][c] / A[c][c]
                for j in range(c, k + 1):
                    A[r][j] -= f * A[c][j]
    coef = [A[i][k] / A[i][i] for i in range(k)]

    def predict(x):
        s = (x - 5) / 5
        return sum(c * s ** i for i, c in enumerate(coef))
    return predict


def ref_mse(predict, points):
    return sum((predict(x) - y) ** 2 for x, y in points) / len(points)


def sample(predict):
    return [[round(x / 4, 2), round(max(-5, min(30, predict(x / 4))), 2)] for x in range(0, 41)]


def run_stage(stage: int, code: str, seed: int) -> dict:
    if stage == 0:
        data = pizzas(5, 1.25, 8.0)
        ns = namespace()
        execute(code, ns)
        m = as_number(ns.get("m"), "m")
        b = as_number(ns.get("b"), "b")
        err = line_mse(data, m, b)
        bm, bb = best_line(data)
        best = line_mse(data, bm, bb)
        ok = err <= 1.2
        if ok:
            msg = f"Your line fits! Average squared error {err:.2f}. The very best line has {best:.2f}. Next, the computer finds it for you."
        else:
            above = sum(m * x + b > y for x, y in data)
            hint = "Most dots are below your line: lower b or m." if above > len(data) * 0.7 else "Most dots are above your line: raise b or m." if above < len(data) * 0.3 else "Your line crosses the dots at the wrong angle: change m, the slope."
            msg = f"Error {err:.2f}, you need 1.2 or less. {hint}"
        metrics = [["Your error (average squared)", f"{err:.2f}", ok], ["Your line", f"price = {m:g} × toppings + {b:g}", None]]
        return {"ok": ok, "msg": msg, "data": data, "lines": [[m, b]], "frames": [{"t": 0, "k": 0}, {"t": 0.8, "k": 0}], "metrics": metrics}

    if stage == 1:
        rng = random.Random(seed)
        data = pizzas(seed, round(rng.uniform(0.8, 1.6), 2), round(rng.uniform(6, 10), 1))
        steps = []

        def show(m, b):
            if len(steps) < 5000:
                steps.append((float(m), float(b)))
        ns = namespace(DATA=list(data), show=show)
        execute(code, ns)
        m = as_number(ns.get("m"), "m")
        b = as_number(ns.get("b"), "b")
        err = line_mse(data, m, b)
        bm, bb = best_line(data)
        best = line_mse(data, bm, bb)
        ok = err <= best * 1.03 + 0.02
        if ok:
            msg = f"The computer learned m = {m:.2f} and b = {b:.2f} by itself, taking small steps downhill. That's how AI models train!"
        elif len(steps) > 1 and steps[-1] == steps[0]:
            msg = "m and b never changed. Inside the loop, step downhill: m = m - lr * grad_m (and the same for b)."
        elif math.isnan(err) or err > 1e6:
            msg = "m and b blew up! A learning rate that's too big makes each step overshoot."
        else:
            msg = f"Error {err:.2f}, but the best line has {best:.2f}. Did you step DOWNhill (minus), and enough times?"
        pick = steps[:: max(1, len(steps) // 60)][:60] + steps[-1:] if steps else [(m, b)]
        lines = [[round(a, 3), round(c, 3)] for a, c in pick]
        frames = [{"t": round(i * 0.06, 2), "k": i} for i in range(len(lines))]
        metrics = [["Your error", f"{err:.3f}", ok], ["Best possible", f"{best:.3f}", None], ["Learned line", f"price = {m:.2f} × toppings + {b:.2f}", None]]
        return {"ok": ok, "msg": msg, "data": data, "lines": lines, "frames": frames, "metrics": metrics}

    train, test = curve_data()
    ns = namespace()
    execute(code, ns)
    fn = user_function(ns, "mse", "predict, points")
    probe = polyfit(train, 2)
    for pts in (train, test, [(1, 3.0), (2, 9.5)]):
        got = as_number(fn(probe, list(pts)), "mse(predict, points)")
        want = ref_mse(probe, pts)
        if abs(got - want) > 1e-6 * max(1, want):
            msg = f"mse() gave {got:.4f} but the mean squared error is {want:.4f}. For each point, add (predict(x) - y) squared. Then divide by the number of points."
            return {"ok": False, "msg": msg, "train": train, "test": test, "rows": [], "frames": [{"t": 0, "k": 0}],
                    "metrics": [["mse() is right", f"{got:.4f} (should be {want:.4f})", False]]}
    rows = []
    for d in DEGREES:
        f = polyfit(train, d)
        rows.append((d, fn(f, list(train)), fn(f, list(test))))
    table = "degree  train error  test error\n" + "\n".join(f"  {d}      {tr:8.2f}   {te:8.2f}" for d, tr, te in rows)
    best = min(rows, key=lambda r: r[2])[0]
    pick = ns.get("best_degree")
    ok = pick == best
    if ok:
        msg = f"Degree {best} wins on the test data. Degree 8 hugs every training dot but misses new ones: that's overfitting."
    elif pick == min(rows, key=lambda r: r[1])[0]:
        msg = f"Degree {pick} has the lowest TRAINING error, but it memorized those dots. Pick the lowest TEST error in the table."
    elif pick not in DEGREES:
        msg = "Read the table below, then set best_degree to the degree (1 to 8) with the lowest test error."
    else:
        msg = f"Not quite: degree {pick} has test error {rows[pick - 1][2]:.2f}. Look for the smallest number in the test error column."
    curves = {str(d): sample(polyfit(train, d)) for d in (best, 8, pick if pick in DEGREES else best)}
    metrics = [["Your best_degree", repr(pick), ok], ["Its test error", f"{rows[pick - 1][2]:.2f}" if pick in DEGREES else "-", None]]
    return {"ok": ok, "msg": msg, "train": train, "test": test, "rows": [[d, round(tr, 3), round(te, 3)] for d, tr, te in rows],
            "curves": curves, "pick": pick if pick in DEGREES else None, "best": best, "stdout": table + "\n",
            "frames": [{"t": 0, "k": 0}, {"t": 0.8, "k": 1}], "metrics": metrics}
