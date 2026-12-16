"""Turn the grade 6 TEKS problems for November and December 2026 into MathQuest bank items.

Reads the two .tsv files copied from the center's "Grade 6 Math TEKS Plan with STAAR Question Types" sheet:

    tools/grade6_2026_11_number_sense_fractions.tsv   (November: 460 problems)
    tools/grade6_2026_12_integers_coordinates.tsv     (December: 260 problems)

For every problem it checks the answer key with exact fractions, builds the picture (number lines, coordinate
grids, two-color counters, Venn diagrams, check registers, factor trees), the interaction for its STAAR format
(including the new Graphing format), and a step-by-step "Guide me" plan. The items replace any earlier grade 6
items in bank.json and catalog.json.

    python3 tools/build_grade6.py
"""

import csv
import json
import re
from collections import Counter, OrderedDict
from fractions import Fraction as F
from pathlib import Path

from g6lib import (bracket, can_ev, choice_groups, dec, ev, fstr, is_num, is_prime, factorize, js_num, like, money, norm,
                   num, power_form, power_terms, split_list, split_options, step_text, steps_of, vtext)

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SOURCES = OrderedDict([
    ("grade6_2026_11_number_sense_fractions.tsv", ("Number sense & fraction operations", "November 2026")),
    ("grade6_2026_12_integers_coordinates.tsv", ("Integers, coordinates & check registers", "December 2026")),
])
LEVEL = {"Easy": 1, "Medium": 2, "Hard": 3}
FORMAT = {
    "Multiple choice": "multiple_choice", "Multiselect": "multiselect", "Equation editor": "equation",
    "Drag and drop": "drag_and_drop", "Inline choice": "inline_choice", "Match table grid": "match_grid",
    "Hot spot": "hot_spot", "Graphing": "graphing",
}
LABEL = {v: k for k, v in FORMAT.items()}

# (TEKS, question type) -> lesson title. Order here is the order of the lesson cards.
LESSONS = [
    (("6.7A", "Prime factorization"), "Prime factorization and factor trees"),
    (("6.7A", "Identify equivalent numerical expressions"), "Exponents and order of operations"),
    (("6.7A", "Evaluate a numerical expression"), "Exponents and order of operations"),
    (("6.7A", "Find and explain an error"), "Exponents and order of operations"),
    (("6.2E", "Translate between division and fraction notation"), "Fractions as division"),
    (("6.2E", "Equal-sharing word problem"), "Fractions as division"),
    (("6.3A", "Reciprocal relationship"), "Reciprocals and predicting product size"),
    (("6.3B", "Predict the size of a product or quotient"), "Reciprocals and predicting product size"),
    (("6.3E", "Compute fluently"), "Multiply and divide fractions and decimals"),
    (("6.3E", "One-step word problem"), "Multiply and divide fractions and decimals"),
    (("6.3E", "Multi-step word problem"), "Multiply and divide fractions and decimals"),
    (("6.2A", "Classify numbers into sets"), "Number sets and Venn diagrams"),
    (("6.2A", "Interpret or complete a Venn diagram"), "Number sets and Venn diagrams"),
    (("6.2B", "Identify the opposite and absolute value"), "Opposites and absolute value"),
    (("6.2B", "Number line and distance from zero"), "Opposites and absolute value"),
    (("6.2C", "Locate on a number line"), "Locate and compare rational numbers"),
    (("6.2C", "Compare two rational numbers"), "Locate and compare rational numbers"),
    (("6.2D", "Order a set of rational numbers"), "Order rational numbers"),
    (("6.2D", "Order in a real-world context"), "Order rational numbers"),
    (("6.3C", "Interpret a model"), "Integers with counters and number lines"),
    (("6.3C", "Choose the matching model"), "Integers with counters and number lines"),
    (("6.3D", "Compute fluently"), "Add, subtract, multiply and divide integers"),
    (("6.3D", "Determine the sign of a result"), "Add, subtract, multiply and divide integers"),
    (("6.3D", "Real-world word problem"), "Integer word problems and error hunt"),
    (("6.3D", "Find and explain an error"), "Integer word problems and error hunt"),
    (("6.11A", "Plot ordered pairs"), "Plot and name points in four quadrants"),
    (("6.11A", "Identify coordinates of a point"), "Plot and name points in four quadrants"),
    (("6.11A", "Identify quadrant or axis"), "Quadrants and axes"),
    (("6.11A", "Coordinate grid in context"), "Coordinate maps"),
    (("6.14C", "Complete a check register"), "Balance a check register"),
    (("6.14C", "Classify transactions"), "Balance a check register"),
    (("6.14C", "Find an error or overdraft"), "Spot the error or overdraft"),
]
LESSON_OF = dict(LESSONS)

FINAL_MC = "Now pick your answer above and press **Submit answer**."
FINAL_MS = "Now select ALL the answers that match above and press **Submit answer**."
FINAL_EQ = "Now type your answer in the box above and press **Submit answer**."
FINAL_HOT = "Now click your answer on the picture above and press **Submit answer**."
FINAL_DD = "Now drag the tiles into place above and press **Submit answer**."
FINAL_GRID = "Now mark every row of the table above and press **Submit answer**."
FINAL_INLINE = "Now choose from each drop-down menu above and press **Submit answer**."
FINAL_PLOT = "Now click the coordinate plane to plot your point and press **Submit answer**."
FINAL = {"multiple_choice": FINAL_MC, "multiselect": FINAL_MS, "equation": FINAL_EQ, "hot_spot": FINAL_HOT,
         "drag_and_drop": FINAL_DD, "match_grid": FINAL_GRID, "inline_choice": FINAL_INLINE, "graphing": FINAL_PLOT}

YES = ["yes", "yeah", "yep", "true", "it is", "is"]
NO = ["no", "nope", "not", "false", "isn't", "isnt"]


# ---------------------------------------------------------------- guide helpers
def nstep(q, value, hint, reveal, praise=None, focus=None, show=None):
    """A sub-question whose answer is a number (fractions, decimals, negatives and money all accepted)."""
    v = F(value)
    show = show or fstr(v)
    s = {"q": q, "value": js_num(v), "show": show, "kind": "num", "hint": hint, "reveal": reveal,
         "praise": praise or f"Yes — **{show}**! ⭐"}
    if focus:
        s["focus"] = focus
    return s


def cstep(q, value, accepted, rejected, hint, reveal, praise=None):
    return {"q": q, "value": value, "kind": "choice", "accepted": accepted, "rejected": rejected, "hint": hint,
            "reveal": reveal, "praise": praise or f"Yes — **{value}**! ⭐"}


def yn(q, yes, hint, reveal):
    return cstep(q, "yes" if yes else "no", YES if yes else NO, NO if yes else YES, hint, reveal)


def guide(intro, steps, tie, final, help_=None):
    g = {"intro": intro, "steps": steps[:5], "tie": tie, "final": final}
    if help_:
        g["help"] = help_
    return g


OP_HINT = {
    "^": "An exponent tells how many times to multiply the base by itself.",
    "×": "Multiply. Watch the signs: same signs make a positive, different signs make a negative.",
    "÷": "Divide. Same signs give a positive quotient; different signs give a negative one.",
    "+": "Add. If the signs are different, subtract the absolute values and keep the sign of the number farther from 0.",
    "−": "Subtracting a number is the same as adding its opposite.",
    "abs": "Absolute value is the distance from 0, so it is never negative.",
}


def calc_steps(expr, limit=5):
    """Order-of-operations steps for an expression: 'What is 4 × 5?' ... (verified by the evaluator)."""
    v, steps, style = steps_of(expr)
    out = []
    for a, op, b, r in steps:
        t = step_text(a, op, b, style)
        out.append(nstep(f"What is **{t}**?", r, OP_HINT[op], f"{t} = {vtext(r, style)}.", show=vtext(r, style)))
    return v, out[:limit]


NUM_AT_START = re.compile(r"^\s*(−?\$?\d[\d,]*(?:\.\d+)?(?:\s+\d+/\d+|/\d+)?)")
LHS_START = re.compile(r"(?:(?<=^)|(?<=[\s:(]))(?=[−\-$(|\d])")


def chain_steps(text, limit=4, skip_trivial=True):
    """Find 'expression = number' pieces in an explanation and turn each into a checked sub-question."""
    out, prev = [], None
    clauses = re.split(r";\s+|(?<=[a-z\d)])\.\s+(?=[A-Z(−\d])|,\s+(?:so|and|then)\s+|\s+then\s+", text)
    for clause in clauses:
        pieces = clause.split(" = ")
        for i in range(len(pieces) - 1):
            lhs, rhs = pieces[i], pieces[i + 1]
            m = NUM_AT_START.match(rhs)
            if not m:
                continue
            try:
                want = num(m.group(1))
            except (ValueError, ZeroDivisionError):
                continue
            lhs_s = lhs.strip()
            if re.match(r"^[−+×÷]\s", lhs_s) and prev is not None:
                lhs_s = f"{fstr(prev) if '$' not in lhs else money(prev)} {lhs_s}"
            found = None
            for st in [mm.start() for mm in LHS_START.finditer(lhs_s)]:
                cand = lhs_s[st:].strip().rstrip(":")
                if not re.search(r"[+×÷^²³⁴⁵⁶⁷⁸⁹]|\s[−-]\s|\|", cand):
                    continue
                if can_ev(cand) and ev(cand) == want:
                    found = cand
                    break
            if found:
                if not any(s["q"] == f"What is **{found}**?" for s in out):
                    out.append(nstep(f"What is **{found}**?", want, "Work it out on paper, one operation at a time.",
                                     f"{found} = {m.group(1)}.", show=m.group(1)))
                prev = want
    return out[:limit]


# ---------------------------------------------------------------- pictures
def numline(lo, hi, step, points=(), ticks_hot=False, drop=False, arrows=None, label_every=None):
    lo, hi, step = F(lo), F(hi), F(step)
    n = (hi - lo) / step
    assert n.denominator == 1 and 2 <= n <= 40, (lo, hi, step)
    spec = {"type": "numline", "min": js_num(lo), "max": js_num(hi), "step": js_num(step), "n": int(n),
            "labels": [], "points": list(points)}
    for t in range(int(n) + 1):
        v = lo + t * step
        if (label_every and t % label_every == 0) or (not label_every and (v.denominator == 1 or n <= 12)):
            spec["labels"].append({"tick": t, "text": like_step(v, step)})
    if ticks_hot:
        spec["hot_ticks"] = True
    if drop:
        spec["drop_ticks"] = True
    if arrows:
        spec["arrows"] = arrows
    return spec


def like_step(v, step):
    if v.denominator == 1:
        return fstr(v)
    if F(step).denominator in (10, 5, 2) and "." in dec_or_none(step):
        return dec(v)
    return fstr(v)


def dec_or_none(v):
    try:
        return dec(v)
    except ValueError:
        return ""


def register_spec(text):
    """'Starting balance $120.00; Row 1: Paycheck, Deposit $45.00, Balance $165.00; Row 2: ...' -> rows."""
    m = re.search(r"Starting balance (−?\$[\d,]+(?:\.\d+)?)", text)
    start = num(m.group(1))
    rows = []
    for rm in re.finditer(r"Row (\d+): (.+?), (Deposit|Payment/Withdrawal) (−?\$[\d,]+(?:\.\d+)?), Balance (−?\$[\d,]+(?:\.\d+)?|□)", text):
        rows.append({"row": int(rm.group(1)), "desc": rm.group(2), "kind": "deposit" if rm.group(3) == "Deposit" else "withdrawal",
                     "amount": js_num(num(rm.group(4))), "balance": None if rm.group(5) == "□" else js_num(num(rm.group(5)))})
    assert rows and [r["row"] for r in rows] == list(range(1, len(rows) + 1)), text
    true_bal, b = [], start
    for r in rows:
        b = b + num(r["amount"]) if r["kind"] == "deposit" else b - num(r["amount"])
        true_bal.append(b)
    return {"type": "register", "start": js_num(start), "rows": rows}, true_bal


def money_text(v):
    return money(F(v))


# ---------------------------------------------------------------- item assembly
class Item:
    def __init__(self, row, source):
        self.row = row
        self.fmt = FORMAT[row["format"]]
        self.lesson = LESSON_OF[(row["teks"], row["skill"])]
        self.d = {
            "problem_id": f"g6_{slug(self.lesson)}_{self.fmt}_{row['number']}_{slug(row['skill'])}_{source[:-4]}",
            "prompt": row["problem"], "difficulty": LEVEL[row["difficulty"]], "correct_answer": row["answer"],
            "graphic_spec": {"type": "none"},
            "metadata": {"format": self.fmt, "teks": row["teks"], "skill": row["skill"], "topic": self.lesson,
                         "explanation": row["explanation"], "source": source, "bank_number": row["number"], "grade": 6,
                         "lesson_item": True, "g6": True},
        }
        self.m = self.d["metadata"]

    @property
    def text(self):
        return self.row["problem"]

    @property
    def ans(self):
        return self.row["answer"]

    @property
    def ex(self):
        return self.row["explanation"]

    def set_mc(self, prompt, opts, correct_letters):
        self.d["prompt"] = prompt
        self.m["options"] = opts
        letters = {o["letter"] for o in opts}
        assert set(correct_letters) <= letters and correct_letters, (prompt, correct_letters)
        self.m["correct"] = sorted(correct_letters)


def slug(text):
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")


def mc_letters(item):
    """Read the key ('C) 2² × 3' or 'B) x, C) y') and check each keyed text matches its option."""
    prompt, opts = split_options(item.text)
    texts = {o["letter"]: o["text"] for o in opts}
    keyed = re.findall(r"(?:^|,\s*)([A-F])\)\s*", item.ans)
    assert keyed, item.ans
    if item.fmt == "multiple_choice":
        L = keyed[0]
        got = item.ans.split(")", 1)[1].strip()
        assert squash(got) == squash(texts[L]), (item.ans, texts[L])
    else:
        for L in keyed:
            assert L in texts, (item.ans, texts)
    return prompt, opts, keyed


def squash(t):
    return re.sub(r"\s+", "", t).rstrip(".")


