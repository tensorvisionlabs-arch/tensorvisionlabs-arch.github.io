// Guidance ("Guide me") breakdowns: each problem is split into small sub-questions with known answers,
// checked right here in the browser, then tied back to the big question.
// JavaScript port of visuallearning/math/core/scaffolds.py (the grade 3 topics).

import { parseMoney, fmtMoney, totalCents, parseCollection, denomName, describeCounts, pairs } from "./money.js";
import { extractInt, normalizeAnswer, stripFiller } from "./grading.js";

const step = (s) => ({ accepted: [], rejected: [], focus: {}, concept: "", value: null, ...s });
const plural = (n, one, many) => (n === 1 ? one : many);

function moneyMatches(text, cents) {
  const [got, how] = parseMoney(text);
  if (got === null) return false;
  if (how === "bare") return got === cents || got * 100 === cents;   // lenient: "50" for $0.50, "5" for $5.00
  return got === cents;
}

const words = (t) => new Set((t.match(/[a-z+]+/g) || []));
const RATIO_RE = /\d\s*(\/|,|out of|over)\s*\d/;

export function checkStepAnswer(s, text) {
  if (s.kind === "money") return moneyMatches(text, s.value);
  if (s.kind === "int") {
    if (RATIO_RE.test(text.toLowerCase())) return false;
    return extractInt(text) === s.value;
  }
  const w = words(stripFiller(text).toLowerCase());
  if (s.rejected.some((x) => w.has(x))) return false;
  return s.accepted.some((x) => w.has(x)) || s.accepted.includes(normalizeAnswer(text));
}

/** True when the text is plausibly an attempt at this step (vs. a question). */
export function looksLikeStepAnswer(s, text) {
  const t = stripFiller(text).toLowerCase();
  if (s.kind === "money") return parseMoney(t)[0] !== null;
  if (s.kind === "int") {
    if (RATIO_RE.test(t)) return false;
    return extractInt(t) !== null && t.split(/\s+/).length <= 4;
  }
  const w = words(t);
  return [...s.accepted, ...s.rejected].some((x) => w.has(x));
}

// ---------------------------------------------------------------- fractions (3.3A, 3.3H)

function fractionsParts(p) {
  const d = p.graphic_spec.slices, n = p.graphic_spec.shaded.length;
  const finals = {
    multiple_choice: "So, back to the big question: which choice shows that fraction? Pick it in the answer box above.",
    fraction_entry: "So, back to the big question: type the numerator and denominator in the boxes above.",
  };
  return {
    intro: "Let's break this fraction into two smaller parts:\n"
      + "1️⃣ the **denominator** (bottom number) = how many equal parts the whole pizza has in total\n"
      + "2️⃣ the **numerator** (top number) = how many of those parts are shaded",
    steps: [
      step({
        question: "First, the denominator: how many equal slices is the pizza cut into **in total**? (Count every slice, shaded or not.)",
        kind: "int", value: d, concept: "denominator",
        hint: "Try touching each slice on the screen with your finger and counting out loud: 1, 2, 3… Count the red AND the yellow slices.",
        reveal: `Let's count together: there are ${d} slices altogether. So the total number of equal parts is ${d}.`,
        praise: `Yes! The pizza has **${d}** equal slices. That's our denominator — the bottom number. 🍕`,
        focus: { slices: "all" },
      }),
      step({
        question: "Now the numerator: how many slices are **shaded red**?",
        kind: "int", value: n, concept: "numerator",
        hint: "This time, count ONLY the red slices. Skip the yellow ones.",
        reveal: `Let's count just the red ones together: there are ${n} red slices.`,
        praise: `Exactly! **${n}** ${plural(n, "slice is", "slices are")} shaded. That's our numerator — the top number. ⭐`,
        focus: { slices: "shaded" },
      }),
    ],
    tieBack: "Now let's put the parts back together! A fraction is written **top / bottom**:\n"
      + `• top (numerator) = shaded slices = ${n}\n• bottom (denominator) = total slices = ${d}`,
    finalQuestion: finals[p.metadata.format] || `So, back to the big question: **${p.prompt}** (Write it like top/bottom.)`,
    helpExamples: "\"What is a numerator?\" or \"What's a denominator?\"",
  };
}

