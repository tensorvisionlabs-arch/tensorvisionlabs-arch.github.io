// Bridge to the animated STAAR answer widget (widget/staar.js, copied unchanged from
// visuallearning/math/ui/ by scripts/build_mathquest.py). In Colab the widget talks to Python through
// anywidget; here a small in-page model plays that part. item / solution payloads are a port of
// visuallearning/math/ui/staar_widget.py.

import { pairs, parseCollection, fmtMoney } from "./money.js";

export const FORMAT_LABELS = {
  number_entry: "Number entry", multiple_choice: "Multiple choice",
  multiselect: "Multiselect · select ALL that apply", drag_and_drop: "Drag and drop",
  fraction_entry: "Number entry · fraction", hot_spot: "Hot spot · click the slices", inline_choice: "Inline choice",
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
  }
  if (fmt === "inline_choice") data.inline = { ...m.inline };
  if (fmt === "multiple_choice" || fmt === "multiselect") {
    data.options = m.options.map((o) => ({
      letter: o.letter, text: o.text,
      parts: fmt === "multiselect" && !m.mastery ? pairs(parseCollection(o.text)) : [],
    }));
  }
  if (fmt === "drag_and_drop") data.tiles = [...m.tiles];
  return data;
}

/** Shown in the widget when the answer is revealed. */
export function solutionPayload(problem) {
  const m = problem.metadata;
  switch (m.format) {
    case "multiple_choice":
    case "multiselect": return { letters: [...m.correct] };
    case "number_entry": return { amount: fmtMoney(m.answer_cents) };
    case "drag_and_drop": return { counts: pairs(m.answer_counts) };
    case "fraction_entry": return { fraction: m.answer_fraction };
    case "hot_spot": return { shade: m.shade_count };
    case "inline_choice": return { symbol: m.inline_answer };
    default: return {};
  }
}