def opt_text(opts, L):
    return next(o["text"] for o in opts if o["letter"] == L)


# ================================================================ November builders
def b_prime_factorization(it):
    m = it.m
    if it.fmt == "multiple_choice":
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt, opts, keyed)
        key = opt_text(opts, keyed[0])
        nm = re.search(r"(?:factorization of|shows|tree for) (\d[\d,]*)\b", prompt)
        if "value of n" in prompt:
            n_target = int(re.search(r"of (\d+) is", prompt).group(1).replace(",", ""))
            check_pf_n(prompt, n_target, int(key))
            steps = chain_steps(it.ex)
            m["guide"] = guide("Use what you know: divide out the primes you can see, then find the missing power.",
                               steps, f"Let's put it together: {it.ex}", FINAL_MC, "\"What is an exponent?\" or \"What is a prime number?\"")
            return
        if prompt.startswith("Which number has"):
            expr = re.search(r"factorization (.+?)\?", prompt).group(1)
            v, steps = calc_steps(expr)
            assert v == int(key), (v, key)
            m["guide"] = guide("Undo the factorization: work out each power, then multiply.", steps,
                               f"Let's put it together: {expr} = **{v}**.", FINAL_MC, "\"What is an exponent?\"")
            return
        n = int(nm.group(1).replace(",", ""))
        assert power_form(factorize(n)) == key, (n, key)
        m["guide"] = ladder_guide(n, FINAL_MC)
        it.d["graphic_spec"] = {"type": "factortree", "n": n, "split": first_split(n)}
        return
    if it.fmt == "equation":
        p = it.text
        if "Write the prime factorization" in p:
            n = int(re.search(r"of ([\d,]+)", p).group(1).replace(",", ""))
            assert power_form(factorize(n)) == it.ans, (n, it.ans)
            m["entry"] = {"kind": "factorization", "n": n, "exponents": "exponents" in p}
            m["answer_text"] = it.ans
            m["guide"] = ladder_guide(n, FINAL_EQ)
            return
        if "Enter the number" in p:
            expr = re.search(r"factorization (.+?)\? Enter", p).group(1)
            v, steps = calc_steps(expr)
            assert v == num(it.ans)
            m["entry"] = {"kind": "value", "value": js_num(v)}
            m["answer_text"] = it.ans
            m["guide"] = guide("Undo the factorization: work out each power, then multiply.", steps,
                               f"Let's put it together: {expr} = **{v}**.", FINAL_EQ, "\"What is an exponent?\"")
            return
        # value of n
        n_target = int(re.search(r"(?:of|factorization of) (\d+)\b", p.split("is the prime")[0] if "is the prime" in p else p).group(1)) \
            if "of 80" not in p else 80
        check_pf_n(p, n_target, int(it.ans))
        m["entry"] = {"kind": "value", "value": js_num(int(it.ans))}
        m["answer_text"] = it.ans
        m["guide"] = guide("Divide out the primes you already know. What is left is a power of the missing prime.",
                           chain_steps(it.ex), f"Let's put it together: {it.ex}", FINAL_EQ, "\"What is an exponent?\"")
        return
    # drag and drop
    d = bracket(it.text, "Drag and drop")
    if d.startswith("A factor tree"):
        n, a = [int(x) for x in re.search(r"for (\d+) begins \d+ → (\d+) × □", d).groups()]
        tiles = [x.strip() for x in re.search(r"Tiles: ([\d, ]+)\.", d).group(1).split(",")]
        box = n // a
        primes = factorize(n)
        want_row = re.search(r"bottom row: ([\d × ]+);", it.ans).group(1).split(" × ")
        assert sorted(int(x) for x in want_row) == primes and f"Box = {box}" in it.ans, it.ans
        it.d["prompt"] = (f"A factor tree for {n} starts with {n} = {a} × □. Drag a tile into the empty box. Then keep "
                          f"branching: drag a prime tile into the bottom row for every prime factor of {n}. Tiles can be used more than once.")
        it.d["graphic_spec"] = {"type": "factortree", "n": n, "split": [a, "□"], "drop": True}
        m["place"] = {"chips": tiles, "reuse": True,
                      "targets": [{"id": "box", "label": "□", "cap": 1, "where": "picture"},
                                  {"id": "row", "label": "Bottom row (primes only)", "cap": len(primes) + 2, "where": "body"}],
                      "answer": {"box": [str(box)], "row": [str(p) for p in primes]}, "unordered": ["row"]}
        m["answer_text"] = f"□ = {box}; bottom row: {' × '.join(map(str, primes))} = {power_form(primes)}"
        m["guide"] = guide(f"A factor tree splits {n} into two factors, then keeps splitting until every branch ends in a prime.",
                           [nstep(f"{a} × what = {n}? (What goes in the box?)", box, f"Divide: {n} ÷ {a}.", f"{n} ÷ {a} = {box}."),
                            *ladder_steps(n)[:3],
                            nstep(f"How many prime numbers are in the bottom row for {n}?", len(primes),
                                  "Count every prime, including repeats.", f"{n} = {' × '.join(map(str, primes))}: that's {len(primes)} primes.")],
                           f"Let's put it together: {n} = {' × '.join(map(str, primes))} = **{power_form(primes)}**.", FINAL_DD,
                           "\"What is a prime number?\" or \"What is a factor tree?\"")
        return
    if d.startswith("Drag tiles into the bases"):
        n = int(re.search(r"complete (\d+) =", d).group(1))
        tiles = [x.strip() for x in re.search(r"Tiles: ([\d, ]+)\.", d).group(1).split(",")]
        primes = factorize(n)
        c = Counter(primes)
        assert len(c) == 2 and power_form(primes) == it.ans, (n, it.ans)
        pairs = sorted(c.items())
        it.d["prompt"] = f"Drag tiles into the bases and exponents to write the prime factorization of {n}. Each tile can be used more than once."
        it.d["graphic_spec"] = {"type": "powerboxes", "n": n}
        m["place"] = {"chips": tiles, "reuse": True,
                      "targets": [{"id": "b1", "label": "base", "cap": 1, "where": "picture"}, {"id": "e1", "label": "exponent", "cap": 1, "where": "picture"},
                                  {"id": "b2", "label": "base", "cap": 1, "where": "picture"}, {"id": "e2", "label": "exponent", "cap": 1, "where": "picture"}],
                      "answer": {"b1": [str(pairs[0][0])], "e1": [str(pairs[0][1])], "b2": [str(pairs[1][0])], "e2": [str(pairs[1][1])]},
                      "pairs": [["b1", "e1"], ["b2", "e2"]]}
        m["answer_text"] = f"{n} = {pairs[0][0]}^{pairs[0][1]} × {pairs[1][0]}^{pairs[1][1]} ({power_form(primes)})"
        m["guide"] = guide(f"Find the primes that multiply to {n}, then count how many times each one is used.",
                           ladder_steps(n)[:3] + [nstep(f"How many times is **{p}** a factor of {n}?", k, "Count it in your list of primes.",
                                                        f"{p} appears {k} time{'s' if k > 1 else ''}, so its exponent is {k}.") for p, k in pairs],
                           f"Let's put it together: {n} = **{power_form(primes)}** = {pairs[0][0]}^{pairs[0][1]} × {pairs[1][0]}^{pairs[1][1]}. "
                           "A prime used once gets the exponent 1.", FINAL_DD, "\"What is an exponent?\"")
        return
    # match numbers to factorizations
    nums = [x.strip() for x in re.search(r"Numbers: ([\d, ]+)\.", d).group(1).split(",")]
    boxes = [b.replace(" = □", "").strip() for b in re.search(r"Boxes: (.+)$", d).group(1).split(";")]
    answer = {}
    for b in boxes:
        v = ev(b)
        assert f"{b} = {v}" in it.ans, (b, v, it.ans)
        answer[b] = [str(v)]
    it.d["prompt"] = "Drag each number into the box beside its prime factorization."
    m["place"] = {"chips": nums, "reuse": False, "targets": [{"id": b, "label": f"{b} =", "cap": 1, "where": "body"} for b in boxes],
                  "answer": answer}
    m["answer_text"] = "; ".join(f"{b} = {answer[b][0]}" for b in boxes)
    steps = []
    for b in boxes[:3]:
        steps.append(nstep(f"What is **{b}**?", ev(b), "Work out each power first, then multiply.", f"{b} = {ev(b)}."))
    m["guide"] = guide("Evaluate each prime factorization: powers first, then multiply.", steps,
                       f"Let's put it together: {m['answer_text']}.", FINAL_DD, "\"What is an exponent?\"")


def check_pf_n(text, n, want):
    fact = re.search(r"((?:\d+[ⁿ⁰¹²³⁴⁵⁶⁷⁸⁹]* × )+\d+[ⁿ⁰¹²³⁴⁵⁶⁷⁸⁹]*)", text).group(1)
    expr = fact.replace("ⁿ", "^" + str(want))
    assert ev(expr) == n, (text, n, want, expr)


def first_split(n):
    for a in range(2, n):
        if n % a == 0:
            return [a, n // a]


def ladder_steps(n):
    out, x = [], n
    for p in factorize(n):
        out.append(nstep(f"Divide **{x}** by the prime **{p}**. What is {x} ÷ {p}?", x // p,
                         f"Think: {p} × what = {x}?", f"{x} ÷ {p} = {x // p}."))
        x //= p
    return out


def ladder_guide(n, final):
    primes = factorize(n)
    steps = ladder_steps(n)
    if len(steps) > 4:
        steps = steps[:4]
    return guide(f"Let's build the prime factorization of **{n}** by dividing by primes (2, 3, 5, 7, …) until we reach 1.",
                 steps + [nstep(f"How many times did we divide by **{primes[0]}**?", primes.count(primes[0]),
                                "Count the divisions by that prime.", f"We used {primes[0]} {primes.count(primes[0])} time(s).")],
                 f"Let's put it together: {n} = {' × '.join(map(str, primes))} = **{power_form(primes)}**. "
                 "Every factor must be prime, and the exponent counts how many times each prime is used.", final,
                 "\"What is a prime number?\" or \"What is an exponent?\"")


def b_equivalent(it):
    m = it.m
    if it.fmt == "multiselect":
        prompt, opts, keyed = mc_letters(it)
        target = re.search(r"equivalent to (.+?)\.$", prompt).group(1)
        tv = ev(target)
        mine = [o["letter"] for o in opts if ev(o["text"]) == tv]
        assert sorted(mine) == sorted(keyed), (prompt, mine, keyed)
        it.set_mc(prompt, opts, keyed)
        v, steps = calc_steps(target)
        if not steps:
            steps = [nstep(f"What is the value of **{target}**?", tv, "It's already a number.", f"{target} = {fstr(tv)}.")]
        m["guide"] = guide(f"Find the value of **{target}** first. Then any expression with the same value is equivalent.", steps[:3],
                           f"Let's put it together: {target} = **{fstr(tv)}**. Now work out each choice and keep every one that equals {fstr(tv)}.",
                           FINAL_MS, "\"What is an exponent?\" or \"What does equivalent mean?\"")
        return
    d = bracket(it.text, "Match table grid")
    target = re.search(r'"Equivalent to (.+?)"', d).group(1)
    rows = split_list(re.search(r"Rows: (.+)$", d).group(1))
    tv = ev(target)
    answer = ["Equivalent" if ev(r) == tv else "Not equivalent" for r in rows]
    for r, a in zip(rows, answer):
        assert f"{r} → {a}" in it.ans, (r, a, it.ans)
    it.d["prompt"] = f"For each expression, choose Equivalent if it has the same value as {target}, or Not equivalent if it does not."
    m["grid"] = {"rows": rows, "columns": ["Equivalent", "Not equivalent"], "answer": answer}
    v, steps = calc_steps(target)
    m["guide"] = guide(f"First find the value of **{target}**. Then check each row against it.",
                       (steps or [nstep(f"What is the value of **{target}**?", tv, "It's already a number.", f"{target} = {fstr(tv)}.")])[:3]
                       + [nstep(f"What is the value of **{rows[-1]}**?", ev(rows[-1]), "Powers first, then multiply or divide, then add or subtract.",
                                f"{rows[-1]} = {fstr(ev(rows[-1]))}.")],
                       f"Let's put it together: {target} = **{fstr(tv)}**. A row is Equivalent only when its value is also {fstr(tv)}.",
                       FINAL_GRID, "\"What does equivalent mean?\"")


def b_evaluate(it):
    m = it.m
    if it.fmt == "multiple_choice":
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt, opts, keyed)
        expr = re.search(r"value of (.+?)\?", prompt).group(1)
        v, steps = calc_steps(expr)
        assert v == num(opt_text(opts, keyed[0])), (expr, v)
        m["guide"] = guide(f"Let's evaluate **{expr}** in order: parentheses, exponents, multiply/divide (left to right), then add/subtract (left to right).",
                           steps, f"Let's put it together: {expr} = **{fstr(v) if v.denominator == 1 else dec(v)}**.", FINAL_MC,
                           "\"What does order of operations mean?\"")
        return
    expr = re.search(r"(?:value of|board\.?) (.+?)(?:\?| on the board)", it.text)
    expr = re.search(r"writes (.+?) on the board", it.text).group(1) if "writes" in it.text else expr.group(1)
    v, steps = calc_steps(expr)
    assert v == num(it.ans), (expr, v, it.ans)
    m["entry"] = {"kind": "value", "value": js_num(v)}
    m["answer_text"] = it.ans
    m["guide"] = guide(f"Let's evaluate **{expr}** in order: parentheses, exponents, multiply/divide (left to right), then add/subtract (left to right).",
                       steps, f"Let's put it together: {expr} = **{it.ans}**.", FINAL_EQ, "\"What does order of operations mean?\"")


def worked_expr(text):
    m = re.search(r"(?:evaluated|found) (.+?)\. (?:Step 1|Ana:)", text)
    return m.group(1)


