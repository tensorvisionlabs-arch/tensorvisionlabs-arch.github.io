"""Turn the January 2027 grade 3 TEKS problems (multiplication & division) into MathQuest bank items.

Reads tools/grade3_2027_01_multiplication_division.tsv (copied from the center's "Grade 3 TEKS Plan" sheet),
checks every answer key, adds a picture spec, answer metadata and a step-by-step "Guide me" plan to each
problem, and writes them into bank.json and catalog.json (replacing any earlier January items).

    python3 tools/build_january.py

The 3.5A addition/subtraction rows are kept in the .tsv but are not part of this unit.
"""

import csv
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SOURCE = "grade3_2027_01_multiplication_division.tsv"
UNIT_TITLE = "Multiplication & division"
UNIT_WHEN = "January 2027"

LEVEL = {"Easy": 1, "Medium": 2, "Hard": 3}
FORMAT = {
    "Multiple choice": "multiple_choice", "Multiselect": "multiselect", "Number entry": "number_entry",
    "Drag and drop": "drag_and_drop", "Equation editor": "equation", "Inline choice": "inline_choice",
    "Match table grid": "match_grid",
}

# (TEKS, skill) -> lesson title. Order here is the order of the lesson cards.
TOPICS = [
    (("3.4H", "Model division"), "Sharing into equal groups"),
    (("3.4H", "One-step word problem"), "Division word problems"),
    (("3.4J", "Fact families"), "Fact families"),
    (("3.4J", "Solve for the quotient"), "Division as a missing factor"),
    (("3.5B", "Represent with a model or equation"), "Show it with a model"),
    (("3.4K", "One-step word problem"), "One- and two-step × and ÷ problems"),
    (("3.4K", "Multi-step word problem"), "One- and two-step × and ÷ problems"),
    (("3.4I", "Classify even/odd"), "Even or odd?"),
    (("3.4I", "Explain reasoning"), "Even or odd?"),
    (("3.5E", "Complete an input-output table"), "Input-output tables"),
    (("3.5E", "Identify the rule"), "Input-output tables"),
]
TOPIC_OF = dict(TOPICS)
LABEL = {v: k for k, v in FORMAT.items()}

EMOJI = {
    "stickers": "⭐", "cookies": "🍪", "pencils": "✏️", "books": "📘", "muffins": "🧁", "marbles": "🔵",
    "apples": "🍎", "cards": "🃏", "toy cars": "🚗", "crayons": "🖍️", "counters": "🔴",
}


def slug(text):
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")


def ints(text):
    return [int(x) for x in re.findall(r"\d+", text.replace(",", ""))]


# ---------------------------------------------------------------- guide helpers
def gstep(q, value, hint, reveal, praise=None, focus=None, kind="int", accepted=None, rejected=None):
    s = {"q": q, "value": value, "hint": hint, "reveal": reveal, "praise": praise or f"Yes — **{value}**! ⭐", "kind": kind}
    if focus:
        s["focus"] = focus
    if accepted:
        s.update(accepted=accepted, rejected=rejected or [])
    return s


def guide(intro, steps, tie, final, help_=None):
    g = {"intro": intro, "steps": steps, "tie": tie, "final": final}
    if help_:
        g["help"] = help_
    return g


DIV_HELP = "\"What does divide mean?\" or \"What is a quotient?\""
FINAL_MC = "Now pick your answer above and press **Submit answer**."
FINAL_NE = "Now type your answer in the box above and press **Submit answer**."


def think_mult(divisor, total, q):
    return gstep(f"Think multiplication: **{divisor} × what = {total}**?", q,
                 f"Count by {divisor}s on your fingers: {', '.join(str(divisor * k) for k in range(1, 4))}, … until you reach {total}.",
                 f"{divisor} × {q} = {total}.", f"Yes — {divisor} × **{q}** = {total}! ⭐")


def division_story_guide(total, divisor, q, kind, noun, final):
    """kind 'share': we know the number of groups; 'group': we know the size of each group."""
    if kind == "share":
        steps = [
            gstep(f"How many {noun} are there **in all**?", total, "Find the total in the story — it's the number being shared.",
                  f"There are {total} {noun} in all."),
            gstep(f"Into how many **equal groups** are they shared?", divisor, "Look for the number of friends, boxes, plates or rows.",
                  f"They are shared into {divisor} equal groups."),
            think_mult(divisor, total, q),
        ]
        tie = f"Let's put it together: {total} shared equally into {divisor} groups is **{total} ÷ {divisor} = {q}** in each group."
    else:
        steps = [
            gstep(f"How many {noun} are there **in all**?", total, "Find the total in the story.", f"There are {total} {noun} in all."),
            gstep("How many go in **each** group?", divisor, "Look for words like \"in each\", \"hold\" or \"teams of\".",
                  f"Each group gets {divisor}."),
            think_mult(divisor, total, q),
        ]
        tie = f"Let's put it together: {total} in groups of {divisor} makes **{total} ÷ {divisor} = {q}** groups."
    return guide("Let's turn the story into a division problem: the total, the groups, then think multiplication.", steps, tie, final, DIV_HELP)


# ---------------------------------------------------------------- parsing helpers
OPT_RE = re.compile(r"(?:^|\s)([A-E])\)\s")


