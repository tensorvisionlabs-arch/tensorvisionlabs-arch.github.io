"""AI & Python Level 1 Unit 5, Quiz Machine: lists and randomness.

Stage 0: score(answers, key) counts the answers that match the key.
Stage 1: pick_questions(bank, n) picks n different questions at random.
Stage 2: leaderboard(names, points) returns the top 3 names, best first.
"""

from __future__ import annotations

import random

from lab import CodeError, execute, namespace, user_function

STAGES = ["score", "pick", "leaderboard"]
BANK = [
    "What is 7 × 8?", "Which planet is red?", "How many legs does a spider have?", "What gas do plants breathe in?",
    "What is the capital of Texas?", "How many sides does a hexagon have?", "What is H2O?", "Which is the biggest ocean?",
    "What is 144 ÷ 12?", "Who wrote Python's name after a comedy show?", "What does CPU stand for?", "How many bits are in a byte?",
]
NAMES = ["Ava", "Leo", "Mia", "Zoe", "Eli", "Sam", "Noa", "Kai", "Ivy", "Max"]


def as_list(v, fn):
    if not isinstance(v, (list, tuple)):
        shown = "nothing (None). Did you forget return?" if v is None else repr(v)[:40]
        raise CodeError(f"{fn} must return a list, but it returned {shown}")
    return list(v)


def run_stage(stage: int, code: str, seed: int) -> dict:
    rng = random.Random(seed)
    ns = namespace(random=random)
    execute(code, ns)
    rows = []
    if stage == 0:
        fn = user_function(ns, "score", "answers, key")
        for size in (4, 5, 6, 8):
            key = [rng.choice("ABCD") for _ in range(size)]
            ans = [k if rng.random() < 0.6 else rng.choice("ABCD") for k in key]
            want = sum(a == k for a, k in zip(ans, key))
            got = fn(list(ans), list(key))
            rows.append([f"{''.join(ans)} vs key {''.join(key)}", repr(got), str(want), got == want])
        rows.append(["all wrong: BBB vs key AAA", repr(fn(list("BBB"), list("AAA"))), "0", fn(list("BBB"), list("AAA")) == 0])
        bad = next((r for r in rows if not r[3]), None)
        msg = "Your quiz grader counts every match! Looping over two lists side by side is a super useful trick." if not bad else \
              f"For answers {bad[0]}, score() returned {bad[1]} but {bad[2]} answers match."
        return board(not bad, msg, rows, {"picks": []})
    if stage == 1:
        fn = user_function(ns, "pick_questions", "bank, n")
        seen, firsts, picks, problem = set(), set(), [], None
        for i in range(300):
            n = 5 if i % 2 else 3
            got = as_list(fn(list(BANK), n), "pick_questions(bank, n)")
            if len(picks) < 4:
                picks.append(got[:5])
            if len(got) != n:
                problem = f"pick_questions(bank, {n}) gave {len(got)} questions. It should give exactly {n}."
            elif len(set(got)) != len(got):
                problem = "Your quiz asked the same question twice in one game. Each pick should be different: try random.sample()."
            elif any(q not in BANK for q in got):
                problem = "Some picks aren't questions from the bank."
            if problem:
                break
            seen.update(got)
            firsts.add(got[0])
        if not problem and (len(seen) < len(BANK) or len(firsts) < 4):
            problem = "Every game gets the same questions. Use the random module so each game is different."
        ok = problem is None
        rows = [["Right number of questions", "", "", ok or "exactly" not in (problem or "")],
                ["No repeats in one game", "", "", ok or "twice" not in (problem or "")],
                ["Different every game", "", "", ok or "same questions" not in (problem or "")]]
        msg = "Every game is a fresh quiz with no repeats! random.sample() is the trick real quiz apps use." if ok else problem
        return board(ok, msg, rows, {"picks": picks})
    fn = user_function(ns, "leaderboard", "names, points")
    for size in (5, 6, 8, 10):
        names = rng.sample(NAMES, size)
        pts = rng.sample(range(10, 100), size)
        want = [n for n, _ in sorted(zip(names, pts), key=lambda p: -p[1])][:3]
        got = as_list(fn(list(names), list(pts)), "leaderboard(names, points)")
        rows.append([", ".join(f"{n} {p}" for n, p in zip(names, pts)), ", ".join(map(str, got)), ", ".join(want), got == want])
    bad = next((r for r in rows if not r[3]), None)
    msg = "Your leaderboard ranks everyone right! Pairing two lists with zip and sorting them is how real leaderboards work." if not bad else \
          f"For {bad[0]}, the top 3 should be {bad[2]}, but you returned [{bad[1]}]."
    return board(not bad, msg, rows, {"board": rows[0]})


def board(ok, msg, rows, extra):
    frames = [{"t": round(i * 0.3, 2), "n": i + 1} for i in range(len(rows))]
    out = {"ok": ok, "msg": msg, "rows": rows, "frames": frames,
           "metrics": [["Tests passed", f"{sum(bool(r[3]) for r in rows)} of {len(rows)}", ok]]}
    out.update(extra)
    return out
