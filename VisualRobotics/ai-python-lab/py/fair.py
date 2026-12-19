"""AI & Python Level 3 Unit 6, Fair AI Check: bias, fairness and privacy.

Robo, a voice helper, should wake up when someone says "Hey Robo". Each clip
has a pitch and a word-match score (0 to 10), and a speaker group, adult or
kid. The speech engine was tuned on adults, so kids' "Hey Robo" clips score a
lower word match, and only 2 of the 92 training clips are kids.
Stage 0: accuracy_by_group(results): one overall number hides who it fails.
Stage 1: balance(train, extra_kids): add the kid clips the class recorded, so
         the model works for both groups.
Stage 2: share_safe(record): before sharing the data set, remove what could
         identify a person and turn an exact age into a group.
"""

from __future__ import annotations

import random

from lab import CodeError, execute, namespace, user_function

STAGES = ["measure", "balance", "privacy"]
GROUPS = ["adult", "kid"]
NEED = 0.85
NAMES = ["Ava Lee", "Leo Park", "Mia Diaz", "Zoe Chen", "Eli Shah", "Sam Ortiz", "Noa King", "Kai Patel", "Ivy Moss", "Max Reed"]
CITIES = ["McKinney", "Allen", "Frisco", "Plano", "Prosper"]
# Class data sets where the adult-trained model clearly fails kids (checked by the tests).
POOL = [1, 3, 5, 8, 9, 11, 14, 21]


def clip(rng, group, wake, i):
    pitch = rng.gauss(3.0 if group == "adult" else 7.0, 0.8)
    if wake:
        match = rng.gauss(7.6 if group == "adult" else 5.0, 0.8)
    else:
        match = rng.gauss(3.0 if group == "adult" else 1.6, 0.8)
    clamp = lambda v: round(min(10, max(0, v)), 1)  # noqa: E731
    return {"clip_id": f"c{i:03d}", "group": group, "pitch": clamp(pitch), "match": clamp(match), "label": "wake" if wake else "other"}


def clips(rng, n_adult, n_kid, start=0):
    out, i = [], start
    for group, n in (("adult", n_adult), ("kid", n_kid)):
        for j in range(n):
            out.append(clip(rng, group, j % 2 == 0, i))
            i += 1
    rng.shuffle(out)
    return out


def knn(train, k=5):
    def model(c):
        near = sorted(train, key=lambda r: (r["pitch"] - c["pitch"]) ** 2 + (r["match"] - c["match"]) ** 2)[:k]
        votes = [r["label"] for r in near]
        return max(["wake", "other"], key=votes.count)
    return model


def results(model, test):
    return [{"clip_id": c["clip_id"], "group": c["group"], "correct": model(c) == c["label"]} for c in test]


def by_group(res):
    return {g: sum(r["correct"] for r in res if r["group"] == g) / max(1, sum(r["group"] == g for r in res)) for g in GROUPS}


def pts(rows):
    return [[c["pitch"], c["match"], c["group"] == "kid", c["label"] == "wake"] for c in rows]


def record(rng, c):
    age = rng.randint(7, 12) if c["group"] == "kid" else rng.randint(19, 55)
    name = rng.choice(NAMES)
    return {"name": name, "email": name.split()[0].lower() + "@example.com", "age": age, "city": rng.choice(CITIES), **{k: c[k] for k in ("clip_id", "pitch", "match", "label")}}


