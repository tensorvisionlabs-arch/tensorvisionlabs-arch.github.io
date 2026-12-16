// Guidance ("Guide me") breakdowns: each problem is split into small sub-questions with known answers,
// checked right here in the browser, then tied back to the big question.
// JavaScript port of visuallearning/math/core/scaffolds.py (the grade 3 topics).

import { parseMoney, fmtMoney, totalCents, parseCollection, denomName, describeCounts, pairs } from "./money.js?v=e2eb5861c9";
import { extractInt, normalizeAnswer, stripFiller } from "./grading.js?v=e2eb5861c9";
import { checkNumStep, looksLikeNum } from "./g6.js?v=e2eb5861c9";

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
  if (s.kind === "num") return checkNumStep(s, text);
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
  if (s.kind === "num") return looksLikeNum(t) && t.split(/\s+/).length <= 4;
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

// ---------------------------------------------------------------- lesson items (port of core/lesson_items.py lesson_plan)
const FRAC_SRC = "(\\d+)\\s*/\\s*(\\d+)";
const lstep = (question, value, hint, reveal, praise, focus = {}, concept = "") =>
  step({ question, kind: "int", value, hint, reveal, praise, focus, concept });
const lplan = (intro, steps, tieBack, finalQuestion, helpExamples = "\"What is a denominator?\" or \"What does equal parts mean?\"") =>
  ({ intro, steps, tieBack, finalQuestion, helpExamples });
const countPartsStep = (parts, noun, focus) => lstep(`First, count: how many equal ${noun} is the whole cut into?`, parts,
  "Touch each part on the screen and count out loud.",
  `The whole is cut into ${parts} equal ${noun}.`, `Yes! **${parts}** equal ${noun}. ⭐`, focus, "denominator");
const jumps = (k) => (k === 1 ? `${k} jump` : `${k} jumps`);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** A plan written into the item itself (the January multiplication & division items, tools/build_january.py). */
function itemGuidePlan(g) {
  const steps = g.steps.map((s) => step({
    question: s.q, kind: s.kind, value: s.value, show: s.show, hint: s.hint, reveal: s.reveal, praise: s.praise, focus: s.focus || {},
    accepted: s.accepted || [], rejected: s.rejected || [], concept: s.kind === "choice" ? s.value : "",
  }));
  return lplan(g.intro, steps, g.tie, g.final, g.help || "\"What does divide mean?\" or \"What is a product?\"");
}

