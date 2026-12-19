// Level 3 Design Log: a 5-minute checkpoint at the end of each unit's Practice phase, and the
// store behind the Level 3 capstone engineering notebook (web/level3-notebook/).
//
// Students log one failure they fixed: what went wrong, why, what they changed, and a before
// and after test number, with an optional sketch. Every entry is dated and initialed, the way a
// competition engineering notebook is judged.
//
//   <div class="card" id="designlog"></div>
//   <script src="../brand/designlog.js"></script>
//   <script>DesignLog(document.getElementById("designlog"), { unit: 2 });</script>
//
// A Level 4 page can add to the same notebook under a Level 3 unit, with its own heading and
// example: DesignLog(box, { unit: 7, title: "📓 Design Log: ...", hint: { problem: "...", ... } })
//
// The AI & Python path uses the same card as a Debug Log, in its own notebook:
//   DesignLog(box, { book: "ai", unit: "l3u4" })
// Its units and hints come from window.AIPATH (brand/aipath.js), and its entries go to
// the AI Lab Notebook (web/ai-notebook/), stored under a separate key.
//
// Storage: entries are kept in this browser only (localStorage), so the notebook page can
// collect them from every unit. Nothing is sent anywhere. The notebook page can download a
// backup file and load it on another computer.
(() => {
  const KEY = "icode.level3.notebook.v1";
  // Level 3 units in the order students learn them (Sensors Testbed moved up to Unit 3).
  const UNITS = [
    { n: 1, name: "Tug of War", page: "level3-tug",
      hint: { problem: "Our wheels slipped and the robot got pulled back.", cause: "Too much speed and not enough torque; the weight was over the back wheels.", change: "Swapped to a slower, stronger gear ratio and moved the battery forward.", measure: "pull test wins out of 5", before: 1, after: 4 } },
    { n: 2, name: "Freeze Tag", page: "level3-freeze",
      hint: { problem: "One tag counted as 3 hits, so the Touch LED went straight to red.", cause: "The forever loop checked the Bumper Switch many times while it was still pressed.", change: "Added wait until not Bumper pressed after counting the hit.", measure: "hits counted for 1 tag", before: 3, after: 1 } },
    { n: 3, name: "Sensors Testbed", page: null,
      hint: { problem: "The distance number on the Brain screen jumped around.", cause: "The sensor was aimed at the table edge and the loop printed with no wait.", change: "Raised the sensor, aimed it level and added a 0.1 second wait in the loop.", measure: "mm the reading jumped", before: 60, after: 5 } },
    { n: 4, name: "Treasure Hunt", page: "level3-treasure",
      hint: { problem: "The robot drove past the red cube.", cause: "The color sensor was too high to see the cube, and the robot drove too fast.", change: "Lowered the sensor 2 holes and slowed the drive velocity to 30%.", measure: "cubes found out of 5", before: 2, after: 5 } },
    { n: 5, name: "Up and Over", page: "level3-ratchet",
      hint: { problem: "The arm fell when the intake ran.", cause: "Both jobs shared one motor and nothing held the arm on the free side.", change: "Added a rubber band and a stop so the arm stays up.", measure: "cubes carried over the barrier out of 5", before: 1, after: 4 } },
    { n: 6, name: "Robot Soccer", page: "level3-soccer",
      hint: { problem: "Our goalie stopped at the wrong spot every time.", cause: "The Distance Sensor threshold was bigger than the far wall, so it always saw something.", change: "Lowered the threshold from 2500 mm to 1300 mm.", measure: "saves out of 5", before: 1, after: 4 } },
    { n: 7, name: "Competition 101", page: null,
      hint: { problem: "Our autonomous run turned too far and missed the goal.", cause: "The turn was timed, and it changed as the battery ran down.", change: "Used the inertial sensor heading to stop the turn.", measure: "degrees off target", before: 18, after: 2 } },
    { n: 8, name: "Quick Activities", page: "level3-drive",
      hint: { problem: "The robot stopped short of the cube.", cause: "We guessed the drive distance instead of measuring it.", change: "Measured with a ruler and used wheel turns × circumference.", measure: "mm off target", before: 90, after: 10 } },
  ];
  const KINDS = ["Gear skipping", "Tipping / center of mass", "Axle or part popping out", "Too much friction", "Sensor misread", "Code bug", "Driving or strategy", "Other"];

  // The AI & Python path's Debug Log: the same checkpoint, adapted for code and models.
  const AI_KEY = "icode.ai.notebook.v1";
  const AI_KINDS = ["Error message (crash)", "Wrong answer / logic bug", "Loop ran too many or too few times", "Text vs. number", "Messy or missing data",
    "Model overfit or underfit", "Unfair or biased result", "Other"];
  function book(name) {
    if (name !== "ai") return { key: KEY, units: UNITS, kinds: KINDS, notebook: "../level3-notebook/", word: "Design Log",
      intro: "Before you compete, log one thing that went wrong and how you fixed it. Judges at robotics competitions look for exactly this: a problem, the reason, the change, and a test that proves it worked.",
      sketch: "✏️ Sketch the failure (optional)", open: "Open my engineering notebook →", saved: "✅ Saved! It's in your engineering notebook now." };
    const P = window.AIPATH || { units: [] };
    return { key: AI_KEY, kinds: AI_KINDS, notebook: "../ai-notebook/", word: "Debug Log",
      units: P.units.map((u) => ({ n: u.id, name: `${u.badge} ${u.game}`, label: `Level ${u.level} · Unit ${u.unit}`, page: u.page, hint: u.hint })),
      intro: "Before you move on, log one bug or model problem you fixed. Real programmers and data scientists keep notes like this: what broke, why, what you changed, and a test number that proves it worked.",
      sketch: "✏️ Sketch it: a chart, a picture, or how the data looked (optional)", open: "Open my AI lab notebook →", saved: "✅ Saved! It's in your AI lab notebook now." };
  }
  function blank() { return { team: {}, logs: [], book: {} }; }
  function load(key = KEY) {
    try { const d = JSON.parse(localStorage.getItem(key) || "null"); if (d && Array.isArray(d.logs)) return { ...blank(), ...d }; } catch (_) {}
    return blank();
  }
  function save(d, key = KEY) {
    try { localStorage.setItem(key, JSON.stringify(d)); return true; } catch (_) { return false; }
  }
  const today = () => new Date().toISOString().slice(0, 10);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  // A small drawing pad. Returns { el, data(), clear(), set(url) }.
  function SketchPad(w = 440, h = 220) {
    const wrap = el("div", "dl-sketch");
    const c = el("canvas"); c.width = w; c.height = h; c.setAttribute("aria-label", "Sketch pad: draw with your finger or mouse");
    const tools = el("div", "dl-sketch-tools");
    const pens = [["#17304f", "Pen"], ["#FF3131", "Red pen"], ["#196bd0", "Blue pen"]];
    let col = pens[0][0], drawing = false, dirty = false, last = null;
    const ctx = c.getContext("2d");
    const wipe = () => { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = "#e6edf7"; for (let x = 20; x < w; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); } for (let y = 20; y < h; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); } dirty = false; };
    wipe();
    const pos = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * (w / r.width), (e.clientY - r.top) * (h / r.height)]; };
    c.addEventListener("pointerdown", (e) => { drawing = true; last = pos(e); c.setPointerCapture(e.pointerId); e.preventDefault(); });
    c.addEventListener("pointermove", (e) => {
      if (!drawing) return; const p = pos(e);
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...p); ctx.stroke();
      last = p; dirty = true;
    });
    const up = () => { drawing = false; };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    for (const [k, name] of pens) {
      const b = el("button", "ui small dl-pen"); b.type = "button"; b.title = name; b.setAttribute("aria-label", name);
      b.style.background = k; b.style.borderColor = k; b.textContent = "✏️";
      b.addEventListener("click", () => { col = k; tools.querySelectorAll(".dl-pen").forEach((x) => x.classList.toggle("on", x === b)); });
      if (k === col) b.classList.add("on");
      tools.append(b);
    }
    const clr = el("button", "ui small", "🧽 Clear sketch"); clr.type = "button"; clr.addEventListener("click", wipe);
    tools.append(clr);
    wrap.append(c, tools);
    return {
      el: wrap,
      data: () => (dirty ? c.toDataURL("image/jpeg", 0.7) : ""),
      clear: wipe,
      set(url) { wipe(); if (!url) return; const im = new Image(); im.onload = () => { ctx.drawImage(im, 0, 0, w, h); dirty = true; }; im.src = url; },
    };
  }

  function field(label, input) { const l = el("label", "dl-field"); l.append(el("span", "dl-lab", label), input); return l; }

  // The checkpoint card for one unit.
  function DesignLog(box, opts) {
    const B = book(opts.book);
    const KEY_HERE = B.key;
    const load = (k = KEY_HERE) => loadBook(k), save = (d, k = KEY_HERE) => saveBook(d, k);
    const U0 = B.units.find((u) => u.n === opts.unit);
    // A later level can log into a Level 3 unit with its own example: { unit: 7, hint: {...}, title: "..." }
    const U = opts.hint ? { ...U0, hint: { ...U0.hint, ...opts.hint } } : U0;
    box.classList.add("designlog");
    box.innerHTML = "";
    box.append(el("span", "part", opts.part || `${B.word} checkpoint · 5 minutes`));
    box.append(el("h2", null, opts.title || (U.label ? `📓 ${B.word}: ${U.label}, ${U.name}` : `📓 ${B.word}: Unit ${U.n}, ${U.name}`)));
    box.append(el("p", null, opts.intro || B.intro));

    const f = el("form", "dl-form"); f.noValidate = true;
    const inp = (ph, type = "text") => { const i = el(type === "area" ? "textarea" : "input"); if (type !== "area") i.type = type; i.placeholder = ph; i.autocomplete = "off"; if (type === "area") i.rows = 2; return i; };
    const kind = el("select"); for (const k of B.kinds) { const o = el("option", null, k); o.value = k; kind.append(o); }
    if (opts.kind) kind.value = opts.kind;
    const who = inp("Your initials, like M.K.");
    const problem = inp(`What went wrong? e.g. ${U.hint.problem}`, "area");
    const cause = inp(`Why did it happen? e.g. ${U.hint.cause}`, "area");
    const change = inp(`What did you change? e.g. ${U.hint.change}`, "area");
    const measure = inp(`What did you measure? e.g. ${U.hint.measure}`);
    const before = inp(String(U.hint.before), "number"), after = inp(String(U.hint.after), "number");
    before.step = "any"; after.step = "any";
    const pad = SketchPad();
    const nums = el("div", "dl-nums"); nums.append(field("Before the fix", before), field("After the fix", after));
    const sk = el("details", "dl-sk"); sk.append(el("summary", null, B.sketch), pad.el);
    const saveB = el("button", "ui go", "💾 Save to my notebook"); saveB.type = "submit";
    const msg = el("p", "dl-msg"); msg.setAttribute("aria-live", "polite");
    f.append(field("Kind of problem", kind), field("Written by", who), field("1. What went wrong?", problem), field("2. Why did it happen?", cause),
      field("3. What did you change?", change), field("4. How did you test it?", measure), nums, sk, saveB, msg);
    box.append(f);

    const list = el("div", "dl-list");
    const link = el("a", "dl-open", B.open); link.href = opts.notebook || B.notebook;
    box.append(list, link);
    box.append(el("p", "dl-privacy", `Your ${B.word} is saved only in this browser, on this device. Nothing is sent anywhere.`));

    const d0 = load(); if (d0.team && d0.team.initials) who.value = d0.team.initials;
    function renderList() {
      const d = load(), mine = d.logs.filter((g) => g.unit === U.n);
      list.innerHTML = "";
      if (!mine.length) { list.append(el("p", "dl-empty", "No entries for this unit yet.")); return; }
      list.append(el("p", "dl-count", `${mine.length} ${mine.length === 1 ? "entry" : "entries"} for ${U.label || `Unit ${U.n}`} · ${d.logs.length} in your notebook`));
      for (const g of mine) {
        const row = el("div", "dl-entry");
        const t = el("p"); t.append(el("b", null, `${g.date} · ${g.kind}`), ` (${g.who || "?"}) `, g.problem);
        const r = el("p", "dl-res", `Changed: ${g.change} · ${g.measure}: ${g.before} → ${g.after}`);
        const del = el("button", "ui small", "Delete"); del.type = "button";
        del.addEventListener("click", () => { const d2 = load(); d2.logs = d2.logs.filter((x) => x.id !== g.id); save(d2); renderList(); });
        row.append(t, r, del); list.append(row);
      }
    }
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const need = [[problem, "what went wrong"], [cause, "why it happened"], [change, "what you changed"]].filter(([i]) => !i.value.trim());
      if (need.length) { msg.className = "dl-msg no"; msg.textContent = `Add ${need.map((n) => n[1]).join(", ")} first.`; need[0][0].focus(); return; }
      const d = load();
      d.logs.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, unit: U.n, unitName: U.name, date: today(),
        who: who.value.trim(), kind: kind.value, problem: problem.value.trim(), cause: cause.value.trim(), change: change.value.trim(),
        measure: measure.value.trim() || "result", before: before.value === "" ? "" : +before.value, after: after.value === "" ? "" : +after.value,
        sketch: pad.data(), source: opts.source || location.pathname.split("/").filter(Boolean).pop() || "" });
      if (who.value.trim()) d.team = { ...d.team, initials: who.value.trim() };
      if (!save(d)) { msg.className = "dl-msg no"; msg.textContent = "This browser won't let the page save (private mode?). Print the page instead."; return; }
      for (const i of [problem, cause, change, measure, before, after]) i.value = "";
      pad.clear(); sk.open = false;
      msg.className = "dl-msg"; msg.textContent = B.saved;
      renderList();
      if (opts.onSave) opts.onSave();
    });
    renderList();
    // A game can fill in the log from what just happened on screen.
    return {
      suggest(s) {
        if (s.kind) kind.value = s.kind;
        if (s.problem && !problem.value) problem.value = s.problem;
        if (s.cause && !cause.value) cause.value = s.cause;
        if (s.change && !change.value) change.value = s.change;
        if (s.measure && !measure.value) measure.value = s.measure;
        if (s.before != null && before.value === "") before.value = s.before;
        if (s.after != null && after.value === "") after.value = s.after;
      },
      refresh: renderList,
    };
  }

  const loadBook = load, saveBook = save;
  window.L3Notebook = { KEY, UNITS, KINDS, load, save, today, SketchPad };
  window.AINotebook = { KEY: AI_KEY, KINDS: AI_KINDS, book: () => book("ai"), load: () => load(AI_KEY), save: (d) => save(d, AI_KEY), today, SketchPad };
  window.DesignLog = DesignLog;
})();
