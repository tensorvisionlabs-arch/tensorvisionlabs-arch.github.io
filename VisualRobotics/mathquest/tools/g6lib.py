"""Shared helpers for the grade 6 lesson builder (tools/build_grade6.py).

Exact rational arithmetic for checking every answer key, a small expression evaluator that also records
its order-of-operations steps (for "Guide me"), and parsers for the bracketed STAAR item descriptions.
"""

import re
from fractions import Fraction as F

SUP = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ", "0123456789n")
SUP_CHARS = "⁰¹²³⁴⁵⁶⁷⁸⁹"
TO_SUP = str.maketrans("0123456789", SUP_CHARS)


# ---------------------------------------------------------------- numbers
def norm(text):
    """Unicode minus -> '-', thin spaces out, money and degree signs dropped."""
    t = str(text).replace("−", "-").replace("–", "-").replace(" ", " ")
    t = t.replace("$", "").replace("°F", "").replace("°C", "").replace("°", "")
    return t.strip()


NUM_RE = re.compile(r"^\s*(-)?\s*(?:(\d[\d,]*)\s+(\d+)\s*/\s*(\d+)|(\d[\d,]*)\s*/\s*(\d+)|(\d[\d,]*(?:\.\d+)?|\.\d+))\s*$")


def num(text):
    """'−3 1/4', '7/2', '-2.5', '$1,200.50', '(−3)' -> Fraction. Raises ValueError."""
    t = norm(text)
    while t.startswith("(") and t.endswith(")"):
        t = t[1:-1].strip()
    t = t.replace("+", "", 1) if t.startswith("+") else t
    m = NUM_RE.match(t)
    if not m:
        raise ValueError(f"not a number: {text!r}")
    sign = -1 if m.group(1) else 1
    if m.group(2):
        v = int(m.group(2).replace(",", "")) + F(int(m.group(3)), int(m.group(4)))
    elif m.group(5):
        v = F(int(m.group(5).replace(",", "")), int(m.group(6)))
    else:
        v = F(m.group(7).replace(",", ""))
    return sign * v


def is_num(text):
    try:
        num(text)
        return True
    except (ValueError, ZeroDivisionError):
        return False


def fstr(v, style="auto"):
    """Fraction -> text a 6th grader reads: 3, −2 1/4, 7/2 (style 'improper'), 2.5 (style 'decimal')."""
    v = F(v)
    neg = v < 0
    a = -v if neg else v
    if a.denominator == 1:
        s = f"{a.numerator:,}" if a.numerator >= 10000 else str(a.numerator)
    elif style == "decimal" or (style == "auto" and a.denominator in (2, 4, 5, 10, 20, 25, 50, 100) and False):
        s = dec(a)
    elif style == "improper" or a < 1:
        s = f"{a.numerator}/{a.denominator}"
    else:
        w = a.numerator // a.denominator
        r = a - w
        s = f"{w} {r.numerator}/{r.denominator}"
    return ("−" if neg else "") + s


def dec(v):
    """Exact terminating decimal text, e.g. F(5,2) -> '2.5'."""
    v = F(v)
    neg = v < 0
    a = -v if neg else v
    for places in range(0, 7):
        if (a * 10 ** places).denominator == 1:
            n = int(a * 10 ** places)
            s = str(n).rjust(places + 1, "0")
            s = s if places == 0 else s[:-places] + "." + s[-places:]
            return ("−" if neg else "") + s
    raise ValueError(f"{v} is not a short decimal")


def money(v):
    v = F(v)
    return ("−" if v < 0 else "") + f"${abs(v):,.2f}" if (abs(v) * 100).denominator == 1 else None


def like(v, sample):
    """Write v the way the sample number is written (decimal / mixed / improper / money)."""
    s = norm(sample)
    if "$" in str(sample):
        return money(v)
    if "." in s:
        try:
            return dec(v)
        except ValueError:
            return fstr(v)
    if re.search(r"\d\s+\d+/\d+", s):
        return fstr(v)
    if "/" in s:
        return fstr(v, "improper")
    return fstr(v)


def js_num(v):
    """Canonical machine form for the browser checker: '-7/2', '3'."""
    v = F(v)
    return str(v.numerator) if v.denominator == 1 else f"{v.numerator}/{v.denominator}"


