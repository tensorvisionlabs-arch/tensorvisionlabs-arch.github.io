"""Streaks, Mastery Checks, levels and points, shared by every subject.

The rule (from MathQuest): a problem solved on the first try without help adds
to the streak. A streak of `streak_up` unlocks a Mastery Check (no hints).
Passing it moves the student up a level; anything else starts the streak over
at the same level. Every finished problem reports one outcome:

    independent    correct on the first try, no help
    guided         correct after help
    revealed       the answer was shown
    mastery_pass   passed the Mastery Check
    mastery_fail   missed the Mastery Check

Pure logic with no UI and no storage, so Colab, the browser and the server
can all use it. Saving a student's progress is the platform's job.
"""

from __future__ import annotations

from dataclasses import dataclass, field

OUTCOMES = ("independent", "guided", "revealed", "mastery_pass", "mastery_fail")

DEFAULT_POINTS = {
    "independent": 10,
    "guided": 5,
    "revealed": 0,
    "mastery_pass": 25,
    "mastery_fail": 0,
}

# Events returned by MasteryTracker.record, for the front end to celebrate or explain.
MASTERY_UNLOCKED = "mastery_unlocked"
LEVEL_UP = "level_up"
TOPIC_MASTERED = "topic_mastered"
STREAK_RESET = "streak_reset"


@dataclass
class MasteryTracker:
    """One student's progress on one topic."""

    max_level: int = 3
    streak_up: int = 3
    points: dict = field(default_factory=lambda: dict(DEFAULT_POINTS))
    level: int = 1
    score: int = 0
    streak: int = 0
    mode: str = "practice"        # "practice" or "mastery" (the next problem is a Mastery Check)

    def record(self, outcome: str) -> list:
        """Apply one finished problem's outcome. Returns the events it caused, in order."""
        if outcome not in OUTCOMES:
            raise ValueError(f"Unknown outcome {outcome!r}. Use one of {OUTCOMES}.")
        self.score += self.points.get(outcome, 0)
        events = []
        if outcome == "independent":
            self.streak += 1
            self.mode = "mastery" if self.streak >= self.streak_up else "practice"
            if self.mode == "mastery":
                events.append(MASTERY_UNLOCKED)
        elif outcome == "mastery_pass":
            self.streak, self.mode = 0, "practice"
            if self.level < self.max_level:
                self.level += 1
                events.append(LEVEL_UP)
            else:
                events.append(TOPIC_MASTERED)
        else:  # guided, revealed, mastery_fail: the streak starts over at the same level
            if self.streak:
                events.append(STREAK_RESET)
            self.streak, self.mode = 0, "practice"
        return events

    def reset(self) -> None:
        """Start a topic over (the score is kept)."""
        self.level, self.streak, self.mode = 1, 0, "practice"