def split_options(text):
    """'Prompt? A) x B) y ...' -> (prompt, [{letter, text}])."""
    marks = list(OPT_RE.finditer(text))
    if not marks or marks[0].group(1) != "A":
        raise ValueError(f"no options in {text!r}")
    prompt = text[: marks[0].start()].strip()
    opts = []
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(text)
        opts.append({"letter": m.group(1), "text": text[m.end():end].strip()})
    letters = [o["letter"] for o in opts]
    assert letters == list("ABCDE"[: len(opts)]), letters
    return prompt, opts


def strip_bracket(text):
    m = re.match(r"^\[(.+?)\]\s*(.*)$", text)
    return (m.group(1), m.group(2)) if m else (None, text)


# ---------------------------------------------------------------- per-topic builders
def build_model_division(row, item):
    fmt, text, ans = item["metadata"]["format"], row["problem"], row["answer"]
    m = item["metadata"]
    if fmt == "multiple_choice" and text.startswith("[Picture:"):
        pic, rest = strip_bracket(text)
        total, groups = ints(pic)
        noun = re.search(r"\d+ ([a-z ]+?) sorted", pic).group(1)
        prompt, opts = split_options(rest)
        each = total // groups
        assert total % groups == 0
        item["prompt"] = prompt
        item["graphic_spec"] = {"type": "groups", "total": total, "groups": groups, "noun": noun, "emoji": EMOJI[noun]}
        m["div"] = {"total": total, "divisor": groups, "quotient": each, "kind": "share"}
        m["guide"] = guide(
            f"Let's read the picture: the total, the number of groups, then one group.",
            [gstep(f"How many **equal groups** are in the picture?", groups, "Count the circles.", f"There are {groups} groups.",
                   focus={"groups": "all"}),
             gstep(f"{total} {noun} are split into {groups} equal groups. How many {noun} are in **one** group?", each,
                   "Count the things inside just one circle.", f"Each group has {each}.", focus={"group": 0}),
             ],
            f"Let's put it together: {total} ÷ {groups} = **{each}**, because {groups} groups of {each} make {total}.", FINAL_MC, DIV_HELP)
        return prompt, opts
    if fmt == "multiple_choice":
        prompt, opts = split_options(text)
        total, divisor, q = ints(prompt)[:3]
        m["div"] = {"total": total, "divisor": divisor, "quotient": q, "kind": "share"}
        m["guide"] = guide(
            f"Let's read **{total} ÷ {divisor} = {q}** like a story.",
            [gstep(f"What is the **total** being split up?", total, "The first number in a division is the total.", f"The total is {total}."),
             gstep(f"How many **equal groups**?", divisor, "The number after ÷ tells how many groups.", f"{divisor} equal groups."),
             gstep(f"How many in **each** group?", q, "The answer after = is the size of each group.", f"{q} in each group.")],
            f"Let's put it together: find the model with **{total} counters** in **{divisor} equal groups of {q}**. "
            "Watch out for the wrong total, the wrong number of groups, or groups of different sizes!", FINAL_MC, DIV_HELP)
        return prompt, opts
    # drag and drop
    spec_text, _ = strip_bracket(text)
    spec_text = spec_text.removeprefix("Drag and drop:").strip()
    nums = ints(spec_text)
    if "groups of" in spec_text:
        total, size = nums[0], nums[1]
        noun = re.search(r"\d+ ([a-z ]+?) are shown", spec_text).group(1)
        q = total // size
        assert q * size == total and str(q) in ans
        item["prompt"] = f"{total} {noun} are shown. Drag them into circles to make groups of {size}. Add as many circles as you need."
        item["graphic_spec"] = {"type": "none"}
        m["groups_task"] = {"mode": "group", "total": total, "size": size, "noun": noun, "emoji": EMOJI[noun], "container": "circle"}
        m["div"] = {"total": total, "divisor": size, "quotient": q, "kind": "group"}
        m["guide"] = guide(
            "Let's plan the groups before we drag.",
            [gstep(f"How many {noun} go in **each** circle?", size, "Read the question: \"groups of …\".", f"Each circle gets {size}."),
             think_mult(size, total, q)],
            f"Let's put it together: you need **{q} circles** with **{size}** in each. Add circles, then fill each one with {size}.",
            "Now make the groups above and press **Submit answer**.", DIV_HELP)
    else:
        total, groups = nums[0], nums[1]
        mm = re.search(r"drag \d+ ([a-z ]+?) equally into \d+ ([a-z]+)", spec_text)
        noun, container = mm.group(1), mm.group(2)
        each = total // groups
        assert each * groups == total and str(each) in ans
        item["prompt"] = f"Drag the {total} {noun} into the {groups} {container} so every one has the same number."
        item["graphic_spec"] = {"type": "none"}
        m["groups_task"] = {"mode": "share", "total": total, "groups": groups, "noun": noun, "emoji": EMOJI[noun],
                            "container": container.rstrip("s") if not container.endswith("ses") else container[:-2]}
        if container == "boxes":
            m["groups_task"]["container"] = "box"
        m["div"] = {"total": total, "divisor": groups, "quotient": each, "kind": "share"}
        m["guide"] = guide(
            "Sharing is like dealing cards: one to each, again and again, until none are left.",
            [gstep(f"How many {container} are you sharing into?", groups, "Count the containers.", f"There are {groups} {container}."),
             think_mult(groups, total, each)],
            f"Let's put it together: {total} ÷ {groups} = **{each}**, so put **{each}** in every one of the {groups} {container}.",
            "Now drag them in (or tap **Deal 1 to each**) and press **Submit answer**.", DIV_HELP)
    return item["prompt"], None


