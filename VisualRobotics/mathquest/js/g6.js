// Grade 6 answer checking: exact rational numbers (fractions, mixed numbers, decimals, negatives, money),
// prime factorizations, division expressions, ordered pairs, plotted points, hot-spot picks and drag-and-drop placements.
// Items built by tools/build_grade6.py carry metadata.g6 = true; grading.js sends them here.

const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const frac = (n, d) => { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); return { n: n / g, d: d / g }; };
export const eqFrac = (a, b) => !!a && !!b && a.n === b.n && a.d === b.d;

/** '-7/2' (the builder's machine form) -> {n, d}. */
export function fromKey(key) {
  const [n, d] = String(key).split("/");
  return frac(parseInt(n, 10), d ? parseInt(d, 10) : 1);
}

/** What a student typed -> {n, d, form} or null. form: whole | fraction | mixed | decimal. */
export function parseNum(text) {
  let t = String(text).trim().replace(/[−–—]/g, "-").replace(/\$/g, "").replace(/,(?=\d{3}\b)/g, "")
    .replace(/°\s*[FC]?/gi, "").replace(/\s+/g, " ").trim();
  while (/^\(.*\)$/.test(t)) t = t.slice(1, -1).trim();
  t = t.replace(/^(-?)\s*\+?\s*/, "$1").replace(/^-\s+/, "-");
  let m = /^(-?)(\d+) (\d+)\s*\/\s*(\d+)$/.exec(t);
  if (m && +m[4]) {
    const f = frac(+m[2] * +m[4] + +m[3], +m[4]);
    return { ...frac(m[1] ? -f.n : f.n, f.d), form: "mixed", proper: +m[3] < +m[4], reduced: gcd(+m[3], +m[4]) === 1 };
  }
  m = /^(-?)(\d+)\s*\/\s*(\d+)$/.exec(t);
  if (m && +m[3]) return { ...frac((m[1] ? -1 : 1) * +m[2], +m[3]), form: "fraction", reduced: gcd(+m[2], +m[3]) === 1 };
  m = /^(-?)(\d*)\.(\d+)$/.exec(t);
  if (m) {
    const d = 10 ** m[3].length;
    return { ...frac((m[1] ? -1 : 1) * (+(m[2] || 0) * d + +m[3]), d), form: "decimal", reduced: true };
  }
  m = /^(-?)(\d+)\.?$/.exec(t);
  if (m) return { ...frac((m[1] ? -1 : 1) * +m[2], 1), form: "whole", reduced: true };
  return null;
}

/** Fraction -> '−2 1/4', '7/2' (improper), '2.5' (decimal when it ends). */
export function showNum(f, style = "mixed") {
  if (!f) return "";
  const neg = f.n < 0, n = Math.abs(f.n), d = f.d;
  let s;
  if (d === 1) s = String(n);
  else if (style === "decimal" && [2, 4, 5, 8, 10, 20, 25, 50, 100].includes(d)) s = String(n / d);
  else if (style === "improper" || n < d) s = `${n}/${d}`;
  else s = `${Math.floor(n / d)} ${n % d}/${d}`;
  return (neg ? "−" : "") + s;
}

import { gradeAlgebra } from "./g9.js?v=e2eb5861c9";

const SUPS = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** '2² × 3 × 7', '2^2*3*7', '2 x 2 x 3 x 7' -> [[2,2],[3,1],[7,1]] (bases may repeat) or null. */
export function parsePowers(text) {
  const t = String(text).trim().replace(/[x*·✕]/gi, "×").replace(/\s+/g, "");
  if (!t) return null;
  const out = [];
  for (const part of t.split("×")) {
    const m = /^(\d+)(?:\^(\d+)|([⁰¹²³⁴⁵⁶⁷⁸⁹]+))?$/.exec(part);
    if (!m) return null;
    const e = m[2] ? +m[2] : m[3] ? +[...m[3]].map((c) => SUPS.indexOf(c)).join("") : 1;
    out.push([+m[1], e]);
  }
  return out;
}
const isPrime = (n) => { if (n < 2) return false; for (let p = 2; p * p <= n; p++) if (n % p === 0) return false; return true; };

/** '(−3, 4)' -> [{n,d},{n,d}] or null. */
export function parsePair(text) {
  const t = String(text).trim().replace(/^\(|\)$/g, "");
  const parts = t.split(",");
  if (parts.length !== 2) return null;
  const x = parseNum(parts[0]), y = parseNum(parts[1]);
  return x && y ? [x, y] : null;
}

