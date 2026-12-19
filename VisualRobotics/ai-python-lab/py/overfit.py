"""AI & Python Level 3 Unit 4, Overfit Lab: train, test and pick a model honestly.

Plant Doctor: every leaf has a greenness and a spot count (both 0 to 10) and
is "healthy" or "sick". Some labels are noisy, like real data.
Stage 0: split(data, test_fraction) -> (train, test). The data comes sorted
         by label, so a split without shuffling tests on only sick leaves.
Stage 1: accuracy(model, rows) -> the fraction the model gets right. The game
         uses it to score k-nearest-neighbor models on training and test data.
Stage 2: best_k(train, test) -> the k with the best TEST accuracy. k = 1 is
         100% on training data and worse on new leaves: overfitting.
"""

from __future__ import annotations

import random

from lab import CodeError, as_number, execute, namespace, user_function

STAGES = ["split", "accuracy", "pick k"]
LABELS = ["healthy", "sick"]
K_VALUES = [1, 3, 5, 7, 9, 11, 13, 15]
# Datasets where k = 1 is clearly beaten on the test leaves (checked by
# tests/ai_python/test_games.py), so picking by training accuracy always fails.
POOL = [3, 4, 11, 12, 20, 24, 25, 52]


def leaves(seed: int, n: int = 120):
    rng = random.Random(seed * 101 + 9)
    out = []
    for i in range(n):
        sick = i % 2 == 1
        cx, cy = (3.6, 6.2) if sick else (6.4, 3.8)
        x = min(10, max(0, rng.gauss(cx, 1.3)))
        y = min(10, max(0, rng.gauss(cy, 1.3)))
        label = LABELS[sick]
        if rng.random() < 0.12:
            label = LABELS[not sick]  # a mislabeled leaf
        out.append((round(x, 1), round(y, 1), label))
    out.sort(key=lambda r: r[2])  # sorted by label, the way a spreadsheet export often is
    return out


def knn(train, k):
    def model(x, y):
        near = sorted(train, key=lambda r: (r[0] - x) ** 2 + (r[1] - y) ** 2)[:k]
        votes = [r[2] for r in near]
        return max(LABELS, key=votes.count)
    return model


def true_accuracy(model, rows):
    return sum(model(x, y) == l for x, y, l in rows) / len(rows)


def fixed_split(data, seed):
    rows = list(data)
    random.Random(seed + 77).shuffle(rows)
    cut = len(rows) - len(rows) // 4
    return rows[:cut], rows[cut:]


def curves(train, test, acc):
    out = []
    for k in K_VALUES:
        m = knn(train, k)
        out.append([k, round(acc(m, train) * 100, 1), round(acc(m, test) * 100, 1)])
    return out


def grid(model):
    rows = []
    for j in range(14):
        rows.append("".join(str(LABELS.index(model((i + 0.5) / 2, (j + 0.5) * 10 / 14))) for i in range(20)))
    return rows


