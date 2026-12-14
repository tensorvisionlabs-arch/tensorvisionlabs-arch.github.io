// Volcano Hill Climber sampler.
// The physics, exercises and scoring all run in Python (the visuallearning
// package) inside the browser via Pyodide. This file only draws and wires up
// the buttons. Nothing is stored or sent anywhere.

const BOOKING_URL = "https://icodeschool.com/mckinney104/camps/"; // iCode McKinney camps page
const RAMP_M = 1.5;

const $ = (id) => document.getElementById(id);
const canvas = $("scene");
const ctx = canvas.getContext("2d");
let api = null;           // Python visuallearning.robotics.web_api module
let preset = "turtle";
let slope = 25;
let anim = null;
let quiz = null;

$("book").href = BOOKING_URL;

// ---------- Python setup ----------
async function loadPython() {
  const pyodide = await loadPyodide();
  const manifest = await (await fetch("py/manifest.json")).json();
  for (const rel of manifest.files) {
    const src = await (await fetch("py/" + rel)).text();
    const dir = rel.split("/").slice(0, -1).join("/");
    pyodide.FS.mkdirTree(dir);
    pyodide.FS.writeFile(rel, src);
  }
  pyodide.runPython("import sys; sys.path.insert(0, '.')");
  return pyodide.pyimport("visuallearning.robotics.web_api");
}

const call = (fn, ...args) => JSON.parse(api[fn](...args));

// ---------- Drawing ----------
function geometry(slopeDeg) {
  const a = (slopeDeg * Math.PI) / 180;
  const margin = 40;
  const maxW = canvas.width - 2 * margin - 60;
  const maxH = canvas.height - 2 * margin - 40;
  const lenPx = Math.min(maxW / Math.cos(a), maxH / Math.max(Math.sin(a), 0.01), 560);
  const x0 = margin + 60, y0 = canvas.height - margin;
  return { a, lenPx, x0, y0, x1: x0 + lenPx * Math.cos(a), y1: y0 - lenPx * Math.sin(a) };
}

function draw(slopeDeg, distM, wheelTurn, mood) {
  const g = geometry(slopeDeg);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // sky glow and lava
  ctx.fillStyle = "#1b2740"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ff7a2f";
  ctx.beginPath(); ctx.arc(g.x1 + 10, g.y1 - 6, 12, Math.PI, 0); ctx.fill();

  // volcano body
  ctx.fillStyle = "#5a3d34";
  ctx.beginPath();
  ctx.moveTo(0, g.y0); ctx.lineTo(g.x0, g.y0); ctx.lineTo(g.x1, g.y1);
  ctx.lineTo(g.x1 + 30, g.y1); ctx.lineTo(canvas.width, g.y0);
  ctx.lineTo(canvas.width, canvas.height); ctx.lineTo(0, canvas.height); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#c9a27e"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, g.y0); ctx.lineTo(g.x0, g.y0); ctx.lineTo(g.x1, g.y1); ctx.stroke();

  // flag at the top
  ctx.strokeStyle = "#f2f5fa"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x1, g.y1 - 36); ctx.stroke();
  ctx.fillStyle = "#4cc38a"; ctx.fillRect(g.x1, g.y1 - 36, 18, 12);

  // robot
  const d = (distM / RAMP_M) * g.lenPx;
  ctx.save();
  ctx.translate(g.x0 + d * Math.cos(g.a), g.y0 - d * Math.sin(g.a));
  ctx.rotate(-g.a);
  ctx.fillStyle = mood === "bad" ? "#ff6b6b" : "#ffd166";
  ctx.fillRect(-26, -34, 52, 24);
  ctx.fillStyle = "#0f1724"; ctx.fillRect(4, -28, 14, 8); // eye/sensor
  for (const wx of [-16, 16]) {
    ctx.save(); ctx.translate(wx, -9); ctx.rotate(wheelTurn);
    ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = "#999"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  ctx.fillStyle = "#f2f5fa"; ctx.font = "bold 18px system-ui, sans-serif";
  ctx.fillText(`${slopeDeg}°`, g.x0 - 50, g.y0 + 24);
}