export function encodePlace(map) { return "place:" + JSON.stringify(map); }
export function decodePlace(raw) {
  if (!String(raw).startsWith("place:")) return null;
  try { return JSON.parse(String(raw).slice(6)); } catch (e) { return null; }
}
const decodePicks = (raw) => (String(raw).startsWith("picks:") ? String(raw).slice(6).split(",").map((x) => x.trim()).filter(Boolean) : null);
const decodePoints = (raw) => (String(raw).startsWith("points:")
  ? String(raw).slice(7).split(";").filter(Boolean).map((p) => p.split(",").map(fromKey)) : null);
const decodeGrid6 = (raw) => (String(raw).startsWith("grid:") ? String(raw).slice(5).split("|").map((x) => x.split("+").map((y) => y.trim()).filter(Boolean)) : null);

const result = (isCorrect, errorPattern = null, feedback = "") => ({ isCorrect, errorPattern, feedback });
const sameSet = (a, b) => a.length === b.length && [...a].sort().join("\u0001") === [...b].sort().join("\u0001");
const lettersOf = (raw) => [...new Set((String(raw).toUpperCase().match(/\b[A-H]\b/g) || []))].sort();

// ---------------------------------------------------------------- grading
export function gradeG6(problem, raw) {
  const m = problem.metadata, fmt = m.format;
  raw = String(raw || "").trim();

  if (fmt === "multiple_choice") {
    const picked = lettersOf(raw);
    if (picked.length !== 1) return result(false, "format_hint", "Pick one answer choice.");
    const ok = picked[0] === m.correct[0];
    return result(ok, ok ? null : "mc_off", ok ? "" : "Not that one. Use Guide me, or check each step again.");
  }
  if (fmt === "multiselect") {
    const picked = lettersOf(raw);
    if (!picked.length) return result(false, "format_hint", "Select at least one answer.");
    const correct = new Set(m.correct);
    const missed = [...correct].filter((x) => !picked.includes(x));
    const extra = picked.filter((x) => !correct.has(x));
    const ok = !missed.length && !extra.length;
    let tip = "";
    if (!ok && extra.length && !missed.length) tip = "You found all the right ones, but you also picked one that doesn't fit. Check each choice again.";
    else if (!ok && missed.length && !extra.length) tip = `Every one you picked is right, but there ${missed.length === 1 ? "is" : "are"} ${missed.length} more. "Select ALL" can mean more than one!`;
    return result(ok, ok ? null : "multiselect_off", tip);
  }
  if (fmt === "inline_choice") {
    const picks = (raw.startsWith("inline:") ? raw.slice(7) : raw).split("|").map((x) => x.trim());
    const want = Array.isArray(m.inline_answer) ? m.inline_answer : [m.inline_answer];
    if (picks.length !== want.length || picks.some((p) => !p)) return result(false, "format_hint", "Choose an answer in every box.");
    const wrong = picks.filter((p, i) => p !== want[i]).length;
    return result(!wrong, wrong ? "inline_off" : null, wrong && want.length > 1 ? `${wrong === 1 ? "One" : wrong} of your choices ${wrong === 1 ? "needs" : "need"} another look.` : "");
  }
  if (fmt === "match_grid") {
    const picks = decodeGrid6(raw), g = m.grid;
    if (!picks || picks.length !== g.rows.length || picks.some((p) => !p.length)) return result(false, "format_hint", "Mark an answer in every row.");
    const want = g.answer.map((a) => (Array.isArray(a) ? a : [a]));
    const wrong = want.map((w, i) => (sameSet(w, picks[i]) ? -1 : i)).filter((i) => i >= 0);
    const ok = !wrong.length;
    return result(ok, ok ? null : "grid_off", ok ? "" : wrong.length === 1
      ? `Check the row "${g.rows[wrong[0]]}" again.${g.multi ? " A number can belong to more than one set." : ""}`
      : `${wrong.length} rows need another look.`);
  }
  if (fmt === "hot_spot") {
    const picks = decodePicks(raw), want = m.picks.answer;
    if (!picks || !picks.length) return result(false, "format_hint", `Click a ${m.picks.noun} on the picture first.`);
    const ok = sameSet(picks, want);
    let tip = "";
    if (!ok && m.picks.multi && picks.every((p) => want.includes(p))) tip = `Good so far, but there is more than one ${m.picks.noun} to click.`;
    else if (!ok && !m.picks.multi && picks.length > 1) tip = `Pick just one ${m.picks.noun}.`;
    return result(ok, ok ? null : "hotspot_off", tip);
  }
  if (fmt === "graphing") {
    const pts = decodePoints(raw), want = m.plot.points.map((p) => p.map(fromKey));
    if (!pts || !pts.length) return result(false, "format_hint", "Click the coordinate plane to plot a point.");
    if (pts.length !== want.length) return result(false, "format_hint", `Plot exactly ${want.length} point${want.length > 1 ? "s" : ""}. Click a point again to remove it.`);
    const key = (p) => `${p[0].n}/${p[0].d},${p[1].n}/${p[1].d}`;
    const ok = sameSet(pts.map(key), want.map(key));
    let tip = "";
    if (!ok && want.length === 1) {
      const [g, w] = [pts[0], want[0]];
      if (eqFrac(g[0], w[1]) && eqFrac(g[1], w[0])) tip = "You switched x and y. Move left or right first (x), then up or down (y).";
      else if (Math.abs(g[0].n) === Math.abs(w[0].n) && g[0].d === w[0].d && Math.abs(g[1].n) === Math.abs(w[1].n) && g[1].d === w[1].d) {
        tip = "Right distances, but check the signs: negative x is left, negative y is down.";
      }
    }
    return result(ok, ok ? null : "plot_off", tip);
  }
  if (fmt === "drag_and_drop") {
    const got = decodePlace(raw), p = m.place;
    if (!got || !Object.values(got).some((v) => v.length)) return result(false, "format_hint", "Drag the tiles into place first.");
    const want = p.answer;
    const targets = Object.keys(want);
    if (p.pairs) {                                  // bases and exponents: the two factors may come in either order
      const pair = ([b, e]) => `${(got[b] || [])[0]}^${(got[e] || [])[0]}`;
      const wantPairs = p.pairs.map(([b, e]) => `${want[b][0]}^${want[e][0]}`);
      if (p.pairs.some(([b, e]) => !(got[b] || []).length || !(got[e] || []).length)) return result(false, "format_hint", "Fill every base and every exponent.");
      const ok = sameSet(p.pairs.map(pair), wantPairs);
      return result(ok, ok ? null : "labels_off", ok ? "" : "Check your bases and exponents: the bases must be prime, and each exponent counts how many times that prime is used.");
    }
    const allIds = new Set([...targets, ...Object.keys(got)]);
    let wrong = 0, empty = 0;
    for (const id of allIds) {
      const w = want[id] || [], g = got[id] || [];
      if (w.length && !g.length) empty += 1;
      if (!sameSet(w, g)) wrong += 1;
    }
    const placed = Object.values(got).flat().length, needed = Object.values(want).flat().length;
    if (!p.reuse && placed < needed && empty) return result(false, "format_hint", "Some tiles are still in the tray. Place every tile.");
    const ok = !wrong;
    let tip = "";
    if (!ok && p.row) tip = "Not quite in order yet. Compare the numbers two at a time.";
    else if (!ok && "row" in want && "box" in want) tip = "Check the bottom row: every number must be prime, and they must multiply to the top number.";
    else if (!ok) tip = wrong === 1 ? "One spot needs another look." : `${wrong} spots need another look.`;
    return result(ok, ok ? null : "labels_off", tip);
  }
  if (fmt === "equation" || fmt === "number_entry") return gradeEntry(m.entry, raw);
  return result(false, "unknown_format");
}

