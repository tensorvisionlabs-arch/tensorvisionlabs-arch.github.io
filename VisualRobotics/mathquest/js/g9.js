// Grade 9 (Algebra I) answer checking for typed algebra: simplified monomials (laws of exponents), equations written
// from a story, solved inequalities, and formulas solved for a variable (literal equations, nth-term rules).
// Same grammar as the lesson builder's g9lib.py: numbers, single-letter variables, subscripts (b₁), a_n, π,
// + − × · * / ÷, parentheses, ^ and superscript exponents (x², x⁻³), and implied multiplication (3x, 2(x + 1), lw).
// Answers are compared by value at random points, so any equivalent form counts unless the task asks for a form.

const SUP = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-" };
const SUB = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };

function normalize(text) {
  return String(text).trim()
    .replace(/[−–—]/g, "-").replace(/[×·⋅✕]/g, "*").replace(/÷/g, "/")
    .replace(/<=/g, "≤").replace(/>=/g, "≥")
    .replace(/\ba\s*ₙ/g, "a_n").replace(/\ba\s*_\s*\{?\s*n\s*\}?/g, "a_n").replace(/\b(?:an|f\s*\(\s*n\s*\))(?=\s*=)/g, "a_n");
}

/** 'b₁ = 2A/h' -> tokens [{k: 'var', v: 'b1'}, {k: 'rel', v: '='}, ...]; throws on characters it can't read. */
export function tokenize(text) {
  const t = normalize(text), out = [];
  let i = 0;
  while (i < t.length) {
    const c = t[i];
    if (/\s/.test(c)) { i++; continue; }
    let m = /^(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d*\.?\d+)/.exec(t.slice(i));
    if (/[0-9.]/.test(c) && m) { out.push({ k: "num", v: m[0].replace(/,/g, "") }); i += m[0].length; continue; }
    if (c in SUP) {
      let j = i, s = "";
      while (j < t.length && t[j] in SUP) s += SUP[t[j++]];
      out.push({ k: "sup", v: s });
      i = j;
      continue;
    }
    if (c === "π") { out.push({ k: "var", v: "π" }); i++; continue; }
    if (t.startsWith("a_n", i)) { out.push({ k: "var", v: "a_n" }); i += 3; continue; }
    if (/[A-Za-z]/.test(c)) {
      m = /^[A-Za-z](?:_?\{?(\d+)\}?|[₀-₉]+)?/.exec(t.slice(i));
      const sub = m[0].slice(1).replace(/[_{}]/g, "").split("").map((ch) => SUB[ch] || ch).join("");
      out.push({ k: "var", v: m[0][0] + sub });
      i += m[0].length;
      continue;
    }
    if ("+-*/^()|".includes(c)) { out.push({ k: "op", v: c }); i++; continue; }
    if ("<>=≤≥".includes(c)) { out.push({ k: "rel", v: c }); i++; continue; }
    throw new Error(`can't read ${c}`);
  }
  return out;
}

function parseTokens(toks) {
  let i = 0;
  const peek = () => toks[i] || {};
  const isOp = (v) => peek().k === "op" && peek().v === v;
  function expr() {
    let n = term();
    while (isOp("+") || isOp("-")) { const op = toks[i++].v; n = [op, n, term()]; }
    return n;
  }
  function term() {
    let n = unary();
    for (;;) {
      if (isOp("*") || isOp("/")) { const op = toks[i++].v; n = [op, n, unary()]; }
      else if (peek().k === "num" || peek().k === "var" || isOp("(")) n = ["*", n, power()];
      else return n;
    }
  }
  function unary() {
    if (isOp("-")) { i++; return ["neg", unary()]; }
    if (isOp("+")) { i++; return unary(); }
    return power();
  }
  function power() {
    let n = atom();
    for (;;) {
      if (isOp("^")) { i++; n = ["^", n, unary()]; }
      else if (peek().k === "sup") { const s = toks[i++].v; n = ["^", n, ["num", s]]; }
      else return n;
    }
  }
  function atom() {
    const t = toks[i++];
    if (!t) throw new Error("ends early");
    if (t.k === "num") return ["num", t.v];
    if (t.k === "var") return ["var", t.v];
    if (t.k === "op" && t.v === "(") { const n = expr(); if (!(toks[i] && toks[i].v === ")")) throw new Error("missing )"); i++; return n; }
    if (t.k === "op" && t.v === "|") { const n = expr(); if (!(toks[i] && toks[i].v === "|")) throw new Error("missing |"); i++; return ["abs", n]; }
    throw new Error(`unexpected ${t.v}`);
  }
  if (!toks.length) throw new Error("empty");
  const n = expr();
  if (i !== toks.length) throw new Error("extra text");
  return n;
}

