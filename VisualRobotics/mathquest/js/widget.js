// Bridge to the animated STAAR answer widget (widget/staar.js, copied unchanged from
// visuallearning/math/ui/ by scripts/build_mathquest.py). In Colab the widget talks to Python through
// anywidget; here a small in-page model plays that part. item / solution payloads are a port of
// visuallearning/math/ui/staar_widget.py.

import { pairs, parseCollection, fmtMoney } from "./money.js?v=d03fc2bc7f";

export const FORMAT_LABELS = {
  number_entry: "Number entry", multiple_choice: "Multiple choice",
  multiselect: "Multiselect · select ALL that apply", drag_and_drop: "Drag and drop",
  fraction_entry: "Number entry · fraction", hot_spot: "Hot spot · click the slices", inline_choice: "Inline choice",
  equation: "Equation editor", match_grid: "Match table grid", graphing: "Graphing · plot points",
};

const G6_LABELS = {
  hot_spot: "Hot spot · click the picture", drag_and_drop: "Drag and drop", match_grid: "Match table grid",
  equation: "Equation editor", graphing: "Graphing · click to plot", inline_choice: "Inline choice",
  multiple_choice: "Multiple choice", multiselect: "Multiselect · select ALL that apply", number_entry: "Number entry",
};
const ENTRY_KEYS = {
  value: ["−", "/", "."], division: ["÷", "/"], factorization: ["×", "²", "³", "⁴", "⁵", "⁶"], pair: ["(", "−", ",", ")", "/", "."],
};

/** Keys, hint and placeholder for typed algebra (grade 9 items, graded by js/g9.js). */
function algebraEntry(e) {
  const vars = e.mode === "formula" ? [e.target, ...e.vars] : e.mode === "simplify" ? ["x", "y"] : [e.var];
  const keys = {
    simplify: [...vars, "^", "²", "³", "⁴", "⁵", "/", "(", ")"],
    equation: [...vars, "=", "−", "(", ")"],
    inequality: [...vars, "<", ">", "≤", "≥", "−"],
    formula: [...vars, "=", "/", "(", ")", "−", "^", ...(/π/.test(e.want) ? ["π"] : [])],
  }[e.mode];
  const note = {
    simplify: `Type the simplified expression. For exponents use ^ (x^10) or the ² ³ keys${e.positive ? "; use only positive exponents, like 6x^4/y^5" : ""}.`,
    equation: `Type an equation using ${e.var}, like 45 + 30${e.var} = 150. Any equivalent equation counts.`,
    inequality: `Type the solved inequality with ${e.var} first, like ${e.var} > −2. Use ≤ (or <=) and ≥ (or >=).`,
    formula: `Start with ${e.target} = and type the rest. Any equivalent form counts.`,
  }[e.mode];
  const placeholder = { simplify: "e.g. 6x^4/y^5", equation: `e.g. 45 + 30${e.var} = 150`, inequality: `e.g. ${e.var} > −2`, formula: `${e.target} = …` }[e.mode];
  return { kind: "algebra", mode: e.mode, keys, note, placeholder, money: false };
}

/** Grade 6 items (tools/build_grade6.py): the picture spec goes to the widget as it is. */
function g6Payload(problem) {
  const m = problem.metadata, fmt = m.format, spec = problem.graphic_spec;
  const data = { format: fmt, format_label: G6_LABELS[fmt] || fmt, picture: null, g6: true };
  if (spec && spec.type && spec.type !== "none") data.picture = { ...spec, kind: spec.type, g6: true };
  if (fmt === "multiple_choice" || fmt === "multiselect") {
    data.options = m.options.map((o) => ({ letter: o.letter, text: o.text, parts: [], ...(o.pic ? { pic: { ...o.pic, kind: o.pic.type, g6: true } } : {}) }));
  }
  if (fmt === "inline_choice") data.inline = { ...m.inline };
  if (fmt === "match_grid") {
    data.grid = { rows: [...m.grid.rows], columns: [...m.grid.columns], multi: !!m.grid.multi };
    if (m.grid.multi) data.format_label = "Match table grid · select every set";
  }
  if (fmt === "hot_spot") {
    data.picks = { multi: !!m.picks.multi, noun: m.picks.noun, names: m.picks.names || null };
    data.format_label = `Hot spot · click ${m.picks.multi ? "ALL that apply" : `the ${m.picks.noun}`}`;
  }
  if (fmt === "graphing") data.plot = { count: m.plot.points.length };
  if (fmt === "equation" || fmt === "number_entry") {
    data.entry = m.entry.kind === "algebra" ? algebraEntry(m.entry)
      : { kind: m.entry.kind, keys: ENTRY_KEYS[m.entry.kind] || ENTRY_KEYS.value, money: !!m.entry.money, percent: !!m.entry.percent };
  }
  if (fmt === "drag_and_drop") {
    const p = m.place;
    let targets = p.targets;
    if (targets === "ticks") targets = Array.from({ length: spec.n + 1 }, (_, t) => ({ id: `t${t}`, label: `tick ${t}`, cap: 1, where: "picture" }));
    if (targets === "balances") targets = spec.rows.map((r) => ({ id: `r${r.row}`, label: `Row ${r.row} balance`, cap: 1, where: "picture" }));
    data.place = { chips: [...p.chips], targets, reuse: !!p.reuse, row: !!p.row, wide: !!p.wide };
    data.format_label = p.reuse ? "Drag and drop · tiles can be used again" : "Drag and drop";
  }
  return data;
}