function gradeEntry(e, raw) {
  if (!raw) return result(false, "format_hint", "Type your answer in the box first.");
  if (e.kind === "algebra") return gradeAlgebra(e, raw);
  if (e.percent) raw = String(raw).replace(/\s*%\s*$/, "");
  if (e.kind === "pair") {
    const got = parsePair(raw);
    if (!got) return result(false, "format_hint", "Type an ordered pair with parentheses and a comma, like (−2, 6).");
    const [wx, wy] = [fromKey(e.x), fromKey(e.y)];
    const ok = eqFrac(got[0], wx) && eqFrac(got[1], wy);
    let tip = "";
    if (!ok && eqFrac(got[0], wy) && eqFrac(got[1], wx)) tip = "Check the order: the x-coordinate (left/right) comes first.";
    else if (!ok && Math.abs(got[0].n) === Math.abs(wx.n) && Math.abs(got[1].n) === Math.abs(wy.n) && got[0].d === wx.d && got[1].d === wy.d) {
      tip = "Check the signs: left and down are negative.";
    }
    return result(ok, ok ? null : "pair_off", tip);
  }
  if (e.kind === "factorization") {
    const p = parsePowers(raw);
    if (!p) return result(false, "format_hint", "Type the primes with × between them, like 2² × 3 (or 2^2 × 3).");
    const product = p.reduce((acc, [b, k]) => acc * b ** k, 1);
    const notPrime = p.find(([b]) => !isPrime(b));
    if (product !== e.n) return result(false, "factor_off", `Those factors multiply to ${product}, not ${e.n}.`);
    if (notPrime) return result(false, "factor_off", `Your factors make ${e.n}, but ${notPrime[0]} is not prime. Break it into primes.`);
    return result(true);
  }
  if (e.kind === "division") {
    const m = /^\s*(\d+)\s*÷\s*(\d+)\s*$/.exec(String(raw).replace(/[−–]/g, "-"));
    if (!m) return result(false, "format_hint", "Write a division expression with two whole numbers and a ÷ sign, like 15 ÷ 4.");
    if (!+m[2]) return result(false, "format_hint", "You can't divide by 0.");
    const ok = eqFrac(frac(+m[1], +m[2]), fromKey(e.value)) && (!e.dividend || +m[1] === e.dividend);
    return result(ok, ok ? null : "division_off", !ok && e.dividend && +m[1] !== e.dividend ? `The dividend (the first number) must be ${e.dividend}.` : "");
  }
  const got = parseNum(raw), want = fromKey(e.value);
  if (!got) {
    return result(false, "format_hint", e.money ? "Type the amount in dollars, like 126.50 or −38.50."
      : "Type a number, like 7, −3, 2.5, 7/2 or 3 1/2.");
  }
  if (!eqFrac(got, want)) {
    const flip = got.n === -want.n && got.d === want.d && want.n !== 0;
    const g = got.n / got.d, w = want.n / want.d;
    let tip = flip ? "Check the sign: should the answer be positive or negative?" : "";
    if (!tip && e.round && Math.abs(g - w) < 0.01) tip = "So close! Round to the nearest cent (2 decimal places).";
    if (!tip && e.percent && Math.abs(g * 100 - w) < 1e-9) tip = `That's the decimal. Write it as a percent: ${g} = ${w}%.`;
    return result(false, "number_off", tip);
  }
  if (e.mixed && got.form !== "mixed" && want.d !== 1) return result(false, "format_hint", "That's the right value! Now write it as a mixed number, like 3 1/3.");
  if ((e.simplest || e.mixed) && got.form !== "decimal" && !got.reduced) return result(false, "format_hint", "That's the right value! Now write it in simplest form.");
  if (e.fraction && got.form === "decimal") return result(false, "format_hint", "That's the right value! Now write it as a fraction, like 3/4.");
  return result(true);
}

