// Block-to-text bridge for the Roblox Lua mini-labs. One engine, three steps:
//   1. Blocks + Lua: snap blocks, the matching Lua appears beside them, run them on a small 2D scene.
//   2. Fill the blanks: the blocks fade, the Lua stays, pick the missing words.
//   3. Type it: type the line yourself; it is checked against the accepted forms.
// A lab is a config object (lab.js beside each page) so node can test it without a browser:
//   { id, title, lead, W, H, initial(c), draw(ctx, state, t), palette[], challenges[], blanks[], typed[], studio[], vocab[] }
// Nothing is scored or saved: the real game is built in Roblox Studio.
(function (root) {
  // ---------- engine (no DOM) ----------
  // Lua text with spaces and quote style ignored, so  x = 'a'  and  x="a"  match.
  function normalizeLua(s) {
    return String(s).trim().split(/("[^"]*"|'[^']*')/).map((part, i) => (i % 2
      ? '"' + part.slice(1, -1) + '"'
      : part.replace(/\s+/g, " ").replace(/\s*([=<>~+\-*\/(),:.{}\[\]])\s*/g, "$1"))).join("").trim();
  }

  const paletteDef = (lab, key) => lab.palette.find((p) => p.key === key);

  // The Lua for a program of block instances: [{ key, v: [values] }]
  function luaFor(lab, program) {
    const lines = [];
    for (const b of program) lines.push(...paletteDef(lab, b.key).lua(b.v || []).split("\n"));
    return lines;
  }

  // Run a program on a fresh scene. Returns { state, error }.
  function runProgram(lab, program, caseDef) {
    const state = lab.initial(caseDef || {});
    for (const b of program) {
      const err = paletteDef(lab, b.key).apply(state, b.v || []);
      if (err) return { state, error: err };
    }
    return { state, error: null };
  }

  // Run a challenge: every case must pass. Returns { pass, rows: [{ label, ok, msg }], state }.
  function runChallenge(lab, ch, program) {
    const cases = ch.cases && ch.cases.length ? ch.cases : [{}];
    const rows = []; let last = null;
    for (const c of cases) {
      const r = runProgram(lab, program, c);
      last = r.state;
      if (r.error) { rows.push({ label: c.label || "", ok: false, msg: r.error }); continue; }
      const res = ch.check(r.state, c);
      rows.push({ label: c.label || "", ok: res === true, msg: res === true ? (c.okMsg || "") : res });
    }
    return { pass: rows.every((r) => r.ok), rows, state: last };
  }

  // Check a typed line. Returns { ok, msg }.
  function checkTyped(item, text) {
    const n = normalizeLua(text);
    if (!n) return { ok: false, msg: "Type a line first." };
    if (item.accept.some((a) => normalizeLua(a) === n)) return { ok: true, msg: "" };
    for (const near of item.near || []) if (near.test(n, text)) return { ok: false, msg: near.msg };
    if (item.accept.some((a) => normalizeLua(a).toLowerCase() === n.toLowerCase())) return { ok: false, msg: "So close! Lua cares about capital letters, so check each one." };
    if ((String(text).match(/"/g) || []).length % 2 || (String(text).match(/'/g) || []).length % 2) return { ok: false, msg: "Check your quote marks: text goes between a pair of them." };
    if ((String(text).match(/\(/g) || []).length !== (String(text).match(/\)/g) || []).length) return { ok: false, msg: "Check your brackets: every ( needs a )." };
    return { ok: false, msg: item.hint || "Not quite. Look at the Lua from step 1 and try again." };
  }

  // Check the chosen words of a fill-in-the-blank line. Returns { ok, wrong: [index of wrong blanks] }.
  function checkBlanks(item, picks) {
    const blanks = item.lines.filter((l) => typeof l !== "string");
    const wrong = blanks.map((b, i) => (picks[i] === b.answer ? -1 : i)).filter((i) => i >= 0);
    return { ok: wrong.length === 0, wrong };
  }

  const engine = { normalizeLua, luaFor, runProgram, runChallenge, checkTyped, checkBlanks };
  if (typeof document === "undefined") { if (typeof module !== "undefined" && module.exports) module.exports = engine; root.RobloxBridge = engine; return; }

  // ---------- page (DOM) ----------
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const KW = /\b(local|function|if|then|else|elseif|end|while|do|for|in|return|true|false|nil|and|or|not)\b/g;
  function colorLua(line) {
    const m = /^(.*?)(--.*)$/.exec(line);
    const code = m ? m[1] : line, cmt = m ? m[2] : "";
    const out = esc(code).split(/(&quot;[^]*?&quot;|"[^"]*")/).map((p, i) => (i % 2 ? `<span class="s">${p}</span>` : p.replace(KW, '<span class="k">$1</span>'))).join("");
    return out + (cmt ? `<span class="c">${esc(cmt)}</span>` : "");
  }

  // Small shared pictures: Zip the robot, the sky and the ground.
  const art = {
    sky(ctx, W, H) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#8fd3ff"); g.addColorStop(1, "#d9f1ff"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); },
    ground(ctx, W, y, H) { ctx.fillStyle = "#5fbf5f"; ctx.fillRect(0, y, W, H - y); ctx.fillStyle = "#8a5a3c"; ctx.fillRect(0, y + 14, W, H - y - 14); },
    zip(ctx, x, y, s = 1, mood = "ok") {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.fillStyle = "#196bd0"; ctx.beginPath(); ctx.roundRect(-16, -34, 32, 30, 8); ctx.fill();
      ctx.fillStyle = "#fbae26"; ctx.fillRect(-10, -20, 20, 8);
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-6, -28, 4, 0, 7); ctx.arc(6, -28, 4, 0, 7); ctx.fill();
      ctx.fillStyle = "#17304f"; ctx.beginPath(); ctx.arc(-6, -28, 2, 0, 7); ctx.arc(6, -28, 2, 0, 7); ctx.fill();
      ctx.strokeStyle = "#17304f"; ctx.lineWidth = 2; ctx.beginPath();
      if (mood === "oops") ctx.arc(0, -8, 5, Math.PI, 0); else ctx.arc(0, -14, 5, 0, Math.PI);
      ctx.stroke();
      ctx.fillStyle = "#17304f"; ctx.fillRect(-12, -4, 7, 8); ctx.fillRect(5, -4, 7, 8);
      ctx.restore();
    },
    flag(ctx, x, y) { ctx.fillStyle = "#fff"; ctx.fillRect(x, y - 50, 3, 50); ctx.fillStyle = "#FF3131"; ctx.beginPath(); ctx.moveTo(x + 3, y - 50); ctx.lineTo(x + 30, y - 40); ctx.lineTo(x + 3, y - 30); ctx.fill(); },
  };

  function mount(lab) {
    const $ = (id) => document.getElementById(id);
    const root = $("app");
    root.innerHTML = `
      <header><p class="eyebrow">iCode Roblox Lua</p><h1>${esc(lab.title)}</h1><p class="lead">${esc(lab.lead)}</p></header>
      <div class="tabs3" role="tablist" aria-label="Step">
        <button type="button" role="tab" data-step="0" class="on">1 · Blocks → Lua</button>
        <button type="button" role="tab" data-step="1">2 · Fill the blanks</button>
        <button type="button" role="tab" data-step="2">3 · Type it</button>
      </div>
      <section class="stage" aria-label="Scene"><canvas id="scene" width="${lab.W}" height="${lab.H}" role="img" aria-label="${esc(lab.alt || lab.title)}"></canvas><div class="hud"><span class="pill" id="goal"></span></div></section>
      <section class="card" id="work" aria-live="polite"></section>
      <section class="card studio"><h2>Now in Roblox Studio</h2><ol id="studio"></ol><p class="label">The real game is built and tested in Roblox Studio. Nothing here is scored.</p></section>
      <a class="more-games" href="../gaming-path/">Back to the Gaming path</a>
      <section class="card learn"><details><summary>Learn it: words in this lab</summary><dl id="vocab"></dl></details><p class="label">Standards: to be added.</p></section>
      <footer><p>For iCode students. Nothing you do here is sent anywhere or saved.</p></footer>`;
    $("studio").innerHTML = lab.studio.map((s) => `<li>${esc(s)}</li>`).join("");
    $("vocab").innerHTML = lab.vocab.map(([w, d]) => `<dt>${esc(w)}</dt><dd>${esc(d)}</dd>`).join("");

    const canvas = $("scene"), ctx = canvas.getContext("2d");
    let step = 0, idx = [0, 0, 0], program = [], state = lab.initial({}), runAt = 0, done = [[], [], []], picks = [];

    function frame(now) {
      const t = runAt ? (now / 1000 - runAt) : 0;
      lab.draw(ctx, state, t, art);
      requestAnimationFrame(frame);
    }
    function play(s) { state = s; runAt = performance.now() / 1000; }

    function items() { return [lab.challenges, lab.blanks, lab.typed][step]; }
    function setStep(n) { step = n; document.querySelectorAll("[data-step]").forEach((b) => b.classList.toggle("on", +b.dataset.step === n)); program = []; picks = []; state = lab.initial({}); runAt = 0; render(); }
    document.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => setStep(+b.dataset.step)));

    function head() {
      const list = items(), i = idx[step], it = list[i];
      $("goal").textContent = `${["Challenge", "Blanks", "Type it"][step]} ${i + 1} of ${list.length}`;
      const nav = `<div class="row"><button type="button" id="prev" ${i === 0 ? "disabled" : ""}>Back</button><button type="button" id="next" ${i === list.length - 1 ? "disabled" : ""}>Skip ahead</button></div>`;
      return `<h2>${esc(it.title)}</h2><p class="say">${esc(it.prompt)}</p>` + (done[step][i] ? `<p class="ok">✅ Done. Try another or move to the next step.</p>` : "") + nav;
    }
    function wireNav() {
      const go = (d) => { idx[step] += d; program = []; picks = []; state = lab.initial({}); runAt = 0; render(); };
      if ($("prev")) $("prev").addEventListener("click", () => go(-1));
      if ($("next")) $("next").addEventListener("click", () => go(1));
    }

    function render() {
      const el = $("work"), it = items()[idx[step]];
      if (step === 0) renderBlocks(el, it); else if (step === 1) renderBlanks(el, it); else renderTyped(el, it);
      wireNav();
    }

    function blockRow(b, n) {
      const def = paletteDef(lab, b.key);
      const sel = (def.params || []).map((p, k) => `<select data-n="${n}" data-k="${k}" aria-label="${esc(p.label || "value")}">${p.options.map(([lbl, val]) => `<option value="${esc(val)}" ${String(b.v[k]) === String(val) ? "selected" : ""}>${esc(lbl)}</option>`).join("")}</select>`).join(" ");
      return `<li class="blk"><span>${esc(def.label)}</span> ${sel} <button type="button" class="x" data-del="${n}" aria-label="Remove this block">✕</button></li>`;
    }
    function luaBox() {
      const lines = (lab.header || []).concat(luaFor(lab, program));
      return `<pre class="lua" aria-label="Your Lua code">${lines.length ? lines.map(colorLua).join("\n") : '<span class="c">-- add blocks to see your Lua code here</span>'}</pre>`;
    }
    function renderBlocks(el, it) {
      el.innerHTML = head() + `
        <span class="label">Blocks: tap to add</span>
        <div class="pal">${lab.palette.map((p) => `<button type="button" data-add="${p.key}">${esc(p.label)}</button>`).join("")}</div>
        <span class="label">Your blocks</span>
        <ol class="prog" id="prog">${program.length ? program.map(blockRow).join("") : '<li class="empty">Tap a block above</li>'}</ol>
        <span class="label">The Lua code for your blocks</span>${luaBox()}
        <div class="row"><button type="button" class="go" id="run">▶ Run</button><button type="button" id="clear">Clear</button></div>
        <ul class="fb" id="fb"></ul>`;
      el.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => {
        const def = paletteDef(lab, b.dataset.add);
        program.push({ key: def.key, v: (def.params || []).map((p) => p.options[p.default || 0][1]) }); renderBlocks(el, it); wireNav();
      }));
      el.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { program.splice(+b.dataset.del, 1); renderBlocks(el, it); wireNav(); }));
      el.querySelectorAll("select[data-n]").forEach((s) => s.addEventListener("change", () => {
        const def = paletteDef(lab, program[+s.dataset.n].key), opt = def.params[+s.dataset.k].options.find(([, v]) => String(v) === s.value);
        program[+s.dataset.n].v[+s.dataset.k] = opt[1]; el.querySelector(".lua").outerHTML = luaBox();
      }));
      $("clear").addEventListener("click", () => { program = []; state = lab.initial({}); runAt = 0; renderBlocks(el, it); wireNav(); });
      $("run").addEventListener("click", () => {
        const r = runChallenge(lab, it, program);
        play(r.state);
        $("fb").innerHTML = r.rows.map((x) => `<li class="${x.ok ? "ok" : "bad"}">${x.ok ? "✅" : "❌"} ${esc(x.label)} ${esc(x.msg)}</li>`).join("") + (r.pass ? `<li class="ok">🎉 Challenge complete! Peek at the Lua above: that is what you will type in Roblox Studio.</li>` : "");
        if (r.pass) done[0][idx[0]] = true;
      });
    }

    function renderBlanks(el, it) {
      let b = -1;
      const code = it.lines.map((l) => { if (typeof l === "string") return esc(l); b++; return `<select data-b="${b}" aria-label="Blank ${b + 1}"><option value="">?</option>${l.blank.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join("")}</select>`; }).join("");
      el.innerHTML = head() + `<span class="label">Pick the missing words</span><pre class="lua fill">${code}</pre><div class="row"><button type="button" class="go" id="chk">Check my line</button></div><ul class="fb" id="fb"></ul>`;
      picks = []; el.querySelectorAll("select[data-b]").forEach((s) => s.addEventListener("change", () => { picks[+s.dataset.b] = s.value; s.classList.remove("wrong"); }));
      $("chk").addEventListener("click", () => {
        const r = checkBlanks(it, picks);
        el.querySelectorAll("select[data-b]").forEach((s) => s.classList.toggle("wrong", r.wrong.includes(+s.dataset.b)));
        $("fb").innerHTML = r.ok ? `<li class="ok">✅ ${esc(it.explain)}</li>` : `<li class="bad">❌ ${r.wrong.length === 1 ? "One blank is" : "Some blanks are"} not right yet. ${esc(it.hint || "")}</li>`;
        if (r.ok) { done[1][idx[1]] = true; const s = lab.initial({}); it.effect(s); play(s); }
      });
    }

    function renderTyped(el, it) {
      el.innerHTML = head() + `<span class="label">Type your Lua here</span><textarea id="code" rows="2" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Type your Lua code"></textarea><div class="row"><button type="button" class="go" id="chk">▶ Run my code</button></div><ul class="fb" id="fb"></ul>`;
      $("chk").addEventListener("click", () => {
        const r = checkTyped(it, $("code").value);
        $("fb").innerHTML = r.ok ? `<li class="ok">✅ That is real Roblox Lua! ${esc(it.explain)}</li>` : `<li class="bad">❌ ${esc(r.msg)}</li>`;
        if (r.ok) { done[2][idx[2]] = true; const s = lab.initial({}); it.effect(s); play(s); }
      });
    }

    requestAnimationFrame(frame);
    setStep(0);
  }

  root.RobloxBridge = Object.assign({ mount, art }, engine);
})(typeof window !== "undefined" ? window : globalThis);
