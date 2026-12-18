"""AI & Python Level 2 Unit 2, Chart Maker: make charts with matplotlib-style code.

The browser has no real matplotlib, so the student's `import matplotlib.pyplot
as plt` gets a small stand-in with the same names (bar, plot, scatter, title,
xlabel, ylabel, show). It records every call and the page draws the chart.
"""

from __future__ import annotations

import random
import sys
import types
from collections import Counter

from lab import CodeError, execute, namespace

STAGES = ["bar", "line", "scatter"]
DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
PET_KINDS = ["dog", "cat", "fish", "hamster", "lizard"]


def data(seed: int, up=None):
    rng = random.Random(seed)
    pets = rng.choices(PET_KINDS, [6, 5, 3, 2, 1], k=30)
    base = rng.randint(58, 72)
    temps = [base + rng.randint(-3, 3) + d * rng.choice([1, 2]) for d in range(7)]
    up = rng.random() < 0.5 if up is None else up
    hours = [round(rng.uniform(0.5, 8), 1) for _ in range(16)]
    scores = [max(20, min(100, round((40 + 7 * h if up else 95 - 7 * h) + rng.gauss(0, 6)))) for h in hours]
    return pets, temps, hours, scores, "up" if up else "down"


def seq(v, what):
    try:
        return list(v)
    except TypeError:
        raise CodeError(f"{what} needs a list of values, like [1, 2, 3].") from None


class Plot:
    def __init__(self):
        self.calls: list[dict] = []
        self.title_ = self.xlabel_ = self.ylabel_ = ""

    def bar(self, x, height, *a, **k):
        self.calls.append({"kind": "bar", "x": [str(v) for v in seq(x, "plt.bar")], "y": seq(height, "plt.bar")})

    def plot(self, x, y=None, *a, **k):
        if y is None:
            x, y = list(range(len(seq(x, "plt.plot")))), x
        self.calls.append({"kind": "line", "x": seq(x, "plt.plot"), "y": seq(y, "plt.plot")})

    def scatter(self, x, y, *a, **k):
        self.calls.append({"kind": "scatter", "x": seq(x, "plt.scatter"), "y": seq(y, "plt.scatter")})

    def title(self, s, *a, **k):
        self.title_ = str(s)

    def xlabel(self, s, *a, **k):
        self.xlabel_ = str(s)

    def ylabel(self, s, *a, **k):
        self.ylabel_ = str(s)

    def show(self, *a, **k):
        pass

    def module(self):
        m = types.ModuleType("matplotlib.pyplot")
        for name in ("bar", "plot", "scatter", "title", "xlabel", "ylabel", "show"):
            setattr(m, name, getattr(self, name))
        return m


def make_plot(code: str, **given):
    p = Plot()
    pyplot = p.module()
    mpl = types.ModuleType("matplotlib")
    mpl.pyplot = pyplot
    saved = {k: sys.modules.get(k) for k in ("matplotlib", "matplotlib.pyplot")}
    sys.modules["matplotlib"], sys.modules["matplotlib.pyplot"] = mpl, pyplot
    try:
        ns = namespace(**given)
        execute(code, ns)
    finally:
        for k, v in saved.items():
            if v is None:
                sys.modules.pop(k, None)
            else:
                sys.modules[k] = v
    return p, ns


def plain(v):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return str(v)
    return int(f) if f == int(f) else round(f, 2)


def run_stage(stage: int, code: str, seed: int) -> dict:
    pets, temps, hours, scores, trend = data(seed)
    # The scatter stage keeps the same dots every run, so students can read
    # them and then type their answer: hours of video games vs. quiz score.
    _, _, hours, scores, trend = data(4, up=False)
    p, ns = make_plot(code, PETS=list(pets), TEMPS=list(temps), DAYS=list(DAYS), HOURS=list(hours), SCORES=list(scores))
    want_kind = STAGES[stage]
    call = next((c for c in reversed(p.calls) if c["kind"] == want_kind), None)
    checks = []
    if stage == 0:
        want = Counter(pets)
        got = dict(zip(call["x"], call["y"])) if call else {}
        right = call is not None and len(call["x"]) == len(call["y"]) and got == dict(want)
        checks.append(["A bar for each pet with its count", right])
        ok = right
        if ok:
            msg = "Your bar chart is right! Counter counted all 30 pets in one line, and plt.bar drew them."
        elif call is None:
            msg = "No bar chart yet. Count the pets, then call plt.bar(names, counts)."
        else:
            wrong = next((k for k in want if got.get(k) != want[k]), None)
            msg = f"The {wrong} bar should be {want[wrong]} tall." if wrong else "Some bars aren't pets from the list."
    elif stage == 1:
        right = call is not None and [plain(v) for v in call["y"]] == temps and len(call["x"]) == 7
        titled, labeled = bool(p.title_.strip()), bool(p.ylabel_.strip())
        checks += [["Line of the 7 temperatures", right], ["Has a title", titled], ["Has a y-axis label", labeled]]
        ok = right and titled and labeled
        if ok:
            msg = "A clear line chart with a title and a label. Anyone can read it now!"
        elif call is None:
            msg = "No line yet. Use plt.plot(DAYS, TEMPS)."
        elif not right:
            msg = "Plot the days across and TEMPS up: plt.plot(DAYS, TEMPS)."
        else:
            msg = "Good line! A chart also needs words: add plt.title(...) and plt.ylabel(...)."
    else:
        right = call is not None and [plain(v) for v in call["x"]] == hours and [plain(v) for v in call["y"]] == scores
        said = str(ns.get("trend", "")).strip().lower()
        checks += [["Scatter of HOURS and SCORES", right], ["trend matches the dots", said == trend]]
        ok = right and said == trend
        if ok:
            msg = f"Yes, the dots go {trend}! " + "More hours of video games went with LOWER quiz scores in this class. That's a pattern, not proof that games cause it!"
        elif not right:
            msg = "Make a scatter plot: plt.scatter(HOURS, SCORES). Gaming hours go across, quiz scores go up."
        elif said not in ("up", "down"):
            msg = "Look at your dots, then set trend = \"up\" or trend = \"down\"."
        else:
            msg = f"Look again: do the dots climb or fall from left to right? Not {said}."
    plot = {"calls": [{**c, "x": [plain(v) for v in c["x"]][:60], "y": [plain(v) for v in c["y"]][:60]} for c in p.calls[-4:]],
            "title": p.title_[:60], "xlabel": p.xlabel_[:40], "ylabel": p.ylabel_[:40]}
    frames = [{"t": 0, "g": 0}, {"t": 1.2, "g": 1}]
    return {"ok": ok, "msg": msg, "plot": plot, "frames": frames, "metrics": [[a, "", b] for a, b in checks]}
