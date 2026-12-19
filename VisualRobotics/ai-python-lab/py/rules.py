"""AI & Python Level 3 Unit 1, Rule Engine: rules vs. learning from examples.

A game chat needs a scam filter. is_scam(text) returns True or False and is
scored on messages it has never seen.
Stage 0: hand-written keyword rules catch the first wave of scams.
Stage 1: the scammers change their words, and some real messages say "free"
         and "win". Rewrite the rules to keep up.
Stage 2: stop writing rules. learn(train) builds a score for every word from
         labeled examples, and the game classifies with those scores. It's
         tested on a new wave of scams nobody wrote a rule for.
"""

from __future__ import annotations

import random

from lab import CodeError, execute, namespace, user_function

STAGES = ["rules", "new tricks", "learn"]
TAILS = ["", "hurry", "for you", "tap here", "limited time", "right now", "act fast"]
WAVE = {
    "A": ["free coins", "you win a prize", "win new skins", "free gift for you", "claim your prize", "prize waiting", "you win a pet"],
    "B": ["fr3e coins", "w1n big", "claim your bonus", "gift card waiting", "you were selected", "bonus gems inside", "claim a gift card"],
    "C": ["congrats you are chosen", "exclusive reward unlock", "reward points expire", "verify your account to unlock", "you are chosen for a reward", "unlock exclusive skins"],
}
REAL = ["want to play after school", "homework is page 12", "see you at practice", "can you send the notes", "the robot club meets at 4",
        "great game today", "my mom says dinner at 6", "are we still building the bridge", "nice build on that tower", "who has the science notes",
        "lets meet at the library", "my team needs one more player", "that level was hard", "can you help me with math",
        "thank you for the help", "you did great at the contest", "can you bring the charger", "are you coming to robotics"]
TRICKY = ["are you free on saturday", "did we win the match", "we can win the robot contest", "free time after lunch", "i hope we win tomorrow"]
NEED = {0: 0.95, 1: 0.9, 2: 0.85}
ROUND2_RULES = ["fr3e", "w1n", "claim", "bonus", "gift", "selected"]


def scam(rng, wave):
    tail = rng.choice(TAILS)
    return (rng.choice(WAVE[wave]) + (" " + tail if tail else "")).strip()


def real(rng, tricky):
    base = rng.choice(TRICKY if tricky and rng.random() < 0.3 else REAL)
    tail = rng.choice(["", "", "ok", "tomorrow", "thanks", "see you"])
    return (base + (" " + tail if tail else "")).strip()


def batch(rng, n, waves, tricky):
    out = [(scam(rng, rng.choice(waves)), "scam") for _ in range(n // 2)] + [(real(rng, tricky), "real") for _ in range(n - n // 2)]
    rng.shuffle(out)
    return out


def words(text):
    return text.lower().split()


def score_with(table, text):
    return sum(float(table.get(w, 0)) for w in words(text))


def rule_says(text, keywords):
    return any(k in words(text) for k in keywords)


def run_stage(stage: int, code: str, seed: int) -> dict:
    rng = random.Random(seed * 13 + stage)
    train = batch(rng, 160, ["A", "B", "C"], True) if stage == 2 else []
    test = batch(rng, 20, {0: ["A"], 1: ["B"], 2: ["B", "C"]}[stage], stage > 0)
    ns = namespace(TRAIN=list(train), random=random)
    execute(code, ns)
    out = {}
    if stage < 2:
        fn = user_function(ns, "is_scam", "text")

        def ask(text):
            v = fn(text)
            if not isinstance(v, bool):
                raise CodeError(f"is_scam must return True or False, but it returned {'nothing (None). Did you forget return?' if v is None else repr(v)[:30]}")
            return v
        preds = [ask(t) for t, _ in test]
    else:
        fn = user_function(ns, "learn", "train")
        table = fn(list(train))
        if not isinstance(table, dict):
            raise CodeError(f"learn must return a dictionary of word scores, but it returned {'nothing (None). Did you forget return?' if table is None else repr(table)[:40]}")
        for k, v in table.items():
            if isinstance(v, bool) or not isinstance(v, (int, float)):
                raise CodeError(f"Every score must be a number, but scores[{k!r}] is {repr(v)[:30]}")
        preds = [score_with(table, t) > 0 for t, _ in test]
        top = sorted(((w, float(s)) for w, s in table.items() if s), key=lambda ws: -abs(ws[1]))
        scam_words = [ws for ws in top if ws[1] > 0][:6]
        real_words = [ws for ws in top if ws[1] < 0][:6]
        base = sum(rule_says(t, ROUND2_RULES) == (l == "scam") for t, l in test) / len(test)
        out.update(scam_words=scam_words, real_words=real_words, baseline=round(base * 100), learned=len(table))
    right = sum(p == (l == "scam") for p, (_, l) in zip(preds, test))
    acc = right / len(test)
    pct = round(acc * 100)
    ok = acc >= NEED[stage]
    missed = [t for p, (t, l) in zip(preds, test) if l == "scam" and not p]
    flagged = [t for p, (t, l) in zip(preds, test) if l == "real" and p]
    if ok:
        msg = {
            0: f"{pct}% right! Keyword rules work when you know exactly what the scams say.",
            1: f"{pct}% right, but notice what it took: you had to read the new scams and rewrite your rules by hand. Every new trick needs a new rule.",
            2: f"{pct}% right on scams nobody wrote a rule for! Your program found its own clues in the examples. That's machine learning: the rules come from the data.",
        }[stage]
    elif stage == 2 and not any(out.get("scam_words")):
        msg = f"{pct}% right. Your scores are all zero, so nothing looks like a scam. Add 1 for words in scam messages and subtract 1 for words in real ones."
    elif missed and (not flagged or len(missed) >= len(flagged)):
        msg = f"{pct}% right, you need {round(NEED[stage] * 100)}%. Your filter let through “{missed[0]}”. Which words give it away?"
    else:
        msg = f"{pct}% right, you need {round(NEED[stage] * 100)}%. Your filter blocked a real message: “{flagged[0]}”. A rule that's too broad catches friends too."
    out.update(ok=ok, msg=msg, test=[[t, l == "scam", bool(p)] for (t, l), p in zip(test, preds)],
               frames=[{"t": round(i * 0.12, 2), "n": i + 1} for i in range(len(test))],
               metrics=[["Messages sorted right", f"{right} of {len(test)} ({pct}%)", ok], ["Scams let through", str(len(missed)), None], ["Real messages blocked", str(len(flagged)), None]]
               + ([["Round 2 hand rules on these messages", f"{out['baseline']}%", None]] if stage == 2 else []))
    return out
