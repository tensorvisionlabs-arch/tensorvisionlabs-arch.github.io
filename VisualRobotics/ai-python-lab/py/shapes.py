"""AI & Python Level 1 Unit 4, Shape Toolkit: functions with inputs.

The student writes drawing functions, and the game calls them with different
inputs, each in its own spot and color, to check they work for any size.
Stage 0: square(size), called at three sizes.
Stage 1: polygon(sides, size), turning 360 / sides each time.
Stage 2: ring(count, sides, size), which must reuse polygon().
"""

from __future__ import annotations

import ast
import math

from lab import CodeError, execute, namespace

MAX_LINES = 3000
INKS = ["blue", "red", "green", "purple", "orange", "pink"]
TESTS = {
    0: [("square", (40,), (-200, -40)), ("square", (70,), (-110, -40)), ("square", (110,), (20, -55))],
    1: [("polygon", (3, 90), (-230, -50)), ("polygon", (5, 60), (-90, -50)), ("polygon", (6, 45), (30, -50)), ("polygon", (8, 35), (150, -50))],
    2: [("ring", (8, 6, 32), (-120, 0)), ("ring", (12, 4, 40), (130, 0))],
}
SIGS = {"square": "size", "polygon": "sides, size", "ring": "count, sides, size"}


class Turtle:
    def __init__(self):
        self.x = self.y = 0.0
        self.heading = 0.0
        self.pen = "blue"
        self.segs: list[list] = []

    def forward(self, n):
        n = number(n, "forward")
        a = math.radians(self.heading)
        nx, ny = self.x + n * math.cos(a), self.y + n * math.sin(a)
        if abs(nx) > 600 or abs(ny) > 600:
            raise CodeError("Your turtle walked off the page. Check the numbers you pass to forward().")
        self.segs.append([round(self.x, 2), round(self.y, 2), round(nx, 2), round(ny, 2), self.pen])
        if len(self.segs) > MAX_LINES:
            raise CodeError(f"Your turtle drew over {MAX_LINES} lines. Is a loop repeating too many times?")
        self.x, self.y = nx, ny

    def back(self, n):
        self.forward(-number(n, "back"))

    def left(self, deg):
        self.heading = (self.heading + number(deg, "left")) % 360

    def right(self, deg):
        self.heading = (self.heading - number(deg, "right")) % 360

    def place(self, x, y, pen):
        self.x, self.y, self.heading, self.pen = float(x), float(y), 0.0, pen


def number(v, name):
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise CodeError(f"{name}() needs a number, like {name}(90).")
    return float(v)


def key(seg):
    a = tuple(0 if round(v) == 0 else round(v) for v in seg[0:2])
    b = tuple(0 if round(v) == 0 else round(v) for v in seg[2:4])
    return tuple(sorted([a, b]))


def poly_segs(t: Turtle, sides: int, size: float):
    for _ in range(sides):
        t.forward(size)
        t.left(360 / sides)


def expected(name, args, at, pen):
    t = Turtle()
    t.place(*at, pen)
    if name == "square":
        poly_segs(t, 4, args[0])
    elif name == "polygon":
        poly_segs(t, *args)
    else:
        count, sides, size = args
        for _ in range(count):
            poly_segs(t, sides, size)
            t.left(360 / count)
    return t.segs


def mirrored(segs, at):
    """The same shape drawn with right turns instead of left turns."""
    x0, y0 = at
    return [[s[0], 2 * y0 - s[1], s[2], 2 * y0 - s[3], s[4]] for s in segs]


def calls_inside(code: str, fn: str, callee: str) -> bool:
    for node in ast.walk(ast.parse(code)):
        if isinstance(node, ast.FunctionDef) and node.name == fn:
            return any(isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == callee for n in ast.walk(node))
    return False


def describe(name, args):
    return f"{name}({', '.join(str(a) for a in args)})"


def run_stage(stage: int, code: str, seed: int) -> dict:
    t = Turtle()
    ns = namespace(forward=t.forward, back=t.back, left=t.left, right=t.right)
    execute(code, ns)
    t.segs.clear()  # anything drawn outside the functions doesn't count
    rows, target, owner = [], [], []
    for i, (name, args, at) in enumerate(TESTS[stage]):
        fn = ns.get(name)
        if not callable(fn):
            raise CodeError(f"Your code needs a function called {name}({SIGS[name]}). Did you delete or rename it?")
        pen = INKS[i % len(INKS)]
        t.place(*at, pen)
        start = len(t.segs)
        fn(*args)
        drew = t.segs[start:]
        owner += [i] * len(drew)
        want = expected(name, args, at, pen)
        target += want
        have = {key(s) for s in drew if key(s)[0] != key(s)[1]}
        ok = have in ({key(s) for s in want}, {key(s) for s in mirrored(want, at)})
        back_home = abs(t.x - at[0]) < 0.5 and abs(t.y - at[1]) < 0.5
        rows.append([describe(name, args), len(drew), ok, back_home])
    reuse = stage < 2 or calls_inside(code, "ring", "polygon")
    good = all(r[2] for r in rows)
    ok = good and reuse
    if ok:
        msg = {
            0: "One function, any size! You wrote the steps once and the size changes every time you call it.",
            1: "Triangles to octagons from one function. The turn is always 360 ÷ sides, because the turtle spins once all the way around.",
            2: "A function that calls a function! ring() reuses polygon(), so you built a bigger tool out of a smaller one.",
        }[stage]
    elif good:
        msg = "Right pictures! Now make ring() call polygon() instead of drawing the sides itself. That's the whole point of a toolkit."
    else:
        bad = next(r for r in rows if not r[2])
        if bad[1] == 0:
            msg = f"{bad[0]} didn't draw anything. Does the function call forward()?"
        elif stage == 0:
            msg = f"{bad[0]} drew the wrong square. Use the input: forward(size), not a fixed number."
        elif stage == 1:
            msg = f"{bad[0]} doesn't close up. Loop sides times and turn 360 / sides each time."
        else:
            msg = f"{bad[0]} doesn't match the gray ring. Repeat count times: draw polygon(sides, size), then turn left(360 / count)."
    frames = [{"t": round(i * min(0.05, 5 / max(1, len(t.segs))), 3), "n": i + 1} for i in range(len(t.segs))] or [{"t": 0, "n": 0}]
    metrics = [[r[0], "✓ matches" if r[2] else "doesn't match", r[2]] for r in rows]
    if stage == 2:
        metrics.append(["ring() reuses polygon()", "yes" if reuse else "no", reuse])
    return {"ok": ok, "msg": msg, "segs": t.segs, "target": target, "owner": owner, "labels": [r[0] for r in rows],
            "frames": frames, "metrics": metrics}
