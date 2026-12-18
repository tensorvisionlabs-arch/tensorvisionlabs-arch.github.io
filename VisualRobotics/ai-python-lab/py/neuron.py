"""AI & Python Level 3 Unit 5, Neuron Lab: from one neuron to a layer.

Stage 0: write neuron(inputs, weights, bias): weighted sum + bias, fires 1 if > 0.
Stage 1: train a neuron to tell X from O pictures (5x5 pixels) with the
         perceptron rule: nudge each weight by lr * error * pixel.
Stage 2: a layer of 10 neurons, one per digit (5x7 pixels). The weights are
         trained already; predict(pixels) returns the digit whose neuron
         scores highest.
"""

from __future__ import annotations

import random

from lab import CodeError, as_number, execute, namespace, user_function

STAGES = ["neuron", "train", "layer"]

X_ART = ["X...X", ".X.X.", "..X..", ".X.X.", "X...X"]
O_ART = [".XXX.", "X...X", "X...X", "X...X", ".XXX."]
DIGITS = [
    [".XXX.", "X...X", "X..XX", "X.X.X", "XX..X", "X...X", ".XXX."],
    ["..X..", ".XX..", "..X..", "..X..", "..X..", "..X..", ".XXX."],
    [".XXX.", "X...X", "....X", "...X.", "..X..", ".X...", "XXXXX"],
    ["XXXXX", "...X.", "..X..", "...X.", "....X", "X...X", ".XXX."],
    ["...X.", "..XX.", ".X.X.", "X..X.", "XXXXX", "...X.", "...X."],
    ["XXXXX", "X....", "XXXX.", "....X", "....X", "X...X", ".XXX."],
    ["..XX.", ".X...", "X....", "XXXX.", "X...X", "X...X", ".XXX."],
    ["XXXXX", "....X", "...X.", "..X..", ".X...", ".X...", ".X..."],
    [".XXX.", "X...X", "X...X", ".XXX.", "X...X", "X...X", ".XXX."],
    [".XXX.", "X...X", "X...X", ".XXXX", "....X", "...X.", ".XX.."],
]


def pix(art):
    return [1 if c == "X" else 0 for row in art for c in row]


def noisy(base, flips, rng):
    p = list(base)
    for i in rng.sample(range(len(p)), flips):
        p[i] = 1 - p[i]
    return p


def ref_neuron(inputs, weights, bias):
    return 1 if sum(x * w for x, w in zip(inputs, weights)) + bias > 0 else 0


def train_layer(seed: int):
    rng = random.Random(seed)
    W = [[0.0] * 35 for _ in range(10)]
    B = [0.0] * 10
    data = [(noisy(pix(DIGITS[d]), rng.choice([0, 1, 2, 3]), rng), d) for d in range(10) for _ in range(30)]
    for _ in range(15):
        rng.shuffle(data)
        for p, d in data:
            scores = [sum(w * x for w, x in zip(W[k], p)) + B[k] for k in range(10)]
            g = max(range(10), key=lambda k: scores[k])
            if g != d:
                for i, x in enumerate(p):
                    W[d][i] += 0.1 * x
                    W[g][i] -= 0.1 * x
                B[d] += 0.1
                B[g] -= 0.1
    return [[round(w, 2) for w in row] for row in W], [round(b, 2) for b in B]