// ---------- Simulation playback ----------
function play(sim) {
  cancelAnimationFrame(anim);
  const frames = sim.frames;
  const total = frames[frames.length - 1].t;
  const speedUp = Math.max(1, total / 4); // keep every run under ~4 seconds
  const start = performance.now();
  let i = 0;
  const mood = sim.result === "climbs" ? "ok" : "bad";
  const step = (now) => {
    const t = ((now - start) / 1000) * speedUp;
    while (i < frames.length - 1 && frames[i + 1].t <= t) i++;
    const f = frames[i];
    draw(slope, f.x, (f.x / 0.032) % (2 * Math.PI), i === frames.length - 1 ? mood : "ok");
    if (i < frames.length - 1) anim = requestAnimationFrame(step);
    else showResult(sim);
  };
  anim = requestAnimationFrame(step);
}

function showResult(sim) {
  $("result").hidden = false;
  $("stars").textContent = "★".repeat(sim.stars) + "☆".repeat(3 - sim.stars);
  $("stars").setAttribute("aria-label", `${sim.stars} of 3 stars`);
  const time = sim.time_s ? ` Time: ${sim.time_s} s.` : "";
  $("resultText").textContent = sim.outcome.message + time;
  $("go").disabled = false;
}

// ---------- Pictures (Tier 1 answers and question scenes) ----------
// Keys come from the Python exercises: "rabbit", "turtle", "hill:<deg>",
// "gear:big", "gear:small", "gears", "striped_path".
function drawRobot(c, x, y, s, kind) {
  c.save(); c.translate(x, y); c.scale(s, s);
  if (kind === "rabbit") {
    c.fillStyle = "#f2f5fa";
    c.beginPath(); c.ellipse(-8, -40, 5, 14, -0.2, 0, 2 * Math.PI); c.fill();
    c.beginPath(); c.ellipse(8, -40, 5, 14, 0.2, 0, 2 * Math.PI); c.fill();
    c.fillStyle = "#ffd166";
  } else {
    c.fillStyle = "#3f9d6b";
    c.beginPath(); c.arc(0, -28, 24, Math.PI, 0); c.fill(); // shell
    c.fillStyle = "#4cc38a";
  }
  c.fillRect(-26, -30, 52, 22);
  c.fillStyle = "#0f1724"; c.fillRect(6, -25, 12, 7);
  for (const wx of [-15, 15]) {
    c.fillStyle = "#222"; c.beginPath(); c.arc(wx, -6, 8, 0, 2 * Math.PI); c.fill();
  }
  c.restore();
}

function drawGear(c, x, y, r, teeth, color) {
  c.fillStyle = color; c.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * 2 * Math.PI;
    const rr = i % 2 ? r : r + Math.max(4, r * 0.18);
    c.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  c.closePath(); c.fill();
  c.fillStyle = "#1b2740"; c.beginPath(); c.arc(x, y, r * 0.25, 0, 2 * Math.PI); c.fill();
}

