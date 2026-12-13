"""Randomized Volcano Hill Climber exercises.

Each generator takes a seed and returns a plain dict, so the same seed gives
the same question in Colab, the browser and the server. Answers are checked
with ``visuallearning.engine.scoring.check_answer``.

Exercise dict shape:
    id        stable id, e.g. "volcano.gear_turns:42"
    kind      generator name
    tier      1, 2 or 3 (age band from the iCode syllabus, see TIERS)
    prompt    question text shown to the student (short and read-aloud friendly at Tier 1)
    format    "choice" | "number" | "fraction"
    choices   list of strings (only for "choice")
    choice_pictures  optional list, same order as choices, of picture keys the
              front end draws instead of relying on reading: "rabbit",
              "turtle", "hill:<degrees>", "gear:big", "gear:small"
    answer    the correct answer (string for choice, number, or [num, den])
    tolerance allowed numeric error (only for "number")
    hint      one-line nudge
    explain   why the answer is right, shown after answering
    tags      skills, e.g. math standard codes (verify before marketing use)
    scene     values the front end can use to draw the problem

Sets by age:
    Tier 1 (ages 5-8)   playful picture questions, no numbers to compute
    Tier 2 (ages 9-11)  light numbers inside short stories
    Tier 3 (ages 12+, middle-school robotics)  degrees, gear ratios, m/s
All three use the same physics underneath.
"""

from __future__ import annotations

import random
from math import gcd

from . import physics

PRESET_LABELS = {"rabbit": "Rabbit (fast)", "balanced": "Balanced", "turtle": "Turtle (strong)"}
KID_LABELS = {"rabbit": "Speedy Rabbit", "turtle": "Strong Turtle"}

TIERS = {
    1: {"label": "Ages 5–8", "style": "picture questions"},
    2: {"label": "Ages 9–11", "style": "story problems"},
    3: {"label": "Ages 12+ robotics", "style": "engineering questions"},
}

NAMES = ["Maya", "Leo", "Aria", "Sam", "Priya", "Diego", "Zoe", "Omar", "Lily", "Ethan"]

# Gentle and steep hills used in the kid questions. The physics decides who wins:
# Rabbit is faster on gentle hills and stalls on steep ones.
GENTLE_HILLS = [5, 8, 10]
STEEP_HILLS = [25, 30, 35]


def _rng(seed) -> random.Random:
    return random.Random(seed)


def predict_outcome(seed: int = 0) -> dict:
    """Tier 3: will this gear setting make it up a hill of this many degrees?"""
    r = _rng(seed)
    slope = r.choice([5, 10, 15, 20, 25, 30])
    preset = r.choice(["rabbit", "turtle"])
    out = physics.climb_outcome(slope, physics.preset_ratio(preset))
    answer = "It climbs" if out["result"] == "climbs" else "It slides back"
    return {
        "id": f"volcano.predict_outcome:{seed}",
        "kind": "predict_outcome",
        "tier": 3,
        "prompt": f"The volcano is {slope}° steep. The robot uses {PRESET_LABELS[preset]} gears. What happens?",
        "format": "choice",
        "choices": ["It climbs", "It slides back"],
        "answer": answer,
        "hint": "Fast gears are weak. Strong gears are slow. How steep is the hill?",
        "explain": out["message"],
        "tags": ["speed-vs-torque", "prediction"],
        "scene": {"slope_deg": slope, "preset": preset, "ratio": out["ratio"]},
    }


def gear_turns(seed: int = 0) -> dict:
    """Tier 3: how many times does the wheel turn? (ratios)"""
    r = _rng(seed)
    driving, driven = r.choice([(12, 36), (12, 24), (12, 60), (24, 12), (36, 12), (24, 72)])
    motor_turns = r.choice([3, 6, 9, 12, 18, 24, 30])
    # Keep answers whole numbers.
    while (motor_turns * driving) % driven:
        motor_turns += 1
    wheel = motor_turns * driving // driven
    return {
        "id": f"volcano.gear_turns:{seed}",
        "kind": "gear_turns",
        "tier": 3,
        "prompt": (
            f"The motor gear has {driving} teeth and drives a wheel gear with {driven} teeth. "
            f"If the motor turns {motor_turns} times, how many times does the wheel turn?"
        ),
        "format": "number",
        "answer": wheel,
        "tolerance": 0,
        "hint": f"Each motor turn moves {driving} teeth. How many full wheel turns is that?",
        "explain": f"{motor_turns} × {driving} ÷ {driven} = {wheel} wheel turns.",
        "tags": ["ratios", "TEKS 6.4 (verify)"],
        "scene": {"driving_teeth": driving, "driven_teeth": driven, "motor_turns": motor_turns},
    }


