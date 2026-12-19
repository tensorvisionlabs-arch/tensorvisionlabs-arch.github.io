"""Shared helpers for the Level 4 Python robotics labs.

Every mission file (tug.py, drive.py, ...) defines STAGES and
run_stage(stage, code, seed) -> dict. The page calls run(mission, stage, code)
inside Pyodide and gets back JSON: whether the student passed, a message,
keyframes to animate, and (for telemetry missions) a chart.

Standard library only, so the same files run in the browser and in pytest.
"""

from __future__ import annotations

import json
import math
import random
import traceback

USER_FILE = "<your code>"
# Code from earlier stages that a capstone can import (the page fills this in before a run).
LIBRARY: list = []

# Constants students use, in the style of VEXcode Python.
FORWARD, REVERSE = "forward", "reverse"
LEFT, RIGHT = "left", "right"
MM, TURNS, DEGREES = "mm", "turns", "degrees"
SECONDS, MSEC = "seconds", "msec"
RED, BLUE, YELLOW, NONE = "red", "blue", "yellow", "none"


class Stop(Exception):
    """The robot stopped the run: a crash, falling off the table, or a time limit."""


class CodeError(Exception):
    """The student's code broke a rule of the robot (wrong unit, bad value...)."""


def namespace(**api) -> dict:
    ns = {"__name__": "__main__", "math": math}
    ns.update(api)
    return ns


def execute(code: str, ns: dict) -> None:
    exec(compile(code, USER_FILE, "exec"), ns)


def user_function(ns: dict, name: str, args: str):
    fn = ns.get(name)
    if not callable(fn):
        raise CodeError(f"Your code needs a function called {name}({args}). Did you delete or rename it?")
    return fn


def as_number(value, name: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        shown = "nothing (None). Did you forget return?" if value is None else repr(value)[:40]
        raise CodeError(f"{name} must return a number, but it returned {shown}")
    if math.isnan(value) or math.isinf(value):
        raise CodeError(f"{name} returned {value}. Check for dividing by zero.")
    return float(value)


def describe_error(exc: BaseException) -> str:
    """One friendly line that points at the student's own line number."""
    if isinstance(exc, CodeError):
        return str(exc)
    line = None
    if isinstance(exc, SyntaxError) and exc.filename == USER_FILE:
        line = exc.lineno
    else:
        for frame in traceback.extract_tb(exc.__traceback__):
            if frame.filename == USER_FILE:
                line = frame.lineno
    if isinstance(exc, RecursionError):
        text = "RecursionError: a function keeps calling itself"
    elif isinstance(exc, SyntaxError):
        text = f"SyntaxError: {exc.msg}"
    else:
        text = f"{type(exc).__name__}: {exc}"
    return f"Line {line}: {text}" if line else text


def run(mission, stage: int, code: str, seed: int | None = None) -> str:
    """Run one stage and return the result as JSON for the page."""
    if seed is None:
        seed = random.randrange(1_000_000)
    try:
        out = mission.run_stage(stage, code, seed)
    except Exception as exc:  # the student's code or a robot rule failed
        out = {"ok": False, "error": describe_error(exc), "frames": getattr(exc, "frames", [])}
    out.setdefault("frames", [])
    out["seed"] = seed
    return json.dumps(out, allow_nan=False, default=lambda v: round(float(v), 3))


def rnd(v: float, nd: int = 1) -> float:
    return round(float(v), nd)
