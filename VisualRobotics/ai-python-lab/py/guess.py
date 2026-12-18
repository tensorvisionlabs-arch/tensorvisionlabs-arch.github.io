"""AI & Python Level 1 Units 3-4, Guess Bot: if/elif/else and functions.

Stage 0: check(guess, secret) -> "too low" / "too high" / "correct".
Stage 1: rock-paper-scissors judge winner(you, bot) -> "you" / "bot" / "tie".
Stage 2: next_guess(low, high): a bot that finds any secret 1-100 in 7 guesses.
"""

from __future__ import annotations

import random

from lab import CodeError, execute, namespace, user_function

STAGES = ["check", "rps", "binary"]
MOVES = ["rock", "paper", "scissors"]
BEATS = {"rock": "scissors", "paper": "rock", "scissors": "paper"}


def as_text(v, fn):
    if not isinstance(v, str):
        shown = "nothing (None). Did you forget return?" if v is None else repr(v)[:30]
        raise CodeError(f"{fn} must return text in quotes, but it returned {shown}")
    return v.strip().lower()


def run_stage(stage: int, code: str, seed: int) -> dict:
    rng = random.Random(seed)
    ns = namespace(random=random)
    execute(code, ns)
    if stage == 0:
        fn = user_function(ns, "check", "guess, secret")
        secret = rng.randint(20, 80)
        cases = [(secret - 7, secret), (secret, secret), (secret + 12, secret), (1, 100), (100, 1), (50, 50), (secret + 1, secret), (secret - 1, secret)]
        rows = []
        for g, s in cases:
            want = "correct" if g == s else "too low" if g < s else "too high"
            got = as_text(fn(g, s), "check(guess, secret)")
            rows.append([f"guess {g}, secret {s}", got, want, got == want])
        bad = next((r for r in rows if not r[3]), None)
        ok = bad is None
        msg = ("Your checker is right every time! if, elif and else pick exactly one answer." if ok else
               f"For {bad[0]}, check() returned “{bad[1]}” but it should be “{bad[2]}”.")
        return board(ok, msg, rows)
    if stage == 1:
        fn = user_function(ns, "winner", "you, bot")
        rows = []
        for y in MOVES:
            for b in MOVES:
                want = "tie" if y == b else "you" if BEATS[y] == b else "bot"
                got = as_text(fn(y, b), "winner(you, bot)")
                rows.append([f"you {y}, bot {b}", got, want, got == want])
        bad = next((r for r in rows if not r[3]), None)
        ok = bad is None
        msg = ("All 9 matchups judged right! and/or let one if check two things at once." if ok else
               f"When it's {bad[0]}, winner() said “{bad[1]}” but the answer is “{bad[2]}”.")
        return board(ok, msg, rows)
    fn = user_function(ns, "next_guess", "low, high")
    target = rng.randint(1, 100)
    worst, worst_secret, show = 0, None, None
    for secret in range(1, 101):
        low, high, trail = 1, 100, []
        for n in range(1, 31):
            g = fn(low, high)
            if isinstance(g, bool) or not isinstance(g, int):
                raise CodeError(f"next_guess must return a whole number, but it returned {g!r}. Use // to divide without decimals.")
            if not low <= g <= high:
                raise CodeError(f"next_guess({low}, {high}) returned {g}, which is outside {low} to {high}.")
            trail.append({"low": low, "high": high, "g": g})
            if g == secret:
                break
            if g < secret:
                low = g + 1
            else:
                high = g - 1
        else:
            n = 31
        if n > worst:
            worst, worst_secret = n, secret
        if secret == target:
            show = trail
    if worst > 7:  # replay the secret that beat the bot
        target = worst_secret
        low, high, show = 1, 100, []
        for _ in range(12):
            g = fn(low, high)
            show.append({"low": low, "high": high, "g": g})
            if g == target:
                break
            low, high = (g + 1, high) if g < target else (low, g - 1)
    ok = worst <= 7
    msg = (f"Your bot always wins in {worst} guesses or fewer! Halving the range each time is called binary search." if ok else
           f"When the secret is {worst_secret}, your bot needs {worst if worst <= 30 else 'over 30'} guesses. Can you always win in 7? Try guessing the middle.")
    frames = [{"t": round(i * 0.7, 2), "low": s["low"], "high": s["high"], "g": s["g"], "n": i + 1} for i, s in enumerate(show[:12])]
    metrics = [["Most guesses needed (secrets 1-100)", str(worst) if worst <= 30 else "over 30", ok], ["Hardest secret", str(worst_secret), None], ["Replayed above: secret", str(target), None]]
    return {"ok": ok, "msg": msg, "frames": frames, "metrics": metrics, "secret": target}


def board(ok, msg, rows):
    frames = [{"t": round(i * 0.18, 2), "n": i + 1} for i in range(len(rows))]
    return {"ok": ok, "msg": msg, "rows": rows, "frames": frames,
            "metrics": [["Tests passed", f"{sum(r[3] for r in rows)} of {len(rows)}", ok]]}