def b_find_error(it):
    """Find and explain an error (6.7A order of operations, 6.3D integer rules)."""
    m = it.m
    if it.fmt == "multiple_choice":
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt, opts, keyed)
        wm = re.search(r"(?:evaluated|found) (.+?)\. (?:Step 1|Ana:)", prompt) or re.search(r"(?:evaluated|found) (.+?) Step 1", prompt)
        if wm:
            expr = wm.group(1).rstrip(".")
            v, steps = calc_steps(expr)
            m["guide"] = guide("Let's find the correct value first. Then compare it with the student's steps to spot the first mistake.",
                               steps, f"Let's put it together: the correct value of {expr} is **{fstr(v)}**. "
                                      "The first step that breaks the order of operations or a sign rule is the error.", FINAL_MC,
                               "\"What does order of operations mean?\"")
        else:
            wrote = re.search(r"wrote: (.+?) = (−?\d+)\.", prompt)
            expr, claimed = wrote.group(1), num(wrote.group(2))
            v, steps = calc_steps(expr)
            m["guide"] = guide(f"The student wrote {expr} = {fstr(claimed)}. Let's check it with the sign rules.", steps,
                               f"Let's put it together: {expr} = **{fstr(v)}**, not {fstr(claimed)}. Pick the choice that explains why.", FINAL_MC,
                               "\"What is absolute value?\"")
        return
    # inline choice
    d = bracket(it.text, "Inline choice")
    lead, rest = d.split("Use the drop-down menus to complete the sentences.")
    parts = choice_groups(rest.strip())
    want = [x.strip() for x in it.ans.split(";")]
    blanks = [p for p in parts if isinstance(p, dict)]
    assert len(blanks) == len(want) and all(w in b["choices"] for w, b in zip(want, blanks)), (want, blanks)
    expr = re.search(r"evaluated (.+?)\. Step 1", lead).group(1)
    v, steps = calc_steps(expr)
    assert fstr(v) == want[-1], (expr, v, want)
    it.d["prompt"] = lead.strip() + " Use the drop-down menus to complete the sentences."
    m["inline"] = {"parts": parts}
    m["inline_answer"] = want
    m["guide"] = guide("Let's work it out the right way, then find the first step that went wrong.", steps,
                       f"Let's put it together: {expr} = **{fstr(v)}**. The first step that doesn't follow the order of operations is the error.",
                       FINAL_INLINE, "\"What does order of operations mean?\"")


def b_div_fraction(it):
    m = it.m
    help_ = "\"What is a dividend?\" or \"What is a divisor?\""
    concept = cstep("In a fraction like a/b, is the numerator **a** the **dividend** or the **divisor**?", "dividend",
                    ["dividend"], ["divisor", "quotient"], "The dividend is the number being divided.",
                    "a/b = a ÷ b, so the numerator is the dividend and the denominator is the divisor.")
    if it.fmt == "multiple_choice":
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt, opts, keyed)
        steps = [concept] + chain_steps(it.ex, 2)
        story = re.match(r"^(\w+|\d+)\b.*?(?:shared|divides|cut|poured|share)", prompt)
        m["guide"] = guide("A fraction is a division: a/b means a ÷ b. The amount being shared is divided by the number of shares.", steps,
                           f"Let's put it together: {it.ex}", FINAL_MC, help_)
        return
    if it.fmt == "inline_choice":
        d = bracket(it.text, "Inline choice")
        parts = choice_groups(d)
        want = [x.strip() for x in it.ans.split(";")]
        blanks = [p for p in parts if isinstance(p, dict)]
        assert len(blanks) == len(want) and all(w in b["choices"] for w, b in zip(want, blanks)), (want, blanks)
        it.d["prompt"] = "Use the drop-down menus to complete the sentence."
        m["inline"] = {"parts": parts}
        m["inline_answer"] = want
        m["guide"] = guide("A fraction is a division: a/b means a ÷ b.", [concept] + chain_steps(it.ex, 2),
                           f"Let's put it together: {it.ex}", FINAL_INLINE, help_)
        return
    # equation editor
    p, a = it.text, it.ans
    entry = {"kind": "value"}
    mm = re.match(r"^([^\s(]+(?: \d+/\d+)?)", a)
    main = mm.group(1)
    if "÷" in a:
        x, y = [int(t) for t in re.findall(r"\d+", a)]
        entry = {"kind": "division", "value": js_num(F(x, y))}
        dm = re.search(r"dividend of (\d+)", p)
        if dm:
            entry["dividend"] = int(dm.group(1))
        src = re.search(r"Write (.+?) as a division", p)
        if src:
            assert num(src.group(1)) == F(x, y), (p, a)
        if dm:
            assert F(x, y) == num(re.search(r"value of (\d+/\d+)", p).group(1))
    else:
        v = num(main)
        entry["value"] = js_num(v)
        if "simplest form" in p:
            entry["simplest"] = True
        if "mixed number" in p:
            entry["mixed"] = True
        if "as a fraction" in p:
            entry["fraction"] = True
        src = re.search(r"Write (\d+ ÷ \d+) as", p)
        if src:
            assert ev(src.group(1)) == v, (p, a)
        sm = re.search(r"([A-Z][a-z]+|\d+)[^.]*?(\d+)[^.]*?(?:shared|divided|poured|cut|split|splits|divides|uses)[^.]*?(\d+)", p)
    m["entry"] = entry
    m["answer_text"] = a
    steps = [concept] + chain_steps(it.ex, 3)
    m["guide"] = guide("A fraction is a division: a/b means a ÷ b.", steps, f"Let's put it together: {it.ex}", FINAL_EQ, help_)


RECIP_HELP = "\"What is a reciprocal?\""


def b_reciprocal(it):
    m = it.m
    concept = cstep("To divide by a fraction, do you multiply by its **reciprocal** or by the **same** fraction?", "reciprocal",
                    ["reciprocal", "flip", "flipped", "opposite"], ["same"], "Think: dividing by 1/2 is the same as multiplying by 2.",
                    "Dividing by a number is the same as multiplying by its reciprocal.")
    if it.fmt == "multiple_choice":
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt, opts, keyed)
        em = re.search(r"value as (.+?)\?$", prompt)
        if em:
            tv = ev(em.group(1))
            same = [o["letter"] for o in opts if can_ev(o["text"]) and ev(o["text"]) == tv]
            assert keyed[0] in same, (prompt, same, keyed)
        steps = [concept] + recip_steps(prompt)
        m["guide"] = guide("Every division can be rewritten as multiplication by the reciprocal of the divisor.", steps,
                           f"Let's put it together: {it.ex}", FINAL_MC, RECIP_HELP)
        return
    if it.fmt == "inline_choice":
        d = bracket(it.text, "Inline choice")
        parts = choice_groups(d)
        want = [x.strip() for x in it.ans.split(";")]
        blanks = [p for p in parts if isinstance(p, dict)]
        assert len(blanks) == len(want) and all(w in b["choices"] for w, b in zip(want, blanks)), (want, blanks)
        it.d["prompt"] = "Use the drop-down menus to complete the sentence."
        m["inline"] = {"parts": parts}
        m["inline_answer"] = want
        m["guide"] = guide("Every division can be rewritten as multiplication by the reciprocal of the divisor.",
                           [concept] + recip_steps(d) + chain_steps(it.ex, 2), f"Let's put it together: {it.ex}", FINAL_INLINE, RECIP_HELP)
        return
    d = bracket(it.text, "Match table grid")
    rows = split_list(re.search(r"Rows: (.+)$", d).group(1))
    answer = []
    for r in rows:
        x, y = r.split(" and ")
        a = "Yes" if ev(x) == ev(y) else "No"
        assert f"{r} → {a}" in it.ans, (r, a)
        answer.append(a)
    it.d["prompt"] = "For each row, choose Yes if the two expressions have the same value, or No if they do not."
    m["grid"] = {"rows": rows, "columns": ["Yes", "No"], "answer": answer}
    x, y = rows[0].split(" and ")
    m["guide"] = guide("Dividing by a number is the same as multiplying by its reciprocal. Only the divisor gets flipped.",
                       [concept, nstep(f"What is **{x}**?", ev(x), "Multiply by the reciprocal of the divisor.", f"{x} = {fstr(ev(x))}."),
                        nstep(f"What is **{y}**?", ev(y), "Multiply the numerators and the denominators.", f"{y} = {fstr(ev(y))}.")],
                       f"Let's put it together: {x} and {y} are both {fstr(ev(x))}, so row 1 is {answer[0]}. "
                       "Check each row: is the divisor replaced by its reciprocal, and nothing else flipped?", FINAL_GRID, RECIP_HELP)


def recip_steps(text):
    m = re.search(r"÷ (\d+ \d+/\d+|\d+/\d+|\d*\.\d+|\d+)(?=[\s?,.)]|$)", text)
    if not m:
        m = re.search(r"by (\d+/\d+|\d*\.\d+)", text)
    if not m:
        return []
    d = num(m.group(1))
    r = 1 / d
    return [nstep(f"What is the reciprocal of **{m.group(1)}**? (Write it as a fraction or whole number.)", r,
                  "Write it as a fraction first, then swap the top and bottom.", f"The reciprocal of {m.group(1)} is {fstr(r, 'improper')}.")]


def b_predict(it):
    m = it.m
    concept = cstep("If you multiply a number by a factor **less than 1**, does the product get **bigger** or **smaller**?", "smaller",
                    ["smaller", "less", "decrease", "decreases", "lower"], ["bigger", "greater", "larger", "more", "same"],
                    "Think: half of 10 is 5.", "A factor less than 1 makes the product smaller; greater than 1 makes it bigger; exactly 1 keeps it the same.")
    if it.fmt == "multiselect":
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt, opts, keyed)
        if "×" in opts[0]["text"]:
            base = num(re.search(r"greater than ([\d./ ]+?)\.", prompt).group(1)) if "greater than" in prompt else None
            if base is not None:
                mine = [o["letter"] for o in opts if ev(o["text"]) > base]
                assert sorted(mine) == sorted(keyed), (prompt, mine, keyed)
        f0 = opts[0]["text"].split("×")[-1].strip() if "×" in opts[0]["text"] else opts[0]["text"]
        steps = [concept]
        if is_num(f0):
            steps.append(yn(f"Is the factor **{f0}** greater than 1?", num(f0) > 1, "Compare it with 1 whole.",
                            f"{f0} is {'greater' if num(f0) > 1 else 'not greater'} than 1."))
        m["guide"] = guide("Compare each factor with 1. You don't need to multiply!", steps,
                           f"Let's put it together: {it.ex}", FINAL_MS, "\"Why does multiplying by a fraction make a number smaller?\"")
        return
    if it.fmt == "match_grid":
        d = bracket(it.text, "Match table grid")
        cols = re.findall(r'"([^"]+)"', d)
        rows = split_list(re.search(r"Rows: (.+)$", d).group(1))
        base = num(re.search(r"Greater than (.+)", cols[0]).group(1))
        answer = []
        for r in rows:
            v = ev(r)
            a = cols[0] if v > base else cols[1] if v < base else cols[2]
            assert f"{r} → {a}" in it.ans, (r, a, it.ans)
            answer.append(a)
        it.d["prompt"] = f"Without calculating, mark each product as {cols[0]}, {cols[1]}, or {cols[2]}."
        m["grid"] = {"rows": rows, "columns": cols, "answer": answer}
        f0 = rows[0].split("×")[-1].strip()
        m["guide"] = guide("Look only at the factor you multiply by. Compare it with 1.",
                           [concept, yn(f"In **{rows[0]}**, is the factor **{f0}** greater than 1?", num(f0) > 1, "Compare it with 1 whole.",
                                        f"{f0} is {'greater than' if num(f0) > 1 else 'less than' if num(f0) < 1 else 'equal to'} 1.")],
                           "Let's put it together: factor > 1 → greater; factor < 1 → less; factor = 1 → equal.", FINAL_GRID)
        return
    d = bracket(it.text, "Inline choice")
    parts = choice_groups(d)
    want = [x.strip() for x in it.ans.split(";")]
    blanks = [p for p in parts if isinstance(p, dict)]
    assert len(blanks) == len(want) and all(w in b["choices"] for w, b in zip(want, blanks)), (want, blanks)
    fm = re.search(r"because (.+?) is \(", d)
    fct = num(fm.group(1)) if fm and is_num(fm.group(1)) else None
    if fct is not None:
        rel = "greater than" if fct > 1 else "less than" if fct < 1 else "equal to"
        assert want[-1] == rel, (want, rel)
    it.d["prompt"] = "Use the drop-down menus to complete the sentence."
    m["inline"] = {"parts": parts}
    m["inline_answer"] = want
    steps = [concept]
    if fct is not None:
        steps.append(yn(f"Is **{fm.group(1)}** greater than 1?", fct > 1, "Compare it with 1 whole.", f"{fm.group(1)} is {rel} 1."))
    m["guide"] = guide("Compare the factor with 1. You don't need to multiply!", steps, f"Let's put it together: {it.ex}", FINAL_INLINE)


def b_frac_ops(it):
    """6.3E compute fluently and one- / multi-step word problems."""
    m = it.m
    word = it.row["skill"] != "Compute fluently"
    intro = ("Let's turn the story into numbers. Decide whether to multiply or divide, then compute." if word else
             "Let's compute it step by step. To divide by a fraction, multiply by its reciprocal. With decimals, make the divisor a whole number first.")
    if it.fmt == "multiple_choice":
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt, opts, keyed)
        em = re.search(r"value of (.+?)\?", prompt)
        if em and not word:
            v, steps = calc_steps(em.group(1))
            key = opt_text(opts, keyed[0])
            if is_num(key):
                assert v == num(key), (prompt, v, key)
        else:
            steps = chain_steps(it.ex)
        m["guide"] = guide(intro, steps, f"Let's put it together: {it.ex}", FINAL_MC, "\"What is a reciprocal?\"")
        return
    a = it.ans
    mm = re.match(r"^(−?\$?[\d,]+(?:\.\d+)?(?: \d+/\d+|/\d+)?)", a)
    v = num(mm.group(1))
    em = re.search(r"value of (.+?)\?", it.text)
    if em and not word:
        v2, steps = calc_steps(em.group(1))
        assert v2 == v, (it.text, v2, v)
    else:
        steps = chain_steps(it.ex)
    entry = {"kind": "value", "value": js_num(v)}
    if "simplest form" in it.text:
        entry["simplest"] = True
    if "$" in a:
        entry["money"] = True
    m["entry"] = entry
    m["answer_text"] = a
    m["guide"] = guide(intro, steps, f"Let's put it together: {it.ex}", FINAL_EQ, "\"What is a reciprocal?\"")


