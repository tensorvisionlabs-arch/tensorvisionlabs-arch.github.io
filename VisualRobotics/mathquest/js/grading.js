// Answer checking for the STAAR answer formats.
// JavaScript port of visuallearning/math/core/grading.py (helpers) and core/item_grading.py.
// Raw responses use the same strings as the Python grader:
//   number_entry "0.59" · multiple_choice "B" · multiselect "A,B,C" · drag_and_drop "wallet:25=1,1=3"
//   fraction_entry "3/8" · hot_spot "slices:0,2,5" · inline_choice "inline:>"
//   lesson items: "inline:fourths|smaller" · hot_spot "tick:3" / "pick:B" · drag_and_drop "labels:P=1/6,Q=3/6"
//   equation "1/4 + 1/4 = 2/4" or, for multiplication / division items, "16 ÷ 4 = f"
//   equal groups (drag and drop) "groups:3,3,3|left:0" · match_grid "grid:Even|Odd|Odd|Even"

import { parseMoney, totalCents, fmtMoney, describeCounts, denomName, sameCounts } from "./money.js?v=6813234d28";
import { gradeG6, displayG6 } from "./g6.js?v=6813234d28";

export const ITEM_FORMATS = new Set(["number_entry", "multiple_choice", "multiselect", "drag_and_drop",
  "fraction_entry", "hot_spot", "inline_choice", "equation", "match_grid", "graphing"]);