export function lessonPlan(p) {
  const m = p.metadata, spec = p.graphic_spec, fmt = m.format, stem = p.prompt, kind = spec.type;
  if (m.guide) return itemGuidePlan(m.guide);
  if (fmt === "hot_spot" && "target_tick" in m && kind === "numberline") {
    const [n, d] = m.target_fraction.split("/");
    const k = m.target_tick, parts = spec.parts;
    return lplan(`Let's find **${n}/${d}** on the number line, one jump at a time.`,
      [countPartsStep(parts, "jumps", { jumps: "all" }),
        lstep(`Each jump is 1/${parts}. How many jumps from 0 do you need to reach **${n}/${d}**?`, k,
          "The top number tells how many jumps of that size to take.",
          `${n}/${d} is ${jumps(k)} of 1/${parts} from 0.`, `Right — **${jumps(k)}**! 🦘`, { jumps: k }, "numerator")],
      `Let's put it together: start at 0 and take **${jumps(k)}**. That tick mark is ${n}/${d}.`,
      "Now click that tick mark on the number line and press **Submit answer**.");
  }
  if (fmt === "hot_spot" && "pick" in m && kind === "models") {
    const t = new RegExp("shows? " + FRAC_SRC).exec(stem);
    if (!t) return null;
    const n = +t[1], d = +t[2];
    return lplan(`Let's look for a model that shows **${n}/${d}**. A fraction model must have EQUAL parts.`,
      [lstep(`Look at **${n}/${d}**. How many equal parts should the whole model have?`, d,
        "The bottom number tells how many equal parts make the whole.",
        `The bottom number is ${d}, so the model needs ${d} equal parts.`, `Yes — **${d}** equal parts! ⭐`, { models: true }, "denominator"),
      lstep("And how many of those parts should be shaded?", n,
        "The top number tells how many parts we are counting.",
        `The top number is ${n}, so ${n} parts are shaded.`, `Right — **${n}** shaded! ⭐`, { models: true }, "numerator")],
      `Let's put it together: find the model with **${d} equal parts** and **${n} shaded**. Watch out for parts that are not equal!`,
      "Now click that model and press **Submit answer**.");
  }
  if (fmt === "hot_spot" && (kind === "pizza" || kind === "strip") && m.shade_count != null) {
    const parts = kind === "pizza" ? spec.slices : spec.strips[0].parts;
    const noun = kind === "pizza" ? "slices" : "parts";
    const k = m.shade_count, f = m.answer_fraction;
    return lplan(`Let's shade **${f}** step by step.`,
      [countPartsStep(parts, noun, { slices: "all" }),
        lstep(`How many of the ${parts} ${noun} should you shade to show **${f}**?`, k,
          "When the whole has as many parts as the bottom number, the top number tells how many to shade.",
          `Shade ${k} of the ${parts} ${noun} to show ${f}.`, `Yes — shade **${k}**! 🎨`, {}, "numerator")],
      `Let's put it together: shade any **${k}** of the **${parts}** ${noun}.`,
      `Now click ${k} ${noun} on the picture above and press **Submit answer**.`);
  }
  if (fmt === "drag_and_drop" && m.answer_labels && (spec.boxes || []).length) {
    const box = spec.boxes[0], parts = spec.parts;
    return lplan("Let's name the fraction at each box by counting jumps from 0.",
      [countPartsStep(parts, "jumps", { jumps: "all" }),
        lstep(`Now look at box **${box.label}**. How many jumps is it from 0?`, box.tick,
          "Start at 0 and count each jump to the box.",
          `Box ${box.label} is ${jumps(box.tick)} from 0.`, `Yes — **${jumps(box.tick)}**! 🦘`, { jumps: box.tick }, "numerator")],
      `Let's put it together: box ${box.label} is **${box.tick}/${parts}**. Count the jumps for each of the other boxes the same way.`,
      "Now drag a fraction into every box and press **Submit answer**.");
  }
  if (kind === "numberline" && (spec.points || []).length === 1 && !spec.second && (fmt === "multiple_choice" || fmt === "fraction_entry")) {
    const pt = spec.points[0], parts = spec.parts;
    const name = pt.label ? `point ${pt.label}` : "the point";
    return lplan("Let's read the number line by counting jumps.",
      [countPartsStep(parts, "jumps", { jumps: "all" }),
        lstep(`How many jumps is ${name} from 0?`, pt.tick, "Start at 0 and count each jump to the point.",
          `${cap(name)} is ${jumps(pt.tick)} from 0.`, `Yes — **${jumps(pt.tick)}**! 🦘`, { jumps: pt.tick }, "numerator")],
      `Let's put it together: ${name} is **${jumps(pt.tick)}** of **1/${parts}**, so it is at ${pt.tick}/${parts}.`,
      "Now answer the big question above and press **Submit answer**.");
  }
  if ((kind === "pizza" || kind === "strip") && (fmt === "multiple_choice" || fmt === "fraction_entry") && (kind === "pizza" || spec.strips.length === 1)) {
    const parts = kind === "pizza" ? spec.slices : spec.strips[0].parts;
    const shaded = kind === "pizza" ? (spec.shaded || []).length : spec.strips[0].shaded;
    const noun = kind === "pizza" ? "slices" : "parts";
    return lplan("Let's turn the picture into a fraction: the whole first, then the shaded part.",
      [countPartsStep(parts, noun, { slices: "all" }),
        lstep(`How many ${noun} are shaded?`, shaded, "Count only the colored parts.",
          `${shaded} ${noun} are shaded.`, `Yes — **${shaded}** shaded! ⭐`, { slices: "shaded" }, "numerator")],
      `Let's put it together: **${shaded}** shaded out of **${parts}** equal ${noun} is **${shaded}/${parts}**.`,
      "Now answer the big question above and press **Submit answer**.");
  }
  if (fmt === "equation") {
    let t = new RegExp("shows " + FRAC_SRC + " as a sum of unit fractions").exec(stem);
    if (t) {
      const n = +t[1], d = +t[2];
      return lplan(`Let's build **${n}/${d}** out of unit fractions (fractions with 1 on top).`,
        [lstep(`In **${n}/${d}**, how many equal parts make the whole?`, d, "Look at the bottom number.",
          `The bottom number is ${d}, so the unit fraction is 1/${d}.`, `Yes — so each unit fraction is **1/${d}**. ⭐`, {}, "denominator"),
        lstep(`How many copies of **1/${d}** do you need to make **${n}/${d}**?`, n, "Look at the top number.",
          `You need ${n} copies of 1/${d}.`, `Right — **${n}** copies! ⭐`, {}, "numerator")],
        `Let's put it together: add **1/${d}** ${n} ${n === 1 ? "time" : "times"}, then write = ${n}/${d}.`,
        "Now type the whole equation in the box and press **Submit answer**.");
    }
    t = /shows (\d+) parts, each labeled 1\/(\d+)/.exec(stem);
    if (t) {
      const k = +t[1], d = +t[2];
      return lplan("Let's read the strip diagram.",
        [lstep("How many parts does the strip diagram show?", k, "Read the question again: it says how many parts.",
          `It shows ${k} parts.`, `Yes — **${k}** parts! ⭐`, {}, "numerator"),
        lstep("Each part is labeled with a unit fraction. What is its bottom number?", d, "Look at the label 1/?.",
          `Each part is 1/${d}.`, `Right — **${d}**! ⭐`, {}, "denominator")],
        `Let's put it together: ${k} parts of 1/${d} make **${k}/${d}**.`,
        "Now type the fraction in the box and press **Submit answer**.");
    }
  }
  if (fmt === "fraction_entry") {
    const t = /^(\d+) .+? (?:is|are) shared equally (?:by|among) (\d+)/.exec(stem);
    if (t) {
      const k = +t[1], d = +t[2];
      return lplan("Sharing equally makes a fraction. Let's find its two numbers.",
        [lstep("How many people are sharing?", d, "Read the question: who is sharing?",
          `${d} people share, so there are ${d} equal shares.`, `Yes — **${d}** equal shares! ⭐`, {}, "denominator"),
        lstep("How many things are being shared?", k, "Look at the first number in the question.",
          `${k} ${k === 1 ? "thing is" : "things are"} shared.`, `Right — **${k}**! ⭐`, {}, "numerator")],
        `Let's put it together: ${k} shared by ${d} gives each person **${k}/${d}**.`,
        "Now type the fraction in the boxes and press **Submit answer**.");
    }
  }
  if (fmt === "inline_choice" && "before" in m.inline) {
    const re = /^\s*(\d+)\s*\/\s*(\d+)\s*$/;
    const a = re.exec(m.inline.before), b = re.exec(m.inline.after);
    if (a && b && (a[1] === b[1]) !== (a[2] === b[2])) {
      const sameTop = a[1] === b[1];
      const s = step({
        question: "Do these two fractions have the same **top** number or the same **bottom** number?", kind: "choice",
        accepted: sameTop ? ["top", "numerator"] : ["bottom", "denominator"],
        rejected: sameTop ? ["bottom", "denominator"] : ["top", "numerator"],
        hint: "Look at the two fractions one number at a time.",
        reveal: `They have the same ${sameTop ? "top" : "bottom"} number.`, praise: "Yes! ⭐",
        concept: sameTop ? "numerator" : "denominator",
      });
      const rule = sameTop
        ? "Same top number: the whole with MORE parts has SMALLER parts, so that fraction is smaller."
        : "Same bottom number: the parts are the same size, so more parts is bigger.";
      return lplan("Let's find the trick for comparing these two fractions.", [s], rule, "Now choose >, < or = and press **Submit answer**.");
    }
  }
  return null;
}