SETS = ["Whole numbers", "Integers", "Rational numbers"]


def kind_of(v):
    if v.denominator == 1 and v >= 0:
        return "whole"
    if v.denominator == 1:
        return "integer"
    return "rational"


def set_steps(x):
    v = num(x)
    k = kind_of(v)
    steps = [yn(f"Is **{x}** an integer? (Can it be written without a fraction or decimal part?)", v.denominator == 1,
                "Simplify it first: is it a whole number of steps from 0?", f"{x} = {fstr(v)}, so it {'is' if v.denominator == 1 else 'is not'} an integer.")]
    if v.denominator == 1:
        steps.append(yn(f"Is **{x}** a whole number (0, 1, 2, 3, …)?", v >= 0, "Whole numbers are never negative.",
                        f"{x} {'is' if v >= 0 else 'is not'} a whole number."))
    return steps


VENN_REGIONS = {"A": "Whole Numbers", "B": "Integers but not Whole Numbers", "C": "Rational Numbers but not Integers"}


def b_sets(it):
    m = it.m
    help_ = "\"What is a rational number?\" or \"What is an integer?\""
    venn_spec = {"type": "venn", "labels": ["Rational Numbers", "Integers", "Whole Numbers"]}
    if it.row["skill"] == "Classify numbers into sets":
        if it.fmt == "multiselect":
            prompt, opts, keyed = mc_letters(it)
            it.set_mc(prompt, opts, keyed)
            if "but NOT whole" in prompt:
                want = lambda v: v.denominator == 1 and v < 0
            elif "whole numbers" in prompt:
                want = lambda v: v.denominator == 1 and v >= 0
            elif "integers" in prompt:
                want = lambda v: v.denominator == 1
            elif "NOT integers" in prompt or "not integers" in prompt:
                want = lambda v: v.denominator != 1
            else:
                want = None
            if want and "NOT integers" not in prompt:
                mine = [o["letter"] for o in opts if is_num(o["text"]) and want(num(o["text"]))]
                assert sorted(mine) == sorted(keyed), (prompt, mine, keyed)
            first = opts[0]["text"]
            m["guide"] = guide("Simplify each number first (like 18/3 = 6). Whole numbers: 0, 1, 2, … Integers: whole numbers and their opposites. "
                               "Rational numbers: anything that can be written as a fraction.", set_steps(first) if is_num(first) else [],
                               f"Let's put it together: {it.ex}", FINAL_MS, help_)
            return
        if it.fmt == "match_grid":
            d = bracket(it.text, "Match table grid")
            cols = [c.strip() for c in re.search(r"Columns: (.+?)\. Rows:", d).group(1).split(",")]
            rows = split_list(re.search(r"Rows: (.+)$", d).group(1))
            answer = []
            for r in rows:
                v = num(r)
                sets = ["Rational number"] if v.denominator != 1 else ["Integer", "Rational number"] if v < 0 else cols[:]
                assert f"{r} → {', '.join(sets)}" in it.ans, (r, sets, it.ans)
                answer.append(sets)
            it.d["prompt"] = "For each number, select EVERY set it belongs to."
            m["grid"] = {"rows": rows, "columns": cols, "answer": answer, "multi": True}
            m["guide"] = guide("Every whole number is also an integer, and every integer is also a rational number. So a number can belong to more than one set.",
                               set_steps(rows[-1]), "Let's put it together: mark Rational number for every row, Integer when it simplifies to a whole number "
                                                   "or its opposite, and Whole number only when it is 0 or positive.", FINAL_GRID, help_)
            return
        # drag and drop
        d = bracket(it.text, "Drag and drop")
        every = "EVERY box" in d
        boxes = [b.strip() for b in re.split(r"[;,] ", re.search(r"Boxes: (.+?)\. Numbers:", d).group(1))]
        nums = [x.strip() for x in re.search(r"Numbers: (.+)$", d).group(1).split(", ")]
        answer = {b: [] for b in boxes}
        for x in nums:
            v = num(x)
            for b in boxes:
                bl = b.lower()
                if every:
                    ok = (bl.startswith("whole") and kind_of(v) == "whole") or (bl.startswith("integers") and v.denominator == 1) or bl.startswith("rational")
                else:
                    ok = (bl.startswith("whole") and kind_of(v) == "whole") or (bl.startswith("integers") and kind_of(v) == "integer") or \
                         (bl.startswith("rational") and kind_of(v) == "rational")
                if ok:
                    answer[b].append(x)
        for b in boxes:
            seg = re.search(rf"{re.escape(b)}: (.+?)(?:;|$)", it.ans).group(1)
            assert sorted(s.strip() for s in seg.split(",")) == sorted(answer[b]), (b, seg, answer[b])
        it.d["prompt"] = ("Drag a copy of each number into EVERY box it belongs in." if every else
                          "Drag each number into the box for the MOST SPECIFIC set it belongs to.")
        m["place"] = {"chips": nums, "reuse": every, "targets": [{"id": b, "label": b, "cap": len(nums), "where": "body"} for b in boxes],
                      "answer": answer, "unordered": boxes}
        m["answer_text"] = "; ".join(f"{b}: {', '.join(answer[b]) or '(none)'}" for b in boxes)
        m["guide"] = guide("Simplify each number first. Then decide: whole number? integer? rational?", set_steps(nums[-1]),
                           "Let's put it together: " + m["answer_text"] + ".", FINAL_DD, help_)
        return
    # Venn diagram
    if it.fmt == "multiple_choice":
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt.split("labeled Whole Numbers. ")[-1], opts, keyed)
        it.d["graphic_spec"] = dict(venn_spec, regions=False)
        xm = re.search(r"(?:does|In which region does) (.+?) belong", prompt)
        steps = set_steps(xm.group(1)) if xm and is_num(xm.group(1)) else []
        m["guide"] = guide("The ovals are nested: every whole number is an integer, and every integer is a rational number.", steps,
                           f"Let's put it together: {it.ex}", FINAL_MC, help_)
        return
    if it.fmt == "hot_spot":
        d = bracket(it.text, "Hot spot")
        q = re.search(r"(Select .+)$", d).group(1)
        want = re.findall(r"Region ([ABC])", it.ans)
        xm = re.search(r"where (.+?) belongs", q)
        if xm:
            k = kind_of(num(xm.group(1)))
            assert want == [{"whole": "A", "integer": "B", "rational": "C"}[k]], (q, want)
        it.d["prompt"] = q.replace("Select", "Click", 1)
        it.d["graphic_spec"] = dict(venn_spec, regions=True)
        m["picks"] = {"answer": want, "multi": "ALL" in q or "BOTH" in q, "noun": "region"}
        m["answer_text"] = ", ".join(f"Region {w}" for w in want)
        steps = set_steps(xm.group(1)) if xm else []
        m["guide"] = guide("Region A is inside Whole Numbers. Region B is inside Integers but outside Whole Numbers. "
                           "Region C is inside Rational Numbers but outside Integers.", steps, f"Let's put it together: {it.ex}", FINAL_HOT, help_)
        return
    d = bracket(it.text, "Drag and drop")
    if "Drag the labels" in d:
        it.d["prompt"] = "Drag the labels Whole Numbers, Integers, and Rational Numbers onto the inner, middle, and outer ovals."
        it.d["graphic_spec"] = dict(venn_spec, labels=None, drop_ovals=True)
        m["place"] = {"chips": ["Whole Numbers", "Integers", "Rational Numbers"], "reuse": False,
                      "targets": [{"id": "inner", "label": "inner oval", "cap": 1, "where": "picture"},
                                  {"id": "middle", "label": "middle oval", "cap": 1, "where": "picture"},
                                  {"id": "outer", "label": "outer oval", "cap": 1, "where": "picture"}],
                      "answer": {"inner": ["Whole Numbers"], "middle": ["Integers"], "outer": ["Rational Numbers"]}}
        m["answer_text"] = it.ans
        m["guide"] = guide("The smallest set goes in the middle of the diagram, because it sits inside the others.",
                           [yn("Is every whole number also an integer?", True, "Think of 5: is it an integer?", "Yes: whole numbers are integers."),
                            yn("Is every integer also a rational number?", True, "−3 = −3/1.", "Yes: every integer can be written as a fraction.")],
                           f"Let's put it together: {it.ans}.", FINAL_DD, help_)
        return
    nums = [x.strip() for x in re.search(r"Numbers: (.+?)\]?$", d).group(1).split(", ")]
    region_of = {"whole": "A", "integer": "B", "rational": "C"}
    answer = {"A": [], "B": [], "C": []}
    for x in nums:
        answer[region_of[kind_of(num(x))]].append(x)
    names = {"A": "Whole Numbers", "B": "Integers only", "C": "Rational Numbers only"}
    for r, nm in names.items():
        seg = re.search(rf"{nm}: (.+?)(?:;|$)", it.ans)
        got = sorted(s.strip() for s in seg.group(1).split(",")) if seg else []
        assert got == sorted(answer[r]), (nm, got, answer[r])
    it.d["prompt"] = "Drag each number into the correct region of the Venn diagram."
    it.d["graphic_spec"] = dict(venn_spec, regions=True, drop_regions=True)
    m["place"] = {"chips": nums, "reuse": False,
                  "targets": [{"id": r, "label": f"Region {r}", "cap": len(nums), "where": "picture"} for r in "ABC"],
                  "answer": answer, "unordered": ["A", "B", "C"]}
    m["answer_text"] = "; ".join(f"{names[r]}: {', '.join(answer[r]) or '(none)'}" for r in "ABC")
    m["guide"] = guide("Simplify each number first, then put it in the smallest oval it fits in.", set_steps(nums[0]),
                       f"Let's put it together: {m['answer_text']}.", FINAL_DD, help_)


def nl_from_desc(d):
    """'A number line runs from −5 to 5 with tick marks every 1 unit. Point A is 2 tick marks to the right of −5. ...'"""
    lo, hi, step = [num(x) for x in re.search(r"runs from (−?[\d./ ]+?) to (−?[\d./ ]+?) with tick marks every ([\d./ ]+?) unit", d).groups()]
    pts = [{"label": L, "tick": int(k)} for L, k in re.findall(r"Point ([A-F]) is (\d+) tick marks? to the right", d)]
    return lo, hi, step, pts


def point_value(lo, step, tick):
    return F(lo) + F(step) * tick


def b_opposites(it):
    m = it.m
    help_ = "\"What is absolute value?\" or \"What is an opposite?\""
    intro = "Opposites are the same distance from 0 on opposite sides. Absolute value is the distance from 0, so it is never negative."
    if it.fmt in ("multiple_choice", "multiselect"):
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt, opts, keyed)
        steps = chain_steps(it.ex, 3)
        pm = re.search(r"Point P is (\d+) units? to the (left|right) of 0", prompt)
        if pm:
            k = int(pm.group(1)) * (-1 if pm.group(2) == "left" else 1)
            it.d["graphic_spec"] = numline(-max(6, abs(k) + 1), max(6, abs(k) + 1), 1, [{"label": "P", "tick": max(6, abs(k) + 1) + k}])
        am = re.search(r"absolute value of (−?\d+)", prompt)
        if am and not steps:
            steps = [nstep(f"How far is **{am.group(1)}** from 0?", abs(num(am.group(1))), "Count the units from 0.", f"|{am.group(1)}| = {fstr(abs(num(am.group(1))))}.")]
        m["guide"] = guide(intro, steps, f"Let's put it together: {it.ex}", FINAL[it.fmt], help_)
        return
    if it.fmt == "equation":
        v = num(it.ans)
        m["entry"] = {"kind": "value", "value": js_num(v)}
        m["answer_text"] = it.ans
        steps = chain_steps(it.ex, 3)
        om = re.search(r"opposite of (−?[\d./ ]+?)\?", it.text)
        if om and not steps:
            x = num(om.group(1))
            steps = [nstep(f"How far is **{om.group(1)}** from 0?", abs(x), "Count the units from 0.", f"{om.group(1)} is {fstr(abs(x))} units from 0."),
                     cstep(f"Is {om.group(1)} on the **left** or **right** of 0?", "left" if x < 0 else "right", ["left"] if x < 0 else ["right"],
                           ["right"] if x < 0 else ["left"], "Negative numbers are left of 0.", f"{om.group(1)} is on the {'left' if x < 0 else 'right'}.")]
        m["guide"] = guide(intro, steps, f"Let's put it together: {it.ex}", FINAL_EQ, help_)
        return
    # hot spot on a number line
    d = bracket(it.text, "Hot spot")
    lo, hi, step, pts = nl_from_desc(d)
    q = re.search(r"(Select .+)$", d).group(1)
    want = re.findall(r"Point ([A-F])", it.ans)
    vals = {p["label"]: point_value(lo, step, p["tick"]) for p in pts}
    tm = re.search(r"represents (−?[\d./ ]+?)\.$", q)
    if tm:
        assert [L for L, v in vals.items() if v == num(tm.group(1))] == want, (q, vals, want)
    dm = re.search(r"([\d./ ]+?) units from 0", q)
    if dm:
        assert sorted(L for L, v in vals.items() if abs(v) == num(dm.group(1))) == sorted(want), (q, vals, want)
    it.d["prompt"] = q.replace("Select", "Click", 1)
    it.d["graphic_spec"] = numline(lo, hi, step, [dict(p, hot=True) for p in pts])
    m["picks"] = {"answer": want, "multi": "BOTH" in q or "ALL" in q, "noun": "point"}
    m["answer_text"] = ", ".join(f"Point {w}" for w in want)
    p0 = pts[0]
    steps = [nstep(f"Each tick mark is {fstr(step)} unit. What number is **Point {p0['label']}** at? (It is {p0['tick']} ticks right of {fstr(lo)}.)",
                   vals[p0["label"]], f"Start at {fstr(lo)} and add {p0['tick']} × {fstr(step)}.", f"Point {p0['label']} is at {fstr(vals[p0['label']])}.",
                   focus={"ticks": p0["tick"]})]
    m["guide"] = guide(intro + " Let's name the points by counting tick marks.", steps, f"Let's put it together: {it.ex}", FINAL_HOT, help_)


