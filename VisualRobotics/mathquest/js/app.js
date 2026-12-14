// MathQuest web page: React (vendored UMD build, no build step) with htm templates instead of JSX.
// Same lesson as the Colab portal (visuallearning/math/ui/portal.py): topic picker, question, animated
// STAAR answer widget, tutor chat with "Try it now" / "Guide me", streaks, Mastery Checks and levels.
// Everything runs in the browser. Nothing is stored or sent anywhere.

import { makeTopics } from "./topics.js";
import { Tutor, applyOutcome, CONFIG, LEVEL_NAMES } from "./tutor.js";
import { WidgetModel, itemPayload, solutionPayload, FORMAT_LABELS } from "./widget.js";

const { useState, useRef, useEffect, useCallback } = React;
const html = htm.bind(React.createElement);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const md = (text) => esc(text)
  .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
  .replace(/(^|[^*])\*(?!\s)(.+?)(?<!\s)\*(?!\*)/g, "$1<i>$2</i>")
  .replace(/\n/g, "<br>");
const plain = (text) => String(text).replace(/\*\*?(.+?)\*\*?/g, "$1");

const newProgress = () => ({ level: 1, streak: 0, score: 0, mode: "practice", firstInLevel: true, mastered: false });

// ------------------------------------------------------------------ STAAR widget host
function StaarItem({ problem, model, render }) {
  const host = useRef(null);
  useEffect(() => {
    host.current.innerHTML = "";
    const cleanup = render({ model, el: host.current });
    return () => { if (typeof cleanup === "function") cleanup(); };
  }, [problem, model, render]);
  return html`<div class="staar-host" ref=${host}></div>`;
}

// ------------------------------------------------------------------ chat
function Chat({ log, showChoices, onChoice, onSend, disabled }) {
  const [text, setText] = useState("");
  const box = useRef(null);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [log.length, showChoices]);
  const send = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text);
    setText("");
  };
  return html`
    <section class="chat" aria-label="Tutor chat">
      <div class="chat-log" aria-live="polite" ref=${box}>
        ${log.map((m, i) => m.kind === "divider"
          ? html`<div key=${i} class="divider">── ${m.text} ──</div>`
          : html`<div key=${i} class=${`bubble ${m.kind}`}>
              ${m.kind === "tutor" ? html`<span class="who" aria-hidden="true">🤖</span>` : null}
              <span dangerouslySetInnerHTML=${{ __html: md(m.text) }}></span></div>`)}
      </div>
      ${showChoices ? html`<div class="choices">
        <button class="btn primary" onClick=${() => onChoice("try")}>✏️ Try it now</button>
        <button class="btn" onClick=${() => onChoice("guide")}>🧭 Guide me</button></div>` : null}
      <form class="chat-input" onSubmit=${send}>
        <input value=${text} onInput=${(e) => setText(e.target.value)} disabled=${disabled}
          placeholder="Type an answer to the tutor, or ask a question…" aria-label="Message the tutor" maxlength="200" />
        <button class="btn primary" type="submit" disabled=${disabled}>Send</button>
      </form>
    </section>`;
}

