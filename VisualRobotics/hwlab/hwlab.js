// Shared helpers for the hands-on hardware labs: talking, sounds, confetti,
// the Part A quick-check questions, sharing and printing.
// A page sets up its own canvas and calls HW.quiz(...), HW.say(...), etc.
// Nothing is stored or sent anywhere.
window.HW = (() => {
  const $ = (id) => document.getElementById(id);
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  function tsLink(video, sec) {
    const a = document.createElement("a");
    a.className = "ts"; a.href = `${video}&t=${sec}s`; a.target = "_blank"; a.rel = "noopener";
    a.textContent = `▶ ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
    return a;
  }

  function say(html) { $("say").innerHTML = html; } // only ever the page's own strings
  function wireSpeak() {
    const b = $("speak"); if (!b) return;
    b.addEventListener("click", () => {
      if (!("speechSynthesis" in window)) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance($("say").textContent.replace(/[^\p{L}\p{N}\s.,!?'’+=:-]/gu, ""));
      u.rate = 0.9; speechSynthesis.speak(u);
    });
  }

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

  const party = [];
  function celebrate(x, y) {
    const cols = ["#FF3131", "#fbae26", "#196bd0", "#319B51", "#9b51e0"];
    for (let i = 0; i < 60; i++) party.push({ x, y, vx: (Math.random() - 0.5) * 10, vy: -Math.random() * 9 - 3, c: cols[i % cols.length] });
    fanfare();
  }
  function drawParty(ctx, H) {
    for (const p of party) { p.x += p.vx; p.y += p.vy; p.vy += 0.25; ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, 8, 8); }
    for (let i = party.length - 1; i >= 0; i--) if (party[i].y > H + 20) party.splice(i, 1);
  }

  // Part A: questions = [{ title, text?, at?, stem, opts, right, why }]
  // Each right answer on the first try earns 1 star. onChange() runs after every answer.
  function quiz(boxId, video, questions, onChange) {
    const state = { stars: questions.map(() => 0), done: questions.map(() => false) };
    function render() {
      const box = $(boxId); box.innerHTML = "";
      questions.forEach((q, i) => {
        const wrap = document.createElement("div"); wrap.className = "q";
        const h = document.createElement("h3"); h.textContent = `${q.title} `; if (video && q.at != null) h.append(tsLink(video, q.at));
        wrap.append(h);
        if (q.text) { const p = document.createElement("p"); p.textContent = q.text; wrap.append(p); }
        const stem = document.createElement("p"); stem.className = "stem"; stem.textContent = q.stem;
        const opts = document.createElement("div"); opts.className = "opts";
        const why = document.createElement("p"); why.className = "why"; why.hidden = true;
        let tries = 0;
        q.opts.forEach((t, j) => {
          const b = document.createElement("button"); b.type = "button"; b.className = "ui"; b.textContent = t;
          b.addEventListener("click", () => {
            if (state.done[i]) return;
            tries++;
            if (j === q.right) {
              b.classList.add("right"); state.done[i] = true; state.stars[i] = tries === 1 ? 1 : 0; tone(784, 0.12);
              why.className = "why"; why.textContent = `✅ ${q.why}`;
              opts.querySelectorAll("button").forEach((x) => (x.disabled = x !== b));
            } else {
              b.classList.add("wrong"); b.disabled = true; tone(200, 0.15, "sawtooth");
              why.className = "why no"; why.textContent = q.nope || "Not quite. Think about it again, or watch that part of the video. ";
              if (video && q.at != null) why.append(tsLink(video, q.at));
            }
            why.hidden = false; onChange && onChange();
          });
          opts.append(b);
        });
        wrap.append(stem, opts, why); box.append(wrap);
      });
    }
    state.reset = () => { state.stars = questions.map(() => 0); state.done = questions.map(() => false); render(); };
    state.total = () => sum(state.stars);
    render();
    return state;
  }

  function wireShare(buttonId, textFn) {
    $(buttonId).addEventListener("click", async () => {
      const text = textFn(), url = location.href.split("#")[0];
      if (navigator.share) { try { await navigator.share({ title: document.title, text, url }); } catch (_) {} }
      else { try { await navigator.clipboard.writeText(`${text} ${url}`); $(buttonId).textContent = "Link copied!"; } catch (_) {} }
    });
  }

  function rect(ctx, x, y, w, h, col, r = 4) { ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
  function label(ctx, text, x, y, col = "#17304f", size = 12, align = "center") { ctx.fillStyle = col; ctx.font = `bold ${size}px Roboto, sans-serif`; ctx.textAlign = align; ctx.fillText(text, x, y); }
  function gear(ctx, x, y, r, n, rot, col) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = col; ctx.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n, rr = i % 2 ? r - Math.max(3, r * 0.09) : r + Math.max(3, r * 0.09); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, 7); ctx.fill();
    ctx.fillStyle = "#fbae26"; ctx.beginPath(); ctx.arc(r * 0.72, 0, Math.max(3, r * 0.12), 0, 7); ctx.fill();
    ctx.fillStyle = "#2c3e66"; ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  }

  wireSpeak();
  return { $, sum, say, tone, celebrate, drawParty, quiz, wireShare, tsLink, rect, label, gear };
})();