def run_stage(stage: int, code: str, seed: int) -> dict:
    ds = POOL[seed % len(POOL)] if stage == 2 else seed
    data = leaves(ds)
    random.seed(seed)
    ns = namespace(DATA=list(data), random=random, knn=knn, K_VALUES=list(K_VALUES))
    if stage == 2:
        ns["accuracy"] = true_accuracy
    execute(code, ns)
    out: dict = {"data": data}
    if stage == 0:
        fn = user_function(ns, "split", "data, test_fraction")
        got = fn(list(data), 0.25)
        if not (isinstance(got, (tuple, list)) and len(got) == 2 and all(isinstance(g, list) for g in got)):
            raise CodeError("split must return two lists: return train, test")
        train, test = got
        want_test = round(len(data) * 0.25)
        same = sorted(train + test) == sorted(data)
        sick = sum(r[2] == "sick" for r in test) / max(1, len(test))
        mixed = 0.2 <= sick <= 0.8
        ok = same and len(test) == want_test and mixed
        if ok:
            msg = f"Shuffled, then split: {len(train)} leaves to learn from and {len(test)} kept secret for the test, with both kinds in each. Now the test is fair."
        elif not same:
            msg = "Some leaves went missing or got copied. Every leaf must end up in exactly one list."
        elif len(test) != want_test:
            msg = f"The test list has {len(test)} leaves, but a quarter of {len(data)} is {want_test}."
        else:
            msg = f"Your test set is {round(sick * 100)}% sick leaves. The data came sorted by label, so the last quarter is all one kind. Shuffle a copy first: random.shuffle(rows)."
        out.update(train=train, test=test, metrics=[["Test leaves", f"{len(test)} (want {want_test})", len(test) == want_test],
                                                     ["Sick leaves in the test set", f"{round(sick * 100)}%", mixed], ["Every leaf used once", "yes" if same else "no", same]])
    elif stage == 1:
        fn = user_function(ns, "accuracy", "model, rows")
        train, test = fixed_split(data, seed)
        checks = []
        for k in (1, 7):
            m = knn(train, k)
            for name, rows in (("train", train), ("test", test)):
                want = true_accuracy(m, rows)
                got = as_number(fn(m, rows), "accuracy(model, rows)")
                checks.append([f"k={k} on {name}", got, want, abs(got - want) < 1e-6])
        always = lambda x, y: "healthy"  # noqa: E731
        want = true_accuracy(always, test)
        got = as_number(fn(always, test), "accuracy(model, rows)")
        checks.append(["always says healthy", got, want, abs(got - want) < 1e-6])
        ok = all(c[3] for c in checks)
        bad = next((c for c in checks if not c[3]), None)
        if ok:
            msg = "Your scorecard is right! Look at the chart: k = 1 gets 100% on the leaves it learned from but less on new leaves. It memorized the noise."
        elif bad[1] > 1:
            msg = f"accuracy gave {bad[1]:g} for {bad[0]}. Divide the number right by the number of rows, so it's between 0 and 1."
        else:
            msg = f"accuracy gave {bad[1]:g} for {bad[0]}, but the model got {bad[2]:.3f} right. Add 1 when model(x, y) == label, then divide by len(rows)."
        out.update(train=train, test=test, curves=curves(train, test, lambda m, r: as_number(fn(m, r), "accuracy")) if ok else None,
                   metrics=[[c[0], f"{c[1]:.3f}" + ("" if c[3] else f" (want {c[2]:.3f})"), c[3]] for c in checks[:4]])
    else:
        fn = user_function(ns, "best_k", "train, test")
        train, test = fixed_split(data, ds)
        cv = curves(train, test, true_accuracy)
        got = fn(list(train), list(test))
        if isinstance(got, bool) or not isinstance(got, int) or got not in K_VALUES:
            raise CodeError(f"best_k must return one of K_VALUES {K_VALUES}, but it returned {repr(got)[:30]}")
        best = max(c[2] for c in cv)
        mine = next(c for c in cv if c[0] == got)
        ok = mine[2] == best
        if ok:
            msg = f"k = {got} scores {mine[2]:g}% on leaves it never saw. k = 1 scores 100% on training and only {cv[0][2]:g}% on test. Always judge a model on data it didn't learn from."
        elif mine[1] == max(c[1] for c in cv):
            msg = f"k = {got} wins on TRAINING leaves ({mine[1]:g}%), but it memorized them. On test leaves it gets {mine[2]:g}%. Pick the k with the best test score."
        else:
            msg = f"k = {got} gets {mine[2]:g}% on the test leaves, but another k gets {best:g}%. Loop through K_VALUES and keep the best test score."
        out.update(train=train, test=test, curves=cv, pick=got, grid=grid(knn(train, got)), grid1=grid(knn(train, 1)),
                   metrics=[[f"Your k = {got}: test accuracy", f"{mine[2]:g}%", ok], ["k = 1: train vs test", f"{cv[0][1]:g}% vs {cv[0][2]:g}%", None], ["Best test accuracy", f"{best:g}%", None]])
    out["ok"], out["msg"] = ok, msg
    out["frames"] = [{"t": round(i * 0.2, 2), "n": i + 1} for i in range(8)]
    return out
