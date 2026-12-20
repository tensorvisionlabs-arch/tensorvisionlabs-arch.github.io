// MathQuest topics: question generators, the item-bank topic and Mastery Check questions.
// JavaScript port of visuallearning/math/generators/ (fractions_parts, fractions_bar_compare, money_items,
// bank_topics) and core/mastery.py. A question is a plain object shaped like the Python ProblemPayload:
//   {problem_id, prompt, difficulty, correct_answer, graphic_spec, metadata}
// The bank items come from bank.json, which scripts/build_mathquest.py writes from the .tsv item banks
// after the Python loader has checked every answer key.

import {
  totalCents, fmtMoney, describeCounts, fewestBreakdown, BILLS, COINS, pairs,
} from "./money.js?v=d03fc2bc7f";

// ------------------------------------------------------------------ random helpers
/** Seeded random numbers in [0, 1) (mulberry32). Pass Math.random for unseeded. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const randint = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
export const choice = (rng, list) => list[Math.floor(rng() * list.length)];
export function shuffle(rng, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
export function sample(rng, list, k) {
  return shuffle(rng, [...list]).slice(0, k);
}
const deepCopy = (x) => JSON.parse(JSON.stringify(x));

export const TEXT_ONLY = { type: "text_only" };

// ------------------------------------------------------------------ 3.3A Fractions: parts of a whole
const LEVEL_DENOMS = { 1: [2, 3, 4], 2: [3, 4, 6], 3: [6, 8] };
const MISTAKE_TIPS = {
  unshaded_counted: "That counts the slices that are NOT shaded.",
  part_to_part: "That compares shaded slices to unshaded slices. The bottom number is ALL the slices.",
  flipped: "The top and bottom are flipped. The bottom number is the total number of slices.",
  miscount_shaded: "Count the shaded slices one more time.",
  miscount_total: "Count all the slices carefully — shaded and unshaded.",
};

function fractionChoices(num, denom, rng) {
  const pool = [
    [[denom - num, denom], "unshaded_counted"], [[num, denom - num], "part_to_part"],
    [[denom, num], "flipped"], [[num + 1, denom], "miscount_shaded"], [[num, denom + 2], "miscount_total"],
    [[Math.max(1, num - 1), denom], "miscount_shaded"],
  ];
  const seen = new Set([num / denom]);
  const wrong = [];
  for (const [[a, b], why] of pool) {
    if (a > 0 && b > 0 && !seen.has(a / b)) {
      seen.add(a / b);
      wrong.push([`${a}/${b}`, why]);
    }
    if (wrong.length === 3) break;
  }
  const entries = shuffle(rng, [[`${num}/${denom}`, null], ...wrong]);
  const options = [], tips = {};
  let correct = null;
  entries.forEach(([text, why], i) => {
    const letter = "ABCD"[i];
    options.push({ letter, text });
    if (why === null) correct = letter;
    else tips[letter] = MISTAKE_TIPS[why];
  });
  return { options, tips, correct };
}

export function fractionsPartsProblem(level, rng, fmt) {
  level = Math.max(1, Math.min(3, level));
  const denom = choice(rng, LEVEL_DENOMS[level]);
  const num = randint(rng, 1, denom - 1);
  const answer = `${num}/${denom}`;
  const meta = {
    format: fmt, teks: "3.3A", answer_fraction: answer,
    explanation: `The pizza has ${denom} equal slices, so the denominator (bottom) is ${denom}. `
      + `${num} ${num === 1 ? "slice is" : "slices are"} shaded, so the numerator (top) is ${num}. The fraction is ${answer}.`,
  };
  const spec = { type: "pizza", slices: denom, shaded: [...Array(num).keys()] };
  let prompt = "What fraction of the pizza is shaded?";
  if (fmt === "multiple_choice") {
    const { options, tips, correct } = fractionChoices(num, denom, rng);
    Object.assign(meta, { options, correct: [correct], option_tips: tips });
  } else if (fmt === "fraction_entry") {
    prompt = "What fraction of the pizza is shaded? Enter the numerator and the denominator.";
  } else if (fmt === "hot_spot") {
    prompt = `Click the slices to shade ${answer} of the pizza.`;
    spec.shaded = [];
    Object.assign(meta, {
      shade_count: num,
      explanation: `${answer} means ${num} out of ${denom} equal slices. Shade any ${num} ${num === 1 ? "slice" : "slices"} of the ${denom}.`,
    });
  }
  return {
    problem_id: `frac_parts_${fmt}_${randint(rng, 1000, 99999)}`, prompt, difficulty: level,
    correct_answer: answer, graphic_spec: spec, metadata: meta,
  };
}

const FRACTION_CONTEXTS = [
  ["pizza", "cut into", "slices", "have pepperoni", "has pepperoni"],
  ["pie", "cut into", "pieces", "are cherry", "is cherry"],
  ["garden", "divided into", "sections", "have tomatoes", "has tomatoes"],
  ["flag", "divided into", "stripes", "are blue", "is blue"],
];

/** Text-only Mastery Check for 3.3A (core/mastery.py _fractions_parts). */
export function fractionsPartsMastery(level, rng) {
  const d = choice(rng, { 1: [2, 3, 4], 2: [3, 4, 6] }[level] || [6, 8]);
  const n = randint(rng, 1, d - 1);
  const [obj, verb, parts, attrPl, attrSg] = choice(rng, FRACTION_CONTEXTS);
  const countVerb = n === 1 ? attrSg : attrPl;
  return {
    problem_id: `mastery_frac_${randint(rng, 1000, 9999)}`,
    prompt: `A ${obj} is ${verb} ${d} equal ${parts}. ${n} of the ${parts} ${countVerb}. What fraction of the ${obj} ${attrSg}?`,
    difficulty: level, correct_answer: `${n}/${d}`, graphic_spec: { ...TEXT_ONLY },
    metadata: {
      format: "fraction_entry", answer_fraction: `${n}/${d}`, teks: "3.3A", mastery: true, text_only: true,
      explanation: `The ${obj} has ${d} ${parts} in all, so the denominator (bottom number) is ${d}. `
        + `${n} of them ${countVerb}, so the numerator (top number) is ${n}. The fraction is ${n}/${d}.`,
    },
  };
}