export const parseExpr = (text) => parseTokens(tokenize(text));

/** 'x + 1 < 7' -> {left, rel, right, leftToks, rightToks} (rel is one of = < > ≤ ≥). */
export function parseRelation(text) {
  const toks = tokenize(text);
  const at = toks.map((t, i) => (t.k === "rel" ? i : -1)).filter((i) => i >= 0);
  if (at.length !== 1) throw new Error("need one relation sign");
  const lt = toks.slice(0, at[0]), rt = toks.slice(at[0] + 1);
  return { left: parseTokens(lt), rel: toks[at[0]].v, right: parseTokens(rt), leftToks: lt, rightToks: rt };
}

export function varsOf(n, out = new Set()) {
  if (n[0] === "var") { if (n[1] !== "π") out.add(n[1]); }
  else if (n[0] !== "num") n.slice(1).forEach((c) => varsOf(c, out));
  return out;
}

export function evalExpr(n, env) {
  switch (n[0]) {
    case "num": return parseFloat(n[1]);
    case "var": if (n[1] === "π") return Math.PI; if (!(n[1] in env)) throw new Error(`unknown ${n[1]}`); return env[n[1]];
    case "neg": return -evalExpr(n[1], env);
    case "abs": return Math.abs(evalExpr(n[1], env));
    case "+": return evalExpr(n[1], env) + evalExpr(n[2], env);
    case "-": return evalExpr(n[1], env) - evalExpr(n[2], env);
    case "*": return evalExpr(n[1], env) * evalExpr(n[2], env);
    case "/": return evalExpr(n[1], env) / evalExpr(n[2], env);
    case "^": return evalExpr(n[1], env) ** evalExpr(n[2], env);
    default: throw new Error(n[0]);
  }
}

// Fixed odd points (not random) so grading is the same every time.
const POINTS = [1.37, 2.71, 1.93, 3.17, 2.29, 1.61];
const close = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
function envAt(names, k) { const env = {}; names.forEach((v, j) => { env[v] = POINTS[(k + j * 2) % POINTS.length] + j * 0.11; }); return env; }

/** Same value for every tested choice of the variables. */
export function sameValue(a, b, names, whole = false) {
  for (let k = 0; k < POINTS.length; k++) {
    const env = whole ? Object.fromEntries(names.map((v) => [v, k + 1])) : envAt(names, k);   // sequences: n = 1, 2, 3, …
    if (!close(evalExpr(a, env), evalExpr(b, env))) return false;
  }
  return true;
}

const result = (isCorrect, errorPattern = null, feedback = "") => ({ isCorrect, errorPattern, feedback });

/** Is f(x) a nonzero constant multiple of g(x)? (Two linear equations with the same solution.) */
function proportional(f, g, v) {
  let ratio = null;
  for (let k = 0; k < POINTS.length; k++) {
    const env = { [v]: POINTS[k] * 3.1 - 2.2 };
    const a = evalExpr(f, env), b = evalExpr(g, env);
    if (Math.abs(b) < 1e-9) { if (Math.abs(a) > 1e-9) return false; continue; }
    const r = a / b;
    if (ratio === null) ratio = r;
    else if (!close(r, ratio)) return false;
  }
  return ratio !== null && Math.abs(ratio) > 1e-12;
}

