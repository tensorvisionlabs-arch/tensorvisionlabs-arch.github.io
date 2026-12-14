// Answer checking for the STAAR answer formats.
// JavaScript port of visuallearning/math/core/grading.py (helpers) and core/item_grading.py.
// Raw responses use the same strings as the Python grader:
//   number_entry "0.59" · multiple_choice "B" · multiselect "A,B,C" · drag_and_drop "wallet:25=1,1=3"
//   fraction_entry "3/8" · hot_spot "slices:0,2,5" · inline_choice "inline:>"

import { parseMoney, totalCents, fmtMoney, describeCounts, denomName, sameCounts } from "./money.js";

export const ITEM_FORMATS = new Set(["number_entry", "multiple_choice", "multiselect", "drag_and_drop",
  "fraction_entry", "hot_spot", "inline_choice"]);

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

/** How the student's answer is echoed in the chat. */
export function displayResponse(problem, raw) {
  const fmt = problem.metadata.format;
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

  if (fmt === "drag_and_drop") {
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
    if (!ok) {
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

  if (fmt === "hot_spot") {
    const idx = hotspotIndexes(raw);
    if (!idx) return result(false, "format_hint", "Click slices on the pizza to shade them, then press Submit.");
    const k = new Set(idx).size, want = m.shade_count;
    if (k === 0) return result(false, "format_hint", "Click some slices to shade them first.");
    const ok = k === want;
    const den = +m.answer_fraction.split("/")[1];
    const tip = ok ? "" : k !== den - want
      ? `You shaded ${k}. The top number of ${m.answer_fraction} tells how many slices to shade.`
      : "It looks like you shaded the slices that should stay unshaded. The TOP number tells how many to shade.";
    return result(ok, ok ? null : "hotspot_off", tip);
  }

  if (fmt === "inline_choice") {
    const sym = (raw.startsWith("inline:") ? raw.slice(7) : raw).trim();
    if (!m.inline.choices.includes(sym)) return result(false, "format_hint", "Choose >, < or = from the box.");
    const ok = sym === m.inline_answer;
    let tip = "";
    if (!ok) {
      tip = m.kind === "same_numerator"
        ? "These have the same top number, so compare the size of the pieces: MORE pieces means SMALLER pieces."
        : "These have the same bottom number, so the pieces are the same size. Compare how many pieces were eaten.";
      if (sym === "=") tip = "They aren't equal — one person ate more. " + tip;
    }
    return result(ok, ok ? null : "inline_off", tip);
  }
  return result(false, "unknown_format");
}