const NUMBER_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20,
};
const NUM_WORD_RE = Object.keys(NUMBER_WORDS).join("|");
const FILLER_RE = /^(i think|i guess|maybe|is it|it's|its|it is|the answer is|answer:|um+|uh+|hmm+)[\s,:]*/i;

export function stripFiller(text) {
  let t = String(text).trim(), prev = null;
  while (prev !== t) {
    prev = t;
    t = t.replace(FILLER_RE, "").trim();
  }
  return t.replace(/[?!. ]+$/, "").trim();
}

export const normalizeAnswer = (text) => stripFiller(text).toLowerCase().replace(/\$/g, "").replace(/\s+/g, "");

/** First whole number in the text, digits or words ('eight'). */
export function extractInt(text) {
  const m = new RegExp(`-?\\d+|\\b(${NUM_WORD_RE})\\b`).exec(String(text).toLowerCase());
  if (!m) return null;
  return m[0] in NUMBER_WORDS ? NUMBER_WORDS[m[0]] : parseInt(m[0], 10);
}

/** '3/8', '3 out of 8', '2' -> {n, d}; null if it isn't a fraction. */
export function parseFraction(text) {
  const t = stripFiller(text).toLowerCase();
  let m = /^\s*(-?\d+)\s*(?:\/|out of|over)\s*(\d+)\s*$/.exec(t);
  if (m) return +m[2] === 0 ? null : { n: +m[1], d: +m[2] };
  m = /^-?\d+$/.exec(t.replace(/ /g, ""));
  return m ? { n: +m[0], d: 1 } : null;
}
export const fractionsEqual = (a, b) => !!a && !!b && a.n * b.d === b.n * a.d;

const COIN_VALUES = { 1: "a penny", 5: "a nickel", 10: "a dime", 25: "a quarter", 100: "a $1 bill", 500: "a $5 bill", 1000: "a $10 bill", 2000: "a $20 bill" };

export const isItem = (problem) => ITEM_FORMATS.has((problem.metadata || {}).format);

export function encodeWallet(counts) {
  const parts = Object.entries(counts).map(([c, k]) => [+c, +k]).filter(([, k]) => k).sort((a, b) => b[0] - a[0]);
  return "wallet:" + parts.map(([c, k]) => `${c}=${k}`).join(",");
}

export function decodeWallet(raw) {
  if (!raw.startsWith("wallet:")) return null;
  const out = {};
  for (const part of raw.slice(7).split(",")) {
    if (!part.includes("=")) continue;
    const [c, k] = part.split("=").map((x) => parseInt(x, 10));
    out[c] = (out[c] || 0) + k;
  }
  return Object.fromEntries(Object.entries(out).filter(([, k]) => k));
}

const letters = (raw) => [...new Set((String(raw).toUpperCase().match(/\b[A-H]\b/g) || []))].sort();

/** Lets a student type the choice itself ("3/8", "Maya") instead of its letter. */
export function optionLetterFromText(problem, raw) {
  const norm = normalizeAnswer(raw);
  const hits = [];
  for (const o of problem.metadata.options || []) {
    if (normalizeAnswer(o.text) === norm) hits.push(o.letter);
    else if (o.text.includes("/") && fractionsEqual(parseFraction(raw), parseFraction(o.text))) hits.push(o.letter);
  }
  return hits;
}

const hotspotIndexes = (raw) => (raw.startsWith("slices:") ? raw.slice(7).split(",").filter((x) => /^\d+$/.test(x.trim())).map(Number) : null);

export function decodeLabels(raw) {
  if (!raw.startsWith("labels:")) return null;
  const out = {};
  for (const part of raw.slice(7).split(",")) {
    const i = part.indexOf("=");
    if (i >= 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim().replace(/ /g, "");
  }
  return out;
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
/** '1/4 + 2/4' -> [[1,4],[2,4]]; whole numbers become [n,1]. null if a term isn't a number. */
function terms(side) {
  const out = [];
  for (let t of side.split("+")) {
    t = t.trim().replace(/ /g, "");
    const m = /^(\d+)\/(\d+)$/.exec(t);
    if (m && +m[2]) out.push([+m[1], +m[2]]);
    else if (/^\d+$/.test(t)) out.push([+t, 1]);
    else return null;
  }
  return out;
}
/** Sum of terms as a reduced "n/d" key, so values can be compared exactly. */
function value(ts) {
  let n = 0, d = 1;
  for (const [a, b] of ts) { n = n * b + a * d; d *= b; const g = gcd(n, d) || 1; n /= g; d /= g; }
  return `${n}/${d}`;
}
function equationSides(text) {
  const sides = text.replace(/\u00d7/g, "x").split("=").map(terms);
  return sides.some((s) => s === null) ? null : sides;
}
const termKey = (sides) => sides.flat().map(([a, b]) => [a, b]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map((t) => t.join("/")).join(",");
const specParts = (problem) => Number(problem.graphic_spec.parts || 1);
function simpleFrac(text) {
  const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(String(text));
  return m && +m[2] ? { n: +m[1], d: +m[2] } : null;
}

/** "groups:3,3,2|left:1" -> {counts: [3,3,2], left: 1}; null if it isn't a groups answer. */
export function decodeGroups(raw) {
  const m = /^groups:([\d,]*)\|left:(\d+)$/.exec(String(raw).replace(/\s/g, ""));
  if (!m) return null;
  return { counts: m[1] ? m[1].split(",").map(Number) : [], left: +m[2] };
}
export const decodeGrid = (raw) => (String(raw).startsWith("grid:") ? String(raw).slice(5).split("|").map((x) => x.trim()) : null);

/** "16 ÷ 4 = f", "c = 5 x 2", "4 × f = 16" -> {left: [...tokens], right: [...tokens]}; tokens are numbers, letters and ×/÷. */
function mulDivSides(text, letter) {
  const t = String(text).toLowerCase().replace(/\s+/g, "").replace(/[x*✕✖]/g, "×").replace(/[/:]/g, "÷");
  const sides = t.split("=");
  if (sides.length !== 2 || !sides[0] || !sides[1]) return null;
  const parse = (side) => {
    const m = /^([0-9]+|[a-z])(?:([×÷])([0-9]+|[a-z]))?$/.exec(side);
    if (!m) return null;
    const tok = (x) => (/^\d+$/.test(x) ? +x : x);
    return m[2] ? { a: tok(m[1]), op: m[2], b: tok(m[3]) } : { v: tok(m[1]) };
  };
  const L = parse(sides[0]), R = parse(sides[1]);
  if (!L || !R) return null;
  const letters = [L.a, L.b, L.v, R.a, R.b, R.v].filter((x) => typeof x === "string");
  if (letters.some((x) => x !== letter)) return { badLetter: letters.find((x) => x !== letter) };
  const expr = L.op ? L : R.op ? R : null, single = L.op ? R : L;
  if (!expr || (L.op && R.op)) return null;
  return { expr, single };
}

function gradeMulDiv(m, raw) {
  const e = m.eq, letter = e.unknown;
  const parsed = mulDivSides(raw, letter);
  const example = e.op === "×" ? "6 × 3 = c" : "18 ÷ 3 = f";
  if (!parsed) return result(false, "format_hint", `Type a whole equation with × or ÷ and an = sign, like ${letter ? example : "3 × 6 = 18"}.`);
  if (parsed.badLetter) return result(false, "format_hint", letter ? `Use the letter ${letter} for the unknown number.` : "Use numbers only: count the rows and the dots in each row.");
  const { expr, single } = parsed;
  const val = (x) => (x === letter ? e.result : x);
  const a = val(expr.a), b = val(expr.b), c = val(single.v);
  const isTrue = expr.op === "×" ? a * b === c : b !== 0 && a === b * c;
  if (!isTrue) return result(false, "equation_false", "Check your equation: the two sides are not equal.");
  const unknown = letter || e.result;
  const okForms = e.op === "×"
    ? [[e.a, "×", e.b, unknown], [e.b, "×", e.a, unknown]]
    : [[e.a, "÷", e.b, unknown], [e.b, "×", unknown, e.a], [unknown, "×", e.b, e.a]];
  const got = [expr.a, expr.op, expr.b, single.v];
  const same = (f) => f.every((x, i) => x === got[i] || (letter && x === letter && got[i] === e.result));
  if (okForms.some(same)) return result(true);
  if (expr.op !== e.op && e.op === "×") return result(false, "equation_off", "This story joins equal groups together. That's multiplication (×).");
  return result(false, "equation_off", "Your equation is true, but use the numbers from the question" + (letter ? ` and the letter ${letter} for the unknown.` : "."));
}

/** How the student's answer is echoed in the chat. */
export function displayResponse(problem, raw) {
  const m = problem.metadata;
  if (m.g6) return displayG6(problem, raw);
  const fmt = m.format;
  if (raw.startsWith("tick:")) return `I picked the point at tick mark ${raw.slice(5)} after 0.`;
  if (raw.startsWith("pick:")) return `I picked Model ${raw.slice(5)}.`;
  if (raw.startsWith("labels:")) {
    const got = decodeLabels(raw) || {};
    return "My answer: " + Object.keys(got).sort().map((k) => `${k} = ${got[k]}`).join(", ");
  }
  if (fmt === "equation") return `My answer: ${raw}`;
  if (raw.startsWith("groups:")) {
    const g = decodeGroups(raw) || { counts: [], left: 0 };
    const t = m.groups_task || {};
    const name = t.mode === "group" ? "circles" : `${t.container || "group"}s`;
    return `My groups: ${g.counts.length} ${name} with ${g.counts.join(", ")}${g.left ? ` (${g.left} left over)` : ""}.`;
  }
  if (raw.startsWith("grid:")) {
    const picks = decodeGrid(raw);
    return "My answer: " + m.grid.rows.map((r, i) => `${r} ${picks[i] || "?"}`).join(", ");
  }
  if (fmt === "inline_choice" && (m.inline || {}).parts) {
    const picks = (raw.startsWith("inline:") ? raw.slice(7) : raw).split("|");
    const words = [];
    let i = 0;
    for (const part of m.inline.parts) {
      if (typeof part === "object") { words.push(i < picks.length && picks[i] ? picks[i] : "___"); i += 1; }
      else words.push(part);
    }
    return "My answer: " + words.map((w) => w.trim()).filter(Boolean).join(" ").replace(/\s+/g, " ");
  }
  if (fmt === "hot_spot") {
    const idx = hotspotIndexes(raw);
    return idx ? `I shaded ${idx.length} ${idx.length === 1 ? "slice" : "slices"}.` : `My answer: ${raw}`;
  }
  if (fmt === "inline_choice") {
    const sym = raw.startsWith("inline:") ? raw.slice(7) : raw.trim();
    const il = problem.metadata.inline;
    return `My answer: ${il.before} ${sym} ${il.after}`;
  }
  if (fmt === "fraction_entry") return `My answer: ${raw}`;
  if (fmt === "drag_and_drop") return `My wallet: ${describeCounts(decodeWallet(raw) || {})}`;
  if (fmt === "multiple_choice" || fmt === "multiselect") {
    let picked = letters(raw);
    if (!picked.length) picked = optionLetterFromText(problem, raw);
    const texts = Object.fromEntries((problem.metadata.options || []).map((o) => [o.letter, o.text]));
    if (fmt === "multiple_choice" && picked.length === 1 && (texts[picked[0]] || "").length <= 12) {
      return `My answer: ${picked[0]}) ${texts[picked[0]]}`;
    }
    return "My answer: " + picked.join(", ");
  }
  const [cents, how] = parseMoney(raw);
  return cents !== null && how !== "bare" ? `My answer: ${fmtMoney(cents)}` : `My answer: ${raw}`;
}

function offByTip(diff) {
  if (COIN_VALUES[Math.abs(diff)]) {
    return `So close! Your total is ${fmtMoney(Math.abs(diff))} ${diff > 0 ? "too much" : "too little"} — that's ${COIN_VALUES[Math.abs(diff)]}. Recount that kind of coin or bill.`;
  }
  return null;
}

const result = (isCorrect, errorPattern = null, feedback = "") => ({ isCorrect, errorPattern, feedback });

/** Grades one answer. Returns {isCorrect, errorPattern, feedback}. errorPattern "format_hint" means "not an attempt". */
export function gradeItem(problem, raw) {
  const m = problem.metadata;
  const fmt = m.format;
  raw = String(raw || "").trim();
  if (m.g6) return gradeG6(problem, raw);

  if (fmt === "number_entry" && "answer_number" in m) {
    const got = extractInt(raw);
    if (got === null) return result(false, "format_hint", "Type a whole number, like 6.");
    const ok = got === m.answer_number;
    return result(ok, ok ? null : "number_off", "");
  }

  if (fmt === "number_entry") {
    const [cents, how] = parseMoney(raw);
    const target = m.answer_cents;
    if (cents === null) return result(false, "format_hint", "Type the amount using numbers, like 0.59 or $7.43.");
    if (how === "bare") {
      if (cents * 100 === target) return result(true);                 // "17" for $17.00
      if (cents === target) {                                          // "59" for $0.59
        return result(false, "format_hint", `Almost! Money in dollars needs a decimal point: ${cents}¢ is written ${fmtMoney(cents)}. Type it with the decimal point.`);
      }
    }
    const ok = cents === target;
    return result(ok, ok ? null : "money_off", ok ? "" : offByTip(cents - target) || "");
  }

  if (fmt === "multiple_choice") {
    let picked = letters(raw);
    if (!picked.length) picked = optionLetterFromText(problem, raw);
    if (picked.length !== 1) return result(false, "format_hint", "Pick one answer choice.");
    const ok = picked[0] === m.correct[0];
    let tip = "";
    if (!ok && (m.option_tips || {})[picked[0]]) tip = m.option_tips[picked[0]];
    else if (!ok && m.options.some((o) => o.text.includes("$"))) {
      const opt = m.options.find((o) => o.letter === picked[0]);
      const right = m.options.find((o) => o.letter === m.correct[0]);
      const chosen = opt ? parseMoney(opt.text)[0] : null;
      if (chosen !== null) tip = offByTip(chosen - parseMoney(right.text)[0]) || "";
    }
    return result(ok, ok ? null : "money_off", tip);
  }

  if (fmt === "multiselect") {
    const picked = letters(raw);
    if (!picked.length) return result(false, "format_hint", "Select at least one group.");
    const correct = new Set(m.correct);
    const missed = [...correct].filter((x) => !picked.includes(x));
    const extra = picked.filter((x) => !correct.has(x));
    const ok = !missed.length && !extra.length;
    let tip = "";
    if (!ok && extra.length && !missed.length) tip = "You found the right groups, but you also picked one that doesn't match. Check each total again.";
    else if (!ok && missed.length && !extra.length) {
      tip = `Every group you picked is right — but there ${missed.length === 1 ? "is" : "are"} ${missed.length} more! 'Select ALL' means there can be more than one.`;
    }
    return result(ok, ok ? null : "multiselect_off", tip);
  }

  if (fmt === "drag_and_drop" && m.groups_task) {
    const t = m.groups_task, g = decodeGroups(raw);
    if (!g || (!g.counts.some(Boolean) && !g.left)) return result(false, "format_hint", `Drag the ${t.noun} into the ${t.mode === "group" ? "circles" : `${t.container}s`} first.`);
    if (g.left) return result(false, "format_hint", `Some ${t.noun} are still in the tray (${g.left} left). Use all ${t.total}!`);
    if (t.mode === "share") {
      const ok = g.counts.length === t.groups && g.counts.every((k) => k === g.counts[0]);
      return result(ok, ok ? null : "groups_unequal", ok ? "" : `Not equal yet: the ${t.container}s have ${g.counts.join(", ")}. Move some so every ${t.container} has the same number.`);
    }
    const used = g.counts.filter(Boolean);
    const bad = used.findIndex((k) => k !== t.size);
    const ok = bad < 0;
    return result(ok, ok ? null : "groups_unequal", ok ? "" : `Every circle needs exactly ${t.size}. Circle ${g.counts.indexOf(used[bad]) + 1} has ${used[bad]}.`);
  }

  if (fmt === "match_grid") {
    const picks = decodeGrid(raw), want = m.grid.answer;
    if (!picks || picks.length !== want.length || picks.some((p) => !m.grid.columns.includes(p))) return result(false, "format_hint", "Mark an answer in every row.");
    const wrong = want.map((w, i) => (picks[i] === w ? -1 : i)).filter((i) => i >= 0);
    const ok = !wrong.length;
    return result(ok, ok ? null : "grid_off", ok ? "" : wrong.length === 1
      ? `Check ${m.grid.rows[wrong[0]]} again: look only at its ones digit.`
      : `${wrong.length} rows need another look. Look only at the ones digit of each number.`);
  }

  if (fmt === "equation" && m.eq) return gradeMulDiv(m, raw);

  if (fmt === "drag_and_drop" && !("answer_labels" in m)) {
    const counts = decodeWallet(raw) || {};
    if (!Object.keys(counts).length) return result(false, "format_hint", "Put some bills and coins in the wallet first.");
    const target = m.target_cents, total = totalCents(counts);
    const usedExcluded = Object.keys(counts).map(Number).filter((c) => (m.excluded || []).includes(c));
    if (usedExcluded.length) {
      return result(false, "used_excluded", `Remember: this one says no ${denomName(usedExcluded[0], 2)}. Take them out of the wallet.`);
    }
    if (total !== target) {
      return result(false, "money_off", offByTip(total - target) || `Your wallet has ${fmtMoney(total)}, but we need ${fmtMoney(target)}.`);
    }
    if (m.fewest && !sameCounts(counts, m.answer_counts)) {
      const nUsed = Object.values(counts).reduce((a, b) => a + b, 0);
      const nBest = Object.values(m.answer_counts).reduce((a, b) => a + b, 0);
      return result(false, "not_fewest", `Your wallet has exactly ${fmtMoney(target)} — nice! But you used ${nUsed} bills and coins. It can be done with ${nBest}. Try trading smaller coins for bigger ones.`);
    }
    return result(true);
  }

  if (fmt === "fraction_entry") {
    const got = parseFraction(raw), want = parseFraction(m.answer_fraction);
    if (!got || !raw.includes("/")) {
      return result(false, "format_hint", "Fill in both boxes: the top number (numerator) and the bottom number (denominator).");
    }
    const ok = fractionsEqual(got, want);
    let tip = "";
    if (!ok && m.tips === "generic") {
      const [num, den] = m.answer_fraction.split("/").map(Number);
      const [gn, gd] = raw.replace(/ /g, "").split("/").map(Number);
      if (gn === den && gd === num) tip = "The top and bottom are flipped. The bottom number (denominator) tells how many equal parts make one whole.";
      else if (gn === num && gd !== den) tip = "Check the bottom number: how many equal parts make one whole?";
      else if (gd === den && gn !== num) tip = "Check the top number: how many of the equal parts are we counting?";
    } else if (!ok) {
      const [num, den] = m.answer_fraction.split("/").map(Number);
      const [gn, gd] = raw.replace(/ /g, "").split("/").map(Number);
      if (gn === den - num && gd === den) tip = "It looks like you counted the slices that are NOT shaded.";
      else if (gn === num && gd === den - num) tip = "It looks like you compared shaded to unshaded slices. The bottom number is ALL the slices.";
      else if (gn === den && gd === num) tip = "The top and bottom are flipped. The bottom number is the total.";
      else if (gd !== den) tip = "Check the bottom number: count ALL the slices.";
      else if (gn !== num) tip = "Check the top number: count only the shaded slices.";
    }
    return result(ok, ok ? null : "fraction_off", tip);
  }

  if (fmt === "hot_spot" && "target_tick" in m) {
    const t = raw.startsWith("tick:") ? raw.slice(5).trim() : "";
    if (!/^\d+$/.test(t)) return result(false, "format_hint", "Click a tick mark on the number line, then press Submit.");
    const k = +t, want = m.target_tick, parts = specParts(problem);
    const ok = k === want;
    let tip = "";
    if (!ok) {
      const n = m.target_fraction.split("/")[0];
      tip = parts - k === want
        ? "It looks like you counted back from 1. Start at 0 and count the jumps to the right."
        : `You picked ${k}/${parts}. The line is cut into ${parts} equal parts, so count ${n} jumps from 0.`;
    }
    return result(ok, ok ? null : "hotspot_off", tip);
  }

  if (fmt === "hot_spot" && "pick" in m) {
    const picked = raw.startsWith("pick:") ? raw.slice(5).trim().toUpperCase() : "";
    const models = Object.fromEntries((problem.graphic_spec.models || []).map((x) => [x.label, x]));
    if (!(picked in models)) return result(false, "format_hint", "Click one of the models, then press Submit.");
    const ok = picked === m.pick;
    let tip = "";
    if (!ok) {
      const x = models[picked];
      tip = !x.equal
        ? "Look closely: the parts in that model are NOT equal, so it can't show a fraction."
        : `That model shows ${x.shaded}/${x.parts}. Count the shaded parts and ALL the parts again.`;
    }
    return result(ok, ok ? null : "hotspot_off", tip);
  }

  if (fmt === "drag_and_drop") {
    const got = decodeLabels(raw) || {};
    const want = m.answer_labels;
    const gk = Object.keys(got).sort().join(","), wk = Object.keys(want).sort().join(",");
    const numberLine = problem.graphic_spec.type === "numberline";
    if (gk !== wk || !Object.values(got).every(Boolean)) return result(false, "format_hint", `Drag a ${numberLine ? "fraction" : "number"} into every box first.`);
    let wrong = Object.keys(want).sort().filter((k) => got[k] !== want[k]);
    const [c1, c2] = m.commutative || [];
    if (c1 && got[c1] === want[c2] && got[c2] === want[c1]) wrong = wrong.filter((k) => k !== c1 && k !== c2);   // 4 × 9 or 9 × 4
    const ok = !wrong.length;
    const name = (k) => (m.box_names || {})[k] || `the ${k} box`;
    const tip = ok ? "" : !numberLine
      ? (wrong.length === 1 ? `Check ${name(wrong[0])} again.` : "Some boxes need a different number. Check each one.")
        + (problem.graphic_spec.type === "iotable" ? " Use the same rule as the other rows." : "")
      : wrong.length === 1
      ? `Check box ${wrong[0]}: count the equal parts from 0 to that box. Each part is 1/${specParts(problem)}.`
      : "Some boxes need a different fraction. Count the jumps from 0 to each box.";
    return result(ok, ok ? null : "labels_off", tip);
  }

  if (fmt === "equation") {
    const got = equationSides(raw);
    if (!raw || !got) return result(false, "format_hint", "Type fractions like 1/4, with + and = signs, for example 1/4 + 1/4 = 2/4.");
    const want = equationSides(m.answer_equation);
    if (want.length === 1) {
      const ok = got.length === 1 && got[0].length === 1
        ? value(got[0]) === value(want[0])
        : new Set(got.map(value)).size === 1 && value(got[got.length - 1]) === value(want[0]);
      return result(ok, ok ? null : "equation_off", ok ? "" : "Count the parts and look at the label on each part.");
    }
    if (got.length < 2) return result(false, "format_hint", "Write a whole equation with an = sign, like 1/4 + 1/4 = 2/4.");
    if (new Set(got.map(value)).size !== 1) {
      return result(false, "equation_false", "Check your equation: the two sides are not equal. Add up the fractions on each side.");
    }
    const ok = termKey(got) === termKey(want);
    return result(ok, ok ? null : "equation_off", ok ? "" : "Your equation is true, but it isn't the one the question asks for. Re-read what it should show.");
  }

  if (fmt === "inline_choice" && m.inline.parts) {
    const picks = (raw.startsWith("inline:") ? raw.slice(7) : raw).split("|").map((x) => x.trim());
    const blanks = m.inline.parts.filter((x) => typeof x === "object");
    if (picks.length !== blanks.length || picks.some((p, i) => !blanks[i].choices.includes(p))) {
      return result(false, "format_hint", "Choose an answer in every box.");
    }
    const wrong = picks.filter((p, i) => p !== m.inline_answer[i]);
    const ok = !wrong.length;
    return result(ok, ok ? null : "inline_off", !ok && wrong.length === 1 && blanks.length > 1 ? "One of your choices needs another look." : "");
  }

  if (fmt === "hot_spot") {
    const idx = hotspotIndexes(raw);
    if (!idx) return result(false, "format_hint", "Click parts of the picture to shade them, then press Submit.");
    const k = new Set(idx).size, want = m.shade_count;
    if (k === 0) return result(false, "format_hint", "Click some parts to shade them first.");
    const ok = k === want;
    const spec = problem.graphic_spec;
    const den = +m.answer_fraction.split("/")[1];
    const total = spec.type === "strip" ? spec.strips[0].parts : den;
    const noun = spec.type === "pizza" ? "slices" : "parts";
    const tip = ok ? "" : k === total - want
      ? `It looks like you shaded the ${noun} that should stay unshaded. The TOP number tells how many to shade.`
      : total === den
        ? `You shaded ${k}. The top number of ${m.answer_fraction} tells how many ${noun} to shade.`
        : `You shaded ${k} of ${total} parts. Which number of parts out of ${total} is the same as ${m.answer_fraction}?`;
    return result(ok, ok ? null : "hotspot_off", tip);
  }

  if (fmt === "inline_choice") {
    const sym = (raw.startsWith("inline:") ? raw.slice(7) : raw).trim();
    if (!m.inline.choices.includes(sym)) return result(false, "format_hint", "Choose >, < or = from the box.");
    const ok = sym === m.inline_answer;
    let tip = "";
    if (!ok && !("kind" in m)) {
      const a = simpleFrac(m.inline.before), b = simpleFrac(m.inline.after);
      if (a && b && a.n === b.n) tip = "Same top number, so compare the size of the parts: MORE parts in the whole means SMALLER parts.";
      else if (a && b && a.d === b.d) tip = "Same bottom number, so the parts are the same size. Compare how many parts each fraction has.";
    } else if (!ok) {
      tip = m.kind === "same_numerator"
        ? "These have the same top number, so compare the size of the pieces: MORE pieces means SMALLER pieces."
        : "These have the same bottom number, so the pieces are the same size. Compare how many pieces were eaten.";
      if (sym === "=") tip = "They aren't equal — one person ate more. " + tip;
    }
    return result(ok, ok ? null : "inline_off", tip);
  }
  return result(false, "unknown_format");
}