function lessonGuidance(problem) {
  const plan = lessonPlan(problem);
  if (plan) return plan;
  const g = generic(problem);
  if ([undefined, "none", "note"].includes(problem.graphic_spec.type)) {
    g.tieBack = "Read each part of the question again, and check every answer choice against it, one at a time.";
  }
  return g;
}

const LESSON_PHRASES = {
  strip: "the picture above — notice how many equal parts the whole is cut into, and which are shaded",
  pizza: "the circle above — notice how many equal parts it is cut into",
  numberline: "the number line above — notice how many equal jumps there are from 0 to 1",
  models: "the models above — check whether each one has EQUAL parts",
  note: "the picture described above",
  groups: "the picture above — count the groups, then look inside just one group",
  array: "the array above — notice the equal rows of dots",
  triangle: "the fact triangle above — the biggest number (the product) sits on top",
  tape: "the strip diagram above — the whole strip is the total, and each box is one equal part",
  eqboxes: "the equation boxes above",
  iotable: "the table above — notice how each input changes into its output",
};

export function buildGuidancePlan(problem) {
  const fmt = problem.metadata.format, type = problem.graphic_spec.type;
  try {
    if (problem.metadata.lesson_item) return lessonGuidance(problem);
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
  const m = problem.metadata;
  if (m.groups_task) {
    const t = m.groups_task;
    return t.mode === "share" ? `the ${t.total} ${t.noun} and the ${t.groups} ${t.container}s in the answer box`
      : `the ${t.total} ${t.noun} in the answer box — you'll make circles with ${t.size} in each`;
  }
  if (m.grid) return "the numbers in the table — look closely at the last digit of each one";
  if (m.lesson_item) return LESSON_PHRASES[type] || "the question above — read each number carefully";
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
  quotient: "The **quotient** is the answer to a division problem. In 12 ÷ 3 = 4, the quotient is 4.",
  divide: "To **divide** means to split a total into equal groups. 12 ÷ 3 can mean \"12 shared into 3 equal groups\" or \"how many groups of 3 are in 12\".",
  division: "**Division** splits a total into equal groups. It's the opposite of multiplication: 12 ÷ 3 = 4 because 3 × 4 = 12.",
  product: "The **product** is the answer to a multiplication problem. In 3 × 4 = 12, the product is 12.",
  factor: "A **factor** is a number you multiply. In 3 × 4 = 12, the factors are 3 and 4.",
  "equal groups": "**Equal groups** all have the same number of things in them — like 3 bags with 4 apples in every bag.",
  "fact family": "A **fact family** is a set of facts that use the same three numbers, like 3 × 4 = 12, 4 × 3 = 12, 12 ÷ 3 = 4 and 12 ÷ 4 = 3.",
  even: "An **even** number can be split into 2 equal groups with none left over. Its ones digit is 0, 2, 4, 6 or 8.",
  odd: "An **odd** number has 1 left over when you split it into 2 equal groups. Its ones digit is 1, 3, 5, 7 or 9.",
  array: "An **array** is things arranged in equal rows. 3 rows of 5 dots is 3 × 5 = 15.",
  rule: "A table's **rule** is what you do to every input to get its output, like \"add 6\" or \"multiply by 4\".",
  input: "The **input** is the number that goes in. The rule changes it into the **output**, the number that comes out.",
  output: "The **output** is the number that comes out after the rule is used on the input.",
  "strip diagram": "A **strip diagram** is a bar that stands for the total, cut into parts. For equal groups, every part is the same size.",
};

export function glossaryAnswer(question) {
  const q = question.toLowerCase();
  for (const [term, text] of Object.entries(GLOSSARY)) {
    if (new RegExp(`\\b${term}s?\\b`).test(q)) return text;
  }
  if (/\bpennies\b/.test(q)) return GLOSSARY.penny;
  return "Great question! Look closely at the picture — it holds all the clues you need. Let's take it one small step at a time.";
}