function fractionHotspot(p) {
  const [n, d] = p.metadata.answer_fraction.split("/").map(Number);
  return {
    intro: `Let's break **${n}/${d}** into its two parts:\n`
      + `1️⃣ the **bottom number** (${d}) tells how many equal slices the whole pizza has\n`
      + "2️⃣ the **top number** tells how many of those slices to shade",
    steps: [
      step({
        question: "First, count the pizza: how many equal slices is it cut into?", kind: "int", value: d,
        concept: "denominator", hint: "Touch each slice on the screen and count out loud.",
        reveal: `There are ${d} slices — that matches the bottom number of ${n}/${d}.`,
        praise: `Yes! **${d}** slices — the same as the bottom number. 🍕`, focus: { slices: "all" },
      }),
      step({
        question: `Look at **${n}/${d}**. Which number tells how many slices to shade — the **top** or the **bottom**?`,
        kind: "choice", accepted: ["top", "numerator", "first", "upper"], rejected: ["bottom", "denominator"],
        concept: "numerator", hint: "The bottom number is the whole pizza. What's left?",
        reveal: "The **top** number (numerator) tells how many slices to shade.",
        praise: "Exactly — the **top** number! ⭐",
      }),
    ],
    tieBack: `Let's put it together: shade **${n}** of the **${d}** slices. Any ${n} ${plural(n, "slice works", "slices work")}!`,
    finalQuestion: `Now click ${n} ${plural(n, "slice", "slices")} on the pizza above and press **Submit answer**.`,
    helpExamples: "\"What is a numerator?\" or \"Does it matter which slices I shade?\"",
  };
}

function barCompare(p) {
  const [b1, b2] = p.graphic_spec.bars;
  const d1 = b1.cols, d2 = b2.cols, n1 = b1.eaten.length, n2 = b2.eaten.length;
  const [name1, name2] = p.metadata.names || p.graphic_spec.names || ["Maya", "Sam"];
  const f1 = `${n1}/${d1}`, f2 = `${n2}/${d2}`;
  const final = p.metadata.format === "inline_choice"
    ? "So, back to the big question: choose >, < or = in the answer box above."
    : `So, back to the big question: **who ate more, ${name1} or ${name2}?** Pick in the answer box above.`;
  const countStep = (name, d, i) => step({
    question: `How many equal pieces is **${name}'s** bar cut into?`, kind: "int", value: d, concept: "denominator",
    hint: `Look at ${name}'s bar and count every piece, eaten or not.`,
    reveal: `Counting ${name}'s bar: there are ${d} pieces.`,
    praise: `Right! ${name}'s bar has **${d}** pieces — that's the bottom number.`, focus: { bar: i },
  });
  let steps, intro, tie;
  if (d1 === d2) {
    steps = [
      countStep(name1, d1, 0),
      step({
        question: `${name2}'s bar is cut into ${d2} pieces too. So are the pieces in the two bars the **same size** or **different sizes**?`,
        kind: "choice", accepted: ["same", "equal", "alike"], rejected: ["different", "bigger", "smaller"],
        concept: "same denominator", hint: "Both bars are the same size AND cut into the same number of pieces.",
        reveal: "Same size bar, same number of pieces → every piece is the **same size**.",
        praise: "Yes — the pieces are the **same size**! 🍫", focus: { bars: "both" },
      }),
      step({
        question: `How many pieces did **${name1}** eat?`, kind: "int", value: n1, concept: "numerator",
        hint: `Count the eaten pieces in ${name1}'s bar.`, reveal: `${name1} ate ${n1} pieces.`,
        praise: `Yes! ${name1} ate **${n1}** — that's the top number of ${f1}.`, focus: { bar_eaten: 0 },
      }),
      step({
        question: `And how many pieces did **${name2}** eat?`, kind: "int", value: n2, concept: "numerator",
        hint: `Count the eaten pieces in ${name2}'s bar.`, reveal: `${name2} ate ${n2} pieces.`,
        praise: `Right! ${name2} ate **${n2}** — the top number of ${f2}.`, focus: { bar_eaten: 1 },
      }),
    ];
    intro = "Let's break this comparison into smaller parts:\n"
      + "1️⃣ check whether the pieces are the **same size** (the bottom numbers)\n"
      + "2️⃣ count how many pieces each person ate (the top numbers)";
    tie = "Let's put it together! The pieces are the same size, so whoever ate **more pieces** ate more.\n"
      + `• ${name1}: ${n1} pieces (${f1})\n• ${name2}: ${n2} pieces (${f2})`;
  } else {
    steps = [
      countStep(name1, d1, 0),
      countStep(name2, d2, 1),
      step({
        question: "Both bars are the same size. When a bar is cut into **more** pieces, is each piece **bigger** or **smaller**?",
        kind: "choice", accepted: ["smaller", "small", "littler", "tinier", "less"],
        rejected: ["bigger", "larger", "big", "more"], concept: "unit fractions",
        hint: "Imagine sharing one chocolate bar with 2 friends vs. with 8 friends. When do you get a bigger piece?",
        reveal: "When you cut the same bar into more pieces, every piece gets **smaller**.",
        praise: "That's it! More pieces means **smaller** pieces. 🍫", focus: { bars: "both" },
      }),
    ];
    intro = "Let's break this comparison into smaller parts:\n"
      + "1️⃣ count how many equal pieces each bar is cut into (the **denominators**)\n"
      + "2️⃣ figure out what that means for the **size** of each piece\n"
      + `Both ate the same number of pieces (${n1}) — so the size of a piece is the key!`;
    tie = `Let's tie it together! Each person ate **${n1}** ${plural(n1, "piece", "pieces")}.\n`
      + `• ${name1}'s bar: ${d1} pieces\n• ${name2}'s bar: ${d2} pieces\n`
      + "And you figured out that the bar with MORE pieces has SMALLER pieces.";
  }
  return { intro, steps, tieBack: tie, finalQuestion: final, helpExamples: "\"What does the bottom number mean?\" or \"Why are more pieces smaller?\"" };
}