const isBare = (toks, name) => toks.length === 1 && toks[0].k === "var" && toks[0].v === name;
const FLIP = { "<": ">", ">": "<", "≤": "≥", "≥": "≤", "=": "=" };

export function gradeAlgebra(e, raw) {
  const text = String(raw || "").trim();
  if (!text) return result(false, "format_hint", "Type your answer in the box first.");
  try {
    if (e.mode === "simplify") return gradeSimplify(e, text);
    if (e.mode === "equation") return gradeEquation(e, text);
    if (e.mode === "inequality") return gradeInequality(e, text);
    if (e.mode === "formula") return gradeFormula(e, text);
  } catch (err) {
    return result(false, "format_hint", {
      simplify: "Type an expression like 6x^4/y^5 (or use the ² ³ keys).",
      equation: `Type an equation with an equals sign that uses ${e.var}, like 45 + 30${e.var} = 150.`,
      inequality: "Type an inequality with x first, like x > −2 or x ≤ 5.",
      formula: `Start with ${e.target === "a_n" ? "a_n" : e.target} =, like ${e.target === "a_n" ? "a_n = 4 + 3(n − 1)" : `${e.target} = …`}.`,
    }[e.mode] || "Check how your answer is typed.");
  }
  return result(false, "unknown_format");
}

