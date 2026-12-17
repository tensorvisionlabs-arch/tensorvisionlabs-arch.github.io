// The conversational tutor for one problem, and the mastery rules across problems.
// JavaScript port of visuallearning/math/llm/tutor.py and the streak / Mastery Check / level rules from
// ui/portal.py. With a logged-in Gemini tutor (llm.js) the hints and answers to questions come from
// Gemini, checked by the guardrails; otherwise, or when Gemini fails, the built-in hints and glossary.
// The methods that can ask Gemini are async.
//
// Lesson flow: greet -> look at the picture -> read the question -> [Try it now | Guide me]
//   -> direct answer (right: celebrate, wrong: guidance) -> guidance sub-questions -> tie back -> final answer.
//   After MAX_GUIDANCE_ROUNDS wrong final answers the worked answer is shown and a similar problem follows.
// Mastery mode: no hints and no picture for fractions, MASTERY_CHECK_ATTEMPTS tries.

import { gradeItem, displayResponse, isItem, parseFraction, stripFiller, optionLetterFromText } from "./grading.js?v=6813234d28";
import { buildGuidancePlan, checkStepAnswer, looksLikeStepAnswer, graphicPhrase, glossaryAnswer } from "./guidance.js?v=6813234d28";
import { parseMoney, fmtMoney } from "./money.js?v=6813234d28";
import { verifyTutorOutput } from "./guardrails.js?v=6813234d28";

// Same settings as visuallearning/math/config.py
export const CONFIG = {
  STREAK_UP: 3,              // correct in a row (first try, no guidance) that unlocks a Mastery Check
  MAX_HINTS_PER_STEP: 3,     // wrong tries on one guidance step before the tutor walks through it
  MAX_GUIDANCE_ROUNDS: 2,
  MASTERY_CHECK_ATTEMPTS: 1,
  POINTS: { independent: 10, guided: 5, revealed: 0, mastery_pass: 25, mastery_fail: 0 },
};
export const LEVEL_NAMES = { 1: "Easy", 2: "Medium", 3: "Hard" };

const CONGRATS = ["🎉 Woohoo! That's correct!", "🌟 You got it! Amazing work!", "🏅 Yes! That's exactly right!", "🎊 Correct! You're a math star!"];
const ENCOURAGE = ["Good try!", "Nice effort!", "Not quite yet — but you're thinking!", "Almost! Let's look again."];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