// ------------------------------------------------------------------ 3.3H Comparing fractions
const NAME_PAIRS = [["Maya", "Sam"], ["Lucia", "Ben"], ["Ava", "Diego"], ["Noah", "Priya"], ["Mia", "Jamal"], ["Emma", "Luis"]];
const BAR_DENOMS = [2, 3, 4, 6, 8];

export function barCompareProblem(level, rng, fmt) {
  level = Math.max(1, Math.min(3, level));
  const [a, b] = choice(rng, NAME_PAIRS);
  let n1, n2, d1, d2, kind;
  if (level <= 1) {                      // same denominator: compare the numbers of pieces
    const d = choice(rng, [3, 4, 6, 8]);
    [n1, n2] = sample(rng, [...Array(d - 1).keys()].map((x) => x + 1), 2);
    d1 = d2 = d;
    kind = "same_denominator";
  } else {                               // same numerator: compare the size of the pieces
    const k = level === 2 ? 1 : choice(rng, [2, 3]);
    [d1, d2] = sample(rng, BAR_DENOMS.filter((x) => x > k), 2);
    n1 = n2 = k;
    kind = "same_numerator";
  }
  const f1 = `${n1}/${d1}`, f2 = `${n2}/${d2}`;
  const firstBigger = n1 / d1 > n2 / d2;
  const bigger = firstBigger ? a : b;
  const symbol = firstBigger ? ">" : "<";
  const why = kind === "same_denominator"
    ? `Both bars are cut into ${d1} equal pieces, so the pieces are the same size. ${a} ate ${n1} and ${b} ate ${n2}, so ${bigger} ate more: ${f1} ${symbol} ${f2}.`
    : `Both ate ${n1} ${n1 === 1 ? "piece" : "pieces"}. ${a}'s bar has ${d1} pieces and ${b}'s has ${d2}. More pieces means smaller pieces, so ${f1} ${symbol} ${f2} and ${bigger} ate more.`;
  const spec = {
    type: "chocolate_bar", names: [a, b],
    bars: [{ cols: d1, eaten: [...Array(n1).keys()] }, { cols: d2, eaten: [...Array(n2).keys()] }],
  };
  const meta = { format: fmt, teks: "3.3H", kind, names: [a, b], fractions: [f1, f2], explanation: why };
  let prompt, answer;
  if (fmt === "inline_choice") {
    prompt = `${a} ate ${f1} of a chocolate bar. ${b} ate ${f2} of the same size bar. Choose the symbol that makes the comparison true.`;
    Object.assign(meta, { inline: { before: f1, after: f2, choices: [">", "<", "="] }, inline_answer: symbol });
    answer = `${f1} ${symbol} ${f2}`;
  } else {
    prompt = `${a} ate ${f1} of a chocolate bar. ${b} ate ${f2} of the same size bar. Who ate more?`;
    const wrongLetter = bigger === a ? "B" : "A";
    Object.assign(meta, {
      options: [{ letter: "A", text: a }, { letter: "B", text: b }],
      correct: [bigger === a ? "A" : "B"],
      option_tips: {
        [wrongLetter]: kind === "same_numerator"
          ? "A bigger bottom number means SMALLER pieces — look at the size of each piece!"
          : "Both bars have the same size pieces. Count how many pieces each ate.",
      },
    });
    answer = bigger;
  }
  return {
    problem_id: `bar_compare_${fmt}_${randint(rng, 1000, 99999)}`, prompt, difficulty: level,
    correct_answer: answer, graphic_spec: spec, metadata: meta,
  };
}