def fraction_climbed(seed: int = 0) -> dict:
    """Tier 2 story: what fraction of the volcano path did the robot climb?"""
    r = _rng(seed)
    name = r.choice(NAMES)
    parts = r.choice([2, 3, 4, 6, 8])
    climbed = r.randint(1, parts - 1)
    g = gcd(climbed, parts)
    return {
        "id": f"volcano.fraction_climbed:{seed}",
        "kind": "fraction_climbed",
        "tier": 2,
        "prompt": (
            f"{name} painted the volcano path in {parts} equal stripes. {name}'s robot "
            f"climbed {climbed} stripe{'s' if climbed > 1 else ''}, then its wheels started to slip. "
            "What fraction of the path did it climb?"
        ),
        "format": "fraction",
        "answer": [climbed // g, parts // g],
        "hint": "The bottom number is how many stripes in all. The top is how many it climbed.",
        "explain": f"{climbed} out of {parts} stripes is {climbed}/{parts}"
        + (f", which is the same as {climbed // g}/{parts // g}." if g > 1 else "."),
        "tags": ["fractions", "TEKS 3.3 (verify)"],
        "scene": {"picture": "striped_path", "parts": parts, "climbed": climbed},
    }


def pick_gear(seed: int = 0) -> dict:
    """Tier 3: which gear gets up this hill fastest?"""
    r = _rng(seed)
    slope = r.choice([3, 8, 12, 18, 22, 28, 34])
    options = ["rabbit", "balanced", "turtle"]
    ratios = {p: physics.preset_ratio(p) for p in options}
    best = physics.best_ratio(slope, list(ratios.values()))
    answer = next(PRESET_LABELS[p] for p, v in ratios.items() if v == best)
    speeds = {p: physics.climb_outcome(slope, v)["speed_ms"] for p, v in ratios.items()}
    return {
        "id": f"volcano.pick_gear:{seed}",
        "kind": "pick_gear",
        "tier": 3,
        "prompt": f"The hill is {slope}° steep. Which gears get the robot to the top fastest?",
        "format": "choice",
        "choices": [PRESET_LABELS[p] for p in options],
        "answer": answer,
        "hint": "The fastest gear only wins if it is strong enough to climb at all.",
        "explain": "Climbing speeds: "
        + ", ".join(f"{PRESET_LABELS[p]} {speeds[p]:.2f} m/s" for p in options)
        + ". A stalled robot scores 0.",
        "tags": ["speed-vs-torque", "optimization"],
        "scene": {"slope_deg": slope, "speeds_ms": speeds},
    }


def climb_time(seed: int = 0) -> dict:
    """Tier 3: time = distance ÷ speed, using the model's steady speed."""
    r = _rng(seed)
    slope = r.choice([5, 10, 15, 20])
    preset = r.choice(["balanced", "turtle"])
    length = r.choice([1.0, 1.2, 1.5, 2.0])
    speed = physics.climb_outcome(slope, physics.preset_ratio(preset))["speed_ms"]
    speed = round(speed, 2)
    t = round(length / speed, 1)
    return {
        "id": f"volcano.climb_time:{seed}",
        "kind": "climb_time",
        "tier": 3,
        "prompt": (
            f"On a {slope}° ramp with {PRESET_LABELS[preset]} gears the robot climbs at "
            f"{speed} m/s. The ramp is {length} m long. How many seconds to reach the top? "
            "(Round to 1 decimal place.)"
        ),
        "format": "number",
        "answer": t,
        "tolerance": 0.1,
        "hint": "time = distance ÷ speed",
        "explain": f"{length} ÷ {speed} ≈ {t} seconds.",
        "tags": ["rates", "proportional reasoning"],
        "scene": {"slope_deg": slope, "preset": preset, "ramp_length_m": length, "speed_ms": speed},
    }


# ---------- Tier 1: ages 5-8, picture questions ----------


def which_robot(seed: int = 0) -> dict:
    """Tier 1: which robot gets to the top? The hill picture decides."""
    r = _rng(seed)
    steep = r.random() < 0.5
    slope = r.choice(STEEP_HILLS if steep else GENTLE_HILLS)
    best = physics.best_ratio(slope, [physics.preset_ratio("rabbit"), physics.preset_ratio("turtle")])
    winner = "rabbit" if best == physics.preset_ratio("rabbit") else "turtle"
    if steep:
        prompt = "This volcano is super steep! Which robot can climb all the way to the top?"
        explain = (
            "Strong Turtle! Turtle gears are slow but strong, so they can push up a steep hill. "
            "Speedy Rabbit runs out of push and slides back down."
        )
    else:
        prompt = "This hill is small and gentle. Which robot gets to the top first?"
        explain = (
            "Speedy Rabbit! On a gentle hill Rabbit is strong enough, and it's much faster. "
            "Strong Turtle makes it too, just slowly."
        )
    return {
        "id": f"volcano.which_robot:{seed}",
        "kind": "which_robot",
        "tier": 1,
        "prompt": prompt,
        "format": "choice",
        "choices": [KID_LABELS["rabbit"], KID_LABELS["turtle"]],
        "choice_pictures": ["rabbit", "turtle"],
        "answer": KID_LABELS[winner],
        "hint": "Is the hill steep or gentle? Steep hills need strong robots.",
        "explain": explain,
        "tags": ["speed-vs-torque", "prediction"],
        "scene": {"picture": f"hill:{slope}", "slope_deg": slope},
    }


def which_hill(seed: int = 0) -> dict:
    """Tier 1: which hill can Speedy Rabbit climb?"""
    r = _rng(seed)
    gentle, steep = r.choice(GENTLE_HILLS), r.choice(STEEP_HILLS)
    hills = [("gentle", gentle), ("steep", steep)]
    r.shuffle(hills)
    labels = {"gentle": "The small hill", "steep": "The big steep hill"}
    return {
        "id": f"volcano.which_hill:{seed}",
        "kind": "which_hill",
        "tier": 1,
        "prompt": "Speedy Rabbit is fast, but not very strong. Which hill can it climb?",
        "format": "choice",
        "choices": [labels[k] for k, _ in hills],
        "choice_pictures": [f"hill:{deg}" for _, deg in hills],
        "answer": labels["gentle"],
        "hint": "Fast robots are not very strong. Which hill is easier?",
        "explain": "The small hill! Speedy Rabbit doesn't have enough push for the steep one, so it would slide back.",
        "tags": ["speed-vs-torque", "comparing"],
        "scene": {"picture": "rabbit"},
    }


def big_or_small_gear(seed: int = 0) -> dict:
    """Tier 1: which gear on the wheel makes the robot strong (or fast)?"""
    r = _rng(seed)
    want_strong = r.random() < 0.5
    order = ["big", "small"]
    r.shuffle(order)
    labels = {"big": "Big gear", "small": "Small gear"}
    if want_strong:
        prompt = "We want a STRONG robot to climb the volcano. Which gear should go on the wheel?"
        answer = "big"
        explain = "The big gear! A small motor gear turning a big wheel gear makes the robot slow but strong, like a turtle."
    else:
        prompt = "We want a FAST robot for a flat race. Which gear should go on the wheel?"
        answer = "small"
        explain = "The small gear! A big motor gear turning a small wheel gear spins the wheel fast, like a rabbit."
    return {
        "id": f"volcano.big_or_small_gear:{seed}",
        "kind": "big_or_small_gear",
        "tier": 1,
        "prompt": prompt,
        "format": "choice",
        "choices": [labels[k] for k in order],
        "choice_pictures": [f"gear:{k}" for k in order],
        "answer": labels[answer],
        "hint": "Big wheel gear = strong and slow. Small wheel gear = fast.",
        "explain": explain,
        "tags": ["gears", "speed-vs-torque"],
        "scene": {"picture": "gears"},
    }


# ---------- Tier 2: ages 9-11, story problems ----------


def gear_spins_story(seed: int = 0) -> dict:
    """Tier 2 story: small numbers, how many times does the big gear spin?"""
    r = _rng(seed)
    name = r.choice(NAMES)
    small, big = r.choice([(8, 16), (8, 24), (10, 20), (12, 24), (12, 36)])
    times = (big // small) * r.randint(2, 5)
    answer = times * small // big
    return {
        "id": f"volcano.gear_spins_story:{seed}",
        "kind": "gear_spins_story",
        "tier": 2,
        "prompt": (
            f"{name} built a Turtle robot. A small gear with {small} teeth turns a big gear "
            f"with {big} teeth. The small gear spins {times} times. "
            "How many times does the big gear spin?"
        ),
        "format": "number",
        "answer": answer,
        "tolerance": 0,
        "hint": f"The big gear has {big // small} times as many teeth, so it spins {big // small} times slower.",
        "explain": f"{big} ÷ {small} = {big // small}, so the big gear spins {times} ÷ {big // small} = {answer} times. Slower, but stronger!",
        "tags": ["multiplication and division", "ratios"],
        "scene": {"picture": "gears", "small_teeth": small, "big_teeth": big, "spins": times},
    }


def race_time_story(seed: int = 0) -> dict:
    """Tier 2 story: whole-number time = distance ÷ speed."""
    r = _rng(seed)
    name = r.choice(NAMES)
    preset = r.choice(["rabbit", "turtle"])
    # Story speeds in cm per second, ordered like the physics (Rabbit faster on a gentle path).
    speed = r.choice([20, 25, 30]) if preset == "rabbit" else r.choice([5, 10])
    seconds = r.randint(3, 12)
    length = speed * seconds
    return {
        "id": f"volcano.race_time_story:{seed}",
        "kind": "race_time_story",
        "tier": 2,
        "prompt": (
            f"{name}'s {KID_LABELS[preset]} robot rolls {speed} cm every second up a gentle path. "
            f"The path is {length} cm long. How many seconds until it reaches the flag?"
        ),
        "format": "number",
        "answer": seconds,
        "tolerance": 0,
        "hint": f"How many groups of {speed} cm fit in {length} cm?",
        "explain": f"{length} ÷ {speed} = {seconds} seconds.",
        "tags": ["division", "rates"],
        "scene": {"picture": preset, "speed_cm_s": speed, "length_cm": length},
    }


GENERATORS = {
    # Tier 1
    "which_robot": which_robot,
    "which_hill": which_hill,
    "big_or_small_gear": big_or_small_gear,
    # Tier 2
    "gear_spins_story": gear_spins_story,
    "fraction_climbed": fraction_climbed,
    "race_time_story": race_time_story,
    # Tier 3
    "predict_outcome": predict_outcome,
    "gear_turns": gear_turns,
    "pick_gear": pick_gear,
    "climb_time": climb_time,
}


def make_exercise(kind: str, seed: int = 0) -> dict:
    """Build one exercise by kind name."""
    try:
        gen = GENERATORS[kind]
    except KeyError:
        raise ValueError(f"Unknown exercise kind {kind!r}. Try one of {sorted(GENERATORS)}.")
    return gen(seed)


def kinds_for_tier(tier: int) -> list:
    """Exercise kinds in one age band."""
    if tier not in TIERS:
        raise ValueError(f"Tier must be one of {sorted(TIERS)}.")
    return [k for k, g in GENERATORS.items() if g(0)["tier"] == tier]


def tier_for_age(age: int) -> int:
    """Pick the age band for a child's age."""
    if age <= 8:
        return 1
    if age <= 11:
        return 2
    return 3


def make_set(seed: int = 0, count: int = 5, tier: int = 1) -> list:
    """A mixed practice set for one age band. Same seed, same set.

    Kinds take turns (shuffled), so a short set doesn't repeat one question type.
    """
    r = _rng(seed)
    kinds = kinds_for_tier(tier)
    order = []
    while len(order) < count:
        batch = kinds[:]
        r.shuffle(batch)
        order += batch
    return [make_exercise(k, r.randrange(1_000_000)) for k in order[:count]]