const QUESTION_START = /^(what|why|how|who|where|when|which|can|could|would|is|are|does|do|explain|tell me|wait|huh|i don'?t understand|i'?m confused|confused|what'?s|whats)\b/i;
const IDK = /^(idk|i don'?t know|dunno|no idea|not sure|i'?m not sure|\?+)$/i;
const GUIDE_WORDS = /\b(guide|guidance|help|hint|step|steps|show me)\b/i;

const SAFE_FALLBACK = "Look at the picture and find the numbers from the question in it.";

export const Phase = { CHOOSING: "choosing", DIRECT: "direct", GUIDANCE: "guidance", FINAL: "final", MASTERY: "mastery", SOLVED: "solved" };

export class Tutor {
  /** mode: "practice" or "mastery". */
  /** llm: optional {ask(history, prompt)} that returns Gemini's reply or null (see llm.js). */
  constructor(problem, { topicTitle, level, mode = "practice", streak = 0, firstInLevel = true, llm = null }) {
    Object.assign(this, { problem, topicTitle, level, mode, streak, firstInLevel, llm });
    this.chatHistory = [];
    this.plan = buildGuidancePlan(problem);
    this.phase = Phase.CHOOSING;
    this.stepIndex = 0;
    this.stepMisses = 0;
    this.guidanceRounds = 0;
    this.usedGuidance = false;
    this.masteryAttempts = 0;
    this.outcome = null;
    this.lastResult = null;
  }

  // ------------------------------------------------------------------ public API
  start() {
    if (this.mode === "mastery") {
      this.phase = Phase.MASTERY;
      const textOnly = this.problem.graphic_spec.type === "text_only";
      const how = textOnly
        ? "there's **no picture** this time, and I can't give hints. Read the question above carefully — you can draw your own picture on scratch paper!"
        : "there are **no hints and no step-by-step help** on this one. Read everything carefully!";
      return this.turn([
        `🏆 ${CONFIG.STREAK_UP} in a row on your own — amazing! Time for a **Mastery Check**.`,
        `📝 Just like on the STAAR test, ${how}`,
        "Use the answer box above whenever you're ready. You've got this! 💪",
      ]);
    }
    let msgs;
    if (this.firstInLevel) {
      msgs = [`👋 Welcome to **Level ${this.level}** of ${this.topicTitle}! I'm so glad you're here.`,
        `🎯 Get **${CONFIG.STREAK_UP} in a row** right on your first try (without guidance) to unlock the Mastery Check.`];
    } else {
      msgs = ["➡️ Here's your next problem!"];
      if (this.streak) msgs.push(`⭐ Streak: **${this.streak}/${CONFIG.STREAK_UP}**. Get this one on your first try, without guidance, to keep it going!`);
    }
    msgs.push(
      `👀 First, take a good look at ${graphicPhrase(this.problem)}.`,
      "📖 Now read the question at the top carefully.",
      "🤔 Do you want to **try answering right now**, or would you like me to **guide you step by step**? Click a button below (or just use the answer box).",
    );
    return this.turn(msgs, true);
  }

  /** choice: "try" or "guide" (the two buttons). */
  async choose(choice) {
    if (this.phase !== Phase.CHOOSING) return this.turn([]);
    if (choice === "guide") return await this.enterGuidance(["🧭 Great choice — let's work through it together!"]);
    this.phase = Phase.DIRECT;
    return this.turn(["✏️ Awesome, go for it! Use the answer box above and press **Submit answer**."]);
  }

  /** An answer from the answer box. Never treated as a question. */
  async submitAnswer(raw) {
    this.chatHistory.push({ role: "user", text: this.echo(raw) });
    if (this.phase === Phase.SOLVED) return this.turn(["You already finished this one! 🎉"]);
    if (this.phase === Phase.MASTERY) return this.gradeMastery(raw);
    if (this.phase === Phase.CHOOSING) this.phase = Phase.DIRECT;
    if (this.phase === Phase.GUIDANCE) {
      if (gradeItem(this.problem, raw).isCorrect) return await this.gradeBigAnswer(raw);
      this.lastResult = "hint";
      return this.turn(["Good thinking ahead! Let's finish the small parts first — they'll help you check it.", this.plan.steps[this.stepIndex].question]);
    }
    return await this.gradeBigAnswer(raw);
  }

  /** Something the student typed in the chat: an answer to a guidance step, a question, or "I don't know". */
  async handleInput(text) {
    text = text.trim();
    if (!text) return this.turn([]);
    this.chatHistory.push({ role: "user", text });
    if (this.phase === Phase.SOLVED) return this.turn(["You already finished this one! 🎉 Press **Next problem** when you're ready."]);

    if (this.phase === Phase.MASTERY) {
      if (this.isQuestion(text) && !this.looksLikeFinalAnswer(text)) {
        return this.turn(["🤫 This is a test-style question, so no hints this time — but I believe in you! Read the question again slowly and picture it in your head.",
          `**${this.problem.prompt}**`]);
      }
      return this.gradeMastery(text);
    }
    if (this.phase === Phase.CHOOSING) {
      if (GUIDE_WORDS.test(text) && !this.looksLikeFinalAnswer(text)) return await this.enterGuidance(["🧭 Sure — let's work through it together!"]);
      if (this.isQuestion(text)) return await this.answerQuestion(text, "When you're ready, click **Try it now** or **Guide me**.", true);
      this.phase = Phase.DIRECT;
      return await this.gradeBigAnswer(text);
    }
    if (this.phase === Phase.DIRECT || this.phase === Phase.FINAL) {
      if (this.isQuestion(text) && !this.looksLikeFinalAnswer(text)) return await this.answerQuestion(text, this.pendingPrompt());
      return await this.gradeBigAnswer(text);
    }
    // guidance
    const step = this.plan.steps[this.stepIndex];
    if (IDK.test(text)) return await this.stepMiss(step, text, true);
    if (this.isQuestion(text) && !looksLikeStepAnswer(step, text)) return await this.answerQuestion(text, step.question);
    if (checkStepAnswer(step, text)) return this.stepHit(step);
    if (!looksLikeStepAnswer(step, text) && this.looksLikeFinalAnswer(text)) {
      if (gradeItem(this.problem, text).isCorrect) return await this.gradeBigAnswer(text);
      return this.turn(["Good thinking ahead! Let's finish the small parts first so we can check it.", step.question]);
    }
    return await this.stepMiss(step, text);
  }

  /** What the student's answer-box submission looks like in the chat. */
  echo(raw) {
    return isItem(this.problem) ? displayResponse(this.problem, raw) : raw;
  }

  // ------------------------------------------------------------------ flow helpers
  turn(messages, buttons = false) {
    const result = this.lastResult;
    this.lastResult = null;
    for (const text of messages) this.chatHistory.push({ role: "model", text });
    const step = this.phase === Phase.GUIDANCE ? this.plan.steps[this.stepIndex] : null;
    return {
      messages, showChoiceButtons: buttons, phase: this.phase,
      solved: this.phase === Phase.SOLVED, outcome: this.phase === Phase.SOLVED ? this.outcome : null,
      answerEnabled: this.phase !== Phase.SOLVED, lastResult: result, focus: step ? { ...step.focus } : {},
    };
  }

  pendingPrompt() {
    if (this.phase === Phase.GUIDANCE) return this.plan.steps[this.stepIndex].question;
    if (this.phase === Phase.FINAL) return this.plan.finalQuestion;
    return `Whenever you're ready, answer: **${this.problem.prompt}**`;
  }

  reminder() {
    return `💬 Remember: if anything is confusing, you can ask me a question anytime — like ${this.plan.helpExamples}`;
  }

  async enterGuidance(lead) {
    this.usedGuidance = true;
    this.guidanceRounds += 1;
    this.stepIndex = 0;
    this.stepMisses = 0;
    const msgs = [...lead];
    if (!this.plan.steps.length) {
      this.phase = Phase.FINAL;
      msgs.push(this.plan.intro, this.reminder(), await this.bigProblemHint(), this.plan.finalQuestion);
      return this.turn(msgs);
    }
    this.phase = Phase.GUIDANCE;
    msgs.push(this.guidanceRounds === 1 ? this.plan.intro : "Let's go back through the smaller parts one more time — slowly. 🐢");
    msgs.push(this.reminder(), this.plan.steps[0].question);
    return this.turn(msgs);
  }

  advanceStep(msgs) {
    this.stepIndex += 1;
    this.stepMisses = 0;
    if (this.stepIndex < this.plan.steps.length) msgs.push(this.plan.steps[this.stepIndex].question);
    else {
      this.phase = Phase.FINAL;
      msgs.push(this.plan.tieBack, this.plan.finalQuestion);
    }
    return this.turn(msgs);
  }

  stepHit(step) {
    const msgs = [step.praise];
    if (this.stepIndex + 1 >= this.plan.steps.length) msgs.push("🧩 You solved all the smaller parts!");
    return this.advanceStep(msgs);
  }

  async stepMiss(step, studentText, idk = false) {
    this.stepMisses += 1;
    if (this.stepMisses >= CONFIG.MAX_HINTS_PER_STEP) {
      return this.advanceStep(["No worries — let's figure this part out together.", step.reveal]);
    }
    const lead = idk ? "That's okay — let's think about it." : pick(ENCOURAGE);
    return this.turn([`${lead} ${await this.stepHint(step, studentText)}`, step.question]);
  }

  explanation() {
    const e = this.problem.metadata.explanation;
    return e ? [`📘 ${e}`] : [];
  }

  async gradeBigAnswer(raw) {
    const grade = gradeItem(this.problem, raw);
    if (grade.errorPattern === "format_hint") {
      this.lastResult = "hint";
      return this.turn([`✏️ ${grade.feedback}`]);
    }
    this.lastResult = grade.isCorrect ? "correct" : "wrong";
    if (grade.isCorrect) {
      this.phase = Phase.SOLVED;
      this.outcome = this.usedGuidance ? "guided" : "independent";
      return this.turn([`${pick(CONGRATS)} The answer is **${this.problem.correct_answer}**.`,
        this.outcome === "independent" ? "You did it all on your own! ⭐"
          : "Great job working through the steps! (Problems solved with guidance don't count toward your streak.)"]);
    }
    if (this.phase === Phase.FINAL && this.guidanceRounds >= CONFIG.MAX_GUIDANCE_ROUNDS) {
      this.phase = Phase.SOLVED;
      this.outcome = "revealed";
      this.lastResult = "revealed";
      return this.turn(["That was a tricky one — let's look at the answer together. 🤝", this.plan.tieBack,
        `The answer is **${this.problem.correct_answer}**.`, ...this.explanation(),
        "Now let's try a similar problem so you can use what you just learned!"]);
    }
    const lead = [this.phase === Phase.DIRECT ? "Not quite — and that's totally okay! Mistakes help our brains grow. 🌱"
      : "Hmm, not quite yet. You're getting closer! 💪"];
    if (grade.feedback) lead.push(grade.feedback);
    return await this.enterGuidance(lead);
  }

  gradeMastery(raw) {
    const grade = gradeItem(this.problem, raw);
    if (grade.errorPattern === "format_hint") {
      this.lastResult = "hint";
      return this.turn([`✏️ ${grade.feedback}`]);
    }
    this.masteryAttempts += 1;
    this.lastResult = grade.isCorrect ? "correct" : "wrong";
    if (grade.isCorrect) {
      this.phase = Phase.SOLVED;
      this.outcome = "mastery_pass";
      const how = this.problem.graphic_spec.type === "text_only" ? "without a picture" : "without any hints";
      return this.turn([`🏆 **Mastery Check passed!** The answer is **${this.problem.correct_answer}** — and you solved it ${how}, just like on the real test!`]);
    }
    if (this.masteryAttempts < CONFIG.MASTERY_CHECK_ATTEMPTS) {
      const left = CONFIG.MASTERY_CHECK_ATTEMPTS - this.masteryAttempts;
      return this.turn([`Not quite. You have **${left}** more ${left === 1 ? "try" : "tries"} — read it once more.`]);
    }
    this.phase = Phase.SOLVED;
    this.outcome = "mastery_fail";
    this.lastResult = "revealed";
    return this.turn([`Not quite this time. The answer was **${this.problem.correct_answer}**.`, ...this.explanation(),
      "No worries! Let's practice a few more with pictures, then you'll get another Mastery Check. 🌱"]);
  }

  // ------------------------------------------------------------------ Gemini-backed helpers (built-in fallbacks)
  contextBlock() {
    const stepQ = this.phase === Phase.GUIDANCE && this.plan.steps.length ? this.plan.steps[this.stepIndex].question : "(none)";
    return `[PROBLEM] ${this.problem.prompt}\n[PICTURE] ${graphicPhrase(this.problem)}\n[CURRENT SUB-QUESTION] ${stepQ}`;
  }

  /** Numbers and amounts Gemini must not say: the answer to the current guidance step. */
  forbidden() {
    if (this.phase !== Phase.GUIDANCE || !this.plan.steps.length) return { numbers: [], strings: [] };
    const step = this.plan.steps[this.stepIndex];
    if (step.kind === "num" && step.value != null) {
      const shown = String(step.show || step.value);
      const whole = /^-?\d+$/.test(String(step.value)) ? [Math.abs(parseInt(step.value, 10))] : [];
      return { numbers: whole, strings: [shown, shown.replace("−", "-"), String(step.value)].filter((x) => x.length > 1 || !whole.length) };
    }
    if (step.kind === "money" && step.value != null) {
      const v = step.value;
      const strings = [fmtMoney(v), `${v}¢`, `${v} cents`];
      if (v % 100 === 0) strings.push(`$${v / 100}`, `${v / 100} dollars`);
      return { numbers: [], strings };
    }
    return { numbers: step.value != null ? [step.value] : [], strings: [] };
  }

  /** Gemini's reply to this prompt after the guardrails, or the built-in fallback. */
  async llmSay(prompt, fallback, { stepRules = true } = {}) {
    if (!this.llm) return fallback;
    const raw = await this.llm.ask(this.chatHistory.slice(-12), prompt);
    if (!raw) return fallback;
    const rules = stepRules ? this.forbidden() : { numbers: [], strings: [] };
    return verifyTutorOutput(raw, this.problem, { ...rules, fallback });
  }

  async answerQuestion(question, reprompt, buttons = false) {
    const text = await this.llmSay(`${this.contextBlock()}\n\nThe student asked: "${question}"\nAnswer their question simply in 1-3 sentences. Do not give away any answer.`,
      glossaryAnswer(question));
    return this.turn([`💡 ${text}`, reprompt], buttons);
  }

  async stepHint(step, studentText) {
    return this.llmSay(`${this.contextBlock()}\n[CONCEPT] ${step.concept}\nThe student answered the sub-question with: "${studentText}" (that is not right).\nGive ONE short, friendly hint that helps them find it themselves. Do not reveal the number.`,
      step.hint);
  }

  async bigProblemHint() {
    return this.llmSay(`${this.contextBlock()}\nGive one short Socratic hint for the whole problem without the answer.`, SAFE_FALLBACK, { stepRules: false });
  }

  // ------------------------------------------------------------------ input classification
  isQuestion(text) {
    const t = text.trim().toLowerCase();
    if (IDK.test(t)) return false;
    return t.endsWith("?") || QUESTION_START.test(t);
  }

  looksLikeFinalAnswer(text) {
    const fmt = this.problem.metadata.format;
    if (fmt === "number_entry") return parseMoney(text)[0] !== null;
    if (fmt === "multiple_choice" || fmt === "multiselect") {
      return /^\s*([A-Ea-e])(\s*(,|and)\s*[A-Ea-e])*\s*[.!?]?\s*$/.test(text) || optionLetterFromText(this.problem, text).length > 0;
    }
    if (fmt === "fraction_entry") return parseFraction(stripFiller(text)) !== null && text.includes("/");
    if (fmt === "inline_choice") return text.startsWith("inline:") || [">", "<", "="].includes(text.trim());
    if (fmt === "hot_spot") return text.startsWith("slices:");
    return text.startsWith("wallet:");
  }
}

/**
 * Mastery rules across problems (ui/portal.py advance_to_next_problem):
 * STREAK_UP independent solves in a row -> Mastery Check -> pass = next level.
 * Returns the new progress and any divider lines for the chat.
 */
export function applyOutcome(progress, outcome, maxLevel) {
  const p = { ...progress, score: progress.score + (CONFIG.POINTS[outcome] || 0), firstInLevel: false };
  const notes = [];
  if (outcome === "independent") {
    p.streak += 1;
    p.mode = p.streak >= CONFIG.STREAK_UP ? "mastery" : "practice";
    if (p.mode === "mastery") notes.push({ kind: "divider", text: `⭐⭐⭐ ${CONFIG.STREAK_UP} in a row! Mastery Check unlocked` });
  } else if (outcome === "mastery_pass") {
    p.streak = 0;
    p.mode = "practice";
    if (p.level < maxLevel) {
      p.level += 1;
      p.firstInLevel = true;
      notes.push({ kind: "divider", text: `🚀 Level ${p.level} unlocked! Score: ${p.score}` });
    } else {
      p.mastered = true;
      notes.push({ kind: "tutor", text: "🏆 Outstanding! You've mastered every level of this topic! Here's more practice to keep your skills sharp." });
      notes.push({ kind: "divider", text: `Topic mastered — Score: ${p.score}` });
    }
  } else {
    if (p.streak) notes.push({ kind: "divider", text: "Streak reset — let's build it back up!" });
    p.streak = 0;
    p.mode = "practice";
  }
  return { progress: p, notes };
}