def run_stage(stage: int, code: str, seed: int) -> dict:
    rng = random.Random(seed)
    if stage == 0:
        ns = namespace()
        execute(code, ns)
        fn = user_function(ns, "neuron", "inputs, weights, bias")
        cases = [([1, 1], [1, 1], -1.5, "AND gate, both on"), ([1, 0], [1, 1], -1.5, "AND gate, one on"),
                 ([0, 1], [1, 1], -0.5, "OR gate, one on"), ([0, 0], [1, 1], -0.5, "OR gate, both off"),
                 ([1, 0, 1], [0.5, -1.0, 0.25], -0.5, "3 inputs, total 0.25"), ([1, 1, 1], [0.5, -1.0, 0.25], -0.5, "3 inputs, total -0.75"),
                 ([1, 1], [0.5, 0.5], -1.0, "total exactly 0 (stays quiet)")]
        for _ in range(5):
            n = rng.randint(2, 5)
            cases.append(([rng.choice([0, 1]) for _ in range(n)], [round(rng.uniform(-1, 1), 2) for _ in range(n)], round(rng.uniform(-1, 1), 2), "random test"))
        rows = []
        for inp, w, b, label in cases:
            got = fn(list(inp), list(w), b)
            want = ref_neuron(inp, w, b)
            rows.append([label, f"inputs {inp}, weights {w}, bias {b}", got, want, got == want])
        bad = next((r for r in rows if not r[4]), None)
        ok = bad is None
        msg = ("Your neuron works! Multiply, add, compare: every neural network is built from this one idea." if ok else
               f"{bad[0]}: with {bad[1]} your neuron gave {bad[2]!r} but should give {bad[3]}. Fire 1 only when the total is MORE than 0.")
        return {"ok": ok, "msg": msg, "rows": rows, "frames": [{"t": round(i * 0.15, 2), "n": i + 1} for i in range(len(rows))],
                "metrics": [["Tests passed", f"{sum(r[4] for r in rows)} of {len(rows)}", ok]]}

    if stage == 1:
        train = [(noisy(pix(X_ART if i % 2 == 0 else O_ART), rng.choice([0, 1, 2, 3]), rng), 1 if i % 2 == 0 else 0) for i in range(40)]
        test = [(noisy(pix(X_ART if i % 2 == 0 else O_ART), rng.choice([2, 3, 4]), rng), 1 if i % 2 == 0 else 0) for i in range(24)]
        ns = namespace(TRAIN=list(train))
        execute(code, ns)
        weights, bias = ns.get("weights"), ns.get("bias")
        if not isinstance(weights, list) or len(weights) != 25:
            raise CodeError("Keep a list called weights with 25 numbers, one for each pixel.")
        weights = [as_number(w, "each weight") for w in weights]
        bias = as_number(bias, "bias")
        preds = [ref_neuron(p, weights, bias) for p, _ in test]
        right = sum(p == l for p, (_, l) in zip(preds, test))
        acc = right / len(test)
        ok = acc >= 0.95
        if ok:
            msg = f"Your neuron learned X vs. O: {right} of {len(test)} new pictures right, even with messy pixels! Look at the weights: it learned where X has ink."
        elif all(w == 0 for w in weights):
            msg = "The weights never changed. Inside the loop, nudge each weight: weights[i] += lr * error * pixels[i]."
        else:
            msg = f"{right} of {len(test)} right ({round(acc * 100)}%), you need 95%. Check that every weight gets nudged: weights[i] += lr * error * pixels[i], and the bias too."
        return {"ok": ok, "msg": msg, "weights": [round(w, 2) for w in weights], "bias": round(bias, 2),
                "test": [[p, l, g] for (p, l), g in zip(test, preds)], "frames": [{"t": round(i * 0.08, 2), "n": i + 1} for i in range(len(test))],
                "metrics": [["New pictures right", f"{right} of {len(test)} ({round(acc * 100)}%)", ok], ["Needed", "95%", None]], "info": {"acc": acc}}

    W, B = train_layer(3)
    test = [(noisy(pix(DIGITS[d]), rng.choice([1, 2, 3]), rng), d) for d in range(10) for _ in range(3)]
    rng.shuffle(test)
    ns = namespace(LAYER_WEIGHTS=[list(r) for r in W], LAYER_BIAS=list(B))
    execute(code, ns)
    fn = user_function(ns, "predict", "pixels")
    preds = []
    for p, _ in test:
        g = fn(list(p))
        if isinstance(g, bool) or not isinstance(g, int):
            raise CodeError(f"predict must return a digit 0 to 9, but it returned {g!r}")
        preds.append(g)
    right = sum(g == d for g, (_, d) in zip(preds, test))
    best_possible = sum(max(range(10), key=lambda k: sum(w * x for w, x in zip(W[k], p)) + B[k]) == d for p, d in test)
    ok = right >= best_possible and right >= 0.85 * len(test)
    if ok:
        msg = f"{right} of {len(test)} messy digits read right! 10 neurons side by side make a layer. Stack layers and you get deep learning."
    else:
        msg = f"{right} of {len(test)} right. Work out each neuron's score (weights × pixels + bias), then return the digit with the HIGHEST score."
    return {"ok": ok, "msg": msg, "layer": W, "test": [[p, d, g] for (p, d), g in zip(test, preds)],
            "frames": [{"t": round(i * 0.08, 2), "n": i + 1} for i in range(len(test))],
            "metrics": [["Digits read right", f"{right} of {len(test)}", ok]]}
