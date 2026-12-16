// MathQuest web page: React (vendored UMD build, no build step) with htm templates instead of JSX.
// Same lesson as the Colab portal (visuallearning/math/ui/portal.py): topic picker, question, animated
// STAAR answer widget, tutor chat with "Try it now" / "Guide me", streaks, Mastery Checks and levels.
// Everything runs in the browser. Nothing is stored or sent anywhere.

import { makeTopics } from "./topics.js?v=e2eb5861c9";
import { Tutor, applyOutcome, CONFIG, LEVEL_NAMES } from "./tutor.js?v=e2eb5861c9";
import { WidgetModel, itemPayload, solutionPayload, FORMAT_LABELS } from "./widget.js?v=e2eb5861c9";
import { GeminiTutor } from "./llm.js?v=e2eb5861c9";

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
function Chat({ log, showChoices, onChoice, onSend, disabled, thinking }) {
  const [text, setText] = useState("");
  const box = useRef(null);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [log.length, showChoices, thinking]);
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
        ${thinking ? html`<div class="bubble tutor thinking"><span class="who" aria-hidden="true">🤖</span>Thinking…</div>` : null}
      </div>
      ${showChoices && !thinking ? html`<div class="choices">
        <button class="btn primary" onClick=${() => onChoice("try")}>✏️ Try it now</button>
        <button class="btn" onClick=${() => onChoice("guide")}>🧭 Guide me</button></div>` : null}
      <form class="chat-input" onSubmit=${send}>
        <input value=${text} onInput=${(e) => setText(e.target.value)} disabled=${disabled || thinking}
          placeholder="Type an answer to the tutor, or ask a question…" aria-label="Message the tutor" maxlength="200" />
        <button class="btn primary" type="submit" disabled=${disabled || thinking}>Send</button>
      </form>
    </section>`;
}

// ------------------------------------------------------------------ practice screen
function Practice({ topic, render, progressRef, onBack, gemini }) {
  const [progress, setProgress] = useState(() => progressRef.current[topic.id] || newProgress());
  const [problem, setProblem] = useState(null);
  const [log, setLog] = useState([]);
  const [showChoices, setShowChoices] = useState(false);
  const [solved, setSolved] = useState(false);
  const [thinking, setThinking] = useState(false);
  const tutorRef = useRef(null);
  const modelRef = useRef(null);
  const nonce = useRef(0);
  const pending = useRef(null);
  const progressNow = useRef(progress);

  const say = (entries) => setLog((l) => [...l, ...entries]);
  // Tutor calls can wait on Gemini: show "Thinking…" and take one at a time.
  const busy = useRef(false);
  const run = async (fn) => {
    if (busy.current) return;
    busy.current = true;
    setThinking(true);
    try { applyTurn(await fn()); } finally { busy.current = false; setThinking(false); }
  };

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
    const tutor = new Tutor(p, { topicTitle: topic.title, level: prog.level, mode: prog.mode, streak: prog.streak, firstInLevel: prog.firstInLevel,
      llm: gemini && gemini.available ? { ask: (h, q) => (gemini.loggedIn ? gemini.ask(h, q) : null) } : null });
    const model = new WidgetModel({ item: itemPayload(p) });
    // The widget sets "Checking…" right after it bumps submit_count, so answer on the next tick,
    // the way the reply from Python arrives a moment later in Colab.
    model.on("change:submit_count", () => setTimeout(() => {
      const raw = model.get("response");
      say([{ kind: "student", text: tutorRef.current.echo(raw) }]);
      run(() => tutorRef.current.submitAnswer(raw));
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
          <span class="pill">${topic.emoji} ${topic.title} <small>TEKS ${topic.teksList.join(", ")}</small></span>
          ${topic.only ? html`<span class="pill">Only: ${SHORT_FORMAT[topic.only]}</span>` : null}
          <span class="pill">${levelTxt}</span>
          <span class=${`pill ${mastery ? "gold" : ""}`}>${mastery ? "🏆 Mastery Check" : `Streak ${stars}`}</span>
          <span class="pill">Score ${progress.score}</span>
        </div>
      </div>
      <section class="question" aria-label="Question" data-problem=${problem.problem_id}>
        <p class="fmt">${itemPayload(problem).format_label || FORMAT_LABELS[problem.metadata.format] || ""}${mastery ? " · no hints" : ""}</p>
        <h2>${problem.prompt}</h2>
      </section>
      <${StaarItem} problem=${problem} model=${modelRef.current} render=${render} />
      <${Chat} log=${log} showChoices=${showChoices && !solved} disabled=${solved}
        onChoice=${(c) => { say([{ kind: "student", text: c === "try" ? "✏️ Try it now" : "🧭 Guide me" }]); run(() => tutorRef.current.choose(c)); }}
        onSend=${(t) => { say([{ kind: "student", text: t }]); run(() => tutorRef.current.handleInput(t)); }} thinking=${thinking} />
    </div>`;
}