def story_parts(prompt, answer):
    """Two numbers in a division story -> (total, divisor, quotient, kind, noun)."""
    a, b = ints(prompt)[:2]
    total, divisor = max(a, b), min(a, b)
    q = total // divisor
    assert q * divisor == total and q == answer, (prompt, answer)
    noun = re.search(rf"{total} ([a-z]+(?: cars)?)", prompt).group(1)
    ask = prompt.split("How many", 1)[1]
    kind = "share" if re.search(r"each|in each|on each", ask) else "group"
    return total, divisor, q, kind, noun


def build_division_words(row, item):
    m, fmt = item["metadata"], item["metadata"]["format"]
    text = row["problem"]
    if fmt == "multiple_choice":
        prompt, opts = split_options(text)
        ans = int(re.search(r"\)\s*(\d+)", row["answer"]).group(1))
    else:
        prompt, opts = text, None
        ans = int(row["answer"])
    total, divisor, q, kind, noun = story_parts(prompt, ans)
    m["div"] = {"total": total, "divisor": divisor, "quotient": q, "kind": kind}
    m["guide"] = division_story_guide(total, divisor, q, kind, noun, FINAL_MC if opts else FINAL_NE)
    return prompt, opts


def build_fact_families(row, item):
    m = item["metadata"]
    prompt, opts = split_options(row["problem"])
    nums = ints(prompt)
    if "help you find" in prompt:
        total, divisor = nums[0], nums[1]
        q = total // divisor
        item["graphic_spec"] = {"type": "triangle", "top": total, "left": divisor, "right": "?"}
        m["guide"] = guide(
            f"Division and multiplication are a family: **{total} ÷ {divisor}** asks \"{divisor} times what is {total}?\"",
            [think_mult(divisor, total, q)],
            f"Let's put it together: the fact that helps is **{divisor} × {q} = {total}** (or {q} × {divisor} = {total}). "
            "Skip choices that add, subtract, or multiply the wrong numbers.", FINAL_MC, "\"What is a fact family?\"")
    else:
        a, b, c = nums[0], nums[1], nums[2]
        item["graphic_spec"] = {"type": "triangle", "top": c, "left": a, "right": b}
        select_all = row["format"] == "Multiselect"
        m["guide"] = guide(
            f"A fact family uses the **same three numbers**: {a}, {b} and {c}.",
            [gstep(f"Which number is the **biggest** (the product) in {a} × {b} = {c}?", c, "Look after the = sign.",
                   f"The product is {c}."),
             gstep(f"Division facts start with the product. **{c} ÷ {b} = ?**", a, f"Think {b} × what = {c}.", f"{c} ÷ {b} = {a}.")],
            f"Let's put it together: the family is {a} × {b} = {c}, {b} × {a} = {c}, {c} ÷ {b} = {a} and {c} ÷ {a} = {b}. "
            + ("Check EVERY choice: it must use only these numbers, start a division with " + str(c) + ", and be true."
               if select_all else "Find the choice that is one of these."),
            ("Now select ALL the matching equations above and press **Submit answer**." if select_all else FINAL_MC),
            "\"What is a fact family?\"")
    return prompt, opts


def build_missing_factor(row, item):
    m, fmt = item["metadata"], item["metadata"]["format"]
    text = row["problem"]
    prompt, opts = split_options(text) if fmt == "multiple_choice" else (text, None)
    ans = int(re.search(r"(\d+)\s*$", row["answer"]).group(1))
    final = FINAL_MC if opts else FINAL_NE
    mm = re.match(r"\? ÷ (\d+) = (\d+)", prompt)
    if mm:
        d, q = int(mm.group(1)), int(mm.group(2))
        assert d * q == ans
        m["guide"] = guide(
            f"Undo the division with multiplication: if **? ÷ {d} = {q}**, then {d} groups of {q} make the mystery number.",
            [gstep(f"What is **{d} × {q}**?", ans, f"Count by {q}s, {d} times.", f"{d} × {q} = {ans}.")],
            f"Let's put it together: {ans} ÷ {d} = {q}, so the missing number is **{ans}**.", final, DIV_HELP)
        return prompt, opts
    mm = re.search(r"(\d+) ÷ (\d+) = \?", prompt)
    total, d = int(mm.group(1)), int(mm.group(2))
    assert total // d == ans and total % d == 0
    m["div"] = {"total": total, "divisor": d, "quotient": ans, "kind": "share"}
    m["guide"] = guide(
        f"Every division has a multiplication twin. **{total} ÷ {d} = ?** means **{d} × ? = {total}**.",
        [think_mult(d, total, ans)],
        f"Let's put it together: {d} × {ans} = {total}, so **{total} ÷ {d} = {ans}**.", final, DIV_HELP)
    return prompt, opts


MUL_WORDS = ["multiply", "multiplication", "times", "join", "joining", "combine", "groups"]
DIV_WORDS = ["divide", "division", "divided", "dividing", "split", "share", "sharing", "shared"]
OTHER_WORDS = ["add", "plus", "subtract", "minus", "take"]