def b_locate_compare(it):
    m = it.m
    help_ = "\"How do I compare negative numbers?\""
    intro = "On a number line, numbers get bigger as you move right. A negative number farther from 0 is smaller."
    if it.row["skill"] == "Locate on a number line":
        if it.fmt == "multiple_choice":
            prompt, opts, keyed = mc_letters(it)
            it.set_mc(prompt, opts, keyed)
            lm = re.search(r"tick marks every ([\d./ ]+?) unit, starting at (−?[\d./ ]+?)\. Point P is (\d+) tick marks? to the right of", prompt)
            if lm:
                step, lo, k = num(lm.group(1)), num(lm.group(2)), int(lm.group(3))
                v = lo + step * k
                assert v == num(opt_text(opts, keyed[0])), (prompt, v)
                n = max(k + 3, 8)
                n = min(n, 24)
                it.d["graphic_spec"] = numline(lo, lo + step * n, step, [{"label": "P", "tick": k}])
                m["guide"] = guide("Let's count tick marks from the starting number.",
                                   [nstep(f"Each tick mark is worth how much?", step, "Read the question.", f"Each tick is {fstr(step)}."),
                                    nstep(f"What is {k} × {like_step(step, step)}?", step * k, "Multiply the number of ticks by the size of each tick.",
                                          f"{k} × {like_step(step, step)} = {like_step(step * k, step)}.")],
                                   f"Let's put it together: {fstr(lo)} + {like_step(step * k, step)} = **{like_step(v, step)}**.", FINAL_MC, help_)
                return
            m["guide"] = guide(intro, chain_steps(it.ex), f"Let's put it together: {it.ex}", FINAL_MC, help_)
            return
        if it.fmt == "hot_spot":
            b_opposites(it)
            return
        d = bracket(it.text, "Drag and drop")
        lo, hi, step = [num(x) for x in re.search(r"runs from (−?[\d./ ]+?) to (−?[\d./ ]+?) with tick marks every ([\d./ ]+?) unit", d).groups()]
        nums = [x.strip() for x in re.search(r"tick mark: (.+?)\]?$", d).group(1).split(", ")]
        answer = {}
        for x in nums:
            t = (num(x) - lo) / step
            assert t.denominator == 1
            assert f"{x} → tick {int(t)}" in it.ans, (x, t, it.ans)
            answer[f"t{int(t)}"] = [x]
        it.d["prompt"] = f"Drag each number to its correct tick mark on the number line: {', '.join(nums)}."
        it.d["graphic_spec"] = numline(lo, hi, step, drop=True)
        m["place"] = {"chips": nums, "reuse": False, "targets": "ticks", "answer": answer}
        m["answer_text"] = it.ans
        x0 = nums[0]
        t0 = int((num(x0) - lo) / step)
        m["guide"] = guide("Start at the left end and count tick marks. Each tick mark is the same size.",
                           [nstep("How much is each tick mark worth?", step, "Read the label: tick marks every …", f"Each tick is {fstr(step)}."),
                            nstep(f"How many tick marks to the right of {fstr(lo)} is **{x0}**?", t0,
                                  f"How many steps of {like_step(step, step)} take you from {fstr(lo)} to {x0}?",
                                  f"{x0} is {t0} ticks right of {fstr(lo)}.", focus={"ticks": t0})],
                           f"Let's put it together: {it.ans.split(' (')[0]}.", FINAL_DD, help_)
        return
    # compare two rational numbers
    if it.fmt == "multiselect":
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt, opts, keyed)
        mine = []
        for o in opts:
            mm = re.fullmatch(r"(.+?) ([<>=]) (.+)", o["text"])
            a, op, b = ev(mm.group(1)), mm.group(2), ev(mm.group(3))
            if (op == "<" and a < b) or (op == ">" and a > b) or (op == "=" and a == b):
                mine.append(o["letter"])
        assert sorted(mine) == sorted(keyed), (prompt, mine, keyed)
        mm = re.fullmatch(r"(.+?) ([<>=]) (.+)", opts[0]["text"])
        m["guide"] = guide(intro + " Change fractions to decimals when that makes comparing easier.",
                           compare_steps(mm.group(1), mm.group(3)), f"Let's put it together: {it.ex}", FINAL_MS, help_)
        return
    d = bracket(it.text, "Inline choice")
    want = [x.strip() for x in it.ans.split(";")]
    sm = re.match(r"Choose the symbol that makes the statement true: (.+?) \(< / > / =\) (.+)$", d)
    if sm:
        a, b = sm.group(1), sm.group(2)
        va, vb = ev(a), ev(b)
        sym = "<" if va < vb else ">" if va > vb else "="
        assert want == [sym], (d, sym, want)
        it.d["prompt"] = "Choose the symbol that makes the statement true."
        m["inline"] = {"before": a, "after": b, "choices": ["<", ">", "="]}
        m["inline_answer"] = sym
        m["guide"] = guide(intro, compare_steps(a, b), f"Let's put it together: {it.ex}", FINAL_INLINE, help_)
        return
    parts = choice_groups(d)
    blanks = [p for p in parts if isinstance(p, dict)]
    assert len(blanks) == len(want) and all(w in bl["choices"] for w, bl in zip(want, blanks)), (want, blanks)
    it.d["prompt"] = "Use the drop-down menus to complete the sentence."
    m["inline"] = {"parts": parts}
    m["inline_answer"] = want
    m["guide"] = guide(intro, chain_steps(it.ex, 3), f"Let's put it together: {it.ex}", FINAL_INLINE, help_)


def compare_steps(a, b):
    va, vb = ev(a), ev(b)
    out = []
    for x, v in ((a, va), (b, vb)):
        if v.denominator != 1 and ("/" in x or "|" in x):
            try:
                out.append(nstep(f"Write **{x}** as a decimal.", v, "Divide the numerator by the denominator.", f"{x} = {dec(v)}.", show=dec(v)))
            except ValueError:
                out.append(nstep(f"What is **{x}** as a number?", v, "Simplify it.", f"{x} = {fstr(v)}."))
        elif "|" in x:
            out.append(nstep(f"What is **{x}**?", v, "Absolute value is distance from 0.", f"{x} = {fstr(v)}."))
    bigger = a if va > vb else b
    out.append(cstep(f"Which is farther **right** on the number line: **{a}** or **{b}**?", bigger,
                     [norm(bigger).lower(), bigger.lower()], [norm(a if bigger == b else b).lower()], "Numbers increase to the right.",
                     f"{bigger} is farther right, so it is greater." if va != vb else f"They are at the same point."))
    if va == vb:
        out = out[:-1]
    return out[:3]


def b_order(it):
    m = it.m
    help_ = "\"How do I compare negative numbers?\""
    intro = "To order numbers, write them all the same way (decimals work well), then place them on a number line in your head."
    if it.fmt == "multiple_choice":
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt, opts, keyed)
        tm = re.search(r"Table — (.+?) (Which|Who|What)", prompt)
        if tm:
            cells = [c.strip() for c in tm.group(1).split("|")]
            rows = [c.split(": ", 1) for c in cells]
            it.d["graphic_spec"] = {"type": "table", "head": table_head(prompt), "rows": rows}
            it.d["prompt"] = prompt.replace("Table — " + tm.group(1) + " ", "")
            m["options"] = opts
        nums = re.findall(r"(−?\d+(?:\.\d+)?(?: \d+/\d+|/\d+)?)", tm.group(1) if tm else prompt)
        steps = []
        for x in nums:
            if "/" in x:
                v = num(x)
                try:
                    steps.append(nstep(f"Write **{x}** as a decimal.", v, "Divide the numerator by the denominator.", f"{x} = {dec(v)}.", show=dec(v)))
                except ValueError:
                    pass
        m["guide"] = guide(intro, steps[:3] or chain_steps(it.ex, 2), f"Let's put it together: {it.ex}", FINAL_MC, help_)
        return
    d = bracket(it.text, "Drag and drop")
    if it.row["skill"] == "Order a set of rational numbers":
        om = re.search(r"order them from (least to greatest|greatest to least): (.+)$", d)
        nums = [x.strip() for x in om.group(2).rstrip("]").split(", ")]
        desc = om.group(1) == "greatest to least"
        order = sorted(nums, key=lambda x: ev(x), reverse=desc)
        assert ", ".join(order) == it.ans, (order, it.ans)
        it.d["prompt"] = f"Drag the numbers into the boxes to order them from {om.group(1)}."
        chips = nums
        labels = order
    else:
        lead = re.match(r"(.+?) — (.+?)\. Drag the (\w+) into order from (.+?)\.?$", d)
        title, data, what, how = lead.groups()
        entries = [e.split(": ", 1) for e in data.split("; ")]
        names = [e[0] for e in entries]
        vals = {e[0]: num(re.match(r"(−?\$?−?[\d.,]+(?: \d+/\d+|/\d+)?)", e[1].replace("−$", "$−")).group(1).replace("$−", "−$")) for e in entries}
        got = [s.split(" (")[0] for s in it.ans.split(", ")]
        up = sorted(names, key=lambda n: vals[n])
        assert got in (up, up[::-1]) and len(set(vals.values())) == len(names), (up, got)
        order = got
        it.d["prompt"] = f"{title.rstrip('.')}. Drag the {what} into order from {how}."
        it.d["graphic_spec"] = {"type": "table", "head": [what.rstrip("s").title() if what != "days" else "Day", "Value"], "rows": entries}
        chips = names
        labels = order
    k = len(labels)
    m["place"] = {"chips": chips, "reuse": False, "targets": [{"id": f"s{i + 1}", "label": ordinal(i + 1), "cap": 1, "where": "body"} for i in range(k)],
                  "answer": {f"s{i + 1}": [labels[i]] for i in range(k)}, "row": True}
    m["answer_text"] = it.ans
    steps = []
    for x in chips:
        if "/" in x and is_num(x):
            try:
                steps.append(nstep(f"Write **{x}** as a decimal.", num(x), "Divide the numerator by the denominator.", f"{x} = {dec(num(x))}.", show=dec(num(x))))
            except ValueError:
                pass
    m["guide"] = guide(intro, steps[:3] or chain_steps(it.ex, 2), f"Let's put it together: {it.ex}", FINAL_DD, help_)


def table_head(prompt):
    if "temperature" in prompt:
        return ["City", "Temperature"]
    if "divers" in prompt or "depth" in prompt:
        return ["Diver", "Depth"]
    return ["Name", "Value"]


def ordinal(i):
    return {1: "1st", 2: "2nd", 3: "3rd"}.get(i, f"{i}th")


# ================================================================ December builders
COUNTER_HELP = "\"What is a zero pair?\""