// ------------------------------------------------------------------ lesson menu
export const SHORT_FORMAT = {
  multiple_choice: "Multiple choice", multiselect: "Multiselect", inline_choice: "Inline choice",
  number_entry: "Number entry", fraction_entry: "Fraction entry", equation: "Equation editor",
  hot_spot: "Hot spot", drag_and_drop: "Drag and drop", match_grid: "Match table grid", graphing: "Graphing",
};
export const GRADES = [3, 4, 6, 9];

function TopicCard({ t, progress, onPick }) {
  const p = progress[t.id];
  const formats = t.formats();
  return html`<div class="topic">
    <button class="topic-main" onClick=${() => onPick(t, null)}>
      <span class="emoji" aria-hidden="true">${t.emoji}</span>
      <span class="t-title">${t.title}</span>
      <span class="t-teks">Grade ${t.grade} · TEKS ${t.teksList.join(", ")}${t.items ? ` · ${t.items.length} questions` : ""}</span>
      <span class="t-blurb">${t.blurb}</span>
      ${p ? html`<span class="t-prog">Level ${p.level} · Score ${p.score}${p.mastered ? " · 🏆 mastered" : ""}</span>` : null}
    </button>
    <div class="t-formats" aria-label="STAAR formats in this lesson">
      ${formats.map((f) => html`<button key=${f} class="fchip" title=${`Practise only ${SHORT_FORMAT[f] || f}`}
        onClick=${() => onPick(t, formats.length > 1 ? f : null)}>${SHORT_FORMAT[f] || f}</button>`)}
    </div>
  </div>`;
}