function drawPicture(cv, key, scene = {}) {
  const c = cv.getContext("2d"), w = cv.width, h = cv.height;
  c.clearRect(0, 0, w, h);
  c.fillStyle = "#1b2740"; c.fillRect(0, 0, w, h);
  if (key.startsWith("hill:")) {
    const a = (Number(key.split(":")[1]) * Math.PI) / 180;
    const base = h - 8, x0 = w * 0.12;
    const top = Math.max(14, base - Math.tan(a) * (w * 0.7));
    const x1 = x0 + (base - top) / Math.tan(a);
    c.fillStyle = "#5a3d34";
    c.beginPath(); c.moveTo(0, base); c.lineTo(x0, base); c.lineTo(Math.min(x1, w - 10), top);
    c.lineTo(w, top); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    c.fillStyle = "#4cc38a"; c.fillRect(Math.min(x1, w - 10), top - 18, 12, 8);
    c.strokeStyle = "#f2f5fa"; c.beginPath(); c.moveTo(Math.min(x1, w - 10), top); c.lineTo(Math.min(x1, w - 10), top - 18); c.stroke();
  } else if (key === "rabbit" || key === "turtle") {
    drawRobot(c, w / 2, h - 10, h / 70, key);
  } else if (key.startsWith("gear:")) {
    const big = key.endsWith("big");
    drawGear(c, w / 2, h / 2, big ? h * 0.36 : h * 0.18, big ? 18 : 8, big ? "#ff7a2f" : "#ffd166");
  } else if (key === "gears") {
    drawGear(c, w * 0.32, h / 2, h * 0.18, 8, "#ffd166");
    drawGear(c, w * 0.32 + h * 0.18 + h * 0.36 + 6, h / 2, h * 0.36, 18, "#ff7a2f");
  } else if (key === "striped_path") {
    const n = scene.parts || 4, done = scene.climbed || 0;
    const x0 = 20, y0 = h - 20, x1 = w - 20, y1 = 30;
    for (let i = 0; i < n; i++) {
      c.strokeStyle = i < done ? "#ffd166" : (i % 2 ? "#8b6b5c" : "#6d4f43");
      c.lineWidth = 12; c.beginPath();
      c.moveTo(x0 + (x1 - x0) * (i / n), y0 + (y1 - y0) * (i / n));
      c.lineTo(x0 + (x1 - x0) * ((i + 1) / n), y0 + (y1 - y0) * ((i + 1) / n)); c.stroke();
    }
    drawRobot(c, x0 + (x1 - x0) * (done / n), y0 + (y1 - y0) * (done / n) - 6, 0.6, "turtle");
  }
}

// ---------- Quiz ----------
// ?tier=1|2|3 opens the quiz at that level (the landing page links Robotics elementary / advanced here).
let tier = [1, 2, 3].includes(Number(new URLSearchParams(location.search).get("tier")))
  ? Number(new URLSearchParams(location.search).get("tier")) : 1;
document.querySelectorAll(".age").forEach((b) => {
  const on = Number(b.dataset.tier) === tier;
  b.classList.toggle("selected", on);
  if (on) b.setAttribute("aria-pressed", "true"); else b.removeAttribute("aria-pressed");
});
const QUIZ_LEN = 5;

function startQuiz() {
  const seed = Math.floor(Math.random() * 1e6);
  quiz = { items: call("practice_set", seed, QUIZ_LEN, tier), i: 0, right: 0, answered: false };
  showQuestion();
  $("quiz").hidden = false;
}

function showQuestion() {
  const item = quiz.items[quiz.i];
  const ex = call("exercise", item.kind, item.seed);
  quiz.ex = ex; quiz.answered = false;
  $("quizProgress").textContent = `Question ${quiz.i + 1} of ${quiz.items.length}`;
  $("quizPrompt").textContent = ex.prompt;
  $("quizFeedback").textContent = "";
  $("quizNext").hidden = true;

  // Young kids may not read yet: offer read-aloud (the browser's own speech).
  $("readAloud").hidden = !(ex.tier === 1 && "speechSynthesis" in window);

  const pic = ex.scene && ex.scene.picture;
  $("quizPic").hidden = !pic;
  if (pic) drawPicture($("quizPic"), pic, ex.scene);

  const box = $("quizChoices");
  box.replaceChildren();
  $("quizForm").hidden = ex.format === "choice";
  if (ex.format === "choice") {
    ex.choices.forEach((choice, n) => {
      const b = document.createElement("button");
      b.type = "button";
      const key = ex.choice_pictures && ex.choice_pictures[n];
      if (key) {
        const cv = document.createElement("canvas");
        cv.width = 240; cv.height = 160; cv.setAttribute("aria-hidden", "true");
        drawPicture(cv, key);
        b.append(cv);
      }
      b.append(choice);
      b.onclick = () => answer(JSON.stringify(choice), b);
      box.append(b);
    });
  } else {
    $("quizInput").value = "";
    $("quizInput").placeholder = ex.format === "fraction" ? "like 3/4" : "a number";
  }
}

