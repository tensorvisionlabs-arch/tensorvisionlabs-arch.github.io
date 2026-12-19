"""AI & Python Level 2 Unit 1, Survey Scanner: loop through rows of data.

The class survey is a list of rows, and each row is a dictionary, the same
shape csv.DictReader gives you. A new class every run, so answers must come
from the data.
Stage 0: in_grade(rows, grade) -> the names of the students in that grade.
Stage 1: tally(rows, column) -> a dictionary counting each answer.
Stage 2: clean(value) for a messy survey: " Pizza", "PIZZA" and "pizza" are
         one answer, and blank answers are skipped (return None).
"""

from __future__ import annotations

import random

from lab import CodeError, execute, namespace, user_function

STAGES = ["filter", "tally", "clean"]
NAMES = ["Ava", "Leo", "Mia", "Zoe", "Eli", "Sam", "Noa", "Kai", "Ivy", "Max", "Ana", "Ben", "Cam", "Dev", "Emi", "Fin",
         "Gia", "Hal", "Isa", "Jai", "Kim", "Lia", "Mo", "Nia", "Oz", "Pia", "Raj", "Sia"]
LUNCH = ["pizza", "tacos", "pasta", "salad", "sushi"]
SPORT = ["soccer", "basketball", "swim", "none", "tennis"]


def make_rows(seed: int):
    rng = random.Random(seed * 31 + 5)
    return [{"name": n, "grade": rng.choice([5, 6, 7]), "lunch": rng.choices(LUNCH, [6, 5, 3, 2, 2])[0],
             "sport": rng.choices(SPORT, [5, 4, 3, 3, 1])[0]} for n in rng.sample(NAMES, 24)]


def messy(value: str, rng: random.Random) -> str:
    """How people really type into a survey form."""
    style = rng.random()
    if style < 0.25:
        value = value.capitalize()
    elif style < 0.38:
        value = value.upper()
    if rng.random() < 0.3:
        value = rng.choice([" ", "  "]) + value if rng.random() < 0.5 else value + rng.choice([" ", "  "])
    return value


def table(rows):
    return [[r["name"], str(r["grade"]), r["lunch"], r["sport"]] for r in rows]


def count(values):
    out: dict = {}
    for v in values:
        out[v] = out.get(v, 0) + 1
    return out


def bars(d: dict):
    return [[str(k), v] for k, v in sorted(d.items(), key=lambda kv: (-kv[1], str(kv[0])))]


def run_stage(stage: int, code: str, seed: int) -> dict:
    rows = make_rows(seed)
    rng = random.Random(seed)
    if stage == 2:
        raw = [dict(r, lunch=messy(r["lunch"], rng)) for r in rows]
        for i in rng.sample(range(len(raw)), 3):
            raw[i]["lunch"] = rng.choice(["", " ", "   "])
        rows = raw
    ns = namespace(SURVEY=[dict(r) for r in rows], random=random)
    execute(code, ns)
    out = {"table": table(rows), "col": [1, 2, 2][stage]}
    if stage == 0:
        fn = user_function(ns, "in_grade", "rows, grade")
        checks, pick = [], []
        for g in (5, 6, 7):
            want = [r["name"] for r in rows if r["grade"] == g]
            got = fn([dict(r) for r in rows], g)
            if not isinstance(got, list):
                raise CodeError(f"in_grade must return a list of names, but it returned {'nothing (None). Did you forget return?' if got is None else repr(got)[:40]}")
            checks.append([g, got, want, list(got) == want])
            if g == 6:
                pick = [i for i, r in enumerate(rows) if r["name"] in got]
        ok = all(c[3] for c in checks)
        bad = next((c for c in checks if not c[3]), None)
        msg = ("Every name, and only the right ones! A for loop visits each row, and the if keeps the rows you want: that's filtering." if ok else
               f"in_grade(SURVEY, {bad[0]}) gave {len(bad[1])} names, but {len(bad[2])} students are in grade {bad[0]}. Only add a name when row[\"grade\"] == grade.")
        out.update(pick=pick, bars=[[f"grade {c[0]}", len(c[1])] for c in checks],
                   metrics=[[f"Grade {c[0]} names", f"{len(c[1])} found, {len(c[2])} right", c[3]] for c in checks])
    elif stage == 1:
        fn = user_function(ns, "tally", "rows, column")
        checks = []
        for column in ("lunch", "sport"):
            want = count(r[column] for r in rows)
            got = fn([dict(r) for r in rows], column)
            if not isinstance(got, dict):
                raise CodeError(f"tally must return a dictionary like {{\"pizza\": 7}}, but it returned {'nothing (None). Did you forget return?' if got is None else repr(got)[:40]}")
            checks.append([column, got, want, got == want])
        ok = all(c[3] for c in checks)
        bad = next((c for c in checks if not c[3]), None)
        if ok:
            msg = "Your tally matches a hand count! A dictionary keeps one running total per answer, and that's how a bar chart's bars are made."
        elif not bad[1]:
            msg = f"tally(SURVEY, \"{bad[0]}\") came back empty. For each row, add 1 to counts[value], or start it at 1 the first time you see it."
        else:
            msg = f"tally(SURVEY, \"{bad[0]}\") doesn't match a hand count. Check: if value in counts, add 1; otherwise set it to 1."
        got_lunch = checks[0][1]
        out.update(bars=bars({k: v for k, v in got_lunch.items() if isinstance(v, (int, float)) and not isinstance(v, bool)}),
                   expect=bars(checks[0][2]),
                   metrics=[[f"tally of {c[0]}", "matches" if c[3] else "doesn't match", c[3]] for c in checks])
    else:
        fn = user_function(ns, "clean", "value")
        cleaned = []
        for r in rows:
            v = fn(r["lunch"])
            if v is not None and not isinstance(v, str):
                raise CodeError(f"clean must return text, or None for a blank answer, but it returned {repr(v)[:40]}")
            cleaned.append(v)
        want = [r["lunch"].strip().lower() or None for r in rows]
        right = sum(a == b for a, b in zip(cleaned, want))
        ok = right == len(rows)
        raw_bars = bars(count(repr(r["lunch"]) for r in rows))
        got_bars = bars(count(v for v in cleaned if v is not None))
        blanks_kept = sum(1 for v, w in zip(cleaned, want) if w is None and v is not None)
        if ok:
            msg = f"{len(raw_bars)} messy answers became {len(got_bars)} clean ones! Real data is always messy, and cleaning it is the first job of every data scientist."
        elif blanks_kept:
            msg = "The spellings look tidier, but blank answers are still being counted. If the cleaned text is empty, return None."
        else:
            first = next(r["lunch"] for r, a, b in zip(rows, cleaned, want) if a != b)
            msg = f"clean({first!r}) should match the others. Try value.strip() to cut the spaces and .lower() to make it lowercase."
        out.update(raw=raw_bars, bars=got_bars, cleaned=[v if v is not None else "(skipped)" for v in cleaned],
                   metrics=[["Answers cleaned right", f"{right} of {len(rows)}", ok], ["Different answers before → after", f"{len(raw_bars)} → {len(got_bars)}", None]])
    out["ok"], out["msg"] = ok, msg
    out["frames"] = [{"t": round(i * 0.08, 2), "n": i + 1} for i in range(len(rows))]
    return out
