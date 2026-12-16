// Bridge to the animated STAAR answer widget (widget/staar.js, copied unchanged from
// visuallearning/math/ui/ by scripts/build_mathquest.py). In Colab the widget talks to Python through
// anywidget; here a small in-page model plays that part. item / solution payloads are a port of
// visuallearning/math/ui/staar_widget.py.

import { pairs, parseCollection, fmtMoney } from "./money.js";

export const FORMAT_LABELS = {
  number_entry: "Number entry", multiple_choice: "Multiple choice",
  multiselect: "Multiselect · select ALL that apply", drag_and_drop: "Drag and drop",
  fraction_entry: "Number entry · fraction", hot_spot: "Hot spot · click the slices", inline_choice: "Inline choice",
  equation: "Equation editor", match_grid: "Match table grid",
};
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