function answer(answerJson, button) {
  if (quiz.answered) return;
  const item = quiz.items[quiz.i];
  const res = call("check", item.kind, item.seed, answerJson);
  if (button) button.classList.add(res.correct ? "right" : "wrong");
  if (!res.correct && !button) { // typed answer: let them try again once
    $("quizFeedback").textContent = "Not quite. Hint: " + quiz.ex.hint;
    if (!quiz.retried) { quiz.retried = true; return; }
  }
  quiz.answered = true; quiz.retried = false;
  if (res.correct) quiz.right++;
  $("quizFeedback").textContent = res.feedback;
  const last = quiz.i === quiz.items.length - 1;
  $("quizNext").textContent = last ? "See my score" : "Next";
  $("quizNext").hidden = false;
}

$("readAloud").addEventListener("click", () => {
  speechSynthesis.cancel();
  const words = [quiz.ex.prompt, ...(quiz.ex.choices || [])].join(". ");
  speechSynthesis.speak(new SpeechSynthesisUtterance(words));
});

$("quizForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const raw = $("quizInput").value.trim();
  if (!raw) return;
  answer(JSON.stringify(quiz.ex.format === "number" ? Number(raw) : raw));
});

$("quizNext").addEventListener("click", () => {
  if (quiz.i >= quiz.items.length) { startQuiz(); return; }
  if (quiz.i < quiz.items.length - 1) { quiz.i++; showQuestion(); return; }
  const stars = Math.round((quiz.right / quiz.items.length) * 3);
  $("quizProgress").textContent = "Done!";
  $("quizPic").hidden = true; $("quizForm").hidden = true; $("readAloud").hidden = true;
  $("quizChoices").replaceChildren();
  $("quizPrompt").textContent = `${quiz.right} of ${quiz.items.length} right ${"★".repeat(stars)}${"☆".repeat(3 - stars)}`;
  $("quizFeedback").textContent = "Want to build the real robot? Check out an iCode camp.";
  $("quizNext").textContent = "Play again";
  quiz.i = quiz.items.length; // next click restarts
});

document.querySelectorAll(".age").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".age").forEach((b) => { b.classList.remove("selected"); b.removeAttribute("aria-pressed"); });
    btn.classList.add("selected"); btn.setAttribute("aria-pressed", "true");
    tier = Number(btn.dataset.tier);
    startQuiz();
  });
});

// ---------- Wiring ----------
$("slope").addEventListener("input", (e) => {
  slope = Number(e.target.value);
  $("slopeVal").textContent = slope;
  cancelAnimationFrame(anim);
  draw(slope, 0, 0, "ok");
});

document.querySelectorAll(".gear").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".gear").forEach((b) => {
      b.classList.remove("selected"); b.removeAttribute("aria-pressed");
    });
    btn.classList.add("selected"); btn.setAttribute("aria-pressed", "true");
    preset = btn.dataset.preset;
  });
});

$("go").addEventListener("click", () => {
  $("go").disabled = true;
  $("result").hidden = true;
  play(call("volcano_simulate", JSON.stringify({ slope_deg: slope, preset, ramp_length_m: RAMP_M })));
});

$("share").addEventListener("click", async () => {
  const text = `My robot took on a ${slope}° volcano with ${preset} gears. Can yours beat it?`;
  const url = location.origin + location.pathname;
  if (navigator.share) {
    try { await navigator.share({ title: "Volcano Hill Climber", text, url }); } catch (_) { /* cancelled */ }
  } else {
    await navigator.clipboard.writeText(`${text} ${url}`);
    $("share").textContent = "Link copied!";
  }
});


draw(slope, 0, 0, "ok");
loadPython()
  .then((mod) => {
    api = mod;
    $("status").textContent = "Ready. Pick your gears and press Climb!";
    $("go").disabled = false;
    startQuiz();
  })
  .catch((err) => {
    console.error(err);
    $("status").textContent =
      "Couldn't load the physics engine. If you opened this from web/sampler, run " +
      "python scripts/build_sampler.py and serve dist/sampler instead.";
  });