// ---------------------------------------------------------------- money (3.4C), by answer format

function moneyValueStep(d, k) {
  const name = denomName(d, k), unit = denomName(d, 1), total = d * k;
  return step({
    question: k === 1 ? `How much is the **${unit}** worth?` : `How much are the **${k} ${name}** worth all together?`,
    kind: "money", value: total, concept: unit,
    hint: k === 1 ? `Think about what one ${unit} is worth. You could even look at a real one!`
      : `Find what one ${unit} is worth, then skip-count by that amount ${k} times.`,
    reveal: `One ${unit} is worth ${fmtMoney(d)}. ${k} × ${fmtMoney(d)} = ${fmtMoney(total)}.`,
    praise: `Yes! ${k} ${name} = **${fmtMoney(total)}**.`, focus: { denom: d },
  });
}

function moneyCount(p) {
  const groups = pairs(p.graphic_spec.counts);
  const lines = groups.map(([d, k]) => `• ${k} ${denomName(d, k)} = ${fmtMoney(d * k)}`).join("\n");
  const isMc = p.metadata.format === "multiple_choice";
  return {
    intro: "Let's break this money into smaller groups:\n"
      + "1️⃣ find what each group of the **same** bill or coin is worth (biggest first)\n"
      + "2️⃣ then add the groups together",
    steps: groups.map(([d, k]) => moneyValueStep(d, k)),
    tieBack: `Now let's put the groups back together:\n${lines}\nTip: add the dollars first, then the cents.`,
    finalQuestion: "So, back to the big question: what is the total value? "
      + (isMc ? "Pick the matching choice in the answer box above." : "Type it in the answer box above."),
    helpExamples: "\"How much is a nickel worth?\" or \"How do I add money?\"",
  };
}

function moneyMultiselect(p) {
  const target = parseMoney(/\$\d+\.\d{2}/.exec(p.prompt)[0])[0];
  const steps = p.metadata.options.map((o) => {
    const counts = parseCollection(o.text), total = totalCents(counts);
    return step({
      question: `What is the total value of group **${o.letter}**: ${o.text}?`,
      kind: "money", value: total, concept: "adding money",
      hint: "Find each kind of bill or coin's value first, then add them up — dollars first, then cents.",
      reveal: `Group ${o.letter}: ` + pairs(counts).map(([d, k]) => fmtMoney(d * k)).join(" + ") + ` = ${fmtMoney(total)}.`,
      praise: `Right! Group ${o.letter} = **${fmtMoney(total)}**` + (total === target ? " ✅ — that matches!" : " — not a match."),
      focus: { option: o.letter },
    });
  });
  return {
    intro: "Let's break this into smaller parts: we'll find the total of **each group**, one at a time, "
      + `and check if it equals **${fmtMoney(target)}**. Remember: 'Select ALL' can mean more than one!`,
    steps,
    tieBack: `You found every group's total! Our target is **${fmtMoney(target)}** — look back at which groups matched.`,
    finalQuestion: "Now select ALL the matching groups in the answer box above.",
    helpExamples: "\"What does 'select all' mean?\" or \"How much is a quarter worth?\"",
  };
}

