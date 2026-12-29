"""Answer checking and scoring, shared by every module.

Pure functions only: nothing is saved here. The future student platform can
store results; the public sampler never does.
"""

from __future__ import annotations

from fractions import Fraction

from . import formats


def _parse_fraction(value):
    """Accept "3/4", [3, 4], (3, 4), 0.75 or Fraction. Returns Fraction or None."""
    try:
        if isinstance(value, (list, tuple)) and len(value) == 2:
            return Fraction(int(value[0]), int(value[1]))
        if isinstance(value, str):
            return Fraction(value.strip().replace(" ", ""))
        return Fraction(value).limit_denominator(1000)
    except (ValueError, ZeroDivisionError, TypeError):
        return None


def _check_choice(exercise: dict, answer) -> dict:
    return {"correct": str(answer).strip().lower() == str(exercise["answer"]).strip().lower(), "feedback": ""}


def _check_number(exercise: dict, answer) -> dict:
    try:
        ok = abs(float(answer) - float(exercise["answer"])) <= float(exercise.get("tolerance", 0)) + 1e-9
    except (TypeError, ValueError):
        return {"correct": False, "feedback": "Please type a number."}
    return {"correct": ok, "feedback": ""}


def _check_fraction(exercise: dict, answer) -> dict:
    """Fractions count as correct if equivalent (2/4 == 1/2), with a nudge to write the simplest form."""
    expected = exercise["answer"]
    got = _parse_fraction(answer)
    want = Fraction(expected[0], expected[1])
    if got is None:
        return {"correct": False, "feedback": "Type a fraction like 3/4."}
    correct = got == want
    feedback = ""
    if correct and isinstance(answer, str) and answer.strip().replace(" ", "") != f"{want.numerator}/{want.denominator}":
        feedback = f"Correct! You can also write it as {want.numerator}/{want.denominator}."
    return {"correct": correct, "feedback": feedback}


# The engine's built-in formats for dict questions. Old robotics names stay as aliases.
formats.register_format("multiple_choice", _check_choice, aliases=("choice",), subject="engine",
                        description="Pick one answer choice")
formats.register_format("number_entry", _check_number, aliases=("number",), subject="engine",
                        description="Type a number (with an optional tolerance)")
formats.register_format("fraction_entry", _check_fraction, aliases=("fraction",), subject="engine",
                        description="Type a fraction; equivalent fractions count")


def check_answer(exercise: dict, answer) -> dict:
    """Check a student's answer against an exercise dict.

    Returns {"correct": bool, "points": int, "feedback": str, "expected": ...}.
    The exercise's "format" picks the checker from the answer-format registry,
    so a format registered by any subject works here too.
    """
    try:
        result = formats.check(exercise["format"], exercise, answer)
    except formats.UnknownFormatError as exc:
        raise ValueError(str(exc)) from None
    correct = bool(result["correct"])
    feedback = result.get("feedback", "")
    if not feedback:
        feedback = ("Correct! " if correct else "Not quite. ") + exercise.get("explain", "")
    return {
        "correct": correct,
        "points": 10 if correct else 0,
        "feedback": feedback.strip(),
        "expected": exercise["answer"],
    }


def climb_stars(sim_result: dict) -> int:
    """0–3 stars for a simulated climb: 0 if it failed, more for faster times."""
    if sim_result.get("result") != "climbs" or sim_result.get("time_s") is None:
        return 0
    speed = sim_result["ramp_length_m"] / sim_result["time_s"]
    if speed >= 0.35:
        return 3
    if speed >= 0.12:
        return 2
    return 1


def score_set(results: list) -> dict:
    """Summarize a list of check_answer results."""
    total = len(results)
    right = sum(1 for r in results if r["correct"])
    return {
        "answered": total,
        "correct": right,
        "points": sum(r["points"] for r in results),
        "percent": round(100 * right / total) if total else 0,
    }