def run_stage(stage: int, code: str, seed: int) -> dict:
    rng = random.Random(POOL[seed % len(POOL)] * 17 + 3)
    train = clips(rng, 90, 2)
    extra = clips(rng, 0, 84, start=200)
    test = clips(rng, 40, 40, start=400)
    ns = namespace(TRAIN=[dict(c) for c in train], EXTRA_KIDS=[dict(c) for c in extra], random=random)
    execute(code, ns)
    out: dict = {}
    if stage == 0:
        fn = user_function(ns, "accuracy_by_group", "results")
        res = results(knn(train), test)
        want = by_group(res)
        got = fn([dict(r) for r in res])
        if not isinstance(got, dict):
            raise CodeError(f"accuracy_by_group must return a dictionary like {{\"adult\": 0.9, \"kid\": 0.6}}, but it returned {'nothing (None). Did you forget return?' if got is None else repr(got)[:40]}")
        good = all(isinstance(got.get(g), (int, float)) and not isinstance(got.get(g), bool) and abs(got[g] - want[g]) < 1e-6 for g in GROUPS)
        overall = sum(r["correct"] for r in res) / len(res)
        ok = good
        msg = (f"There it is: {round(overall * 100)}% overall, but {round(want['adult'] * 100)}% for adults and only {round(want['kid'] * 100)}% for kids. One overall number hid the problem. Always check each group." if ok else
               "Both groups got the same number, so you're still looking at the overall score. Count right answers and totals separately for adults and kids." if isinstance(got.get("adult"), (int, float)) and got.get("adult") == got.get("kid") else
               f"Check your math: adults should be {want['adult']:.3f} and kids {want['kid']:.3f} (right ÷ total for each group).")
        shown = {g: (got.get(g) if isinstance(got.get(g), (int, float)) else 0) for g in GROUPS}
        out.update(bars=[["overall", round(overall * 100)], ["adults", round(shown["adult"] * 100)], ["kids", round(shown["kid"] * 100)]],
                   points=pts(train), test=pts(test),
                   metrics=[["Overall", f"{round(overall * 100)}%", None], ["Adults (your number)", f"{shown['adult']:.3f}", good], ["Kids (your number)", f"{shown['kid']:.3f}", good]])
    elif stage == 1:
        fn = user_function(ns, "balance", "train, extra_kids")
        before = by_group(results(knn(train), test))
        new = fn([dict(c) for c in train], [dict(c) for c in extra])
        if not isinstance(new, list) or not all(isinstance(c, dict) and "pitch" in c for c in new):
            raise CodeError("balance must return a list of clips (the dictionaries from TRAIN and EXTRA_KIDS).")
        n = {g: sum(c.get("group") == g for c in new) for g in GROUPS}
        after = by_group(results(knn(new), test))
        gap = abs(after["adult"] - after["kid"])
        ok = min(after.values()) >= NEED and gap <= 0.1
        if ok:
            msg = f"Fixed by better data, not a cleverer formula: adults {round(after['adult'] * 100)}%, kids {round(after['kid'] * 100)}%. A model can only be fair to people it has seen."
        elif n["kid"] < 0.5 * max(1, n["adult"]):
            msg = f"Your training set has {n['adult']} adult clips and only {n['kid']} kid clips, so kids still get {round(after['kid'] * 100)}%. Add the kid clips from extra_kids."
        else:
            msg = f"Adults {round(after['adult'] * 100)}%, kids {round(after['kid'] * 100)}%. Both groups need {round(NEED * 100)}% or more. Keep the adult clips too."
        out.update(points=pts(new), test=pts(test), bars=[["adults before", round(before["adult"] * 100)], ["kids before", round(before["kid"] * 100)], ["adults after", round(after["adult"] * 100)], ["kids after", round(after["kid"] * 100)]],
                   metrics=[["Training clips: adults / kids", f"{n['adult']} / {n['kid']}", None], ["Adults after", f"{round(after['adult'] * 100)}%", after["adult"] >= NEED], ["Kids after", f"{round(after['kid'] * 100)}%", after["kid"] >= NEED], ["Gap", f"{round(gap * 100)} points", gap <= 0.1]])
    else:
        fn = user_function(ns, "share_safe", "record")
        recs = [record(rng, c) for c in (train[:3] + extra[:3])]
        rows, problems = [], []
        for r in recs:
            original = dict(r)
            got = fn(r)
            if not isinstance(got, dict):
                raise CodeError(f"share_safe must return a dictionary, but it returned {'nothing (None). Did you forget return?' if got is None else repr(got)[:40]}")
            want_group = "kid" if original["age"] < 13 else "adult"
            leaks = [k for k in ("name", "email", "city", "age") if k in got]
            lost = [k for k in ("clip_id", "pitch", "match", "label") if got.get(k) != original[k]]
            wrong_group = got.get("group") != want_group
            changed = r != original
            if leaks:
                problems.append(f"it still shares {', '.join(leaks)}")
            if lost:
                problems.append(f"it lost {', '.join(lost)}, which the model needs")
            if wrong_group:
                problems.append(f"age {original['age']} should become group \"{want_group}\"")
            if changed:
                problems.append("it changed the original record. Make a copy first: safe = dict(record)")
            rows.append({"before": original, "after": {k: got[k] for k in list(got)[:8]}, "ok": not (leaks or lost or wrong_group or changed)})
        ok = all(r["ok"] for r in rows)
        msg = ("Safe to share: no names, emails or towns, and an age group instead of an exact age. The model still has everything it needs to learn." if ok else
               f"Not safe yet: {problems[0]}.")
        out.update(records=rows, metrics=[["Records safe to share", f"{sum(r['ok'] for r in rows)} of {len(rows)}", ok]])
    out["ok"], out["msg"] = ok, msg
    out["frames"] = [{"t": round(i * 0.25, 2), "n": i + 1} for i in range(6)]
    return out