export function barCompareMastery(level, rng) {
  const p = barCompareProblem(level, rng, choice(rng, ["multiple_choice", "inline_choice"]));
  p.graphic_spec = { ...TEXT_ONLY };               // no chocolate bars on the Mastery Check
  p.prompt = p.prompt.replace("of the same size bar", "of a chocolate bar that is the same size");
  Object.assign(p.metadata, { text_only: true, mastery: true });
  return p;
}

// ------------------------------------------------------------------ 3.4C fresh money items
function randomCollection(level, rng) {
  for (;;) {
    let c = { 25: randint(rng, 0, 3), 10: randint(rng, 0, 4), 5: randint(rng, 0, 4), 1: randint(rng, 0, 4) };
    if (level === 2) Object.assign(c, { 500: randint(rng, 0, 1), 100: randint(rng, 1, 3) });
    else if (level >= 3) {
      Object.assign(c, { 2000: randint(rng, 0, 4), 1000: randint(rng, 0, 5), 500: randint(rng, 0, 3), 100: randint(rng, 0, 4) });
      if (!(c[2000] || c[1000])) continue;
    }
    c = Object.fromEntries(Object.entries(c).filter(([, v]) => v));
    const coinTypes = Object.keys(c).filter((k) => COINS.includes(+k)).length;
    const total = totalCents(c);
    const cap = level === 1 ? 100 : level === 2 ? 1000 : 10000;
    if (coinTypes >= (level === 1 ? 3 : 2) && total > 0 && total < cap) return c;
  }
}

const explainSum = (counts) => pairs(counts).map(([d, k]) => fmtMoney(d * k)).join(" + ") + ` = ${fmtMoney(totalCents(counts))}.`;

function moneyPayload(fmt, level, prompt, spec, answer, meta, rng) {
  return {
    problem_id: `gen_money_${fmt}_${randint(rng, 10000, 99999)}`, prompt, difficulty: level,
    correct_answer: answer, graphic_spec: spec,
    metadata: { format: fmt, teks: "3.4C", topic: "Value of coins and bills", source: "generated", ...meta },
  };
}

const key = (counts) => JSON.stringify(pairs(counts));

function breakOne(counts, rng) {          // same total, different coins
  const trades = { 2000: { 1000: 2 }, 1000: { 500: 2 }, 500: { 100: 5 }, 100: { 25: 4 }, 25: { 10: 2, 5: 1 }, 10: { 5: 2 }, 5: { 1: 5 } };
  const options = Object.keys(counts).filter((d) => trades[d] && counts[d]);
  if (!options.length) return null;
  const d = choice(rng, options);
  const out = { ...counts };
  out[d] -= 1;
  for (const [small, k] of Object.entries(trades[d])) out[small] = (out[small] || 0) + k;
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
}

function nudge(counts, rng) {              // different total: add or remove one coin
  const out = { ...counts };
  const d = choice(rng, [25, 10, 5, 1, ...Object.keys(counts).map(Number)]);
  if (out[d] && rng() < 0.5) out[d] -= 1;
  else out[d] = (out[d] || 0) + 1;
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
}

