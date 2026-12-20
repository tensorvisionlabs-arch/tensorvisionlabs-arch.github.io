"""AI & Python Level 3 Units 1-2, Fruit Sorter: rules vs. learning from examples.

Every fruit has a size and a redness (both 0 to 10). The student writes
classify(size, redness). It's scored on TEST fruits it has never seen.
Stage 0: two easy groups, a hand-written rule works.
Stage 1: three groups, use the nearest labeled example (1-nearest neighbor).
Stage 2: some training labels are wrong; vote among the 5 nearest neighbors.

Stages 1 and 2 also grade the same classify() on two more orchards where the
three kinds of fruit have swapped places. A hand-written "if size > 5" rule
fits only the first orchard, so it fails; only code that reads TRAIN passes.
"""

from __future__ import annotations

import random

from lab import CodeError, execute, namespace, user_function

STAGES = ["rules", "nearest", "k nearest"]
CENTERS = {
    0: {"lemon": (3.0, 1.5), "apple": (7.0, 8.0)},
    1: {"lemon": (3.0, 1.5), "apple": (7.0, 8.0), "plum": (3.0, 7.5)},
    2: {"lemon": (3.0, 2.0), "apple": (7.0, 7.5), "plum": (2.5, 7.5)},
}
SPREAD = {0: 1.0, 1: 0.9, 2: 0.9}
NEED = {0: 0.95, 1: 0.85, 2: 0.9}
WRONG = {0: 0, 1: 0, 2: 6}
# Stage 2 draws from these datasets, picked so one neighbor is fooled by the
# wrong labels (about 80% right) while a 5-neighbor vote is not (93% or more).
POOL = [2, 9, 16, 23, 37, 44, 51, 65]


def fruits(stage: int, rng: random.Random, n_each: int, wrong_each: int):
    """n_each fruits per kind, plus wrong_each mislabeled ones hiding in each group."""
    out = []
    labels = list(CENTERS[stage])
    for label, (cx, cy) in CENTERS[stage].items():
        for i in range(n_each + wrong_each):
            x = min(10, max(0, rng.gauss(cx, SPREAD[stage] * (0.7 if i >= n_each else 1))))
            y = min(10, max(0, rng.gauss(cy, SPREAD[stage] * (0.7 if i >= n_each else 1))))
            shown = rng.choice([l for l in labels if l != label]) if i >= n_each else label
            out.append((round(x, 1), round(y, 1), shown))
    rng.shuffle(out)
    return out


def orchard(stage: int, seed: int, shift: int):
    """One train/test set. shift > 0 rotates which kind of fruit grows where (same geometry, new names)."""
    rng = random.Random(POOL[(seed + shift) % len(POOL)] if stage == 2 else (seed + 1000 * shift) * 7 + stage)
    train = fruits(stage, rng, 14 if stage < 2 else 30, WRONG[stage])
    test = fruits(stage, rng, 20, 0)
    labels = list(CENTERS[stage])
    if shift:
        swap = {l: labels[(i + shift) % len(labels)] for i, l in enumerate(labels)}
        train = [(x, y, swap[l]) for x, y, l in train]
        test = [(x, y, swap[l]) for x, y, l in test]
    return train, test


def run_stage(stage: int, code: str, seed: int) -> dict:
    train, test = orchard(stage, seed, 0)
    # Stages 1-2: the same function must also work in orchards where the fruit swapped places.
    extra = [orchard(stage, seed, k) for k in (1, 2)] if stage >= 1 else []
    ns = namespace(TRAIN=list(train), random=random)
    execute(code, ns)
    fn = user_function(ns, "classify", "size, redness")
    labels = list(CENTERS[stage])

    def ask(x, y):
        got = fn(x, y)
        if not isinstance(got, str):
            shown = "nothing (None). Did you forget return?" if got is None else repr(got)[:30]
            raise CodeError(f"classify must return a fruit name like \"apple\", but it returned {shown}")
        return got.strip().lower()

    preds = [ask(x, y) for x, y, _ in test]
    right = sum(p == l for p, (_, _, l) in zip(preds, test))
    acc = right / len(test)
    # In the swapped orchards, TRAIN is that orchard's training set, so a rule tied to the first one breaks.
    extra_acc = []
    for tr, te in extra:
        ns2 = namespace(TRAIN=list(tr), random=random)
        execute(code, ns2)
        fn2 = user_function(ns2, "classify", "size, redness")
        got = [fn2(x, y) for x, y, _ in te]
        extra_acc.append(sum(isinstance(g, str) and g.strip().lower() == l for g, (_, _, l) in zip(got, te)) / len(te))
    ok = acc >= NEED[stage] and all(a >= NEED[stage] for a in extra_acc)
    grid = []
    for j in range(14):
        row = ""
        for i in range(20):
            p = ask(round((i + 0.5) / 2, 2), round((j + 0.5) * 10 / 14, 2))
            row += str(labels.index(p)) if p in labels else "?"
        grid.append(row)
    pct = round(acc * 100)
    if ok:
        msg = {
            0: f"{pct}% right on fruits your rule had never seen! A rule works when the groups are easy to separate.",
            1: f"{pct}% right! Your program learned from examples instead of rules: that's machine learning.",
            2: f"{pct}% right even with mislabeled training fruit! Letting 5 neighbors vote outvotes the mistakes.",
        }[stage]
    elif acc >= NEED[stage]:
        other = ", ".join(f"{round(a * 100)}%" for a in extra_acc)
        msg = (f"{pct}% right here, but only {other} in the other two orchards, where the fruit grows in different places. "
               "A rule you typed fits one orchard. Look at TRAIN so your program learns each orchard's labels.")
    else:
        wrong = [l for p, (_, _, l) in zip(preds, test) if p != l]
        most = max(set(wrong), key=wrong.count) if wrong else labels[0]
        msg = {
            0: f"{pct}% right, you need {round(NEED[0] * 100)}%. Lemons are small and not red; apples are big and red. Write an if that splits them.",
            1: f"{pct}% right, you need {round(NEED[1] * 100)}%. Many {most}s were sorted wrong. Find the closest training fruit and copy its label.",
            2: f"{pct}% right, you need {round(NEED[2] * 100)}%. Some training labels are wrong, so one neighbor can fool you. Let the 5 closest vote.",
        }[stage]
    metrics = [["Test fruits sorted right", f"{right} of {len(test)} ({pct}%)", ok], ["Needed", f"{round(NEED[stage] * 100)}%", None]]
    if extra_acc:
        metrics.insert(1, ["Two new orchards (fruit moved around)", " and ".join(f"{round(a * 100)}%" for a in extra_acc), all(a >= NEED[stage] for a in extra_acc)])
    frames = [{"t": round(i * 0.03, 2), "n": i + 1} for i in range(len(test))]
    return {"ok": ok, "msg": msg, "labels": labels, "train": train, "test": [[x, y, l, p] for (x, y, l), p in zip(test, preds)],
            "grid": grid, "frames": frames, "metrics": metrics, "info": {"acc": acc}}
