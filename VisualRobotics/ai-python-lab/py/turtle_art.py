"""AI & Python Level 1 Unit 2, Pattern Painter: turtle drawing and loops.

A tiny turtle: forward(), back(), left(), right(), color(). It starts in the
middle facing right. Each stage has a target picture; the student's lines
must match the target's lines exactly (in any order or direction), and the
code must use a for loop (stage 2: a loop inside a loop).
"""

from __future__ import annotations

import ast
import math

from lab import CodeError, execute, namespace

MAX_LINES = 3000
COLORS = {"red", "orange", "yellow", "green", "blue", "purple", "pink", "black"}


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
        if abs(nx) > 400 or abs(ny) > 400:
            raise CodeError("Your turtle walked off the page. Use smaller numbers in forward().")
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

    def color(self, name):
        if str(name).lower() not in COLORS:
            raise CodeError(f"color() knows these colors: {', '.join(sorted(COLORS))}.")
        self.pen = str(name).lower()


def number(v, name):
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise CodeError(f"{name}() needs a number, like {name}(90).")
    return float(v)


def draw(code: str) -> Turtle:
    t = Turtle()
    ns = namespace(forward=t.forward, back=t.back, left=t.left, right=t.right, color=t.color)
    execute(code, ns)
    return t


def key(seg):
    a = (round(seg[0]), round(seg[1]))
    b = (round(seg[2]), round(seg[3]))
    a = tuple(0 if v == 0 else v for v in a)
    b = tuple(0 if v == 0 else v for v in b)
    return tuple(sorted([a, b]))


def target(stage: int) -> Turtle:
    t = Turtle()
    if stage == 0:
        for _ in range(4):
            t.forward(100)
            t.left(90)
    elif stage == 1:
        for _ in range(5):
            t.forward(150)
            t.right(144)
    else:
        for _ in range(12):
            for _ in range(4):
                t.forward(70)
                t.left(90)
            t.left(30)
    return t


def loop_depth(code: str) -> int:
    tree = ast.parse(code)

    def depth(node, d=0):
        best = d
        for child in ast.iter_child_nodes(node):
            nd = d + 1 if isinstance(child, (ast.For, ast.While)) else d
            best = max(best, depth(child, nd))
        return best

    return depth(tree)


NAMES = ["square", "star", "flower"]


def run_stage(stage: int, code: str, seed: int) -> dict:
    t = draw(code)
    want = target(stage)
    have_keys = {key(s) for s in t.segs if key(s)[0] != key(s)[1]}
    want_keys = {key(s) for s in want.segs}
    loops = loop_depth(code)
    need_loops = 2 if stage == 2 else 1
    match = have_keys == want_keys
    ok = match and loops >= need_loops
    missing = len(want_keys - have_keys)
    extra = len(have_keys - want_keys)
    if ok:
        msg = {
            0: "A perfect square with a loop! 4 lines of code instead of 8.",
            1: "A star! Turning 144° five times adds up to 720°: two full spins.",
            2: "A flower from a loop inside a loop: 12 squares and 48 lines from 5 lines of code.",
        }[stage]
    elif match:
        msg = "That's the right picture! Now draw it with a for loop." if need_loops == 1 else "Right picture! Now use a loop inside a loop: one loop draws a square, the outer loop repeats it."
    elif not t.segs:
        msg = "Your turtle didn't draw anything. Call forward() to draw a line."
    elif missing and not extra:
        msg = f"Good start! {missing} line{'s' if missing != 1 else ''} of the {NAMES[stage]} still missing. Repeat more times?"
    else:
        msg = f"Your drawing doesn't match the gray {NAMES[stage]} yet. Check the length in forward() and the angle you turn."
    frames = [{"t": round(i * min(0.25, 6 / max(1, len(t.segs))), 3), "n": i + 1} for i in range(len(t.segs))] or [{"t": 0, "n": 0}]
    metrics = [
        ["Lines that match the target", f"{len(want_keys & have_keys)} of {len(want_keys)}", match],
        ["Extra lines", str(extra), extra == 0],
        ["Uses a loop" if need_loops == 1 else "Loop inside a loop", "yes" if loops >= need_loops else "no", loops >= need_loops],
    ]
    return {"ok": ok, "msg": msg, "segs": t.segs, "target": want.segs, "frames": frames, "metrics": metrics,
            "turtle": [round(t.x, 1), round(t.y, 1), round(t.heading, 1)]}