export function freshMoneyItem(fmt, level, rng = Math.random) {
  if (fmt === "number_entry" || fmt === "multiple_choice") {
    const counts = randomCollection(level, rng);
    const total = totalCents(counts);
    const spec = { type: "money", counts };
    const meta = { explanation: explainSum(counts) };
    if (fmt === "number_entry") {
      return moneyPayload(fmt, level, "What is the total value of the money shown? Enter your answer in the box.",
        spec, fmtMoney(total), { ...meta, answer_cents: total }, rng);
    }
    const offsets = shuffle(rng, [5, -10, 25, 100, -5, 10, -25]);
    const wrong = [];
    for (const o of offsets) {
      if (total + o > 0 && !wrong.includes(total + o)) wrong.push(total + o);
      if (wrong.length === 3) break;
    }
    const values = shuffle(rng, [total, ...wrong]);
    const options = values.map((v, i) => ({ letter: "ABCD"[i], text: fmtMoney(v) }));
    const letter = "ABCD"[values.indexOf(total)];
    return moneyPayload(fmt, level, "What is the total value of the money shown?", spec,
      `${letter}) ${fmtMoney(total)}`, { ...meta, options, correct: [letter] }, rng);
  }

  if (fmt === "multiselect") {
    const base = randomCollection(level, rng);
    const target = totalCents(base);
    const correct = [base];
    const seen = new Set([key(base)]);
    for (let i = 0; i < 20; i++) {
      if (correct.length >= randint(rng, 2, 3)) break;
      const alt = breakOne(choice(rng, correct), rng);
      if (alt && !seen.has(key(alt))) { seen.add(key(alt)); correct.push(alt); }
    }
    const wrong = [];
    for (let i = 0; i < 50; i++) {
      if (correct.length + wrong.length >= 5) break;
      const w = nudge(choice(rng, correct), rng);
      if (totalCents(w) !== target && !seen.has(key(w))) { seen.add(key(w)); wrong.push(w); }
    }
    const groups = shuffle(rng, [...correct.map((g) => [g, true]), ...wrong.map((g) => [g, false])]);
    const options = groups.map(([g], i) => ({ letter: "ABCDE"[i], text: describeCounts(g) }));
    const letters = options.filter((_, i) => groups[i][1]).map((o) => o.letter);
    const expl = "Add each group: " + options.map((o, i) => `${o.letter} = ${fmtMoney(totalCents(groups[i][0]))}`).join("; ") + ".";
    return moneyPayload(fmt, level, `Select ALL the groups of money that have a total value of ${fmtMoney(target)}.`,
      { type: "none" }, letters.join(", "), { options, correct: letters, explanation: expl }, rng);
  }

  if (fmt === "drag_and_drop") {
    const tiles = { 1: [25, 10, 5, 1], 2: [100, 25, 10, 5, 1] }[level] || [2000, 1000, 500, 100, 25, 10, 5, 1];
    const excluded = level >= 3 && rng() < 0.35 ? [25] : [];
    const target = totalCents(randomCollection(level, rng));
    const best = fewestBreakdown(target, tiles.filter((t) => !excluded.includes(t)));
    const extra = excluded.length ? ", with no quarters" : "";
    return moneyPayload(fmt, level,
      `Drag bills and coins into the wallet to show ${fmtMoney(target)} using the fewest bills and coins${extra}.`,
      { type: "wallet", tiles }, describeCounts(best),
      { target_cents: target, tiles, excluded, answer_counts: best, fewest: true,
        explanation: "Start with the largest bill or coin that fits and work down: " + explainSum(best) }, rng);
  }
  throw new Error(`Unknown format ${fmt}`);
}


// ------------------------------------------------------------------ 3.4H / 3.4J quick practice (multiplication & division)
// Same guide shape as the January bank items (tools/build_january.py), so the tutor's "Guide me" works the same way.
const gstep = (q, value, hint, reveal, focus) => ({ q, value, hint, reveal, praise: `Yes — **${value}**! ⭐`, kind: "int", focus });
const thinkMult = (d, total, q) => gstep(`Think multiplication: **${d} × what = ${total}**?`, q,
  `Count by ${d}s: ${d}, ${2 * d}, ${3 * d}, … until you reach ${total}.`, `${d} × ${q} = ${total}.`);
const DIV_HELP = "\"What does divide mean?\" or \"What is a quotient?\"";
const SHARE_RANGES = { 1: [[2, 4], [2, 5]], 2: [[3, 6], [3, 8]], 3: [[6, 9], [6, 10]] };
const SHARERS = ["Maya", "Diego", "Ava", "Noah", "Priya", "Luis", "Emma", "Jamal"];

function shareNumbers(level, rng) {
  const [[g0, g1], [e0, e1]] = SHARE_RANGES[Math.max(1, Math.min(3, level))];
  const groups = randint(rng, g0, g1), each = randint(rng, e0, e1);
  return { groups, each, total: groups * each };
}

