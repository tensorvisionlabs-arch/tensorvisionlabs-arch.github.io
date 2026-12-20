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
let slope = 30;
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
const REDUCED_MOTION = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
const GEAR_COLORS = { rabbit: "#ffd166", balanced: "#6cb6ff", turtle: "#4cc38a" };
const view = { dist: 0, wheel: 0, mood: "idle", sim: null, endedAt: 0 };

function geometry(slopeDeg) {
  const a = (slopeDeg * Math.PI) / 180;
  const margin = 40;
  const maxW = canvas.width - 2 * margin - 60;
  const maxH = canvas.height - 2 * margin - 70;
  const lenPx = Math.min(maxW / Math.cos(a), maxH / Math.max(Math.sin(a), 0.01), 560);
  const x0 = margin + 60, y0 = canvas.height - margin;
  return { a, lenPx, x0, y0, x1: x0 + lenPx * Math.cos(a), y1: y0 - lenPx * Math.sin(a) };
}

// Small deterministic "random" so sparkles and smoke do not jump around between frames.
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

function drawSky(now) {
  const W = canvas.width, H = canvas.height;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#0d1530"); sky.addColorStop(0.55, "#3a2459"); sky.addColorStop(1, "#c4553a");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) { // twinkling stars
    const tw = 0.5 + 0.5 * Math.sin(now / 600 + i * 2.3);
    ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.5 * tw})`;
    ctx.fillRect(hash(i) * W, hash(i + 50) * H * 0.45, 2, 2);
  }
  ctx.fillStyle = "#2a1c46"; // far mountains
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, H * 0.62 - 38 * Math.abs(Math.sin(x / 95 + 1)) - 14 * Math.sin(x / 31));
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
}

function drawSmoke(g, now) {
  for (let i = 0; i < 9; i++) {
    const life = ((now / 2600) + i / 9) % 1;
    const r = 10 + life * 34;
    ctx.fillStyle = `rgba(150,140,160,${0.42 * (1 - life)})`;
    ctx.beginPath();
    ctx.arc(g.x1 + 14 + life * 46 + 6 * Math.sin(now / 700 + i), g.y1 - 14 - life * 120, r, 0, 2 * Math.PI);
    ctx.fill();
  }
}

function drawVolcano(g, now) {
  const W = canvas.width, H = canvas.height;
  const dx = Math.min(g.x1 - g.x0, 190); // how far the back flank runs down to the right
  const lipX = g.x1 + 34, lipY = g.y1 + 4;
  // glow behind the crater
  const glow = ctx.createRadialGradient(g.x1 + 14, g.y1, 4, g.x1 + 14, g.y1, 110 + 8 * Math.sin(now / 300));
  glow.addColorStop(0, "rgba(255,140,50,.65)"); glow.addColorStop(1, "rgba(255,140,50,0)");
  ctx.fillStyle = glow; ctx.fillRect(g.x1 - 110, g.y1 - 120, 260, 240);
  // body
  const body = ctx.createLinearGradient(0, g.y1, 0, g.y0);
  body.addColorStop(0, "#6b4636"); body.addColorStop(1, "#33201f");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, g.y0); ctx.lineTo(g.x0, g.y0); ctx.lineTo(g.x1, g.y1);
  ctx.lineTo(lipX, lipY); ctx.lineTo(Math.min(lipX + dx, W), g.y0);
  ctx.lineTo(W, g.y0); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  // lava running down the back flank
  const flick = 0.75 + 0.25 * Math.sin(now / 250);
  ctx.strokeStyle = `rgba(255,${110 + 60 * flick | 0},40,.95)`; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(lipX - 4, lipY + 2);
  ctx.bezierCurveTo(lipX + 14, lipY + 40, lipX + 4, lipY + 70, lipX + 30, lipY + 110); ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(lipX + 2, lipY + 4);
  ctx.bezierCurveTo(lipX + 40, lipY + 30, lipX + 54, lipY + 50, lipX + 60, lipY + 90); ctx.stroke();
  ctx.lineCap = "butt";
  // lava pool at the crater
  ctx.fillStyle = "#ff7a2f";
  ctx.beginPath(); ctx.ellipse(g.x1 + 16, g.y1 + 1, 24, 7, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#ffd166";
  ctx.beginPath(); ctx.ellipse(g.x1 + 16, g.y1 + 1, 14, 3.5, 0, Math.PI, 0); ctx.fill();
  // lava sparks
  for (let i = 0; i < 6; i++) {
    const life = ((now / 1200) + i / 6) % 1;
    ctx.fillStyle = `rgba(255,${170 + 60 * hash(i)},60,${1 - life})`;
    ctx.fillRect(g.x1 + 16 + (hash(i + 9) - 0.5) * 70 * life, g.y1 - life * 55 + 40 * life * life, 3, 3);
  }
  // rock texture on the ramp: slabs the robot rolls across, plus distance marks every quarter
  ctx.save();
  ctx.translate(g.x0, g.y0); ctx.rotate(-g.a);
  ctx.fillStyle = "#8a6a58"; ctx.fillRect(0, -3, g.lenPx, 8);
  ctx.fillStyle = "#b08d73"; ctx.fillRect(0, -3, g.lenPx, 3);
  for (let i = 0; i < g.lenPx; i += 22) {
    ctx.fillStyle = hash(i) > 0.5 ? "#6d4f43" : "#7a5a4b";
    ctx.fillRect(i + 2, 5 + hash(i + 3) * 4, 14 + hash(i + 7) * 6, 5);
  }
  ctx.fillStyle = "rgba(255,255,255,.55)";
  for (let q = 1; q <= 3; q++) ctx.fillRect((g.lenPx * q) / 4 - 1, -9, 2, 6);
  ctx.restore();
  // ground in front
  ctx.fillStyle = "#241716"; ctx.fillRect(0, g.y0 + 4, W, H);
  ctx.fillStyle = "#3a2622"; ctx.fillRect(0, g.y0 + 4, W, 5);
}

function drawFlag(g, now) {
  ctx.strokeStyle = "#f2f5fa"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x1, g.y1 - 48); ctx.stroke();
  ctx.fillStyle = "#4cc38a"; ctx.beginPath();
  const wave = (k) => 3 * Math.sin(now / 160 + k);
  ctx.moveTo(g.x1, g.y1 - 48);
  ctx.lineTo(g.x1 + 14, g.y1 - 46 + wave(0)); ctx.lineTo(g.x1 + 28, g.y1 - 42 + wave(1.5));
  ctx.lineTo(g.x1 + 28, g.y1 - 30 + wave(1.5)); ctx.lineTo(g.x1 + 14, g.y1 - 34 + wave(0)); ctx.lineTo(g.x1, g.y1 - 32);
  ctx.closePath(); ctx.fill();
}

function drawGearIcon(x, y, r, teeth, color, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * 2 * Math.PI, rr = i % 2 ? r : r + 3;
    ctx.lineTo(rr * Math.cos(a), rr * Math.sin(a));
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#1b2740"; ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, 2 * Math.PI); ctx.fill();
  ctx.restore();
}

// The robot, drawn facing right with its wheels at y = 0. Gears show the chosen preset.
function drawBot(kind, wheelTurn, mood) {
  const body = mood === "bad" ? "#ff6b6b" : GEAR_COLORS[kind];
  const drive = { rabbit: [9, 15], balanced: [12, 12], turtle: [15, 9] }[kind]; // [motor gear, wheel gear] radii
  // chassis
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(0, 3, 34, 4, 0, 0, 2 * Math.PI); ctx.fill();
  ctx.fillStyle = body; ctx.beginPath(); ctx.roundRect(-30, -40, 60, 28, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.28)"; ctx.fillRect(-26, -37, 52, 5);
  if (kind === "rabbit") { // ears
    ctx.fillStyle = "#f2f5fa";
    ctx.beginPath(); ctx.ellipse(-8, -52, 4.5, 13, -0.25, 0, 2 * Math.PI); ctx.fill();
    ctx.beginPath(); ctx.ellipse(6, -53, 4.5, 13, 0.2, 0, 2 * Math.PI); ctx.fill();
  } else if (kind === "turtle") { // shell
    ctx.fillStyle = "#2f7d55"; ctx.beginPath(); ctx.arc(-2, -40, 22, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = "#1f5a3c"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-2, -62); ctx.lineTo(-2, -40); ctx.moveTo(-18, -52); ctx.lineTo(-14, -40); ctx.moveTo(14, -52); ctx.lineTo(10, -40); ctx.stroke();
  } else { // antenna
    ctx.strokeStyle = "#f2f5fa"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-14, -40); ctx.lineTo(-14, -54); ctx.stroke();
    ctx.fillStyle = "#ff6b6b"; ctx.beginPath(); ctx.arc(-14, -56, 3.5, 0, 2 * Math.PI); ctx.fill();
  }
  // eye + sensor
  ctx.fillStyle = "#0f1724"; ctx.beginPath(); ctx.roundRect(10, -35, 15, 11, 4); ctx.fill();
  ctx.fillStyle = mood === "bad" ? "#ff4040" : "#7df9ff"; ctx.beginPath(); ctx.arc(19, -29.5, 3, 0, 2 * Math.PI); ctx.fill();
  // visible gear train: small motor gear on the body, wheel gear behind the wheel
  drawGearIcon(-14, -23, drive[0] * 0.8, 8, "#1b2740", wheelTurn * (drive[1] / drive[0]));
  drawGearIcon(-14, -23, drive[0] * 0.8 - 3, 8, "#e9eef7", wheelTurn * (drive[1] / drive[0]));
  // wheels
  for (const wx of [-18, 18]) {
    ctx.save(); ctx.translate(wx, -10); ctx.rotate(wheelTurn);
    ctx.fillStyle = "#1c1c22"; ctx.beginPath(); ctx.arc(0, 0, 11, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = "#555"; ctx.lineWidth = 2;
    for (let s = 0; s < 3; s++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.stroke(); }
    ctx.fillStyle = "#c9c9d6"; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, 2 * Math.PI); ctx.fill();
    ctx.restore();
  }
}

function drawGauge(outcome, now) {
  if (!outcome) return;
  const x = 16, y = 16, w = 170, big = Math.max(outcome.push_n, outcome.need_n, 1) * 1.05;
  ctx.fillStyle = "rgba(10,14,30,.7)"; ctx.beginPath(); ctx.roundRect(x - 8, y - 8, w + 16, 78, 10); ctx.fill();
  ctx.font = "bold 16px system-ui, sans-serif"; ctx.textBaseline = "top";
  const rows = [["Hill needs", outcome.need_n, "#ff9f43"], ["Gears push", outcome.push_n, outcome.push_n > outcome.need_n ? "#4cc38a" : "#ff6b6b"]];
  rows.forEach(([label, val, color], i) => {
    const ry = y + i * 36;
    ctx.fillStyle = "#f2f5fa"; ctx.fillText(`${label}: ${val.toFixed(1)} N`, x, ry);
    ctx.fillStyle = "rgba(255,255,255,.15)"; ctx.fillRect(x, ry + 20, w, 8);
    ctx.fillStyle = color; ctx.fillRect(x, ry + 20, w * Math.min(1, val / big), 8);
  });
}

function drawEffects(g, now) {
  const elapsed = (now - view.endedAt) / 1000;
  if (view.mood === "ok" && view.endedAt) { // confetti at the flag
    for (let i = 0; i < 28; i++) {
      const t = Math.min(elapsed, 2.2), ang = hash(i) * 2 * Math.PI, sp = 40 + hash(i + 20) * 110;
      ctx.fillStyle = ["#ffd166", "#4cc38a", "#6cb6ff", "#ff6b6b"][i % 4];
      ctx.globalAlpha = Math.max(0, 1 - t / 2.2);
      ctx.fillRect(g.x1 + Math.cos(ang) * sp * t, g.y1 - 40 + Math.sin(ang) * sp * t + 60 * t * t, 6, 6);
    }
    ctx.globalAlpha = 1;
  }
  if (view.mood === "bad" && view.endedAt) { // "stalled" bubble
    ctx.font = "bold 28px system-ui, sans-serif"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#ff6b6b"; ctx.textAlign = "center";
    const msg = view.sim && view.sim.outcome && view.sim.outcome.result === "slips" ? "Slipping!" : "Stalled!";
    ctx.fillText(msg, canvas.width / 2 + 40, 56 + 3 * Math.sin(elapsed * 9));
    ctx.textAlign = "left";
  }
}

function draw(now) {
  const g = geometry(slope);
  const t = REDUCED_MOTION ? 0 : now;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawSky(t); drawSmoke(g, t); drawVolcano(g, t); drawFlag(g, t);

  const running = view.mood === "run";
  const d = (view.dist / RAMP_M) * g.lenPx;
  const shake = view.mood === "bad" && !view.endedAt ? 2 * Math.sin(now / 40) : 0;
  ctx.save();
  ctx.translate(g.x0 + d * Math.cos(g.a), g.y0 - d * Math.sin(g.a));
  ctx.rotate(-g.a);
  // dust puffs behind the wheels while it moves
  if (running || (view.mood === "bad" && !view.endedAt)) {
    for (let i = 0; i < 5; i++) {
      const life = ((now / 500) + i / 5) % 1;
      ctx.fillStyle = `rgba(200,170,140,${0.55 * (1 - life)})`;
      ctx.beginPath(); ctx.arc(-34 - life * 26, -4 - life * 8, 3 + life * 6, 0, 2 * Math.PI); ctx.fill();
    }
  }
  ctx.translate(0, shake);
  drawBot(preset, view.wheel, view.mood === "bad" && view.endedAt ? "bad" : "ok");
  ctx.restore();

  drawGauge(view.sim && view.sim.outcome, t);
  drawEffects(g, now);

  ctx.fillStyle = "#f2f5fa"; ctx.font = "bold 26px system-ui, sans-serif"; ctx.textBaseline = "alphabetic";
  ctx.fillText(`${slope}°`, g.x0 - 56, g.y0 + 30);
}

// One animation loop draws everything, so the scene stays alive (smoke, lava, flag) even between runs.
let sim = null, playStart = 0;
function loop(now) {
  if (sim) {
    const frames = sim.frames, total = frames[frames.length - 1].t;
    const speedUp = Math.max(1, total / 4); // keep every run under ~4 seconds
    const t = ((now - playStart) / 1000) * speedUp;
    let i = 0;
    while (i < frames.length - 1 && frames[i + 1].t <= t) i++;
    view.dist = frames[i].x; view.wheel = (frames[i].x / 0.032) % (2 * Math.PI);
    if (i === frames.length - 1) {
      const done = sim; sim = null;
      view.mood = done.result === "climbs" ? "ok" : "bad"; view.endedAt = now;
      showResult(done);
    }
  }
  draw(now);
  requestAnimationFrame(loop);
}

function play(s) {
  view.sim = s; view.mood = s.result === "climbs" ? "run" : "bad"; view.endedAt = 0;
  if (s.result !== "climbs") view.mood = "bad";
  sim = s; playStart = performance.now();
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
  if (window.ICodeProgress) ICodeProgress.record(stars, 3);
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
  sim = null; view.dist = 0; view.wheel = 0; view.mood = "idle"; view.sim = null; view.endedAt = 0;
});

document.querySelectorAll(".gear").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".gear").forEach((b) => {
      b.classList.remove("selected"); b.removeAttribute("aria-pressed");
    });
    btn.classList.add("selected"); btn.setAttribute("aria-pressed", "true");
    preset = btn.dataset.preset;
    sim = null; view.dist = 0; view.wheel = 0; view.mood = "idle"; view.sim = null; view.endedAt = 0;
    $("go").disabled = !api;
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


requestAnimationFrame(loop);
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
