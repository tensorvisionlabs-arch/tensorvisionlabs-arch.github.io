"""JSON-in, JSON-out wrappers for the browser sampler and the server.

The sampler page calls these through Pyodide with JSON strings, which keeps
the JavaScript side simple and the data plain.
"""

from __future__ import annotations

import json

from ..engine import scoring
from .volcano import climb_outcome, make_exercise, make_set, preset_ratio, simulate_climb


def _ratio(params: dict) -> float:
    if "preset" in params:
        return preset_ratio(params["preset"])
    return float(params.get("ratio", 1.0))


def volcano_simulate(params_json: str) -> str:
    """{"slope_deg": 25, "preset": "turtle"} or {"slope_deg": 25, "ratio": 2.5}"""
    p = json.loads(params_json)
    sim = simulate_climb(
        float(p.get("slope_deg", 25)),
        _ratio(p),
        ramp_length_m=float(p.get("ramp_length_m", 1.5)),
        start_speed_ms=float(p.get("start_speed_ms", 0.5)),
    )
    sim["stars"] = scoring.climb_stars(sim)
    return json.dumps(sim)


def volcano_outcome(params_json: str) -> str:
    p = json.loads(params_json)
    return json.dumps(climb_outcome(float(p.get("slope_deg", 25)), _ratio(p)))


def exercise(kind: str, seed: int) -> str:
    return json.dumps(make_exercise(kind, int(seed)))


def practice_set(seed: int, count: int, tier: int) -> str:
    """A list of {"kind", "seed"} for one age band; fetch each with exercise()."""
    exs = make_set(int(seed), int(count), int(tier))
    return json.dumps([{"kind": e["kind"], "seed": int(e["id"].rsplit(":", 1)[1])} for e in exs])


def check(kind: str, seed: int, answer_json: str) -> str:
    """Rebuild the exercise from kind + seed, so the client never needs the answer key."""
    ex = make_exercise(kind, int(seed))
    return json.dumps(scoring.check_answer(ex, json.loads(answer_json)))