export function shareCookiesProblem(level, rng, fmt) {
  const { groups, each, total } = shareNumbers(level, rng);
  const meta = {
    format: fmt, teks: "3.4H", topic: "Share the cookies", source: "generated", lesson_item: true,
    div: { total, divisor: groups, quotient: each, kind: "share" },
    explanation: `${total} ÷ ${groups} = ${each}, because ${groups} plates with ${each} cookies each make ${total}.`,
  };
  if (fmt === "drag_and_drop") {
    Object.assign(meta, {
      groups_task: { mode: "share", total, groups, noun: "cookies", emoji: "🍪", container: "plate" },
      guide: {
        intro: "Sharing is like dealing cards: one to each plate, again and again, until none are left.",
        steps: [gstep("How many plates are you sharing onto?", groups, "Count the plates.", `There are ${groups} plates.`), thinkMult(groups, total, each)],
        tie: `Let's put it together: ${total} ÷ ${groups} = **${each}**, so put **${each}** cookies on every plate.`,
        final: "Now drag the cookies (or tap **Deal 1 to each**) and press **Submit answer**.", help: DIV_HELP,
      },
    });
    return {
      problem_id: `share_cookies_dd_${randint(rng, 1000, 99999)}`, difficulty: level, graphic_spec: { type: "none" },
      prompt: `Share ${total} cookies equally on ${groups} plates. Drag them onto the plates.`,
      correct_answer: `${each} cookies on each of the ${groups} plates`, metadata: meta,
    };
  }
  Object.assign(meta, {
    answer_number: each,
    guide: {
      intro: "Let's read the picture: the number of plates, then one plate.",
      steps: [gstep("How many **plates** (groups) are there?", groups, "Count the circles.", `There are ${groups} plates.`, { groups: "all" }),
        gstep("How many cookies are on **one** plate?", each, "Count the cookies in just one circle.", `Each plate has ${each}.`, { group: 0 })],
      tie: `Let's put it together: ${total} ÷ ${groups} = **${each}**.`,
      final: "Now type your answer in the box above and press **Submit answer**.", help: DIV_HELP,
    },
  });
  return {
    problem_id: `share_cookies_ne_${randint(rng, 1000, 99999)}`, difficulty: level,
    graphic_spec: { type: "groups", total, groups, noun: "cookies", emoji: "🍪" },
    prompt: `${total} cookies are shared equally on ${groups} plates. How many cookies are on each plate? Enter your answer in the box.`,
    correct_answer: String(each), metadata: meta,
  };
}

export function shareCookiesMastery(level, rng) {
  const { groups, each, total } = shareNumbers(level, rng);
  const name = choice(rng, SHARERS);
  return {
    problem_id: `mastery_share_${randint(rng, 1000, 9999)}`, difficulty: level, graphic_spec: { ...TEXT_ONLY },
    prompt: `${name} bakes ${total} cookies and puts the same number on each of ${groups} plates. How many cookies are on each plate? Enter your answer in the box.`,
    correct_answer: String(each),
    metadata: { format: "number_entry", teks: "3.4H", answer_number: each, mastery: true, text_only: true,
      explanation: `${total} ÷ ${groups} = ${each}, because ${groups} × ${each} = ${total}.` },
  };
}

const FACT_RANGES = { 1: [2, 5], 2: [3, 7], 3: [6, 10] };

export function factFamilyProblem(level, rng, fmt) {
  const [lo, hi] = FACT_RANGES[Math.max(1, Math.min(3, level))];
  const a = randint(rng, lo, hi);
  let b = randint(rng, lo, hi);
  if (b === a) b = a === hi ? a - 1 : a + 1;
  const c = a * b;
  const meta = { format: fmt, teks: "3.4J", topic: "Fact family match", source: "generated", lesson_item: true };
  const letters = "ABCDE";
  if (fmt === "multiselect") {
    const right = shuffle(rng, [`${b} × ${a} = ${c}`, `${c} ÷ ${a} = ${b}`, `${c} ÷ ${b} = ${a}`]).slice(0, randint(rng, 2, 3));
    const wrong = shuffle(rng, [`${a} + ${b} = ${a + b}`, `${c} ÷ ${a} = ${b + 1}`, `${a} ÷ ${c} = ${b}`, `${c} − ${a} = ${c - a}`]).slice(0, 5 - right.length);
    const all = shuffle(rng, [...right.map((t) => [t, true]), ...wrong.map((t) => [t, false])]);
    const options = all.map(([text], i) => ({ letter: letters[i], text }));
    const correct = options.filter((_, i) => all[i][1]).map((o) => o.letter);
    Object.assign(meta, {
      options, correct,
      explanation: `The family of ${a}, ${b} and ${c} is ${a} × ${b} = ${c}, ${b} × ${a} = ${c}, ${c} ÷ ${a} = ${b} and ${c} ÷ ${b} = ${a}.`,
      guide: {
        intro: `A fact family uses the **same three numbers**: ${a}, ${b} and ${c}.`,
        steps: [gstep(`Which number is the **biggest** (the product) in ${a} × ${b} = ${c}?`, c, "Look after the = sign.", `The product is ${c}.`),
          gstep(`Division facts start with the product. **${c} ÷ ${b} = ?**`, a, `Think ${b} × what = ${c}.`, `${c} ÷ ${b} = ${a}.`)],
        tie: `Let's put it together: check EVERY choice. It must use only ${a}, ${b} and ${c}, start a division with ${c}, and be true.`,
        final: "Now select ALL the matching equations above and press **Submit answer**.", help: "\"What is a fact family?\"",
      },
    });
    return {
      problem_id: `fact_family_ms_${randint(rng, 1000, 99999)}`, difficulty: level, graphic_spec: { type: "triangle", top: c, left: a, right: b },
      prompt: `Select ALL the equations in the same fact family as ${a} × ${b} = ${c}.`, correct_answer: correct.join(", "), metadata: meta,
    };
  }
  const opts = shuffle(rng, [[`${a} × ${b} = ${c}`, true], [`${c} − ${a} = ${c - a}`, false], [`${a} + ${b} = ${a + b}`, false], [`${c} × ${a} = ${c * a}`, false]]);
  const options = opts.map(([text], i) => ({ letter: letters[i], text }));
  const letter = letters[opts.findIndex(([, ok]) => ok)];
  Object.assign(meta, {
    options, correct: [letter], explanation: `${c} ÷ ${a} asks "${a} times what is ${c}?" The fact ${a} × ${b} = ${c} answers it.`,
    guide: {
      intro: `Division and multiplication are a family: **${c} ÷ ${a}** asks "${a} times what is ${c}?"`,
      steps: [thinkMult(a, c, b)],
      tie: `Let's put it together: the fact that helps is **${a} × ${b} = ${c}**. Skip choices that add, subtract, or multiply the wrong numbers.`,
      final: "Now pick your answer above and press **Submit answer**.", help: "\"What is a fact family?\"",
    },
  });
  return {
    problem_id: `fact_family_mc_${randint(rng, 1000, 99999)}`, difficulty: level, graphic_spec: { type: "triangle", top: c, left: a, right: "?" },
    prompt: `Which multiplication fact can help you find ${c} ÷ ${a}?`, correct_answer: `${letter}) ${a} × ${b} = ${c}`, metadata: meta,
  };
}

