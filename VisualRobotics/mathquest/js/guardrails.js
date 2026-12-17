// Stops Gemini from giving away the final answer, or the answer to the guidance step the student is on.
// JavaScript port of visuallearning/math/llm/guardrails.py (the STAAR item formats).

import { fmtMoney } from "./money.js?v=6813234d28";

const INT_TO_WORD = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven",
  "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const VERDICT = "(more|most|bigger|larger|greater|higher|answer|correct|right|wins?|winner)";
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function finalAnswerLeaked(text, problem) {
  const t = text.toLowerCase();
  const m = problem.metadata;
  const keys = [String(problem.correct_answer).toLowerCase()];
  if (m.answer_cents != null) keys.push(fmtMoney(m.answer_cents).toLowerCase());
  if ((m.format === "multiple_choice" || m.format === "multiselect") && (m.correct || []).length) {
    const re = new RegExp(`\\b(answer|choose|pick|select|correct)\\b[^.?!]*\\b(${m.correct.join("|")})\\b`);
    if (re.test(text)) return true;
  }
  if (keys.some((k) => k && t.includes(k))) return true;
  const frac = /^(\d+)\/(\d+)$/.exec(String(problem.correct_answer).trim()) || (m.answer_fraction && /^(\d+)\/(\d+)$/.exec(m.answer_fraction));
  if (frac) return new RegExp(`\\b${frac[1]}\\s*(/|out of|over)\\s*${frac[2]}\\b`).test(t);
  // Name answers appear in the question itself, so only block a verdict sentence.
  const form = String(problem.correct_answer).toLowerCase();
  if (!/\d/.test(form)) {
    for (const sentence of t.split(/[.!?\n]/)) {
      if (new RegExp(`\\b${escRe(form)}\\b`).test(sentence) && new RegExp(`\\b${VERDICT}\\b`).test(sentence)) return true;
    }
  }
  return false;
}

export function stepAnswerLeaked(text, numbers) {
  const t = text.toLowerCase();
  return numbers.some((n) => new RegExp(`(?<![\\d/.])${n}(?![\\d/.])`).test(t)
    || (INT_TO_WORD[n] && new RegExp(`\\b${INT_TO_WORD[n]}\\b`).test(t)));
}

/** Returns the reply if it's safe, otherwise the fallback (the built-in hint). */
export function verifyTutorOutput(text, problem, { numbers = [], strings = [], fallback }) {
  const def = fallback || "Take another close look at the picture above. What do you notice?";
  if (!text || !text.trim()) return def;
  if (finalAnswerLeaked(text, problem)) return def;
  if (numbers.length && stepAnswerLeaked(text, numbers)) return def;
  if (strings.some((s) => text.toLowerCase().includes(s.toLowerCase()))) return def;
  return text.trim();
}