# ---------------------------------------------------------------- expressions
TOKEN_RE = re.compile(r"""
    (?P<mixed>\d[\d,]*\s+\d+/\d+(?![\d.]))
  | (?P<frac>\d[\d,]*/\d+(?![\d.]))
  | (?P<num>\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)
  | (?P<op>[-+×÷*()|^])
  | (?P<sp>\s+)
""", re.X)


def tokenize(text):
    t = re.sub(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]+", lambda m: "^" + m.group(0).translate(SUP), norm(text))
    out, pos = [], 0
    while pos < len(t):
        m = TOKEN_RE.match(t, pos)
        if not m:
            raise ValueError(f"cannot read {text!r} at {t[pos:]!r}")
        pos = m.end()
        kind = m.lastgroup
        if kind == "sp":
            continue
        val = m.group(kind)
        if kind in ("mixed", "frac", "num"):
            out.append(("n", num(val), val.strip()))
        else:
            out.append(("o", val, val))
    # implicit multiplication: 2(3) or )(
    fixed = []
    for tok in out:
        if fixed and tok == ("o", "(", "(") and (fixed[-1][0] == "n" or fixed[-1][1] == ")"):
            fixed.append(("o", "×", "×"))
        fixed.append(tok)
    return fixed


class Evaluator:
    """Recursive-descent evaluator over Fractions that logs each binary step it performs."""

    def __init__(self, text):
        self.toks = tokenize(text)
        self.i = 0
        self.steps = []
        lits = [t[2] for t in self.toks if t[0] == "n"]
        self.style = "decimal" if any("." in x for x in lits) and not any("/" in x for x in lits) else "frac"

    def peek(self):
        return self.toks[self.i] if self.i < len(self.toks) else None

    def take(self, val=None):
        tok = self.peek()
        if tok is None or (val is not None and tok[1] != val):
            raise ValueError(f"expected {val}, got {tok}")
        self.i += 1
        return tok

    def run(self):
        v, _ = self.expr()
        if self.peek() is not None:
            raise ValueError(f"extra tokens {self.toks[self.i:]}")
        return v

    def log(self, a, op, b, r):
        self.steps.append((a, op, b, r))

    # every method returns (value, display) where display is the literal text for a bare number, else None
    def expr(self):
        v = self.term()
        while self.peek() and self.peek()[1] in ("+", "-"):
            op = self.take()[1]
            w = self.term()
            r = v[0] + w[0] if op == "+" else v[0] - w[0]
            self.log(v, "+" if op == "+" else "−", w, r)
            v = (r, None)
        return v

    def term(self):
        v = self.unary()
        while self.peek() and self.peek()[1] in ("×", "÷", "*"):
            op = self.take()[1]
            w = self.unary()
            r = v[0] / w[0] if op == "÷" else v[0] * w[0]
            self.log(v, "÷" if op == "÷" else "×", w, r)
            v = (r, None)
        return v

    def unary(self):
        if self.peek() and self.peek()[1] == "-":
            self.take()
            v = self.unary()
            return (-v[0], ("−" + v[1]) if v[1] else None)
        if self.peek() and self.peek()[1] == "+":
            self.take()
            return self.unary()
        return self.power()

    def power(self):
        base = self.atom()
        if self.peek() and self.peek()[1] == "^":
            self.take()
            e = self.peek()
            if not (e and e[0] == "n"):
                raise ValueError("bad exponent")
            self.take()
            r = base[0] ** int(e[1])
            self.log(base, "^", (int(e[1]), None), r)
            return (r, None)
        return base

    def atom(self):
        tok = self.peek()
        if tok is None:
            raise ValueError("unexpected end")
        if tok[0] == "n":
            self.take()
            return (tok[1], tok[2])
        if tok[1] == "(":
            self.take()
            v = self.expr()
            self.take(")")
            return (v[0], None)
        if tok[1] == "|":
            self.take()
            v = self.expr()
            self.take("|")
            r = abs(v[0])
            self.log(v, "abs", (None, None), r)
            return (r, None)
        raise ValueError(f"unexpected {tok}")