// ---------------------------------------------------------------- chat echo
export function displayG6(problem, raw) {
  const m = problem.metadata;
  raw = String(raw || "");
  if (raw.startsWith("picks:") && m.picks && m.picks.names) return `I picked ${decodePicks(raw).map((x) => m.picks.names[x] || x).join(" and ")}.`;
  if (raw.startsWith("picks:")) return `I picked ${decodePicks(raw).map((x) => x.replace(/^b(\d+)$/, "the Row $1 balance").replace(/^r(\d+)$/, "Row $1")).join(" and ")}.`;
  if (raw.startsWith("points:")) return "I plotted " + decodePoints(raw).map((p) => `(${showNum(p[0])}, ${showNum(p[1])})`).join(" and ") + ".";
  if (raw.startsWith("place:")) {
    const got = decodePlace(raw) || {};
    const targets = Array.isArray(m.place.targets) ? m.place.targets : [];
    const label = (id) => {
      const t = targets.find((x) => x.id === id);
      return t ? `${t.label}:` : id.replace(/^t(\d+)$/, "tick $1:").replace(/^r(\d+)$/, "Row $1 balance:");
    };
    return "My answer: " + Object.entries(got).filter(([, v]) => v.length).map(([k, v]) => `${label(k)} ${v.join(", ")}`).join("; ");
  }
  if (raw.startsWith("grid:")) {
    const picks = decodeGrid6(raw);
    return "My answer: " + m.grid.rows.map((r, i) => `${r} → ${(picks[i] || []).join(", ") || "?"}`).join("; ");
  }
  if (raw.startsWith("inline:")) {
    const picks = raw.slice(7).split("|");
    if (m.inline.parts) {
      let i = 0;
      return "My answer: " + m.inline.parts.map((p) => (typeof p === "string" ? p : picks[i++] || "___")).join("").replace(/\s+/g, " ").trim();
    }
    return `My answer: ${m.inline.before} ${picks[0]} ${m.inline.after}`;
  }
  if (m.format === "multiple_choice" || m.format === "multiselect") {
    const picked = lettersOf(raw);
    const texts = Object.fromEntries((m.options || []).map((o) => [o.letter, o.text]));
    if (picked.length === 1 && (texts[picked[0]] || "").length <= 24) return `My answer: ${picked[0]}) ${texts[picked[0]]}`;
    return "My answer: " + picked.join(", ");
  }
  return `My answer: ${raw}`;
}

/** Guide-me sub-answers: numbers in any form. */
export function checkNumStep(step, text) {
  const got = parseNum(String(text).replace(/^(i think|it's|its|it is|the answer is|maybe)\s*/i, "").replace(/[?!.]+$/, ""));
  return !!got && eqFrac(got, fromKey(step.value));
}
export function looksLikeNum(text) {
  const t = String(text).trim().replace(/^(i think|it's|its|it is|the answer is|maybe)\s*/i, "").replace(/[?!.]+$/, "");
  return parseNum(t) !== null;
}