def build_represent(row, item):
    m, fmt, text, ans = item["metadata"], item["metadata"]["format"], row["problem"], row["answer"]
    if fmt == "multiple_choice":
        prompt, opts = split_options(text)
        nums = ints(prompt)
        if "beads" in prompt:
            total, g = nums[0], nums[1]
            m["guide"] = guide(
                "First decide: are we putting equal groups **together** (×) or **splitting** a total into equal groups (÷)?",
                [gstep(f"{total} beads go onto {g} bracelets equally. Is that **multiply** or **divide**?", "divide",
                       "We know the total and we split it up.", "Splitting a total into equal groups is division.", "Yes — **divide**! ⭐",
                       kind="choice", accepted=DIV_WORDS, rejected=MUL_WORDS + OTHER_WORDS),
                 gstep("Which number is the **total** being split up?", total, "It's the number of beads.", f"The total is {total}.")],
                f"Let's put it together: a division starts with the total, so the equation is **{total} ÷ {g} = b**.", FINAL_MC)
        else:
            g, per = nums[0], nums[1]
            m["guide"] = guide(
                "A strip diagram for equal groups has one box for each group, and the total on top.",
                [gstep("How many **equal parts** should the strip have? (one per shelf)", g, "Count the shelves.", f"{g} equal parts."),
                 gstep("What number goes in **each** part?", per, "How many games on one shelf?", f"Each part is {per}.")],
                f"Let's put it together: **{g} equal parts labeled {per}**, with the total \"?\" on top.", FINAL_MC)
        return prompt, opts
    if fmt == "equation":
        _, prompt = strip_bracket(text)
        mm = re.search(r"\[An array with (\d+) rows and (\d+) columns of dots\.\]\s*(.*)", prompt)
        if mm:
            r, c = int(mm.group(1)), int(mm.group(2))
            item["prompt"] = mm.group(3)
            item["graphic_spec"] = {"type": "array", "rows": r, "cols": c}
            m["eq"] = {"a": r, "op": "×", "b": c, "result": r * c, "unknown": None}
            m["answer_equation"] = f"{r} × {c} = {r * c}"
            m["guide"] = guide("An array is equal rows. Rows × dots in each row = all the dots.",
                               [gstep("How many **rows**?", r, "Count across the left side.", f"{r} rows.", focus={"rows": True}),
                                gstep("How many dots in **each row**?", c, "Count one row.", f"{c} in each row."),
                                gstep(f"What is **{r} × {c}**?", r * c, f"Count by {c}s, {r} times.", f"{r} × {c} = {r * c}.")],
                               f"Let's put it together: **{r} × {c} = {r * c}**.", "Now type the equation in the box and press **Submit answer**.")
            return item["prompt"], None
        nums = ints(prompt)
        if "rows of" in prompt:
            r, per = nums[0], nums[1]
            m["eq"] = {"a": r, "op": "×", "b": per, "result": r * per, "unknown": "c"}
            m["answer_equation"] = f"{r} × {per} = c"
            m["guide"] = guide("Equal rows joined together means multiply.",
                               [gstep("How many **rows**?", r, "Read the story.", f"{r} rows."),
                                gstep("How many carrots in **each row**?", per, "Read the story.", f"{per} in each row.")],
                               f"Let's put it together: **{r} × {per} = c**. (c = {r * per})", "Now type the equation with the letter c and press **Submit answer**.")
        else:
            total, g = nums[0], nums[1]
            m["eq"] = {"a": total, "op": "÷", "b": g, "result": total // g, "unknown": "f"}
            m["answer_equation"] = f"{total} ÷ {g} = f"
            m["guide"] = guide("Sharing a total equally means divide.",
                               [gstep("How many cards are there **in all**?", total, "Read the story.", f"{total} cards."),
                                gstep("How many friends share them?", g, "Read the story.", f"{g} friends.")],
                               f"Let's put it together: **{total} ÷ {g} = f**. (f = {total // g})", "Now type the equation with the letter f and press **Submit answer**.")
        item["prompt"] = prompt
        return prompt, None
    # drag and drop
    spec_text, _ = strip_bracket(text)
    tiles = re.search(r"Tiles: (.+)$", spec_text).group(1).split(" / ")
    story = re.search(r"'(.+?)'", spec_text).group(1)
    if "strip diagram" in spec_text:
        total, g = ints(story)[:2]
        each = total // g
        assert f"Total: {total}" in ans and str(each) in ans
        item["prompt"] = f"{story} Drag numbers to label the total and each of the {g} equal parts of the strip diagram."
        item["graphic_spec"] = {"type": "tape", "parts": g, "boxes": [{"label": "Total"}, {"label": "Each part"}]}
        m["label_tiles"] = tiles
        m["answer_labels"] = {"Total": str(total), "Each part": str(each)}
        m["guide"] = guide("The strip is the whole bag of oranges, cut into equal parts — one part per bag.",
                           [gstep("What is the **total** (the whole strip)?", total, "How many oranges in all?", f"The total is {total}."),
                            think_mult(g, total, each)],
                           f"Let's put it together: Total = **{total}**, each part = **{each}**.",
                           "Now drag the numbers into the boxes and press **Submit answer**.")
    else:
        g, per = ints(story)[:2]
        prod = g * per
        assert str(prod) in ans
        item["prompt"] = f"{story} Drag numbers to complete the equation □ × □ = □."
        item["graphic_spec"] = {"type": "eqboxes", "op": "×", "boxes": [{"label": "Box 1"}, {"label": "Box 2"}, {"label": "Box 3"}]}
        m["label_tiles"] = tiles
        m["answer_labels"] = {"Box 1": str(g), "Box 2": str(per), "Box 3": str(prod)}
        m["commutative"] = ["Box 1", "Box 2"]
        m["box_names"] = {"Box 1": "the first box", "Box 2": "the second box", "Box 3": "the last box"}
        m["guide"] = guide("Equal groups joined together: number of groups × number in each group = total.",
                           [gstep("How many **vans** (groups)?", g, "Read the story.", f"{g} vans."),
                            gstep("How many students in **each** van?", per, "Read the story.", f"{per} in each."),
                            gstep(f"What is **{g} × {per}**?", prod, f"Count by {per}s, {g} times.", f"{g} × {per} = {prod}.")],
                           f"Let's put it together: **{g} × {per} = {prod}**.", "Now drag the numbers into the boxes and press **Submit answer**.")
    return item["prompt"], None


ONE_STEP = [
    (r"Each pack has (\d+) markers\. How many markers are in (\d+) packs", "mul", lambda a, b: (b, a, "packs", "markers")),
    (r"garden has (\d+) rows with (\d+) plants", "mul", lambda a, b: (a, b, "rows", "plants")),
    (r"box holds (\d+) juice boxes\. How many juice boxes are in (\d+) boxes", "mul", lambda a, b: (b, a, "boxes", "juice boxes")),
    (r"spider has (\d+) legs\. How many legs do (\d+) spiders", "mul", lambda a, b: (b, a, "spiders", "legs")),
    (r"Tickets cost \$(\d+) each\. How much do (\d+) tickets", "mul", lambda a, b: (b, a, "tickets", "dollars")),
    (r"bus has (\d+) rows with (\d+) seats", "mul", lambda a, b: (a, b, "rows", "seats")),
    (r"(\d+) students sit at tables\. Each table seats (\d+)", "div", None),
    (r"(\d+) pencils are shared equally by (\d+) students", "div", None),
    (r"(\d+) flowers are put into vases with (\d+) in each", "div", None),
    (r"(\d+) cupcakes are packed equally into (\d+) boxes", "div", None),
]


def mult_guide(groups, per, gnoun, noun, product, final):
    return guide("Equal groups joined together means multiply: number of groups × number in each group.",
                 [gstep(f"How many **{gnoun}** are there?", groups, "Read the story.", f"There are {groups} {gnoun}."),
                  gstep(f"How many {noun} for **each** one?", per, "Look for \"each\" or \"in each\".", f"{per} for each."),
                  gstep(f"What is **{groups} × {per}**?", product, f"Count by {per}s, {groups} times.", f"{groups} × {per} = {product}.")],
                 f"Let's put it together: **{groups} × {per} = {product}**.", final)


def two_step_guide(steps, tie, final):
    return guide("This one has **two steps**. Let's do them one at a time.", steps, tie, final)


def build_mult_div_words(row, item):
    m, fmt, text = item["metadata"], item["metadata"]["format"], row["problem"]
    prompt, opts = split_options(text) if fmt == "multiple_choice" else (text, None)
    ans = int(re.search(r"(\d+)\s*$", row["answer"]).group(1))
    final = FINAL_MC if opts else FINAL_NE
    for pat, kind, mk in ONE_STEP:
        mm = re.search(pat, prompt)
        if not mm:
            continue
        a, b = int(mm.group(1)), int(mm.group(2))
        if kind == "mul":
            groups, per, gnoun, noun = mk(a, b)
            assert groups * per == ans, prompt
            m["guide"] = mult_guide(groups, per, gnoun, noun, ans, final)
        else:
            total, divisor, q, k, noun = story_parts(prompt, ans)
            m["div"] = {"total": total, "divisor": divisor, "quotient": q, "kind": k}
            m["guide"] = division_story_guide(total, divisor, q, k, noun, final)
        return prompt, opts
    n = ints(prompt)
    if "gives away" in prompt:
        a, b, c = n[:3]
        s1 = a * b
        assert s1 - c == ans
        m["guide"] = two_step_guide(
            [gstep(f"Step 1: how many stickers in **{a} packs of {b}**?", s1, f"{a} × {b}", f"{a} × {b} = {s1}."),
             gstep(f"Step 2: {s1} stickers, and {c} are given away. How many are **left**?", ans, f"{s1} − {c}", f"{s1} − {c} = {ans}.")],
            f"Let's put it together: {a} × {b} = {s1}, then {s1} − {c} = **{ans}**.", final)
    elif "adds" in prompt:
        t, g, add = n[:3]
        s1 = t // g
        assert s1 * g == t and s1 + add == ans
        m["guide"] = two_step_guide(
            [gstep(f"Step 1: {t} pencils shared equally among {g} tables. How many at **each** table?", s1, f"Think {g} × what = {t}.", f"{t} ÷ {g} = {s1}."),
             gstep(f"Step 2: that table gets {add} more. How many now?", ans, f"{s1} + {add}", f"{s1} + {add} = {ans}.")],
            f"Let's put it together: {t} ÷ {g} = {s1}, then {s1} + {add} = **{ans}**.", final)
    elif "apples each" in prompt:
        a, b, c, d = n[:4]
        assert a * b + c * d == ans
        m["guide"] = two_step_guide(
            [gstep(f"Step 1: how many apples in **{a} bags of {b}**?", a * b, f"{a} × {b}", f"{a} × {b} = {a * b}."),
             gstep(f"Step 2: how many oranges in **{c} bags of {d}**?", c * d, f"{c} × {d}", f"{c} × {d} = {c * d}.")],
            f"Let's put it together: {a * b} apples + {c * d} oranges = **{ans}** pieces of fruit.", final)
    elif "absent" in prompt:
        t, a, g = n[:3]
        s1 = t - a
        assert s1 // g == ans and s1 % g == 0
        m["guide"] = two_step_guide(
            [gstep(f"Step 1: {t} students, {a} absent. How many are **here**?", s1, f"{t} − {a}", f"{t} − {a} = {s1}."),
             gstep(f"Step 2: {s1} students split into {g} equal teams. How many on **each** team?", ans, f"Think {g} × what = {s1}.", f"{s1} ÷ {g} = {ans}.")],
            f"Let's put it together: {t} − {a} = {s1}, then {s1} ÷ {g} = **{ans}**.", final)
    elif "more boxes" in prompt:
        per, b, c = n[:3]
        assert per * (b + c) == ans
        m["guide"] = two_step_guide(
            [gstep(f"Step 1: {b} boxes, then {c} more. How many **boxes** now?", b + c, f"{b} + {c}", f"{b} + {c} = {b + c} boxes."),
             gstep(f"Step 2: {b + c} boxes with {per} crayons each. How many crayons?", ans, f"{b + c} × {per}", f"{b + c} × {per} = {ans}.")],
            f"Let's put it together: {b} + {c} = {b + c} boxes, then {b + c} × {per} = **{ans}**.", final)
    else:
        raise ValueError(f"no pattern for {prompt!r}")
    return prompt, opts


ODDEVEN_STEP = gstep("Which digit tells if a whole number is even or odd: the **ones** digit or the **first** digit?", "ones",
                     "Think about 10, 11, 12, 13 … which digit keeps switching even, odd, even, odd?",
                     "Only the ones digit decides.", "Yes — the **ones** digit! ⭐", kind="choice",
                     accepted=["ones", "one", "last", "end"], rejected=["first", "hundreds", "tens", "thousands", "biggest"])
ODDEVEN_TIE = ("Let's put it together: look at the **ones digit**. 0, 2, 4, 6, 8 → **even** (splits into 2 equal groups, none left over). "
               "1, 3, 5, 7, 9 → **odd** (1 left over).")


def build_even_odd(row, item):
    m, fmt, text, ans = item["metadata"], item["metadata"]["format"], row["problem"], row["answer"]
    if fmt == "match_grid":
        nums = re.findall(r"Row \d+: ([\d,]+)", text)
        answers = re.findall(r"Row \d+: (Even|Odd)", ans)
        assert len(nums) == len(answers) == 4
        for x, a in zip(nums, answers):
            assert (int(x.replace(",", "")) % 2 == 0) == (a == "Even"), (x, a)
        item["prompt"] = "Mark Even or Odd for each number."
        m["grid"] = {"rows": nums, "columns": ["Even", "Odd"], "answer": answers}
        first = nums[0]
        m["guide"] = guide("Let's find the trick for even and odd.",
                           [ODDEVEN_STEP, gstep(f"What is the ones digit of **{first}**?", int(first[-1]), "It's the last digit on the right.",
                                                f"The ones digit of {first} is {first[-1]}.")],
                           ODDEVEN_TIE, "Now mark every row above and press **Submit answer**.", "\"What does even mean?\"")
        return item["prompt"], None
    prompt, opts = split_options(text)
    if fmt == "multiselect":
        want_even = "even" in prompt
        letters = [o["letter"] for o in opts if (int(o["text"].replace(",", "")) % 2 == 0) == want_even]
        assert letters == [x.strip() for x in ans.split(",")], (prompt, ans, letters)
        first = opts[0]["text"]
        m["guide"] = guide("Let's find the trick for even and odd.",
                           [ODDEVEN_STEP, gstep(f"What is the ones digit of **{first}**?", int(first[-1]), "It's the last digit on the right.",
                                                f"The ones digit of {first} is {first[-1]}.")],
                           ODDEVEN_TIE, "Now check every number and select ALL that match, then press **Submit answer**.", "\"What does even mean?\"")
        return prompt, opts
    n = re.search(r"([\d,]+) is (?:odd|even)", prompt).group(1)
    is_even = int(n.replace(",", "")) % 2 == 0
    m["guide"] = guide(f"Let's check **{n}**.",
                       [ODDEVEN_STEP, gstep(f"What is the ones digit of **{n}**?", int(n[-1]), "It's the last digit on the right.",
                                            f"The ones digit is {n[-1]}.")],
                       f"Let's put it together: the ones digit {n[-1]} is {'even' if is_even else 'odd'}, so {n} is **{'even' if is_even else 'odd'}**. "
                       "Pick the statement that gives that reason — the first digit and the size of the number don't matter.", FINAL_MC, "\"What does odd mean?\"")
    return prompt, opts


def parse_table(spec):
    rows = []
    for part in re.split(r";\s*", spec):
        a, b = [x.strip().rstrip(".") for x in part.split("→")]
        rows.append([a, b])
    return rows


def table_rule(rows):
    known = [(int(a), int(b)) for a, b in rows if a.isdigit() and b.isdigit()]
    diffs = {b - a for a, b in known}
    if len(diffs) == 1:
        d = diffs.pop()
        return ("add", d) if d >= 0 else ("subtract", -d)
    ratios = {b // a for a, b in known if a and b % a == 0}
    if len(ratios) == 1 and all(a and b % a == 0 for a, b in known):
        return ("multiply", ratios.pop())
    raise ValueError(rows)


def apply_rule(rule, x):
    kind, k = rule
    return x + k if kind == "add" else x - k if kind == "subtract" else x * k


def rule_text(rule):
    kind, k = rule
    return {"add": f"Add {k}", "subtract": f"Subtract {k}", "multiply": f"Multiply by {k}"}[kind]


def rule_guide(rows, rule, final, missing=None):
    kind, k = rule
    a, b = int(rows[0][0]), int(rows[0][1])
    if kind == "multiply":
        a, b = next((int(x), int(y)) for x, y in rows if x.isdigit() and y.isdigit() and int(x) > 1)
        steps = [gstep(f"Look at **{a} → {b}**. The output grows fast. **{a} × what = {b}**?", k,
                       f"Think: {b} ÷ {a}. Count by {a}s until you reach {b}.", f"{a} × {k} = {b}.", focus={"row": 0})]
    else:
        steps = [gstep(f"Look at the first row, **{a} → {b}**. Did the number get **bigger** or **smaller**?",
                       "bigger" if kind == "add" else "smaller", "Compare the two numbers.",
                       f"It got {'bigger' if kind == 'add' else 'smaller'}.", kind="choice",
                       accepted=["bigger", "larger", "greater", "more", "up", "increase", "add"] if kind == "add" else ["smaller", "less", "fewer", "down", "decrease", "subtract"],
                       rejected=["smaller", "less", "fewer", "down"] if kind == "add" else ["bigger", "larger", "greater", "more", "up"], focus={"row": 0}),
                 gstep(f"By how much? What is **{max(a, b)} − {min(a, b)}**?", k, "Subtract the smaller number from the bigger one.",
                       f"{max(a, b)} − {min(a, b)} = {k}.")]
    a2, b2 = next((int(x), int(y)) for x, y in rows[1:] if x.isdigit() and y.isdigit())
    steps.append(gstep(f"Check another row with the rule \"{rule_text(rule).lower()}\": what do you get from **{a2}**?", b2,
                       "Use the same rule.", f"{rule_text(rule)}: {a2} → {b2}. ✔", focus={"row": 1}))
    tie = f"Let's put it together: the rule is **{rule_text(rule)}** for every row."
    if missing:
        tie += f" {missing}"
    return guide("A table rule does the **same thing** to every input. Let's find it from one row and check it on another.",
                 steps, tie, final, "\"What is an input?\" or \"What is a rule?\"")


def build_tables(row, item):
    m, fmt, text, ans = item["metadata"], item["metadata"]["format"], row["problem"], row["answer"]
    spec, rest = strip_bracket(text)
    if fmt == "drag_and_drop":
        body = re.search(r"input-output table — (.+?)\. Drag", spec).group(1)
        rows = parse_table(body.replace("□", "?"))
        tiles = re.search(r"Tiles: (.+)$", spec).group(1).split(" / ")
        rule = table_rule(rows)
        boxes = [r[0] for r in rows if r[1] == "?"]
        labels = {x: str(apply_rule(rule, int(x))) for x in boxes}
        for x, y in labels.items():
            assert f"{x} → {y}" in ans, (ans, labels)
        item["prompt"] = "The same rule is used for every row. Drag the correct outputs into the empty boxes."
        item["graphic_spec"] = {"type": "iotable", "rows": rows, "boxes": [{"label": x} for x in boxes]}
        m["label_tiles"] = tiles
        m["answer_labels"] = labels
        m["box_names"] = {x: f"the output for {x}" for x in boxes}
        m["guide"] = rule_guide(rows, rule, "Now drag an output into each empty box and press **Submit answer**.",
                                "Use it on " + " and ".join(boxes) + ".")
        return item["prompt"], None
    body = spec.removeprefix("Input-output table:").strip()
    rows = parse_table(body)
    item["graphic_spec"] = {"type": "iotable", "rows": rows}
    if fmt == "number_entry":
        rule = table_rule(rows)
        item["prompt"] = rest
        miss = next(r for r in rows if "?" in r)
        if miss[1] == "?":
            val = apply_rule(rule, int(miss[0]))
            note = f"So {miss[0]} → **{val}**."
        else:  # missing input: undo the rule
            out = int(miss[1])
            val = out - rule[1] if rule[0] == "add" else out + rule[1] if rule[0] == "subtract" else out // rule[1]
            note = f"To find the input, undo the rule: {out} → **{val}**."
        assert val == int(ans), (rows, ans)
        m["guide"] = rule_guide(rows, rule, FINAL_NE, note)
        return rest, None
    rule = table_rule(rows)
    if fmt == "inline_choice":
        mm = re.search(r"\[Inline choice\] (.+?)\[(.+?)\]\.?$", rest)
        lead, choices = mm.group(1), mm.group(2).split(" / ")
        assert rule_text(rule) == ans and ans in choices
        item["prompt"] = "Choose the rule that makes the sentence true."
        m["inline"] = {"parts": [lead.strip() + " ", {"choices": choices}, "."]}
        m["inline_answer"] = [ans]
        m["guide"] = rule_guide(rows, rule, "Now choose the rule in the box above and press **Submit answer**.")
        return item["prompt"], None
    prompt, opts = split_options(rest)
    assert rule_text(rule) in ans
    m["guide"] = rule_guide(rows, rule, FINAL_MC)
    return prompt, opts


BUILDERS = {
    "Sharing into equal groups": build_model_division,
    "Division word problems": build_division_words,
    "Fact families": build_fact_families,
    "Division as a missing factor": build_missing_factor,
    "Show it with a model": build_represent,
    "One- and two-step × and ÷ problems": build_mult_div_words,
    "Even or odd?": build_even_odd,
    "Input-output tables": build_tables,
}


def make_item(row):
    topic = TOPIC_OF.get((row["teks"], row["skill"]))
    if not topic:
        return None
    fmt = FORMAT[row["format"]]
    item = {
        "problem_id": f"bank_{slug(topic)}_{fmt}_{row['number']}_{slug(row['skill'])}_{SOURCE[:-4]}",
        "prompt": row["problem"], "difficulty": LEVEL[row["difficulty"]], "correct_answer": row["answer"],
        "graphic_spec": {"type": "none"},
        "metadata": {"format": fmt, "teks": row["teks"], "skill": row["skill"], "topic": topic,
                     "explanation": row["explanation"], "source": SOURCE, "bank_number": row["number"], "grade": 3,
                     "lesson_item": True},
    }
    prompt, opts = BUILDERS[topic](row, item)
    item["prompt"] = prompt
    m = item["metadata"]
    if opts is not None:
        m["options"] = opts
        if fmt == "multiple_choice":
            letter = row["answer"].strip()[0]
            assert row["answer"].startswith(f"{letter})"), row["answer"]
            m["correct"] = [letter]
            got = next(o["text"] for o in opts if o["letter"] == letter)
            assert row["answer"][3:].strip() == got, (row["answer"], got)
        else:
            m["correct"] = [x.strip() for x in row["answer"].split(",")]
    if fmt == "number_entry":
        m["answer_number"] = int(re.sub(r"[^\d]", "", row["answer"]))
    return item


def validate(item):
    """Every guide step's answer must be a whole number or a choice word, and every option list must hold its key."""
    m = item["metadata"]
    for s in m.get("guide", {}).get("steps", []):
        assert (s["kind"] == "int" and isinstance(s["value"], int)) or (s["kind"] == "choice" and s["accepted"]), s
    if m["format"] in ("multiple_choice", "multiselect"):
        assert set(m["correct"]) <= {o["letter"] for o in m["options"]}
    if m["format"] == "drag_and_drop" and "answer_labels" in m:
        assert all(v in m["label_tiles"] for v in m["answer_labels"].values()), item["problem_id"]


def main():
    with open(HERE / SOURCE, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f, delimiter="\t"))
    items = [it for it in (make_item(r) for r in rows) if it]
    order = list(dict.fromkeys(t for _, t in TOPICS))
    items.sort(key=lambda it: order.index(it["metadata"]["topic"]))   # stable: keeps the sheet order inside a lesson
    for it in items:
        validate(it)
    ids = [it["problem_id"] for it in items]
    assert len(ids) == len(set(ids))

    bank_path = ROOT / "bank.json"
    bank = json.loads(bank_path.read_text(encoding="utf-8"))
    kept = [it for it in bank["items"] if it["metadata"].get("source") != SOURCE]
    bank["items"] = kept + items
    bank_path.write_text(json.dumps(bank, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    cat_path = ROOT / "catalog.json"
    cat = json.loads(cat_path.read_text(encoding="utf-8"))
    units = [u for u in cat["grades"]["3"] if u["source"] != SOURCE]
    topics = []
    for title in order:
        mine = [it for it in items if it["metadata"]["topic"] == title]
        topics.append({"id": slug(title), "title": title, "teks": list(dict.fromkeys(it["metadata"]["teks"] for it in mine)),
                       "formats": [LABEL[f] for f in dict.fromkeys(it["metadata"]["format"] for it in mine)],
                       "count": len(mine)})
    units.append({"source": SOURCE, "title": UNIT_TITLE, "when": UNIT_WHEN, "topics": topics})
    units.sort(key=lambda u: u["source"].split("_")[1:3])
    cat["grades"]["3"] = units
    cat_path.write_text(json.dumps(cat, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(items)} January items in {len(order)} lessons; bank now has {len(bank['items'])} items.")
    for t in topics:
        print(f"  {t['count']:3d}  {t['title']}  ({', '.join(t['formats'])})")


if __name__ == "__main__":
    main()