function moneyWallet(p) {
  const m = p.metadata;
  const allowed = m.tiles.filter((t) => !(m.excluded || []).includes(t)).sort((a, b) => b - a);
  let remaining = m.target_cents;
  const steps = [], used = {};
  for (const d of allowed) {
    if (remaining === 0) break;
    const k = Math.floor(remaining / d), left = remaining - k * d;
    steps.push(step({
      question: `We need to make **${fmtMoney(remaining)}**. How many **${denomName(d, 2)}** can we use without going over?`,
      kind: "int", value: k, concept: denomName(d),
      hint: `One ${denomName(d)} is worth ${fmtMoney(d)}. Keep adding ${fmtMoney(d)} until the next one would go over ${fmtMoney(remaining)}.`,
      reveal: `${k} × ${fmtMoney(d)} = ${fmtMoney(k * d)}, which leaves ${fmtMoney(left)}.`,
      praise: k ? `Yes! ${k} ${denomName(d, k)} = ${fmtMoney(k * d)}. That leaves **${fmtMoney(left)}**.`
        : `Right — a ${denomName(d)} is too big, so we use **0**. Still **${fmtMoney(remaining)}** to go.`,
      focus: { tile: d },
    }));
    if (k) used[d] = k;
    remaining = left;
  }
  const noQ = (m.excluded || []).length ? " We can't use quarters on this one!" : "";
  return {
    intro: "To use the **fewest** bills and coins, we start with the **biggest** one that fits and work our way down. "
      + "Let's do it one bill or coin at a time." + noQ,
    steps,
    tieBack: `Let's put it together! The fewest bills and coins are: **${describeCounts(used)}**.`,
    finalQuestion: "Now put exactly those in the wallet above and press **Submit answer**.",
    helpExamples: "\"What does fewest mean?\" or \"How much is a dime worth?\"",
  };
}

function generic(p) {
  return {
    intro: "Let's slow down and think about this together, one piece at a time.",
    steps: [],
    tieBack: "Look at the picture again and connect it to each part of the question.",
    finalQuestion: `Let's try the big question again: **${p.prompt}**`,
    helpExamples: "any question about the words or numbers in the problem",
  };
}

export function buildGuidancePlan(problem) {
  const fmt = problem.metadata.format, type = problem.graphic_spec.type;
  try {
    if ((fmt === "number_entry" || fmt === "multiple_choice") && type === "money") return moneyCount(problem);
    if (fmt === "hot_spot") return fractionHotspot(problem);
    if (fmt === "multiselect") return moneyMultiselect(problem);
    if (fmt === "drag_and_drop") return moneyWallet(problem);
    if (type === "pizza") return fractionsParts(problem);
    if (type === "chocolate_bar") return barCompare(problem);
  } catch (e) {
    console.warn("guidance plan failed", e);
  }
  return generic(problem);
}

export function graphicPhrase(problem) {
  const type = problem.graphic_spec.type, fmt = problem.metadata.format;
  if (fmt === "hot_spot") return "the pizza picture above — notice how it's cut into equal slices. You'll click slices to shade them";
  if (type === "pizza") return "the pizza picture above — notice how it's cut into equal slices and some are shaded red";
  if (type === "chocolate_bar") return "the two chocolate bars above — notice how many pieces each bar is cut into, and how many were eaten";
  if (type === "money") return "the money in the picture above — notice the bills and each kind of coin";
  if (type === "wallet") return "the bills and coins you can put in the wallet (the buttons in the answer box)";
  if (fmt === "multiselect") return "each group of money in the answer box — there are five groups to check";
  return "the picture above";
}

// Offline answers for common "what is…?" questions.
export const GLOSSARY = {
  numerator: "The **numerator** is the top number of a fraction. It tells how many parts we're talking about — like the shaded slices.",
  denominator: "The **denominator** is the bottom number of a fraction. It tells how many equal parts the whole is cut into.",
  fraction: "A **fraction** shows part of a whole. The bottom number is how many equal parts in all; the top number is how many parts we're counting.",
  dime: "A **dime** is worth 10 cents — one tenth of a dollar. It's the smallest coin, but worth more than a penny or nickel!",
  penny: "A **penny** is worth 1 cent — one hundredth of a dollar.",
  quarter: "A **quarter** is worth 25 cents ($0.25). Four quarters make one dollar.",
  nickel: "A **nickel** is worth 5 cents ($0.05). It's bigger than a dime but worth less!",
  bill: "A **bill** is paper money. The number on it tells how many dollars it's worth, like $1, $5, $10 or $20.",
  fewest: "**Fewest** means the smallest number of bills and coins. Use big ones first so you need fewer pieces.",
  "select all": "**Select ALL** means there might be more than one right answer — check every choice!",
  money: "To add money, add the **dollars** first, then the **cents**. 100 cents make one dollar.",
  cent: "A **cent** is one hundredth of a dollar. A penny is 1 cent; 100 cents make $1.00.",
  compare: "To **compare** means to figure out which one is bigger, smaller, or if they're equal.",
};

export function glossaryAnswer(question) {
  const q = question.toLowerCase();
  for (const [term, text] of Object.entries(GLOSSARY)) {
    if (new RegExp(`\\b${term}s?\\b`).test(q)) return text;
  }
  if (/\bpennies\b/.test(q)) return GLOSSARY.penny;
  return "Great question! Look closely at the picture — it holds all the clues you need. Let's take it one small step at a time.";
}
