"""AI & Python Level 2 Units 1 and 3, Data Detective: read a CSV file with the
csv module, count, average, and find a typical value that a typo can't drag off.

Each run writes a fresh survey.csv (a new class every time), so answers must
come from the data, not be typed in.
"""

from __future__ import annotations

import random
import statistics

from lab import CodeError, execute, namespace, user_function

STAGES = ["count", "average", "median"]
FILE = "survey.csv"
NAMES = ["Ava", "Leo", "Mia", "Zoe", "Eli", "Sam", "Noa", "Kai", "Ivy", "Max", "Ana", "Ben", "Cam", "Dev", "Emi", "Fin",
         "Gia", "Hal", "Isa", "Jai", "Kim", "Lia", "Mo", "Nia", "Oz", "Pia"]
PETS = ["dog", "cat", "fish", "none", "hamster"]


def make_rows(seed: int):
    rng = random.Random(seed)
    rows = []
    for name in rng.sample(NAMES, 22):
        rows.append({"name": name, "grade": str(rng.choice([5, 6, 7])), "pet": rng.choices(PETS, [5, 4, 2, 4, 1])[0],
                     "books": str(rng.randint(0, 12)), "screen_hours": str(rng.choice([1, 1.5, 2, 2, 2.5, 3, 3, 3.5, 4, 5]))})
    rows[rng.randrange(len(rows))]["screen_hours"] = "99"  # someone typed 99 instead of 9... or 0.9
    return rows


def write(rows):
    with open(FILE, "w") as f:
        f.write("name,grade,pet,books,screen_hours\n")
        for r in rows:
            f.write(",".join(r[k] for k in ("name", "grade", "pet", "books", "screen_hours")) + "\n")


def num(v, fn):
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        if isinstance(v, str):
            raise CodeError(f"{fn} returned the text {v!r}. Numbers in a CSV file are read as text: use int() or float().")
        shown = "nothing (None). Did you forget return?" if v is None else repr(v)[:40]
        raise CodeError(f"{fn} must return a number, but it returned {shown}")
    return float(v)


def run_stage(stage: int, code: str, seed: int) -> dict:
    rows = make_rows(seed)
    write(rows)
    ns = namespace(random=random)
    execute(code, ns)
    table = [[r["name"], r["grade"], r["pet"], r["books"], r["screen_hours"]] for r in rows]
    col = {0: 2, 1: 3, 2: 4}[stage]
    if stage == 0:
        fn = user_function(ns, "how_many", "pet")
        checks = []
        for pet in PETS:
            want = sum(r["pet"] == pet for r in rows)
            got = fn(pet)
            checks.append([f"how_many(\"{pet}\")", repr(got), str(want), got == want])
        bad = next((c for c in checks if not c[3]), None)
        ok = bad is None
        msg = ("You counted every pet straight from the file! csv.DictReader turns each row into a dictionary you can look things up in." if ok else
               f"{bad[0]} returned {bad[1]}, but the file has {bad[2]}.")
        bars = [[p, sum(r["pet"] == p for r in rows)] for p in PETS]
    elif stage == 1:
        fn = user_function(ns, "average_books", "")
        want = statistics.mean(int(r["books"]) for r in rows)
        got = num(fn(), "average_books()")
        ok = abs(got - want) < 0.01
        checks = [["average_books()", f"{got:.2f}", f"{want:.2f}", ok]]
        msg = (f"Right: {want:.2f} books on average. You turned text into numbers and averaged them." if ok else
               f"average_books() returned {got:.2f}, but the average is {want:.2f}. Add up every row's books and divide by the number of rows.")
        bars = [[r["name"], int(r["books"])] for r in rows]
    else:
        fn = user_function(ns, "typical_screen_time", "")
        hours = [float(r["screen_hours"]) for r in rows]
        med, mean = statistics.median(hours), statistics.mean(hours)
        got = num(fn(), "typical_screen_time()")
        ok = abs(got - med) <= 0.01
        checks = [["typical_screen_time()", f"{got:.2f}", f"{med:g}", ok], ["the mean, for comparison", f"{mean:.2f}", "", None]]
        if ok:
            msg = f"The median, {med:g} hours, isn't fooled by the 99-hour typo. The mean says {mean:.1f} hours, which fits nobody."
        elif abs(got - mean) < 0.01:
            msg = f"That's the mean, {mean:.1f} hours. One student typed 99! Find the value in the middle instead: statistics.median()."
        else:
            msg = f"typical_screen_time() returned {got:.2f}. Look for the middle value once the hours are sorted."
        bars = [[r["name"], float(r["screen_hours"])] for r in rows]
    frames = [{"t": round(i * 0.08, 2), "n": i + 1} for i in range(len(table))]
    metrics = [[c[0], f"{c[1]}" + (f" (should be {c[2]})" if c[2] and not c[3] else ""), c[3]] for c in checks]
    return {"ok": ok, "msg": msg, "table": table, "col": col, "bars": bars, "frames": frames, "metrics": metrics}