export function factFamilyMastery(level, rng) {
  const p = factFamilyProblem(level, rng, choice(rng, ["multiple_choice", "multiselect"]));
  p.graphic_spec = { ...TEXT_ONLY };
  delete p.metadata.guide;
  Object.assign(p.metadata, { mastery: true, text_only: true, lesson_item: false });
  return p;
}

// ------------------------------------------------------------------ topics
const FORMAT_ROTATION = ["number_entry", "multiple_choice", "multiselect", "drag_and_drop"];
const FRESH_GENERATORS = { "3.4C": freshMoneyItem };   // TEKS -> generator used once the bank runs out

/** "grade3_2027_02_fractions" -> {key, title: "Fractions", when: "February 2027"}. */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const UNIT_TITLES = {
  multiplication_division: "Multiplication & division",
  number_sense_fractions: "Number sense & fraction operations",
  integers_coordinates: "Integers, coordinates & check registers",
};
export function unitOf(source) {
  const key = String(source || "").replace(/\.tsv$/, "");
  const m = /^grade\d+_(\d{4})_(\d{2})_(.+)$/.exec(key);
  if (!m) return { key, title: key, when: "" };
  const words = m[3].split("_").filter((w) => /^[a-z]+$/i.test(w));
  const title = UNIT_TITLES[m[3]] || words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") || "Lesson";
  return { key, title, when: `${MONTHS[+m[2] - 1] || ""} ${m[1]}`.trim() };
}

/** A topic keeps its own session state: format rotation and which bank items were already served. */
class GeneratedTopic {
  constructor({ id, title, teks, formats, make, mastery, blurb, emoji }) {
    Object.assign(this, { id, title, teks, formatList: formats, make, masteryMaker: mastery, blurb, emoji, maxLevel: 3, grade: 3 });
    this.teksList = [teks];
    this.unit = { key: "quick_practice", title: "Quick practice", when: "endless new questions" };
    this.turn = 0;
  }
  formats() {
    return this.only ? [this.only] : this.formatList;
  }
  generate(level, rng = Math.random) {
    const formats = this.formats();
    const fmt = formats[this.turn++ % formats.length];
    return this.make(level, rng, fmt);
  }
  mastery(level, rng = Math.random) {
    return this.masteryMaker(level, rng);
  }
}