// ------------------------------------------------------------------ practice screen
function Practice({ topic, render, progressRef, onBack }) {
  const [progress, setProgress] = useState(() => progressRef.current[topic.id] || newProgress());
  const [problem, setProblem] = useState(null);
  const [log, setLog] = useState([]);
  const [showChoices, setShowChoices] = useState(false);
  const [solved, setSolved] = useState(false);
  const tutorRef = useRef(null);
  const modelRef = useRef(null);
  const nonce = useRef(0);
  const pending = useRef(null);
  const progressNow = useRef(progress);

  const say = (entries) => setLog((l) => [...l, ...entries]);

  // Mirror the tutor's turn in the chat and the animated widget (portal.py update_rich_widget).
  const applyTurn = useCallback((turn) => {
    say(turn.messages.map((text) => ({ kind: "tutor", text })));
    setShowChoices(turn.showChoiceButtons);
    const w = modelRef.current;
    const n = ++nonce.current;
    w.set("highlight", Object.keys(turn.focus).length ? { ...turn.focus, nonce: n } : {});
    if (turn.solved) {
      pending.current = turn.outcome;
      setSolved(true);
      if (turn.outcome === "revealed" || turn.outcome === "mastery_fail") {
        w.set("solution", solutionPayload(tutorRef.current.problem));
        w.set("feedback", { state: "bad", msg: "Here's the answer — read how it works in the chat.", next: true, nonce: n });
      } else {
        w.set("feedback", { state: "ok", msg: turn.outcome === "mastery_pass" ? "🏆 Mastery Check passed!" : plain(turn.messages[0]), next: true, nonce: n });
      }
      w.set("enabled", false);
      return;
    }
    w.set("enabled", turn.answerEnabled);
    if (turn.lastResult === "wrong") {
      const tip = turn.messages.length > 1 && !turn.messages[1].startsWith("Let's") ? turn.messages[1] : "";
      w.set("feedback", { state: "bad", msg: plain(tip) || "Not quite — let's work through it together in the chat.", nonce: n });
    } else if (turn.lastResult === "hint") {
      w.set("feedback", { state: "hint", msg: plain(turn.messages[0].replace(/^✏️\s*/, "")), nonce: n });
    } else if (turn.lastResult === null && w.get("submit_count")) {
      w.set("feedback", { state: "hint", msg: "See the chat. 👇", nonce: n });
    }
  }, []);

  const loadProblem = useCallback((prog) => {
    const p = prog.mode === "mastery" ? topic.mastery(prog.level) : topic.generate(prog.level);
    const tutor = new Tutor(p, { topicTitle: topic.title, level: prog.level, mode: prog.mode, streak: prog.streak, firstInLevel: prog.firstInLevel });
    const model = new WidgetModel({ item: itemPayload(p) });
    // The widget sets "Checking…" right after it bumps submit_count, so answer on the next tick,
    // the way the reply from Python arrives a moment later in Colab.
    model.on("change:submit_count", () => setTimeout(() => {
      const raw = model.get("response");
      say([{ kind: "student", text: tutorRef.current.echo(raw) }]);
      applyTurn(tutorRef.current.submitAnswer(raw));
    }, 0));
    model.on("change:next_count", () => setTimeout(next, 0));
    tutorRef.current = tutor;
    modelRef.current = model;
    pending.current = null;
    setSolved(false);
    setProblem(p);
    applyTurn(tutor.start());
  }, [topic]);

  const next = () => {
    if (!pending.current) return;
    const { progress: p, notes } = applyOutcome(progressNow.current, pending.current, topic.maxLevel);
    progressNow.current = p;
    progressRef.current[topic.id] = p;
    setProgress(p);
    say(notes);
    loadProblem(p);
  };

  useEffect(() => { loadProblem(progressNow.current); }, []);

  if (!problem) return null;
  const mastery = progress.mode === "mastery";
  const stars = "⭐".repeat(progress.streak) + "☆".repeat(Math.max(0, CONFIG.STREAK_UP - progress.streak));
  const levelTxt = `Level ${progress.level}${topic.maxLevel === 3 ? ` · ${LEVEL_NAMES[progress.level]}` : ""}`;

  return html`
    <div class="practice">
      <div class="topbar">
        <button class="btn ghost" onClick=${onBack}>← Topics</button>
        <div class="stats">
          <span class="pill">${topic.emoji} ${topic.title} <small>TEKS ${topic.teks}</small></span>
          <span class="pill">${levelTxt}</span>
          <span class=${`pill ${mastery ? "gold" : ""}`}>${mastery ? "🏆 Mastery Check" : `Streak ${stars}`}</span>
          <span class="pill">Score ${progress.score}</span>
        </div>
      </div>
      <section class="question" aria-label="Question">
        <p class="fmt">${FORMAT_LABELS[problem.metadata.format] || ""}${mastery ? " · no hints" : ""}</p>
        <h2>${problem.prompt}</h2>
      </section>
      <${StaarItem} problem=${problem} model=${modelRef.current} render=${render} />
      <${Chat} log=${log} showChoices=${showChoices && !solved} disabled=${solved}
        onChoice=${(c) => { say([{ kind: "student", text: c === "try" ? "✏️ Try it now" : "🧭 Guide me" }]); applyTurn(tutorRef.current.choose(c)); }}
        onSend=${(t) => { say([{ kind: "student", text: t }]); applyTurn(tutorRef.current.handleInput(t)); }} />
    </div>`;
}

// ------------------------------------------------------------------ topic picker
function Picker({ topics, progress, onPick }) {
  return html`
    <section class="picker" aria-label="Topics">
      ${topics.map((t) => {
        const p = progress[t.id];
        return html`<button key=${t.id} class="topic" onClick=${() => onPick(t)}>
          <span class="emoji" aria-hidden="true">${t.emoji}</span>
          <span class="t-title">${t.title}</span>
          <span class="t-teks">Grade 3 · TEKS ${t.teks}</span>
          <span class="t-blurb">${t.blurb}</span>
          ${p ? html`<span class="t-prog">Level ${p.level} · Score ${p.score}${p.mastered ? " · 🏆 mastered" : ""}</span>` : null}
        </button>`;
      })}
    </section>
    <section class="how">
      <h3>How it works</h3>
      <ol>
        <li>Pick a topic. Look at the picture and read the question.</li>
        <li>Choose <b>Try it now</b>, or <b>Guide me</b> to solve it in small steps with the tutor.</li>
        <li>Get <b>${CONFIG.STREAK_UP} in a row</b> on your own to unlock a <b>Mastery Check</b>. Pass it to level up: Easy → Medium → Hard.</li>
      </ol>
      <p class="small">Points: +${CONFIG.POINTS.independent} on your own · +${CONFIG.POINTS.guided} with guidance · +${CONFIG.POINTS.mastery_pass} for a Mastery Check. Nothing is saved: reloading the page starts over.</p>
    </section>`;
}

function App({ topics, render }) {
  const [topic, setTopic] = useState(null);
  const progressRef = useRef({});
  return html`
    <header class="hero">
      <p class="eyebrow">iCode · Alpha preview</p>
      <h1>MathQuest</h1>
      <p class="lead">STAAR-style math practice with a step-by-step tutor.</p>
    </header>
    <main>
      ${topic
        ? html`<${Practice} key=${topic.id} topic=${topic} render=${render} progressRef=${progressRef} onBack=${() => setTopic(null)} />`
        : html`<${Picker} topics=${topics} progress=${progressRef.current} onPick=${setTopic} />`}
    </main>`;
}

async function boot() {
  const root = document.getElementById("root");
  try {
    const [bank, staar] = await Promise.all([
      fetch("bank.json").then((r) => { if (!r.ok) throw new Error(`bank.json: ${r.status}`); return r.json(); }),
      import("../widget/staar.js"),
    ]);
    const topics = makeTopics(bank.items);
    ReactDOM.createRoot(root).render(html`<${App} topics=${topics} render=${staar.default.render} />`);
  } catch (e) {
    console.error(e);
    root.innerHTML = `<p class="error">MathQuest could not load (${esc(e.message)}). Open it through a web server, not by double-clicking the file.</p>`;
  }
}
boot();