function g6Solution(problem) {
  const m = problem.metadata;
  switch (m.format) {
    case "multiple_choice":
    case "multiselect": return { letters: [...m.correct] };
    case "inline_choice": return Array.isArray(m.inline_answer) ? { symbols: [...m.inline_answer] } : { symbol: m.inline_answer };
    case "match_grid": return { g6: { grid: m.grid.answer.map((a) => (Array.isArray(a) ? a : [a])) } };
    case "hot_spot": return { g6: { picks: [...m.picks.answer] } };
    case "graphing": return { g6: { points: m.plot.points } };
    case "drag_and_drop": return { g6: { place: m.place.answer } };
    case "equation":
    case "number_entry": return { equation: String(m.answer_text || problem.correct_answer).replace(/\s*\(or .*\)$/, "") };
    default: return {};
  }
}
const LESSON_PICTURES = {
  strip: ["strips", "noun"], numberline: ["parts", "points", "boxes", "bracket", "second"], models: ["models"], note: ["text"],
  groups: ["total", "groups", "noun", "emoji"], array: ["rows", "cols"], triangle: ["top", "left", "right"],
  tape: ["parts", "boxes"], eqboxes: ["op", "boxes"], iotable: ["rows", "boxes"],
};

/** The anywidget-style model the widget's render() expects: get / set / save_changes / on / off. */
export class WidgetModel {
  constructor(state) {
    this.state = { response: "", submit_count: 0, next_count: 0, feedback: {}, highlight: {}, solution: {}, enabled: true, ...state };
    this.handlers = {};
  }
  get(key) { return this.state[key]; }
  set(key, value) {
    this.state[key] = value;
    (this.handlers[`change:${key}`] || []).slice().forEach((fn) => fn({ name: key, new: value }));
  }
  save_changes() {}
  on(event, fn) { (this.handlers[event] = this.handlers[event] || []).push(fn); }
  off(event, fn) { this.handlers[event] = (this.handlers[event] || []).filter((f) => f !== fn); }
}

/** What the widget needs to draw the question. Multiselect groups get coin pictures in practice only. */
export function itemPayload(problem) {
  if (problem.metadata.g6) return g6Payload(problem);
  const m = problem.metadata, fmt = m.format, spec = problem.graphic_spec;
  const data = { format: fmt, format_label: FORMAT_LABELS[fmt] || fmt, picture: null };
  if (spec.type === "money") data.picture = { kind: "money", pairs: pairs(spec.counts) };
  else if (spec.type === "pizza") data.picture = { kind: "pizza", d: spec.slices, shaded: spec.shaded || [] };
  else if (spec.type === "chocolate_bar") {
    const names = m.names || spec.names;
    data.picture = { kind: "bars", bars: spec.bars.map((b, i) => ({ name: names[i], d: b.cols, eaten: (b.eaten || []).length })) };
  } else if (LESSON_PICTURES[spec.type]) {
    data.picture = { kind: spec.type };
    for (const k of LESSON_PICTURES[spec.type]) if (k in spec) data.picture[k] = spec[k];
  }
  if (fmt === "hot_spot") {
    data.hot = "target_tick" in m ? "tick" : "pick" in m ? "pick" : "shade";
    data.format_label = { tick: "Hot spot · click a point", pick: "Hot spot · click a model",
      shade: spec.type === "pizza" ? "Hot spot · click the slices" : "Hot spot · click the parts" }[data.hot];
  }
  if (fmt === "number_entry" && "answer_number" in m) data.whole = true;
  if (fmt === "inline_choice") data.inline = { ...m.inline };
  if (fmt === "multiple_choice" || fmt === "multiselect") {
    data.options = m.options.map((o) => ({
      letter: o.letter, text: o.text,
      parts: fmt === "multiselect" && !m.mastery ? pairs(parseCollection(o.text)) : [],
    }));
  }
  if (fmt === "equation" && m.eq) data.eq = { keys: ["×", "÷", "="], letter: m.eq.unknown };
  if (fmt === "match_grid") data.grid = { rows: [...m.grid.rows], columns: [...m.grid.columns] };
  if (fmt === "drag_and_drop" && m.groups_task) {
    data.groups = { ...m.groups_task };
    data.format_label = "Drag and drop · equal groups";
  } else if (fmt === "drag_and_drop" && m.label_tiles) {
    data.tiles = [...m.label_tiles];
    data.boxes = (spec.boxes || []).map((b) => b.label);
    data.format_label = spec.type === "numberline" ? "Drag and drop · fractions" : "Drag and drop · numbers";
  } else if (fmt === "drag_and_drop") data.tiles = [...m.tiles];
  return data;
}

/** Shown in the widget when the answer is revealed. */
export function solutionPayload(problem) {
  if (problem.metadata.g6) return g6Solution(problem);
  const m = problem.metadata;
  switch (m.format) {
    case "multiple_choice":
    case "multiselect": return { letters: [...m.correct] };
    case "number_entry": return "answer_number" in m ? { number: String(m.answer_number) } : { amount: fmtMoney(m.answer_cents) };
    case "equation": return { equation: m.answer_equation };
    case "drag_and_drop":
      if (m.groups_task) {
        const t = m.groups_task;
        return { groups: t.mode === "share" ? Array(t.groups).fill(t.total / t.groups) : Array(t.total / t.size).fill(t.size) };
      }
      return m.answer_labels ? { labels: { ...m.answer_labels } } : { counts: pairs(m.answer_counts) };
    case "match_grid": return { grid: [...m.grid.answer] };
    case "fraction_entry": return { fraction: m.answer_fraction };
    case "hot_spot":
      if ("target_tick" in m) return { tick: m.target_tick };
      if ("pick" in m) return { pick: m.pick };
      return { shade: m.shade_count };
    case "inline_choice": return Array.isArray(m.inline_answer) ? { symbols: [...m.inline_answer] } : { symbol: m.inline_answer };
    default: return {};
  }
}