def counters_from(text):
    """Best-effort picture of a two-color counter or number line model described in words."""
    t = text
    m = re.search(r"arrow starts at 0 and moves (\d+) units? (left|right)(?: to −?\d+)?\. A second arrow starts at (−?\d+) and moves (\d+) (?:more )?units? (left|right)", t)
    if m:
        a = int(m.group(1)) * (-1 if m.group(2) == "left" else 1)
        b = int(m.group(4)) * (-1 if m.group(5) == "left" else 1)
        return arrows_spec(a, b)
    m = re.search(r"A mat shows (\d+) yellow counters and (\d+) red counters", t)
    if m:
        return {"type": "counters", "yellow": int(m.group(1)), "red": int(m.group(2)), "pairs": min(int(m.group(1)), int(m.group(2)))}
    m = re.search(r"A mat shows (\d+) groups with (\d+) (red|yellow) counters in each group", t)
    if m:
        return {"type": "counters", "groups": int(m.group(1)), "each": int(m.group(2)), "color": m.group(3)}
    m = re.search(r"A mat shows (\d+) (red|yellow) counters arranged into (\d+) equal groups", t)
    if m:
        return {"type": "counters", "groups": int(m.group(3)), "each": int(m.group(1)) // int(m.group(3)), "color": m.group(2)}
    m = re.search(r"A mat shows (\d+) (red|yellow) counters\. They are separated into groups of (\d+)", t)
    if m:
        return {"type": "counters", "groups": int(m.group(1)) // int(m.group(3)), "each": int(m.group(3)), "color": m.group(2)}
    return None


def arrows_spec(a, b):
    end = a + b
    lo = min(0, a, end) - 1
    hi = max(0, a, end) + 1
    lo, hi = min(lo, -2), max(hi, 2)
    spec = numline(lo, hi, 1)
    spec["arrows"] = [[0, a], [a, end]]
    return spec


def card_picture(desc):
    """Mini picture for one model card: 'arrow 0 to −4, then 1 unit right', '6 red and 2 yellow counters', ..."""
    m = re.match(r"arrow 0 to (−?\d+), then (\d+) units? (left|right)", desc)
    if m:
        a = int(num(m.group(1)))
        b = int(m.group(2)) * (-1 if m.group(3) == "left" else 1)
        return arrows_spec(a, b)
    m = re.match(r"(\d+) (red|yellow) and (\d+) (red|yellow) counters(?: \((\d+) zero pairs\))?$", desc)
    if m:
        y = (int(m.group(1)) if m.group(2) == "yellow" else 0) + (int(m.group(3)) if m.group(4) == "yellow" else 0)
        r = (int(m.group(1)) if m.group(2) == "red" else 0) + (int(m.group(3)) if m.group(4) == "red" else 0)
        return {"type": "counters", "yellow": y, "red": r, "pairs": min(y, r) if m.group(5) else 0}
    m = re.match(r"(\d+) groups of (\d+) (red|yellow) counters$", desc)
    if m:
        return {"type": "counters", "groups": int(m.group(1)), "each": int(m.group(2)), "color": m.group(3)}
    m = re.match(r"(\d+) (red|yellow) counters in (\d+) equal groups$", desc)
    if m:
        return {"type": "counters", "groups": int(m.group(3)), "each": int(m.group(1)) // int(m.group(3)), "color": m.group(2)}
    m = re.match(r"(\d+) (red|yellow) counters in groups of (\d+) (?:red|yellow)$", desc)
    if m:
        return {"type": "counters", "groups": int(m.group(1)) // int(m.group(3)), "each": int(m.group(3)), "color": m.group(2)}
    return None


def b_int_models(it):
    m = it.m
    intro = "Yellow counters are +1 and red counters are −1. A yellow and a red make a zero pair (+1 + −1 = 0). On a number line, adding a positive moves right and adding a negative moves left."
    if it.fmt == "multiple_choice":
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt.replace("Yellow counters represent +1 and red counters represent −1. ", ""), opts, keyed)
        if it.row["skill"] == "Interpret a model":
            pic = counters_from(prompt)
            if pic:
                it.d["graphic_spec"] = pic
            key = opt_text(opts, keyed[0])
            lhs, rhs = key.rsplit(" = ", 1)
            assert ev(lhs) == num(rhs), key
            v, steps = calc_steps(lhs)
            m["guide"] = guide(intro, [cstep("What does a **red** counter stand for: **+1** or **−1**?", "−1", ["-1", "−1", "negative", "minus"],
                                             ["+1", "positive", "plus"], "Look at the key: yellow is +1.", "Red counters are −1.")] + steps,
                               f"Let's put it together: {it.ex}", FINAL_MC, COUNTER_HELP)
        else:
            expr = re.search(r"represents (.+?)\?", prompt).group(1)
            v, steps = calc_steps(expr)
            m["guide"] = guide(intro, steps + [cstep(f"Is the answer to **{expr}** positive, negative, or zero?",
                                                     "positive" if v > 0 else "negative" if v < 0 else "zero",
                                                     ["positive"] if v > 0 else ["negative"] if v < 0 else ["zero", "0"],
                                                     [w for w in ["positive", "negative", "zero"] if w != ("positive" if v > 0 else "negative" if v < 0 else "zero")],
                                                     "Use your answer above.", f"{expr} = {fstr(v)}.")],
                               f"Let's put it together: {it.ex} Find the model that ends at {fstr(v)}.", FINAL_MC, COUNTER_HELP)
        return
    if it.fmt == "inline_choice":
        d = bracket(it.text, "Inline choice").replace("Yellow counters represent +1 and red counters represent −1. ", "")
        lead, tail = re.split(r"(?=The model represents)", d, maxsplit=1)
        parts = choice_groups(tail)
        want = [x.strip() for x in it.ans.split(";")]
        blanks = [p for p in parts if isinstance(p, dict)]
        assert len(blanks) == len(want) and all(w in bl["choices"] for w, bl in zip(want, blanks)), (want, blanks)
        assert ev(want[0]) == num(want[1]), want
        it.d["prompt"] = lead.strip() + " Use the drop-down menus to complete the sentence."
        pic = counters_from(lead) or seq_counters(lead)
        if pic:
            it.d["graphic_spec"] = pic
        m["inline"] = {"parts": parts}
        m["inline_answer"] = want
        v, steps = calc_steps(want[0])
        m["guide"] = guide(intro, steps, f"Let's put it together: {it.ex}", FINAL_INLINE, COUNTER_HELP)
        return
    # hot spot: choose the matching model card
    d = bracket(it.text, "Hot spot")
    cards = re.findall(r"Model ([A-D]): (.+?)\.(?= Model [A-D]:| Select)", d)
    expr = re.search(r"represents (.+?)\.$", d).group(1)
    want = re.findall(r"Model ([A-D])", it.ans)
    it.d["prompt"] = f"Click the model that represents {expr}."
    it.d["graphic_spec"] = {"type": "cards", "cards": [{"id": L, "label": f"Model {L}", "text": t, "pic": card_picture(t)} for L, t in cards]}
    m["picks"] = {"answer": want, "multi": False, "noun": "model"}
    m["answer_text"] = f"Model {want[0]}"
    v, steps = calc_steps(expr)
    m["guide"] = guide(intro, steps, f"Let's put it together: {it.ex} The model must start and move the way {expr} says, and end at {fstr(v)}.",
                       FINAL_HOT, COUNTER_HELP)


def seq_counters(text):
    m = re.search(r"A mat starts with (\d+) (yellow|red) counters?", text)
    if not m:
        return None
    return {"type": "counters", "yellow": int(m.group(1)) if m.group(2) == "yellow" else 0,
            "red": int(m.group(1)) if m.group(2) == "red" else 0, "pairs": 0, "caption": "Start of the model"}


SIGN_WORDS = {"Positive": ["positive", "plus"], "Negative": ["negative", "minus"], "Zero": ["zero", "0"]}


def b_int_compute(it):
    m = it.m
    intro = "Integer rules: same signs multiply or divide to a positive, different signs to a negative. Subtracting is adding the opposite."
    help_ = "\"Why is a negative times a negative positive?\""
    if it.row["skill"] == "Compute fluently":
        if it.fmt == "multiple_choice":
            prompt, opts, keyed = mc_letters(it)
            it.set_mc(prompt, opts, keyed)
            expr = re.search(r"value of (.+?)\?", prompt).group(1)
            v, steps = calc_steps(expr)
            assert v == num(opt_text(opts, keyed[0])), (expr, v)
            m["guide"] = guide(intro, steps, f"Let's put it together: {expr} = **{fstr(v)}**.", FINAL_MC, help_)
            return
        expr = re.search(r"value of (.+?)\?", it.text).group(1)
        v, steps = calc_steps(expr)
        assert v == num(it.ans), (expr, v, it.ans)
        m["entry"] = {"kind": "value", "value": js_num(v)}
        m["answer_text"] = it.ans
        m["guide"] = guide(intro, steps, f"Let's put it together: {expr} = **{it.ans}**.", FINAL_EQ, help_)
        return
    if it.fmt == "multiselect":
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt, opts, keyed)
        test = ((lambda v: v < 0) if ("negative value" in prompt or "less than 0" in prompt) else
                (lambda v: v == 0) if "value of 0" in prompt else (lambda v: v > 0))
        mine = [o["letter"] for o in opts if test(ev(o["text"]))]
        assert sorted(mine) == sorted(keyed), (prompt, mine, keyed)
        e0 = opts[0]["text"]
        v0 = ev(e0)
        m["guide"] = guide(intro + " You only need the sign, so count the negative factors.",
                           [sign_step(e0, v0)], f"Let's put it together: {it.ex}", FINAL_MS, help_)
        return
    d = bracket(it.text, "Match table grid")
    rows = split_list(re.search(r"Rows: (.+)$", d).group(1))
    answer = []
    for r in rows:
        v = ev(r)
        a = "Positive" if v > 0 else "Negative" if v < 0 else "Zero"
        assert f"{r} → {a}" in it.ans or it.ans.rstrip().endswith(f"{r} →"), (r, a, it.ans)   # the sheet's key is cut off on one row
        answer.append(a)
    it.d["prompt"] = "Without calculating, mark each expression as Positive, Negative, or Zero."
    m["grid"] = {"rows": rows, "columns": ["Positive", "Negative", "Zero"], "answer": answer}
    m["guide"] = guide(intro + " Count the negative factors: an even number of them makes a positive, an odd number makes a negative. A factor of 0 makes 0.",
                       [sign_step(rows[0], ev(rows[0])), sign_step(rows[1], ev(rows[1]))], "Let's put it together: " +
                       "; ".join(f"{r} → {a}" for r, a in zip(rows, answer)) + ".", FINAL_GRID, help_)


def sign_step(expr, v):
    w = "positive" if v > 0 else "negative" if v < 0 else "zero"
    return cstep(f"Is **{expr}** positive, negative, or zero?", w, SIGN_WORDS[w.title()],
                 [x for k, ws in SIGN_WORDS.items() if k.lower() != w for x in ws if x != "0"],
                 "Count the negative signs on the factors, or work it out.", f"{expr} = {fstr(v)}, which is {w}.")


def b_int_words(it):
    m = it.m
    help_ = "\"What does a negative number mean in a story?\""
    if it.row["skill"] == "Find and explain an error":
        b_find_error(it)
        return
    intro = "Turn the story into integers: below zero, losses, debts and drops are negative. Then add, subtract, multiply or divide."
    if it.fmt == "multiple_choice":
        prompt, opts, keyed = mc_letters(it)
        it.set_mc(prompt, opts, keyed)
        m["guide"] = guide(intro, chain_steps(it.ex), f"Let's put it together: {it.ex}", FINAL_MC, help_)
        return
    v = num(it.ans)
    m["entry"] = {"kind": "value", "value": js_num(v)}
    m["answer_text"] = it.ans
    steps = chain_steps(it.ex)
    assert steps, it.ex
    m["guide"] = guide(intro, steps, f"Let's put it together: {it.ex}", FINAL_EQ, help_)


def grid_range(points, step, pad=2, minimum=5):
    hi = max([abs(F(x)) for p in points for x in p] + [F(0)])
    lines = int(hi / F(step)) + pad
    return max(lines, minimum)


def b_plot(it):
    m = it.m
    help_ = "\"Which number in an ordered pair comes first?\""
    intro = "An ordered pair (x, y) tells you where to go from the origin (0, 0): x is left/right, y is up/down. Negative x goes left; negative y goes down."
    d = bracket(it.text, "Graphing")
    sm = re.search(r"grid lines every ([\d./ ]+?) unit", d)
    step = num(sm.group(1))
    pts = re.findall(r"\((−?[\d.]+(?: \d+/\d+|/\d+)?), (−?[\d.]+(?: \d+/\d+|/\d+)?)\)", it.ans.split(" (Quadrant")[0] if "Plot the point that" in d or "Plot point B" in d else it.ans)
    if "Plot point B" in d:
        a = re.search(r"Point A is at \((.+?), (.+?)\)", d)
        mv = re.search(r"which is ([\d./ ]+?) units to the (right|left)", d)
        bx = num(a.group(1)) + num(mv.group(1)) * (1 if mv.group(2) == "right" else -1)
        pts = [(like(bx, a.group(1)), a.group(2))]
        assert re.search(r"\((.+?), (.+?)\)", it.ans).groups() == pts[0], (pts, it.ans)
    if "units to the left of the y-axis" in d:
        xm = re.search(r"([\d./ ]+?) units to the left of the y-axis and ([\d./ ]+?) unit below", d)
        assert num(pts[0][0]) == -num(xm.group(1)) and num(pts[0][1]) == -num(xm.group(2)), pts
    plot = [[js_num(num(x)), js_num(num(y))] for x, y in pts]
    asked = re.findall(r"\((−?[\d.]+(?: \d+/\d+|/\d+)?), (−?[\d.]+(?: \d+/\d+|/\d+)?)\)", d)
    if asked and "Point A is at" not in d:
        assert [[js_num(num(x)), js_num(num(y))] for x, y in asked] == plot, (asked, plot)
    lines = grid_range([[num(x), num(y)] for x, y in pts], step, 2, 5 if step == 1 else 6)
    lines = min(lines, 10 if step == 1 else 12)
    spec = {"type": "coordgrid", "step": js_num(step), "lines": lines, "points": [], "plot": True, "snap": js_num(step / 2 if step == 1 else step)}
    if "Point A is at" in d:
        a = re.search(r"Point A is at \((.+?), (.+?)\)", d)
        spec["points"] = [{"label": "A", "x": js_num(num(a.group(1))), "y": js_num(num(a.group(2)))}]
    it.d["graphic_spec"] = spec
    it.d["prompt"] = re.sub(r"^A coordinate plane with grid lines every .+? is shown\. ", "", d)
    if "table lists" in d:
        it.d["prompt"] = "Plot all three points: " + ", ".join(f"({x}, {y})" for x, y in pts) + "."
    m["plot"] = {"points": plot}
    m["answer_text"] = "; ".join(f"({x}, {y})" for x, y in pts)
    x, y = pts[0]
    steps = [nstep(f"For **({x}, {y})**, how many units do you move left or right? (Type a negative number for left.)", num(x),
                   "The x-coordinate comes first.", f"x = {x}: {'left' if num(x) < 0 else 'right' if num(x) > 0 else 'no move'}."),
             nstep(f"And how many units up or down? (Type a negative number for down.)", num(y), "The y-coordinate comes second.",
                   f"y = {y}: {'down' if num(y) < 0 else 'up' if num(y) > 0 else 'no move'}.")]
    if "Plot point B" in d:
        steps = chain_steps(it.ex, 2) + steps[:0]
    m["guide"] = guide(intro, steps, f"Let's put it together: {it.ex}", FINAL_PLOT, help_)


def move_from(desc, step):
    """'2 grid lines left and 3 grid lines up' -> (x, y) in units."""
    x = y = F(0)
    for k, w in re.findall(r"(\d+) grid lines? (left|right|up|down)", desc):
        k = int(k) * step
        if w == "left":
            x -= k
        elif w == "right":
            x += k
        elif w == "up":
            y += k
        else:
            y -= k
    return x, y


def b_coordinates(it):
    m = it.m
    help_ = "\"Which number in an ordered pair comes first?\""
    intro = "From the origin, count grid lines: right is positive x, left is negative x, up is positive y, down is negative y. Multiply by the size of each grid line."
    if it.fmt in ("multiple_choice", "equation"):
        p = it.text
        sm = re.search(r"grid lines every ([\d./ ]+?) units?", p)
        steps = []
        gm = re.search(r"point [PQ] is (?:located )?(.+?)(?:\. (?:What|Enter))", p)
        if sm and gm:
            step = num(sm.group(1))
            desc = gm.group(1)
            if "y-axis" in desc:
                k = int(re.search(r"(\d+) grid lines (below|above)", desc).group(1))
                x, y = F(0), step * k * (-1 if "below" in desc else 1)
            else:
                desc2 = re.sub(r"of the origin", "", desc)
                x, y = move_from(desc2, step)
            pts = [(x, y)]
            lines = min(grid_range(pts, step, 2, 6), 12)
            it.d["graphic_spec"] = {"type": "coordgrid", "step": js_num(step), "lines": lines,
                                    "points": [{"label": "P" if "point P" in p else "Q", "x": js_num(x), "y": js_num(y)}]}
            steps = [nstep("What is the x-coordinate (left is negative)?", x, f"Count grid lines left or right, then multiply by {fstr(step)}.",
                           f"x = {fstr(x)}."),
                     nstep("What is the y-coordinate (down is negative)?", y, f"Count grid lines up or down, then multiply by {fstr(step)}.",
                           f"y = {fstr(y)}.")]
        else:
            steps = chain_steps(it.ex, 3)
        if it.fmt == "multiple_choice":
            prompt, opts, keyed = mc_letters(it)
            it.set_mc(prompt, opts, keyed)
            if sm and gm:
                kx, ky = re.search(r"\((.+?), (.+?)\)", opt_text(opts, keyed[0])).groups()
                assert (num(kx), num(ky)) == (x, y), (prompt, x, y)
            m["guide"] = guide(intro, steps, f"Let's put it together: {it.ex}", FINAL_MC, help_)
            return
        ax, ay = re.search(r"\((.+?), (.+?)\)", it.ans).groups()
        if sm and gm:
            assert (num(ax), num(ay)) == (x, y), (p, x, y, it.ans)
        m["entry"] = {"kind": "pair", "x": js_num(num(ax)), "y": js_num(num(ay))}
        m["answer_text"] = it.ans
        m["guide"] = guide(intro, steps or chain_steps(it.ex, 3), f"Let's put it together: {it.ex}", FINAL_EQ, help_)
        return
    # hot spot
    d = bracket(it.text, "Hot spot")
    step = num(re.search(r"grid lines (?:are )?every ([\d./ ]+?) (?:units?|meters?)", d).group(1))
    pts = []
    for L, desc in re.findall(r"(?:Point|Plant) ([A-F]) is (.+?) from the (?:origin|fountain)", d):
        x, y = move_from(desc, step)
        pts.append({"label": L, "x": js_num(x), "y": js_num(y), "hot": True})
    q = re.search(r"(Select .+)$", d).group(1)
    want = re.findall(r"(?:Point|Plant) ([A-F])", it.ans)
    tm = re.search(r"located at \((.+?), (.+?)\)", q)
    if tm:
        tx, ty = num(tm.group(1)), num(tm.group(2))
        assert [p["label"] for p in pts if (num(p["x"]), num(p["y"])) == (tx, ty)] == want, (q, pts, want)
    if "opposite signs" in q:
        assert sorted(p["label"] for p in pts if num(p["x"]) * num(p["y"]) < 0) == sorted(want), (pts, want)
    lines = min(grid_range([[num(p["x"]), num(p["y"])] for p in pts], step, 2, 5), 12)
    it.d["graphic_spec"] = {"type": "coordgrid", "step": js_num(step), "lines": lines, "points": pts,
                            "origin": "Fountain" if "fountain" in d else None}
    lead = "This garden plan has the fountain at the origin; each grid line is " + fstr(step) + " meter. " if "garden" in d else \
        f"Each grid line is {fstr(step)} unit. "
    it.d["prompt"] = lead + q.replace("Select", "Click", 1)
    m["picks"] = {"answer": want, "multi": "ALL" in q, "noun": "point" if "Point" in d else "plant"}
    m["answer_text"] = ", ".join(f"{'Point' if 'Point' in d else 'Plant'} {w}" for w in want)
    steps = []
    if tm:
        steps = [nstep(f"How many grid lines left or right is **x = {tm.group(1)}**? (Type a negative number for left.)", tx / step,
                       f"Divide by the grid size, {fstr(step)}.", f"{tm.group(1)} ÷ {fstr(step)} = {fstr(tx / step)} grid lines."),
                 nstep(f"How many grid lines up or down is **y = {tm.group(2)}**? (Type a negative number for down.)", ty / step,
                       f"Divide by the grid size, {fstr(step)}.", f"{tm.group(2)} ÷ {fstr(step)} = {fstr(ty / step)} grid lines.")]
    if not steps:
        p0 = pts[0]
        steps = [nstep(f"What is the x-coordinate of **{'Point' if 'Point' in d else 'Plant'} {p0['label']}**? (Left is negative.)", num(p0["x"]),
                       f"Count grid lines left or right, then multiply by {fstr(step)}.", f"x = {fstr(num(p0['x']))}."),
                 nstep("And its y-coordinate? (Down is negative.)", num(p0["y"]), f"Count grid lines up or down, then multiply by {fstr(step)}.",
                       f"y = {fstr(num(p0['y']))}.")]
    m["guide"] = guide(intro, steps, f"Let's put it together: {it.ex}", FINAL_HOT, help_)


def where(x, y):
    x, y = num(x), num(y)
    if x == 0 and y == 0:
        return "origin"
    if y == 0:
        return "x-axis"
    if x == 0:
        return "y-axis"
    return "Quadrant " + ("I" if x > 0 and y > 0 else "II" if x < 0 < y else "III" if x < 0 and y < 0 else "IV")


QUAD_HELP = "\"How do I know which quadrant a point is in?\""
QUAD_INTRO = "Quadrants are numbered counterclockwise from the top right: I (+, +), II (−, +), III (−, −), IV (+, −). A point with a 0 coordinate sits on an axis."


def quad_steps(x, y):
    return [cstep(f"In **({x}, {y})**, is the x-coordinate positive, negative, or zero?", sgn(x), SIGN_WORDS[sgn(x).title()],
                  [w for k, ws in SIGN_WORDS.items() if k.lower() != sgn(x) for w in ws if w != "0"], "Look at the first number.", f"x = {x} is {sgn(x)}."),
            cstep(f"And is the y-coordinate positive, negative, or zero?", sgn(y), SIGN_WORDS[sgn(y).title()],
                  [w for k, ws in SIGN_WORDS.items() if k.lower() != sgn(y) for w in ws if w != "0"], "Look at the second number.", f"y = {y} is {sgn(y)}.")]


def sgn(x):
    v = num(x)
    return "positive" if v > 0 else "negative" if v < 0 else "zero"


PAIR_RE = re.compile(r"\((−?[\d.]+(?: \d+/\d+|/\d+)?), (−?[\d.]+(?: \d+/\d+|/\d+)?)\)")


def b_quadrants(it):
    m = it.m
    if it.fmt == "match_grid":
        d = bracket(it.text, "Match table grid")
        cols = [c.strip() for c in re.search(r"Columns: (.+?)\. Rows:", d).group(1).split(",")]
        rows = split_list(re.search(r"Rows: (.+)$", d).group(1))
        answer = []
        for r in rows:
            x, y = PAIR_RE.fullmatch(r).groups()
            a = where(x, y)
            a = next(c for c in cols if c.lower() == a.lower())
            assert f"{r} → {a}" in it.ans, (r, a, it.ans)
            answer.append(a)
        it.d["prompt"] = "For each point, select where it is located."
        m["grid"] = {"rows": rows, "columns": cols, "answer": answer}
        x, y = PAIR_RE.fullmatch(rows[0]).groups()
        m["guide"] = guide(QUAD_INTRO, quad_steps(x, y), f"Let's put it together: {rows[0]} is in {answer[0]}. Use the signs the same way for every row.",
                           FINAL_GRID, QUAD_HELP)
        it.d["graphic_spec"] = {"type": "quadrants"}
        return
    if it.fmt == "inline_choice":
        d = bracket(it.text, "Inline choice")
        parts = choice_groups(d)
        want = [x.strip() for x in it.ans.split(";")]
        blanks = [p for p in parts if isinstance(p, dict)]
        assert len(blanks) == len(want) and all(w in bl["choices"] for w, bl in zip(want, blanks)), (want, blanks)
        x, y = PAIR_RE.search(d).groups()
        assert want[0] == where(x, y), (want, x, y)
        if want[0].startswith("Quadrant"):
            assert want[1] == sgn(x) and want[2] == sgn(y), (want, x, y)
        it.d["prompt"] = "Use the drop-down menus to complete the sentence."
        m["inline"] = {"parts": parts}
        m["inline_answer"] = want
        it.d["graphic_spec"] = {"type": "quadrants"}
        m["guide"] = guide(QUAD_INTRO, quad_steps(x, y), f"Let's put it together: {it.ex}", FINAL_INLINE, QUAD_HELP)
        return
    d = bracket(it.text, "Drag and drop")
    boxes = [b.strip() for b in re.search(r"Boxes: (.+?)\. Ordered pairs:", d).group(1).split(", ")]
    pairs = PAIR_RE.findall(re.search(r"Ordered pairs: (.+)$", d).group(1))
    chips = [f"({x}, {y})" for x, y in pairs]
    answer = {b: [] for b in boxes}
    for (x, y), c in zip(pairs, chips):
        answer[where(x, y)].append(c)
    for b in boxes:
        seg = re.search(rf"{re.escape(b)}: (.+?)(?:; [A-Zxy]|$)", it.ans)
        got = sorted(PAIR_RE.findall(seg.group(1))) if seg else []
        assert sorted(PAIR_RE.findall(" ".join(answer[b]))) == got, (b, got, answer[b])
    it.d["prompt"] = "Drag each ordered pair into the box that names its location."
    it.d["graphic_spec"] = {"type": "quadrants"}
    m["place"] = {"chips": chips, "reuse": False, "targets": [{"id": b, "label": b, "cap": len(chips), "where": "body"} for b in boxes],
                  "answer": answer, "unordered": boxes}
    m["answer_text"] = "; ".join(f"{b}: {', '.join(v)}" for b, v in answer.items() if v)
    x, y = pairs[0]
    m["guide"] = guide(QUAD_INTRO, quad_steps(x, y), f"Let's put it together: {m['answer_text']}.", FINAL_DD, QUAD_HELP)


def b_context(it):
    m = it.m
    help_ = "\"Which way is east on a coordinate plane?\""
    if it.fmt == "hot_spot":
        b_coordinates(it)
        return
    prompt, opts, keyed = mc_letters(it)
    locs = re.findall(r"([A-Z][a-z]+(?: [A-Z][a-z]+)?) \((−?\d+), (−?\d+)\)", prompt.split("Locations:")[1])
    q = re.sub(r"^.*?Gym \(3, 0\)\. ", "", prompt)
    it.set_mc("On this town map the school is at the origin, east is the positive x-direction, north is the positive y-direction, and each unit is 1 block. "
              + q, opts, keyed)
    it.d["graphic_spec"] = {"type": "coordgrid", "step": "1", "lines": 7, "map": True, "origin": "School",
                            "points": [{"label": n, "x": x.replace("−", "-"), "y": y.replace("−", "-")} for n, x, y in locs]}
    steps = chain_steps(it.ex, 3)
    mv = re.search(r"(?:starts at|leaves|of|about) the ([A-Z][a-z]+(?: [A-Z][a-z]+)?)", q)
    bm = re.search(r"(\d+) blocks? (west|east) and (\d+) blocks? (north|south)", q)
    if bm and not steps:
        x = int(bm.group(1)) * (-1 if bm.group(2) == "west" else 1)
        y = int(bm.group(3)) * (-1 if bm.group(4) == "south" else 1)
        steps = [nstep(f"{bm.group(1)} blocks {bm.group(2)}: what is the x-coordinate? (West is negative.)", x, "East is +x, west is −x.", f"x = {x}."),
                 nstep(f"{bm.group(3)} blocks {bm.group(4)}: what is the y-coordinate? (South is negative.)", y, "North is +y, south is −y.", f"y = {y}.")]
    if mv and not steps and any(n == mv.group(1) for n, _, _ in locs):
        name = mv.group(1)
        x, y = next((num(a), num(b)) for n, a, b in locs if n == name)
        steps = [nstep(f"What is the x-coordinate of the {name}?", x, "Find it on the map: how far east (+) or west (−)?", f"The {name} is at ({fstr(x)}, {fstr(y)})."),
                 nstep(f"What is the y-coordinate of the {name}?", y, "How far north (+) or south (−)?", f"The {name} is at ({fstr(x)}, {fstr(y)}).")]
    if not steps:
        steps = [cstep("On this map, is **west** the positive or negative x-direction?", "negative", ["negative", "minus", "left"], ["positive", "plus", "right"],
                       "East is the positive x-direction.", "West is negative x."),
                 cstep("Is **south** the positive or negative y-direction?", "negative", ["negative", "minus", "down"], ["positive", "plus", "up"],
                       "North is the positive y-direction.", "South is negative y.")]
    m["guide"] = guide("East adds to x and west subtracts from x. North adds to y and south subtracts from y.", steps,
                       f"Let's put it together: {it.ex}", FINAL_MC, help_)


REG_HELP = "\"What is a check register?\" or \"What does overdrawn mean?\""
REG_INTRO = "In a check register, a deposit is added to the balance and a payment or withdrawal is subtracted. Each new balance uses the balance on the row above."


def reg_steps(spec, true_bal, upto=None, limit=4):
    out, b = [], num(spec["start"])
    rows = spec["rows"][: upto or len(spec["rows"])]
    for r, tb in zip(rows, true_bal):
        a = num(r["amount"])
        op = "+" if r["kind"] == "deposit" else "−"
        q = f"Row {r['row']} ({r['desc']}): what is {money(b)} {op} {money(a)}?"
        out.append(nstep(q, tb, "Line up the decimal points." + (" Subtracting more than you have makes a negative balance." if tb < 0 else ""),
                         f"{money(b)} {op} {money(a)} = {money(tb)}.", focus={"row": r["row"]}))
        b = tb
    return out[:limit]


def b_register(it):
    m = it.m
    skill = it.row["skill"]
    if skill == "Classify transactions":
        if it.fmt == "match_grid":
            d = bracket(it.text, "Match table grid")
            rows = split_list(re.search(r"Rows: (.+)$", d).group(1))
            answer = [re.search(rf"{re.escape(r)} → (Increases|Decreases)", it.ans).group(1) for r in rows]
            it.d["prompt"] = "For each check register entry, choose whether it increases or decreases the checking account balance."
            m["grid"] = {"rows": rows, "columns": ["Increases", "Decreases"], "answer": answer}
            r0 = rows[0]
            m["guide"] = guide("Ask: does money come INTO the checking account, or go OUT of it?",
                               [cstep(f"\"{r0}\": does money come **in** or go **out**?", "in" if answer[0] == "Increases" else "out",
                                      ["in", "into", "adds", "increase", "increases"] if answer[0] == "Increases" else ["out", "leaves", "subtracts", "decrease", "decreases"],
                                      ["out", "decrease"] if answer[0] == "Increases" else ["in", "increase"], "Think about where the money goes.",
                                      f"{r0} {answer[0].lower()} the balance.")],
                               "Let's put it together: deposits, refunds, interest and money sent to you increase the balance; withdrawals, fees, "
                               "payments and transfers out decrease it.", FINAL_GRID, REG_HELP)
            return
        d = bracket(it.text, "Drag and drop")
        entries = split_list(re.search(r"Entries: (.+)$", d).group(1))
        boxes = ["Deposit", "Withdrawal", "Transfer"]
        answer = {}
        for b in boxes:
            seg = re.search(rf"{b}: (.+?)(?=; (?:Deposit|Withdrawal|Transfer):|$)", it.ans)
            answer[b] = [s.strip() for s in seg.group(1).split(", ")] if seg else []
        assert sorted(sum(answer.values(), [])) == sorted(entries), (answer, entries)
        it.d["prompt"] = "Drag each check register entry into the correct box: Deposit, Withdrawal, or Transfer."
        m["place"] = {"chips": entries, "reuse": False, "targets": [{"id": b, "label": b, "cap": len(entries), "where": "body"} for b in boxes],
                      "answer": answer, "unordered": boxes, "wide": True}
        m["answer_text"] = "; ".join(f"{b}: {', '.join(v)}" for b, v in answer.items() if v)
        m["guide"] = guide("A deposit puts money in. A withdrawal takes money out (cash, fees, payments). A transfer moves money between your own accounts.",
                           [cstep("Money moved from your savings account to your checking account is a deposit, a withdrawal, or a transfer?", "transfer",
                                  ["transfer"], ["deposit", "withdrawal"], "Both accounts are yours.", "Moving money between your own accounts is a transfer.")],
                           f"Let's put it together: {m['answer_text']}.", FINAL_DD, REG_HELP)
        return
    if skill == "Complete a check register":
        if it.fmt == "equation":
            p = it.text
            if "Use the check register" in p:
                spec, tb = register_spec(p)
                k = int(re.search(r"balance in Row (\d+)", p).group(1))
                assert tb[k - 1] == num(it.ans), (tb, it.ans)
                it.d["graphic_spec"] = spec
                it.d["prompt"] = f"Use the check register. What is the balance in Row {k}? Enter your answer in dollars."
                steps = reg_steps(spec, tb, k)
                if len(steps) > 3:
                    steps = steps[-3:]
            else:
                steps = chain_steps(it.ex, 3)
            m["entry"] = {"kind": "value", "value": js_num(num(it.ans)), "money": True}
            m["answer_text"] = it.ans
            m["guide"] = guide(REG_INTRO, steps, f"Let's put it together: {it.ex}", FINAL_EQ, REG_HELP)
            return
        d = bracket(it.text, "Drag and drop")
        spec, tb = register_spec(d)
        tiles = [t.strip() for t in re.search(r"Tiles: (.+)$", d).group(1).split(", ")]
        answer = {}
        for r, b in zip(spec["rows"], tb):
            want = re.search(rf"Row {r['row']}: (−?\$[\d,.]+)", it.ans).group(1)
            assert num(want) == b and want in tiles, (want, b, tiles)
            answer[f"r{r['row']}"] = [want]
        spec["drop_balances"] = True
        it.d["graphic_spec"] = spec
        it.d["prompt"] = "Drag the correct amount into each empty Balance cell."
        m["place"] = {"chips": tiles, "reuse": False, "targets": "balances", "answer": answer}
        m["answer_text"] = it.ans
        m["guide"] = guide(REG_INTRO, reg_steps(spec, tb), f"Let's put it together: {it.ans}.", FINAL_DD, REG_HELP)
        return
    # find an error or overdraft
    if it.fmt == "multiple_choice":
        prompt, opts, keyed = mc_letters(it)
        spec, tb = register_spec(prompt)
        it.set_mc(re.sub(r"Use the check register\. .*?\. (?=In which|After which|The account)", "Use the check register. ", prompt), opts, keyed)
        it.d["graphic_spec"] = spec
        shown = [num(r["balance"]) for r in spec["rows"]]
        key = opt_text(opts, keyed[0])
        if "first incorrect" in prompt:
            bad = next(i for i, (a, b) in enumerate(zip(shown, tb)) if a != b)
            assert key.startswith(f"Row {bad + 1};") and num(key.split("$")[-1]) == tb[bad], (key, bad, tb)
            steps = reg_steps(spec, [s if i != bad else tb[i] for i, s in enumerate(tb)], bad + 1)
        else:
            started_neg = num(spec["start"]) < 0
            idx = [i for i, b in enumerate(tb) if b < 0 and (i == 0 and not started_neg or i > 0 and tb[i - 1] >= 0)]
            assert key == f"Row {idx[0] + 1}", (key, idx, tb)
            steps = reg_steps(spec, tb, idx[0] + 1)
        m["guide"] = guide(REG_INTRO, steps[-3:], f"Let's put it together: {it.ex}", FINAL_MC, REG_HELP)
        return
    d = bracket(it.text, "Hot spot")
    spec, tb = register_spec(d)
    shown = [num(r["balance"]) for r in spec["rows"]]
    if "Balance cell" in d:
        bad = next(i for i, (a, b) in enumerate(zip(shown, tb)) if a != b)
        assert it.ans.startswith(f"Row {bad + 1} Balance"), (it.ans, bad)
        want = [f"b{bad + 1}"]
        spec["hot_balances"] = True
        q = "Click the Balance cell that is incorrect."
        steps = reg_steps(spec, tb, bad + 1)[-3:]
    else:
        idx = next(i for i, b in enumerate(tb) if b < 0)
        assert it.ans == f"Row {idx + 1}", (it.ans, idx)
        want = [f"r{idx + 1}"]
        spec["hot_rows"] = True
        q = "Click the row of the first transaction that makes the account overdrawn (balance below $0)."
        steps = reg_steps(spec, tb, idx + 1)[-3:]
    it.d["graphic_spec"] = spec
    it.d["prompt"] = q
    m["picks"] = {"answer": want, "multi": False, "noun": "cell" if "Balance" in q else "row"}
    m["answer_text"] = it.ans
    m["guide"] = guide(REG_INTRO, steps, f"Let's put it together: {it.ex}", FINAL_HOT, REG_HELP)


BUILDERS = {
    "Prime factorization": b_prime_factorization,
    "Identify equivalent numerical expressions": b_equivalent,
    "Evaluate a numerical expression": b_evaluate,
    "Find and explain an error": b_find_error,
    "Translate between division and fraction notation": b_div_fraction,
    "Equal-sharing word problem": b_div_fraction,
    "Reciprocal relationship": b_reciprocal,
    "Predict the size of a product or quotient": b_predict,
    "One-step word problem": b_frac_ops,
    "Multi-step word problem": b_frac_ops,
    "Classify numbers into sets": b_sets,
    "Interpret or complete a Venn diagram": b_sets,
    "Identify the opposite and absolute value": b_opposites,
    "Number line and distance from zero": b_opposites,
    "Locate on a number line": b_locate_compare,
    "Compare two rational numbers": b_locate_compare,
    "Order a set of rational numbers": b_order,
    "Order in a real-world context": b_order,
    "Interpret a model": b_int_models,
    "Choose the matching model": b_int_models,
    "Determine the sign of a result": b_int_compute,
    "Real-world word problem": b_int_words,
    "Plot ordered pairs": b_plot,
    "Identify coordinates of a point": b_coordinates,
    "Identify quadrant or axis": b_quadrants,
    "Coordinate grid in context": b_context,
    "Complete a check register": b_register,
    "Classify transactions": b_register,
    "Find an error or overdraft": b_register,
}


def builder_for(row):
    if row["skill"] == "Compute fluently":
        return b_frac_ops if row["teks"] == "6.3E" else b_int_compute
    if row["skill"] == "Find and explain an error" and row["teks"] == "6.3D":
        return b_int_words
    return BUILDERS[row["skill"]]


SIGNED = re.compile(r"(?<![\w/.])(−?\d+(?:\.\d+)?(?: \d+/\d+|/\d+)?)(?![\w/]|\.\d)")


def numbers_in(text):
    out = []
    text = text.replace("−$", "−").replace("$", "")
    for x in SIGNED.findall(text):
        if x not in out and is_num(x):
            out.append(x)
    return out


def fallback_steps(it):
    """When an explanation has no arithmetic to check, ask about the numbers in the problem itself."""
    skill = it.row["skill"]
    text = it.d["prompt"] + " " + " ".join(o["text"] for o in it.m.get("options", []))
    nums = numbers_in(it.d["prompt"]) or numbers_in(it.text) or numbers_in(text)
    if skill in ("Classify numbers into sets", "Interpret or complete a Venn diagram"):
        if nums:
            return set_steps(nums[0])
        return [yn("Is every whole number also an integer?", True, "Think of 5: is it an integer?", "Yes: 0, 1, 2, 3, … are all integers."),
                yn("Is a fraction like 1/2 an integer?", False, "Integers have no fraction part.", "No: 1/2 is rational but not an integer.")]
    if skill in ("Identify the opposite and absolute value", "Number line and distance from zero"):
        x = next((n for n in nums + numbers_in(text) if num(n) != 0), None)
        if x:
            v = num(x)
            return [nstep(f"How far is **{x}** from 0 on the number line?", abs(v), "Distance is never negative.", f"|{x}| = {fstr(abs(v))}."),
                    nstep(f"What is the opposite of **{x}**?", -v, "Same distance from 0, other side.", f"The opposite of {x} is {fstr(-v)}.")]
    if skill in ("Order a set of rational numbers", "Order in a real-world context", "Locate on a number line", "Compare two rational numbers"):
        vals = [n for n in nums if is_num(n)]
        if it.d["graphic_spec"].get("type") == "table":
            vals = [numbers_in(v)[0] for _, v in it.d["graphic_spec"]["rows"] if numbers_in(v)]
        if len(vals) >= 2:
            lo = min(vals, key=num)
            hi = max(vals, key=num)
            out = []
            for x in vals:
                if "/" in x:
                    try:
                        out.append(nstep(f"Write **{x}** as a decimal.", num(x), "Divide the numerator by the denominator.", f"{x} = {dec(num(x))}.", show=dec(num(x))))
                    except ValueError:
                        pass
            out = out[:2]
            out.append(nstep(f"Which of these numbers is the **least**: {', '.join(vals[:6])}?", num(lo), "The least number is farthest left on a number line.",
                             f"{lo} is the least."))
            out.append(nstep("And which is the **greatest**?", num(hi), "The greatest number is farthest right.", f"{hi} is the greatest."))
            return out
    return []


def make_item(row, source):
    it = Item(row, source)
    builder_for(row)(it)
    m = it.m
    if "guide" in m and not m["guide"]["steps"]:
        m["guide"]["steps"] = fallback_steps(it)
    if it.fmt in ("multiple_choice", "multiselect"):
        assert "options" in m and "correct" in m, it.d["problem_id"]
    assert "guide" in m and m["guide"]["steps"], (it.d["problem_id"], "no guide steps")
    return it.d


def validate(item):
    m = item["metadata"]
    for s in m["guide"]["steps"]:
        assert (s["kind"] == "num" and isinstance(s["value"], str)) or (s["kind"] == "choice" and s["accepted"]), s
    fmt = m["format"]
    need = {"equation": "entry", "drag_and_drop": "place", "hot_spot": "picks", "graphing": "plot", "match_grid": "grid", "inline_choice": "inline"}
    if fmt in need:
        assert need[fmt] in m, (item["problem_id"], need[fmt])
    if fmt == "drag_and_drop":
        p = m["place"]
        for t, vals in p["answer"].items():
            for v in vals:
                assert v in p["chips"], (item["problem_id"], v, p["chips"])


def main():
    all_items, units = [], []
    for source, (title, when) in SOURCES.items():
        with open(HERE / source, newline="", encoding="utf-8") as f:
            rows = list(csv.DictReader(f, delimiter="\t"))
        items = [make_item(r, source) for r in rows]
        order = list(dict.fromkeys(t for _, t in LESSONS))
        items.sort(key=lambda it: order.index(it["metadata"]["topic"]))
        for it in items:
            validate(it)
        topics = []
        for t in dict.fromkeys(it["metadata"]["topic"] for it in items):
            mine = [it for it in items if it["metadata"]["topic"] == t]
            topics.append({"id": slug(t), "title": t, "teks": list(dict.fromkeys(it["metadata"]["teks"] for it in mine)),
                           "formats": [LABEL[f] for f in dict.fromkeys(it["metadata"]["format"] for it in mine)], "count": len(mine)})
        units.append({"source": source, "title": title, "when": when, "topics": topics})
        all_items += items
        print(f"{source}: {len(items)} items in {len(topics)} lessons")
        for t in topics:
            print(f"  {t['count']:3d}  {t['title']}  ({', '.join(t['formats'])})")
    ids = [it["problem_id"] for it in all_items]
    assert len(ids) == len(set(ids)), [i for i, c in Counter(ids).items() if c > 1]

    bank_path = ROOT / "bank.json"
    bank = json.loads(bank_path.read_text(encoding="utf-8"))
    kept = [it for it in bank["items"] if it["metadata"].get("grade") != 6]
    bank["items"] = kept + all_items
    bank_path.write_text(json.dumps(bank, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    cat_path = ROOT / "catalog.json"
    cat = json.loads(cat_path.read_text(encoding="utf-8"))
    cat["grades"]["6"] = units
    cat_path.write_text(json.dumps(cat, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"bank now has {len(bank['items'])} items ({len(all_items)} grade 6).")


if __name__ == "__main__":
    main()