def ev(text):
    return Evaluator(text).run()


def can_ev(text):
    try:
        ev(text)
        return True
    except (ValueError, ZeroDivisionError, IndexError):
        return False


def steps_of(text):
    """(value, [(a, op, b, result)], style) — style 'decimal' when the expression is written with decimals."""
    e = Evaluator(text)
    v = e.run()
    return v, e.steps, e.style


def show(v):
    """A number inside a step question: negatives in parentheses when they follow an operator."""
    return fstr(v)


def vtext(v, style="frac"):
    if style == "decimal":
        try:
            return dec(v)
        except ValueError:
            pass
    return fstr(v)


def step_text(a, op, b, style="frac"):
    """a, b are (value, literal-or-None) pairs from the evaluator log."""
    def t(x):
        return x[1].replace("-", "−") if x[1] else vtext(x[0], style)
    if op == "^":
        base = t(a)
        base = f"({base})" if a[0] < 0 or (a[0].denominator != 1 and not a[1]) or "/" in base else base
        return f"{base}{str(b[0]).translate(TO_SUP)}"
    if op == "abs":
        return f"|{t(a)}|"
    bb = t(b)
    if b[0] < 0:
        bb = f"({bb})"
    return f"{t(a)} {op} {bb}"


# ---------------------------------------------------------------- primes
def is_prime(n):
    return n >= 2 and all(n % p for p in range(2, int(n ** 0.5) + 1))


def factorize(n):
    out, p = [], 2
    while n > 1:
        while n % p == 0:
            out.append(p)
            n //= p
        p += 1
    return out


def power_form(primes):
    from collections import Counter
    c = Counter(primes)
    return " × ".join(f"{p}{str(k).translate(TO_SUP) if k > 1 else ''}" for p, k in sorted(c.items()))


def power_terms(text):
    """'2³ × 3²' -> [(2, 3), (3, 2)] reading superscripts properly."""
    terms = []
    for part in re.split(r"\s*×\s*", text.strip()):
        m = re.fullmatch(r"(\d+)([⁰¹²³⁴⁵⁶⁷⁸⁹]*)", part.strip())
        if not m:
            raise ValueError(f"not a power term: {part!r} in {text!r}")
        terms.append((int(m.group(1)), int(m.group(2).translate(SUP)) if m.group(2) else 1))
    return terms


# ---------------------------------------------------------------- text helpers
OPT_RE = re.compile(r"(?:^|\s)([A-F])\)\s")


def split_options(text):
    marks = list(OPT_RE.finditer(text))
    if not marks or marks[0].group(1) != "A":
        raise ValueError(f"no options in {text!r}")
    prompt = text[: marks[0].start()].strip()
    opts = []
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(text)
        opts.append({"letter": m.group(1), "text": text[m.end():end].strip()})
    letters = [o["letter"] for o in opts]
    assert letters == list("ABCDEF"[: len(opts)]), letters
    return prompt, opts


def bracket(text, kind):
    """'[Hot spot: ...]' -> '...' (the description inside)."""
    m = re.match(rf"^\[{re.escape(kind)}:\s*(.*)\]\s*$", text.strip(), re.S)
    if not m:
        raise ValueError(f"no [{kind}: ...] in {text!r}")
    return m.group(1).strip()


def choice_groups(text):
    """Split 'The model is (a / b / c), and the result is (x / y).' into text parts and choice lists.
    A '(' starts a blank when its balanced contents contain ' / '."""
    parts, buf, i = [], "", 0
    while i < len(text):
        if text[i] == "(":
            depth, j = 0, i
            while j < len(text):
                if text[j] == "(":
                    depth += 1
                elif text[j] == ")":
                    depth -= 1
                    if depth == 0:
                        break
                j += 1
            inner = text[i + 1:j]
            if " / " in inner and depth == 0:
                if buf:
                    parts.append(buf)
                buf = ""
                parts.append({"choices": [c.strip() for c in inner.split(" / ")]})
                i = j + 1
                continue
        buf += text[i]
        i += 1
    if buf:
        parts.append(buf)
    return parts


def split_list(text, sep=";"):
    return [x.strip() for x in text.split(sep) if x.strip()]