function Picker({ topics, progress, grade, onGrade, onPick }) {
  const mine = topics.filter((t) => t.grade === grade);
  const units = [];
  for (const t of mine) {
    let u = units.find((x) => x.key === t.unit.key);
    if (!u) units.push((u = { ...t.unit, topics: [] }));
    u.topics.push(t);
  }
  units.sort((a, b) => (a.key === "quick_practice") - (b.key === "quick_practice") || a.key.localeCompare(b.key));
  const used = new Set(mine.flatMap((t) => t.formats()));
  return html`
    <nav class="grades" aria-label="Grade">
      ${GRADES.map((g) => html`<button key=${g} class=${`gtab ${g === grade ? "on" : ""}`} aria-pressed=${g === grade}
        onClick=${() => onGrade(g)}>${g === 9 ? "9th grade Algebra I STAAR" : `${g}${g === 3 ? "rd" : "th"} grade Math STAAR`}</button>`)}
    </nav>
    ${mine.length ? html`
      <p class="formats-line">STAAR formats in grade ${grade}: ${Object.keys(SHORT_FORMAT).filter((f) => used.has(f)).map((f) => SHORT_FORMAT[f]).join(" · ")}.${" "}
        <span class="small">Tap a format under a lesson to practise only that format.</span></p>
      ${units.map((u) => html`<section key=${u.key} class="unit" aria-label=${u.title}>
        <h2 class="unit-title">${u.title} <small>${u.when}</small></h2>
        <div class="picker">${u.topics.map((t) => html`<${TopicCard} key=${t.id} t=${t} progress=${progress} onPick=${onPick} />`)}</div>
      </section>`)}`
    : html`<section class="soon"><h2>🚧 Grade ${grade} lessons are coming soon</h2>
        <p>Lessons are made from the center's monthly TEKS plan. Once the grade ${grade} plan is turned into a lesson file, its topics show up here with the same STAAR formats.</p></section>`}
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

// ------------------------------------------------------------------ Gemini tutor login
function TutorLogin({ gemini, onChange }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  if (!gemini.available) return null;
  if (gemini.loggedIn) {
    return html`<div class="tutor-login on">✨ Gemini tutor is on${gemini.center ? ` · ${gemini.center}` : ""}
      <button class="link" onClick=${() => { gemini.logout(); onChange(); }}>Log out</button></div>`;
  }
  if (!open) {
    return html`<div class="tutor-login"><button class="btn small" onClick=${() => setOpen(true)}>🔑 Log in for the Gemini tutor</button></div>`;
  }
  const submit = async (e) => {
    e.preventDefault();
    setWaiting(true);
    setError("");
    try { await gemini.login(code.trim()); setCode(""); setOpen(false); onChange(); }
    catch (err) { setError(err.message || "Login failed"); }
    finally { setWaiting(false); }
  };
  return html`<form class="tutor-login form" onSubmit=${submit}>
    <label for="code">Center access code</label>
    <input id="code" type="password" autocomplete="off" value=${code} onInput=${(e) => setCode(e.target.value)} required />
    <button class="btn primary small" type="submit" disabled=${waiting}>${waiting ? "Checking…" : "Log in"}</button>
    <button class="link" type="button" onClick=${() => setOpen(false)}>Cancel</button>
    ${error ? html`<span class="login-error">${error}</span>` : null}
    <span class="small">Ask your teacher for the code. Without it you still get the built-in hints.</span>
  </form>`;
}

function readUrl(topics) {
  const q = new URLSearchParams(location.search);
  const grade = GRADES.includes(+q.get("grade")) ? +q.get("grade") : 3;
  const topic = topics.find((t) => t.id === q.get("topic")) || null;
  const only = topic && topic.formats().includes(q.get("format")) ? q.get("format") : null;
  return { grade: topic ? topic.grade : grade, topic, only };
}
function writeUrl(grade, topic, only) {
  const q = new URLSearchParams();
  q.set("grade", grade);
  if (topic) q.set("topic", topic.id);
  if (only) q.set("format", only);
  history.replaceState(null, "", `${location.pathname}?${q}`);
}

function App({ topics, render }) {
  const gemini = useRef(new GeminiTutor()).current;
  const [, setLoginTick] = useState(0);
  const start = useRef(readUrl(topics)).current;
  const [grade, setGrade] = useState(start.grade);
  const [topic, setTopicState] = useState(() => { if (start.topic) start.topic.only = start.only; return start.topic; });
  const progressRef = useRef({});
  const setTopic = (t, only = null) => {
    if (t) t.only = only;
    setTopicState(t);
    writeUrl(t ? t.grade : grade, t, only);
    window.scrollTo(0, 0);
  };
  const pickGrade = (g) => { setGrade(g); writeUrl(g, null, null); };
  return html`
    <header class="hero">
      <p class="eyebrow"><a href="../">← iCode trial classes</a> · Alpha preview</p>
      <h1>MathQuest</h1>
      <p class="lead">STAAR-style math practice with a step-by-step tutor.</p>
      <${TutorLogin} gemini=${gemini} onChange=${() => setLoginTick((n) => n + 1)} />
    </header>
    <main>
      ${topic
        ? html`<${Practice} key=${topic.id + (topic.only || "")} topic=${topic} render=${render} progressRef=${progressRef} gemini=${gemini} onBack=${() => setTopic(null)} />`
        : html`<${Picker} topics=${topics} progress=${progressRef.current} grade=${grade} onGrade=${pickGrade} onPick=${setTopic} />`}
    </main>`;
}

async function boot() {
  const root = document.getElementById("root");
  try {
    const [bank, staar] = await Promise.all([
      fetch("bank.json?v=e2eb5861c9").then((r) => { if (!r.ok) throw new Error(`bank.json: ${r.status}`); return r.json(); }),
      import("../widget/staar.js?v=e2eb5861c9"),
    ]);
    const topics = makeTopics(bank.items);
    ReactDOM.createRoot(root).render(html`<${App} topics=${topics} render=${staar.default.render} />`);
  } catch (e) {
    console.error(e);
    root.innerHTML = `<p class="error">MathQuest could not load (${esc(e.message)}). Open it through a web server, not by double-clicking the file.</p>`;
  }
}
boot();