function gradeSimplify(e, text) {
  const toks = tokenize(text);
  if (toks.some((t) => t.k === "rel")) return result(false, "format_hint", "Type only the simplified expression, without an equals sign.");
  const got = parseTokens(toks), want = parseExpr(e.want);
  const names = [...new Set([...varsOf(got), ...varsOf(want)])];
  if (!sameValue(got, want, names)) return result(false, "expr_off", "Not equal yet. Check the coefficient and each exponent; Guide me can walk you through it.");
  // simplest form: one number on top and at most one on the bottom, each variable once, no zero exponents, and no
  // negative exponents when the task asks for positive ones
  const slash = toks.findIndex((t) => t.k === "op" && t.v === "/");
  const parts = slash < 0 ? [toks] : [toks.slice(0, slash), toks.slice(slash + 1)];
  const seen = new Set();
  let tip = "";
  for (const p of parts) {
    if (p.filter((t, i) => t.k === "num" && !(p[i - 1] && p[i - 1].k === "op" && p[i - 1].v === "^")).length > 1) tip = "Multiply the numbers together into one coefficient.";
    p.filter((t) => t.k === "var").forEach((t) => { if (seen.has(t.v)) tip = `Combine the ${t.v}'s into one power of ${t.v}.`; seen.add(t.v); });
  }
  if (toks.filter((t) => t.k === "op" && t.v === "(").length > (slash >= 0 && toks[slash + 1] && toks[slash + 1].v === "(" ? 1 : 0)) tip = tip || "Simplify inside and remove the parentheses.";
  if (toks.some((t) => t.k === "sup" && /^-?0$/.test(t.v)) || /\^\s*0(?!\d)/.test(text)) tip = "Anything to the 0 power is 1, so leave that factor out.";
  if (e.positive && (toks.some((t) => t.k === "sup" && t.v.startsWith("-")) || /\^\s*\(?\s*[-−]/.test(text))) {
    tip = "Write it with only positive exponents: a factor with a negative exponent moves to the denominator.";
  }
  if (tip) return result(false, "format_hint", `That's equal to the answer, but it isn't in simplest form. ${tip}`);
  return result(true);
}

function gradeEquation(e, text) {
  const r = parseRelation(text), v = e.var;
  if (r.rel !== "=") return result(false, "format_hint", "This needs an equation with an equals sign (=).");
  const vars = new Set([...varsOf(r.left), ...varsOf(r.right)]);
  if (!vars.has(v)) return result(false, "format_hint", `Use the variable ${v} in your equation.`);
  const extra = [...vars].filter((x) => x !== v);
  if (extra.length) return result(false, "format_hint", `Use only the variable ${v} (I also see ${extra.join(", ")}).`);
  const solvedOnly = (isBare(r.leftToks, v) && !varsOf(r.right).size) || (isBare(r.rightToks, v) && !varsOf(r.left).size);
  const w = parseRelation(e.want);
  const f = ["-", r.left, r.right], g = ["-", w.left, w.right];
  const ok = proportional(f, g, v);
  if (ok && solvedOnly) return result(false, "format_hint", `That's the solution! The question asks for an equation that models the story, using the numbers in it.`);
  return result(ok, ok ? null : "equation_off", ok ? "" : "That equation doesn't match the story yet. What changes with the variable, what is added once, and what is the total?");
}

function gradeInequality(e, text) {
  const r = parseRelation(text), v = e.var;
  if (r.rel === "=") return result(false, "format_hint", "This needs an inequality sign: <, >, ≤ or ≥.");
  let rel = r.rel, other = r.right, isolated = isBare(r.leftToks, v);
  if (!isolated && isBare(r.rightToks, v)) { rel = FLIP[r.rel]; other = r.left; isolated = true; }
  const want = String(e.bound).split("/");
  const bound = want.length === 2 ? +want[0] / +want[1] : +want[0];
  if (!isolated || varsOf(other).size) {
    // not solved yet: still say whether it is equivalent
    const f = ["-", r.left, r.right];
    const at = (x) => evalExpr(f, { [v]: x });
    const a = at(1) - at(0), b = at(0);
    if (Math.abs(a) > 1e-12 && close(-b / a, bound) && (a > 0 ? r.rel : FLIP[r.rel]) === e.rel) {
      return result(false, "format_hint", `That's equivalent, but not solved yet. Finish by getting ${v} alone on one side.`);
    }
    return result(false, "format_hint", `Solve for ${v}: your answer should look like ${v} > 3 or ${v} ≤ −2.`);
  }
  const got = evalExpr(other, {});
  const sameBound = close(got, bound);
  const ok = sameBound && rel === e.rel;
  let tip = "";
  if (!ok && sameBound && rel === FLIP[e.rel]) tip = "Right boundary, but the sign points the wrong way. Did you divide or multiply by a negative? That flips the sign.";
  else if (!ok && sameBound) tip = "Right boundary and direction. Should the boundary itself be included? ≤ and ≥ include it; < and > don't.";
  else if (!ok && close(got, -bound)) tip = "Check the sign of the boundary number.";
  return result(ok, ok ? null : "inequality_off", tip);
}

function gradeFormula(e, text) {
  const r = parseRelation(text), t = e.target;
  if (r.rel !== "=") return result(false, "format_hint", `Type an equation that starts with ${t} =.`);
  let other = null;
  if (isBare(r.leftToks, t)) other = r.right;
  else if (isBare(r.rightToks, t)) other = r.left;
  if (!other || varsOf(other).has(t)) return result(false, "format_hint", `Get ${t === "a_n" ? "a_n" : t} by itself on one side, like ${t === "a_n" ? "a_n" : t} = ….`);
  const want = parseExpr(e.want);
  const names = [...new Set([...e.vars, ...varsOf(other)])];
  const stray = [...varsOf(other)].filter((x) => !e.vars.includes(x));
  if (stray.length) return result(false, "formula_off", `Your formula uses ${stray.join(", ")}, which isn't in the problem.`);
  const ok = sameValue(other, want, names, t === "a_n");
  return result(ok, ok ? null : "formula_off", ok ? "" : t === "a_n" ? "Check your formula with n = 1 and n = 2: do you get the first two terms?" : "Not equivalent yet. Undo each operation in reverse order, doing the same thing to both sides.");
}