class BankTopic {
  constructor({ title, teks, items, blurb, emoji, grade, unit }) {
    Object.assign(this, { title, teks, items, blurb, emoji, grade, unit });
    this.lesson = !!items[0].metadata.lesson_item;
    this.teksList = [...new Set(items.map((p) => p.metadata.teks))];
    this.id = title.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    this.maxLevel = Math.max(...items.map((p) => p.difficulty));
    this.served = new Set();
    this.turn = 0;
  }
  formats() {
    if (this.only) return [this.only];
    if (this.lesson) return [...new Set(this.items.map((p) => p.metadata.format))];   // every format, in sheet order
    const present = new Set(this.items.map((p) => p.metadata.format));
    const f = FORMAT_ROTATION.filter((x) => present.has(x));
    return f.length ? f : FORMAT_ROTATION;
  }
  take(level, fmt, rng) {
    const pool = this.items.filter((p) => p.difficulty === level && !this.served.has(p.problem_id)
      && (!fmt || p.metadata.format === fmt));
    if (!pool.length) return null;
    const p = choice(rng, pool);
    this.served.add(p.problem_id);
    return deepCopy(p);
  }
  fresh(level, fmt, rng) {
    const gen = FRESH_GENERATORS[this.teks];
    if (gen) return gen(fmt, level, rng);
    const pool = this.items.filter((p) => p.difficulty === level && p.metadata.format === fmt);
    return deepCopy(choice(rng, pool.length ? pool : this.items.filter((p) => p.difficulty === level)));
  }
  generate(level, rng = Math.random) {
    const formats = this.formats();
    const fmt = formats[this.turn++ % formats.length];
    return this.take(level, fmt, rng) || this.fresh(level, fmt, rng);
  }
  mastery(level, rng = Math.random) {
    // The STAAR money items keep their picture on the Mastery Check (MASTERY_KEEP_ITEM_PICTURES = True).
    const p = this.take(level, null, rng) || this.fresh(level, choice(rng, this.formats()), rng);
    p.metadata = { ...p.metadata, mastery: true };
    return p;
  }
}

const TOPIC_LOOKS = {
  "3.4C": { emoji: "💰", blurb: "Count coins and bills, pick matching groups and fill a wallet." },
  "3.3A": { emoji: "🟦", blurb: "Name fractions from strips, circles and words; shade parts yourself." },
  "3.3B": { emoji: "📏", blurb: "Find and name fractions on a number line; drag fractions into boxes." },
  "3.3C": { emoji: "🧩", blurb: "Unit fractions: build a/b from 1/b and write it as an equation." },
  "3.3E": { emoji: "🍪", blurb: "Share things equally and name each person's fraction." },
  "3.3F": { emoji: "🟰", blurb: "Spot equivalent fractions with models and number lines." },
  "3.3H": { emoji: "⚖️", blurb: "Compare fractions with the same top or bottom number." },
};
// Lessons that share a TEKS code with another lesson are looked up by title first.
const TITLE_LOOKS = {
  "Sharing into equal groups": { emoji: "🧁", blurb: "See what division means: share things into equal groups, or make groups of a size." },
  "Division word problems": { emoji: "🧺", blurb: "Eggs in cartons, players on teams: turn a story into a division." },
  "Fact families": { emoji: "👨‍👩‍👧", blurb: "Three numbers, four facts. Use multiplication to solve division." },
  "Division as a missing factor": { emoji: "❓", blurb: "Think multiplication: 6 × ? = 54 helps you find 54 ÷ 6." },
  "Show it with a model": { emoji: "📊", blurb: "Pick or build the strip diagram, array or equation for a story." },
  "One- and two-step × and ÷ problems": { emoji: "🚌", blurb: "STAAR-style word problems, including two-step ones." },
  "Even or odd?": { emoji: "🧦", blurb: "Even numbers split into 2 equal groups with none left over." },
  "Input-output tables": { emoji: "🤖", blurb: "Find the rule the number machine uses, then fill in the table." },
  // Grade 6
  "Prime factorization and factor trees": { emoji: "🌳", blurb: "Break a number into primes with a factor tree, then write it with exponents." },
  "Exponents and order of operations": { emoji: "🧮", blurb: "Powers first, then × and ÷, then + and −. Find the value and spot the mistake." },
  "Fractions as division": { emoji: "🍕", blurb: "7 pizzas shared by 4 friends is 7 ÷ 4 = 1 3/4. A fraction bar means divide." },
  "Reciprocals and predicting product size": { emoji: "🔮", blurb: "Flip a fraction to divide, and predict if a product gets bigger or smaller." },
  "Multiply and divide fractions and decimals": { emoji: "✖️", blurb: "Multiply, divide, add and subtract fractions and decimals, with recipes and real stories." },
  "Number sets and Venn diagrams": { emoji: "⭕", blurb: "Whole numbers sit inside integers, which sit inside rational numbers. Sort numbers into the right ring." },
  "Opposites and absolute value": { emoji: "🪞", blurb: "Opposites are the same distance from 0 on each side. Absolute value is that distance." },
  "Locate and compare rational numbers": { emoji: "📍", blurb: "Find fractions, decimals and negatives on a number line, then compare them with < and >." },
  "Order rational numbers": { emoji: "📶", blurb: "Line up temperatures, depths and scores from least to greatest." },
  "Integers with counters and number lines": { emoji: "🟡", blurb: "Yellow is +1, red is −1, and a zero pair cancels out. Model integer sums with counters." },
  "Add, subtract, multiply and divide integers": { emoji: "➕", blurb: "Use the sign rules to add, subtract, multiply and divide positive and negative numbers." },
  "Integer word problems and error hunt": { emoji: "🕵️", blurb: "Elevators, temperatures and bank balances. Then find the step where someone went wrong." },
  "Plot and name points in four quadrants": { emoji: "🗺️", blurb: "Go across for x, then up or down for y. Plot points with negatives, fractions and decimals." },
  "Quadrants and axes": { emoji: "✳️", blurb: "Signs tell the quadrant: (+,+) is I, (−,+) is II, (−,−) is III, (+,−) is IV." },
  "Coordinate maps": { emoji: "🏴‍☠️", blurb: "Use a map grid to find places and the distance between them." },
  "Balance a check register": { emoji: "🧾", blurb: "Add deposits, subtract payments, and keep a running balance." },
  // grade 9 (Algebra I), visuallearning/math/curriculum/web_lessons/build_grade9.py
  "Real-world modeling and reasonableness": { emoji: "🧾", blurb: "Plan costs, sale price plus tax, and checking whether an answer makes sense." },
  "Laws of exponents": { emoji: "⚡", blurb: "Product, quotient and power rules, negative and zero exponents, and spotting the mistake." },
  "Multi-step linear equations": { emoji: "⚖️", blurb: "Distribute, collect like terms, write equations from stories, and order the solution steps." },
  "Linear inequalities": { emoji: "↔️", blurb: "Solve them, flip the sign when you divide by a negative, and pick the right number line." },
  "Functions, domain and range": { emoji: "🔁", blurb: "Function or not, mapping diagrams, reasonable domain and range, and function notation." },
  "Sequences": { emoji: "🔢", blurb: "Arithmetic and geometric sequences: find a term, write the nth term, and sort them." },
  "Literal equations and formulas": { emoji: "📐", blurb: "Solve a formula for any variable and use the STAAR reference sheet." },
  "Spot the error or overdraft": { emoji: "🚨", blurb: "Find the row where the balance went wrong, or where the account went below $0." },
};

