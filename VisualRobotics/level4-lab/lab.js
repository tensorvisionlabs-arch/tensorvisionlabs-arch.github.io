// Level 4 Python lab: shared page code for every Level 4 robotics mission.
// A mission page sets window.MISSION (stages, drawing) and holds its starter
// code and answers in <script type="text/x-python" id="starter-N"> / "answer-N"
// blocks. The student's Python runs in a Web Worker through Pyodide; the
// mission's Python file (py/<mission>.py) simulates the robot and grades the run.
// Nothing is stored or sent anywhere.
(() => {
  const BASE = new URL("./", document.currentScript.src).href;
  // Self-hosted Pyodide (web/pyodide/), so a school web filter cannot block the games.
  const PYODIDE = window.PYODIDE_BASE || new URL("../pyodide/", BASE).href;
  const TIMEOUT_MS = 10000;
  const M = window.MISSION;
  const $ = (id) => document.getElementById(id);
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) (k === "text" ? (n.textContent = v) : n.setAttribute(k, v));
    n.append(...kids);
    return n;
  };
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const code = (kind, i) => { const s = document.getElementById(`${kind}-${i}`); return s ? s.textContent.replace(/^\n/, "").replace(/\s+$/, "") + "\n" : ""; };

  // ---------- Page layout ----------
  $("lab").innerHTML = `
    <section class="stage" aria-label="Robot simulator">
      <canvas id="scene" width="560" height="${M.height || 360}" role="img" aria-label="${M.sceneLabel || "Robot simulator"}"></canvas>
      <div class="hud"><span class="pill" id="levelName"></span><span class="pill" id="stars"></span></div>
    </section>
    <section class="card" id="play" aria-label="Mission">
      <div class="sayrow"><p class="say" id="say" aria-live="polite"></p><button type="button" class="ui small" id="speak" aria-label="Read it out loud">🔊</button></div>
      <div class="editor" id="editorWrap">
        <div class="edbar"><span>🐍 main.py</span><span id="pystatus">Loading Python…</span></div>
        <div class="edbody"><pre class="gutter" id="gutter" aria-hidden="true"></pre><textarea id="code" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" aria-label="Python code"></textarea></div>
      </div>
      <div class="row3">
        <button type="button" class="ui" id="reset">↺ Reset code</button>
        <button type="button" class="ui" id="hint">💡 Hint</button>
        <button type="button" class="ui go" id="run" disabled>▶ Run</button>
      </div>
      <p class="hinttext" id="hinttext" hidden></p>
      <button type="button" class="ui peek" id="peek" hidden>👀 Show me an answer</button>
      <pre class="console" id="console" aria-live="polite" aria-label="Output"></pre>
      <table class="metrics" id="metrics" hidden></table>
      <div class="row" id="after" hidden><button type="button" class="ui" id="stay">Keep tinkering</button><button type="button" class="ui go" id="next">Next ➜</button></div>
    </section>
    ${M.chart ? `<section class="card" aria-label="Telemetry"><h2>📈 Telemetry</h2><canvas id="chart" width="560" height="${M.power ? 320 : 240}" role="img" aria-label="Telemetry chart"></canvas><p class="legend" id="legend"></p></section>` : ""}
    <details class="card api"><summary>${M.apiTitle || "📘 Robot commands you can use"}</summary>${M.api}</details>
    <section class="card final" id="final" hidden aria-live="polite">
      <h2>${M.finalTitle || "🏁 Mission complete!"}</h2><p class="bigstars" id="finalStars"></p><p id="finalText"></p>
      <div class="row"><button type="button" class="ui" id="share">Send to a friend</button><button type="button" class="ui" id="again">Play again</button></div>
    </section>`;

  const canvas = $("scene"), ctx = canvas.getContext("2d");
  const ta = $("code"), gutter = $("gutter");
  let stage = 0, tries = 0, stars = M.stages.map(() => 0), saved = M.stages.map((_, i) => code("starter", i));
  // the code that last passed each stage: a capstone stage can import it (stage.library = [0, 1])
  const passed = M.stages.map(() => "");
  let result = null, playT = 0, playStart = 0, playDur = 0, playing = false, T = 0, party = [], errLine = 0;

  // ---------- Talking and sound ----------
  const say = (text) => { $("say").textContent = text; };
  $("speak").addEventListener("click", () => {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance($("say").textContent.replace(/[^\p{L}\p{N}\s.,!?'’+=-]/gu, ""));
    u.rate = 0.95; speechSynthesis.speak(u);
  });
  let ac = null;
  function tone(freq, dur = 0.1, type = "triangle") {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = freq; o.type = type; g.gain.value = 0.08;
      o.connect(g); g.connect(ac.destination); o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur); o.stop(ac.currentTime + dur + 0.02);
    } catch (_) {}
  }
  const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.15), i * 110));
  function celebrate(x, y) {
    const cols = ["#FF3131", "#fbae26", "#196bd0", "#319B51", "#9b51e0"];
    for (let i = 0; i < 60; i++) party.push({ x, y, vx: (Math.random() - 0.5) * 10, vy: -Math.random() * 9 - 3, c: cols[i % cols.length] });
    fanfare();
  }

  // ---------- Editor ----------
  function lines() {
    const n = ta.value.split("\n").length;
    gutter.textContent = Array.from({ length: n }, (_, i) => (i + 1 === errLine ? "▶" : "") + (i + 1)).join("\n");
    gutter.scrollTop = ta.scrollTop;
  }
  ta.addEventListener("input", () => { errLine = 0; lines(); });
  ta.addEventListener("scroll", () => { gutter.scrollTop = ta.scrollTop; });
  ta.addEventListener("keydown", (e) => {
    const s = ta.selectionStart, v = ta.value;
    const lineStart = v.lastIndexOf("\n", s - 1) + 1;
    if (e.key === "Tab" && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && ta.selectionStart === ta.selectionEnd) {
      e.preventDefault(); document.execCommand("insertText", false, "    ");
    } else if (e.key === "Tab" && e.shiftKey) {
      e.preventDefault();
      const cut = (v.slice(lineStart).match(/^ {1,4}/) || [""])[0].length;
      if (cut) { ta.setSelectionRange(lineStart, lineStart + cut); document.execCommand("delete"); ta.setSelectionRange(Math.max(lineStart, s - cut), Math.max(lineStart, s - cut)); }
    } else if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const line = v.slice(lineStart, s), indent = line.match(/^ */)[0];
      document.execCommand("insertText", false, "\n" + indent + (/:\s*$/.test(line) ? "    " : ""));
    } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault(); $("run").click();
    }
  });
  function setCode(src) { ta.value = src; errLine = 0; lines(); }

  // ---------- Python worker ----------
  let worker = null, ready = false, pending = null, runId = 0, timer = 0;
  function startWorker() {
    ready = false; $("run").disabled = true; $("pystatus").textContent = "Loading Python…";
    worker = new Worker(BASE + "py-worker.js", { type: "module" });
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === "ready") { ready = true; $("pystatus").textContent = "Python ready ✓"; $("run").disabled = false; }
      else if (m.type === "failed") { $("pystatus").textContent = "Python didn't load"; out("Python couldn't load. Check the internet connection and reload the page.\n" + m.text, "err"); }
      else if (m.type === "out") out(m.text + "\n");
      else if (m.type === "result" && pending && m.id === pending.id) { clearTimeout(timer); const p = pending; pending = null; p.resolve(JSON.parse(m.json)); }
    };
    worker.postMessage({ type: "init", pyodide: PYODIDE, base: BASE, mission: M.py, extra: M.pyExtra || [], missionBase: M.pyBase ? new URL(M.pyBase, location.href).href : null });
  }
  function runPython(src) {
    return new Promise((resolve) => {
      pending = { id: ++runId, resolve };
      const library = (M.stages[stage].library || []).map((i) => passed[i] || "");
      worker.postMessage({ type: "run", id: runId, stage, code: src, library });
      timer = setTimeout(() => {
        worker.terminate(); pending = null;
        resolve({ ok: false, error: "Your code ran for over 10 seconds without finishing. Is there a loop that never ends? (Restarting Python…)", frames: [] });
        startWorker();
      }, TIMEOUT_MS);
    });
  }
  const outEl = $("console");
  function out(text, cls) {
    if (outEl.childNodes.length > 400) return;
    const s = document.createElement("span"); if (cls) s.className = cls; s.textContent = text; outEl.append(s);
    outEl.scrollTop = outEl.scrollHeight;
  }

  // ---------- Run ----------
  async function run() {
    if (!ready || pending) return;
    tone(520, 0.05);
    saved[stage] = ta.value; outEl.textContent = ""; $("metrics").hidden = true; errLine = 0; lines();
    $("run").disabled = true; $("run").textContent = "Running…";
    const r = await runPython(ta.value);
    $("run").textContent = "▶ Run"; $("run").disabled = !ready;
    tries++;
    result = r; playing = true; playStart = performance.now(); playT = 0;
    const frames = r.frames || [];
    const simEnd = frames.length ? frames[frames.length - 1].t : 0;
    playDur = Math.min(8, Math.max(simEnd > 0 ? 1.2 : 0, simEnd)) || 0;
    if (r.stdout) out(r.stdout);
    if (r.error) {
      out(r.error + "\n", "err");
      const m = /^Line (\d+)/.exec(r.error); if (m) { errLine = +m[1]; lines(); }
      tone(150, 0.3, "square");
      say("Your code stopped with an error. Read the red message: it tells you the line.");
      updateHud();
      return;
    }
    if (r.metrics) showMetrics(r.metrics);
    await new Promise((res) => setTimeout(res, playDur * 1000));
    playing = false;
    if (r.ok) {
      passed[stage] = ta.value;
      const got = tries === 1 ? 3 : tries === 2 ? 2 : 1;
      stars[stage] = Math.max(stars[stage], got);
      celebrate(canvas.width / 2, canvas.height / 2);
      say(`${"⭐".repeat(got)} ${r.msg}`);
      $("after").hidden = false; $("next").textContent = stage < M.stages.length - 1 ? "Next ➜" : "Finish 🏁";
      $("peek").hidden = true;
    } else {
      tone(200, 0.25, "square");
      say(r.msg);
      if (tries >= 3 && document.getElementById(`answer-${stage}`)) $("peek").hidden = false;
    }
    updateHud();
  }
  function showMetrics(rows) {
    const t = $("metrics"); t.innerHTML = ""; t.hidden = false;
    for (const [label, value, ok] of rows) {
      const tr = el("tr", {}, el("th", { text: label }), el("td", { text: value }), el("td", { text: ok === true ? "✅" : ok === false ? "❌" : "" }));
      t.append(tr);
    }
  }

  // ---------- Stages ----------
  function updateHud() {
    $("levelName").textContent = `${M.stageWord || "Stage"} ${stage + 1} of ${M.stages.length}`;
    $("stars").textContent = `⭐ ${sum(stars)}/${M.stages.length * 3}`;
    window.ICodeProgress && ICodeProgress.record(sum(stars), M.stages.length * 3);
  }
  function startStage(i) {
    stage = i; tries = 0; result = null; playing = false; hintN = 0;
    setCode(saved[i]); outEl.textContent = ""; $("metrics").hidden = true; $("after").hidden = true; $("peek").hidden = true; $("hinttext").hidden = true;
    say(M.stages[i].intro); updateHud();
  }
  let hintN = 0;
  $("hint").addEventListener("click", () => {
    const h = M.stages[stage].hints || [];
    if (!h.length) return;
    $("hinttext").hidden = false; $("hinttext").textContent = `💡 ${h[Math.min(hintN, h.length - 1)]}`; hintN++;
  });
  $("peek").addEventListener("click", () => { setCode(code("answer", stage)); $("peek").hidden = true; say("Here's one answer. Read it line by line, then press Run. Can you change it and still pass?"); });
  $("reset").addEventListener("click", () => { setCode(code("starter", stage)); });
  $("run").addEventListener("click", run);
  $("stay").addEventListener("click", () => { $("after").hidden = true; });
  $("next").addEventListener("click", () => {
    saved[stage] = ta.value;
    if (stage < M.stages.length - 1) { startStage(stage + 1); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    const tot = sum(stars), max = M.stages.length * 3;
    $("play").hidden = true; $("final").hidden = false;
    $("finalStars").textContent = `⭐ ${tot}/${max}`;
    $("finalText").textContent = tot === max ? M.perfect : M.good;
    $("final").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("again").addEventListener("click", () => { $("final").hidden = true; $("play").hidden = false; stars = stars.map(() => 0); startStage(0); window.scrollTo({ top: 0, behavior: "smooth" }); });
  $("share").addEventListener("click", async () => {
    const text = M.share(sum(stars), M.stages.length * 3), url = location.href.split("#")[0];
    if (navigator.share) { try { await navigator.share({ title: document.title, text, url }); } catch (_) {} }
    else { try { await navigator.clipboard.writeText(`${text} ${url}`); $("share").textContent = "Link copied!"; } catch (_) {} }
  });

  // ---------- Playback ----------
  // Frames are keyframes {t, ...numbers}. Numbers are blended between keyframes.
  function frameAt(frames, t) {
    if (!frames || !frames.length) return null;
    if (t <= frames[0].t) return frames[0];
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1], b = frames[i];
      if (t <= b.t) {
        const p = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1, f = {};
        for (const k in b) f[k] = typeof b[k] === "number" && typeof a[k] === "number" && k !== "carry" && k !== "claw" ? a[k] + (b[k] - a[k]) * p : (p < 1 ? a[k] : b[k]);
        return f;
      }
    }
    return frames[frames.length - 1];
  }
  function simTime() {
    if (!result) return 0;
    const frames = result.frames || [], end = frames.length ? frames[frames.length - 1].t : 0;
    if (!playing || !playDur) return end;
    return Math.min(end, ((performance.now() - playStart) / 1000) * (end / playDur));
  }

  // ---------- Chart ----------
  function drawChart(t) {
    const cv = $("chart"); if (!cv) return;
    const c = cv.getContext("2d"), Wc = cv.width, Hc = cv.height;
    c.clearRect(0, 0, Wc, Hc); c.fillStyle = "#fff"; c.fillRect(0, 0, Wc, Hc);
    const spec = result && result.chart ? result.chart : M.chartIdle && M.chartIdle(stage);
    if (!spec) return;
    const mainH = M.power ? Hc * 0.66 : Hc, L = 52, R = 12, Tp = 10, B = 28;
    const plot = (x0, y0, w, h, xr, yr, series, opts = {}) => {
      const X = (v) => x0 + ((v - xr[0]) / (xr[1] - xr[0])) * w, Y = (v) => y0 + h - ((Math.max(yr[0], Math.min(yr[1], v)) - yr[0]) / (yr[1] - yr[0])) * h;
      c.strokeStyle = "#d3deee"; c.lineWidth = 1; c.fillStyle = "#56697f"; c.font = "11px Roboto, sans-serif"; c.textAlign = "right";
      for (let k = 0; k <= 4; k++) { const v = yr[0] + ((yr[1] - yr[0]) * k) / 4; c.beginPath(); c.moveTo(x0, Y(v)); c.lineTo(x0 + w, Y(v)); c.stroke(); c.fillText(opts.ydec ? v.toFixed(opts.ydec) : Math.round(v), x0 - 6, Y(v) + 4); }
      c.textAlign = "center";
      const xs = opts.xstep || 1;
      if (!opts.noX) for (let k = xr[0]; k <= xr[1] + 1e-9; k += xs) c.fillText(+k.toFixed(2), X(k), y0 + h + 14);
      for (const hl of opts.hlines || []) { c.strokeStyle = hl.color; c.setLineDash([6, 4]); c.beginPath(); c.moveTo(x0, Y(hl.y)); c.lineTo(x0 + w, Y(hl.y)); c.stroke(); c.setLineDash([]); c.fillStyle = hl.color; c.textAlign = "right"; c.fillText(hl.label, x0 + w - 4, Y(hl.y) - 4); }
      for (const vl of opts.vlines || []) { c.strokeStyle = vl.color; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(X(vl.x), y0); c.lineTo(X(vl.x), y0 + h); c.stroke(); c.setLineDash([]); c.fillStyle = vl.color; c.textAlign = "left"; c.fillText(vl.label, X(vl.x) + 4, y0 + 12); }
      for (const s of series) {
        const pts = opts.all ? s.data : s.data.filter((p) => p[0] <= t + 1e-9);
        c.strokeStyle = c.fillStyle = s.color;
        if (s.dots) { for (const [x, y] of pts) { c.beginPath(); c.arc(X(x), Y(y), 2, 0, 7); c.fill(); } continue; }
        c.lineWidth = s.width || 2; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y)))); c.stroke();
      }
      if (opts.ylabel) { c.save(); c.translate(12, y0 + h / 2); c.rotate(-Math.PI / 2); c.fillStyle = "#56697f"; c.textAlign = "center"; c.fillText(opts.ylabel, 0, 0); c.restore(); }
    };
    plot(L, Tp, Wc - L - R, mainH - Tp - B, spec.x, spec.y, spec.series || [], { hlines: spec.hlines, vlines: spec.vlines, ylabel: spec.ylabel, xstep: spec.xstep, ydec: spec.ydec, all: spec.all });
    if (M.power) {
      const y0 = mainH + 4, h = Hc - y0 - 22;
      plot(L, y0, Wc - L - R, h, spec.x, [-100, 100], spec.power ? [spec.power] : [], { ylabel: "power %", hlines: [{ y: 0, label: "", color: "#9aa7b8" }] });
    }
    c.fillStyle = "#56697f"; c.textAlign = "center"; c.fillText(spec.xlabel || "time (s)", L + (Wc - L - R) / 2, mainH - 4);
    const names = [...(spec.series || []), ...(M.power && spec.power ? [spec.power] : [])];
    const lg = $("legend"), key = names.map((s) => s.name).join("|");
    if (lg.dataset.key !== key) {
      lg.dataset.key = key; lg.innerHTML = "";
      for (const s of names) { const i = el("span", { class: "key" }); i.style.background = s.color; lg.append(el("span", { class: "li" }, i, s.name)); }
    }
  }

  // ---------- Main loop ----------
  function loop(now) {
    T = now / 1000;
    const t = simTime();
    const state = result ? frameAt(result.frames, t) : null;
    ctx.save(); M.draw(ctx, { W: canvas.width, H: canvas.height, stage, state, result, t, T, playing }); ctx.restore();
    for (const p of party) { p.x += p.vx; p.y += p.vy; p.vy += 0.25; ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, 8, 8); }
    party = party.filter((p) => p.y < canvas.height + 20);
    if (M.chart) drawChart(result ? t : 0);
    requestAnimationFrame(loop);
  }

  startStage(0);
  startWorker();
  requestAnimationFrame(loop);
})();