/** All topics, grade 3 first, in the same order as the Colab portal. bankItems: the items from bank.json. */
export function makeTopics(bankItems = []) {
  const topics = [
    new GeneratedTopic({
      id: "fractions_parts", title: "Fractions: parts of a whole", teks: "3.3A", emoji: "🍕",
      blurb: "Name the shaded part of a pizza, type the fraction, or shade the slices yourself.",
      formats: ["multiple_choice", "fraction_entry", "hot_spot"], make: fractionsPartsProblem, mastery: fractionsPartsMastery,
    }),
    new GeneratedTopic({
      id: "fractions_bar_compare", title: "Comparing fractions", teks: "3.3H", emoji: "🍫",
      blurb: "Who ate more chocolate? Compare fractions with the same top or bottom number.",
      formats: ["multiple_choice", "inline_choice"], make: barCompareProblem, mastery: barCompareMastery,
    }),
    new GeneratedTopic({
      id: "share_the_cookies", title: "Share the cookies", teks: "3.4H", emoji: "🍪",
      blurb: "Deal cookies onto plates until every plate has the same number. That's division!",
      formats: ["drag_and_drop", "number_entry"], make: shareCookiesProblem, mastery: shareCookiesMastery,
    }),
    new GeneratedTopic({
      id: "fact_family_match", title: "Fact family match", teks: "3.4J", emoji: "🔺",
      blurb: "Tap every fact that uses the same three numbers. Use multiplication to solve division.",
      formats: ["multiselect", "multiple_choice"], make: factFamilyProblem, mastery: factFamilyMastery,
    }),
  ];
  const byTopic = new Map();
  for (const p of bankItems) {
    const t = p.metadata.topic;
    if (!byTopic.has(t)) byTopic.set(t, []);
    byTopic.get(t).push(p);
  }
  for (const [title, items] of byTopic) {
    const m = items[0].metadata;
    const look = TITLE_LOOKS[title] || TOPIC_LOOKS[m.teks] || { emoji: "📚", blurb: "STAAR-style practice from the item bank." };
    topics.push(new BankTopic({ title, teks: m.teks, items, grade: m.grade || 3, unit: unitOf(m.source), ...look }));
  }
  return topics;
}
