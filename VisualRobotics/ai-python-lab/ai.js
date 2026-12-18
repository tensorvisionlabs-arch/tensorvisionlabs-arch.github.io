// AI & Python practice games: the picture above the code editor for each game.
// Pages load this before ../level4-lab/lab.js and set MISSION.draw = AIDRAW.<game>.
// Each draw gets the lab's view {W, H, stage, state, result, T, playing}; state.n
// counts how much of the result to show while the run plays back.
(() => {
  const INK = "#17304f", MUTED = "#56697f", LINE = "#d3deee", BLUE = "#196bd0", RED = "#FF3131", GREEN = "#319B51", GOLD = "#fbae26";
  const TOP = 36; // room for the level and star pills the lab shows over the picture
  const FRUIT = { lemon: "#f2c230", apple: "#e03b3b", plum: "#7b4bb7" };
  const PEN = { red: "#e03b3b", orange: "#f28c28", yellow: "#e6b800", green: "#319B51", blue: "#196bd0", purple: "#7b4bb7", pink: "#e0559b", black: "#17304f" };

  function bg(c, W, H, color = "#f4faff") { c.fillStyle = color; c.fillRect(0, -TOP, W, H + TOP); }
  function text(c, s, x, y, { size = 14, color = INK, align = "left", bold = false, font = "Roboto, sans-serif" } = {}) {
    c.fillStyle = color; c.font = `${bold ? "700 " : ""}${size}px ${font}`; c.textAlign = align; c.fillText(s, x, y);
  }
  function wrap(c, s, maxW) {
    const words = String(s).split(" "), lines = [];
    let cur = "";
    for (const w of words) {
      const t = cur ? cur + " " + w : w;
      if (c.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
    }
    lines.push(cur);
    return lines;
  }
  function rr(c, x, y, w, h, r, fill, stroke) {
    c.beginPath(); c.roundRect(x, y, w, h, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2; c.stroke(); }
  }
  const count = (state, all) => (state && typeof state.n === "number" ? Math.max(0, Math.min(all, Math.floor(state.n + 1e-6))) : all);
  function idle(c, W, H, lines) {
    lines.forEach((s, i) => text(c, s, W / 2, H / 2 - (lines.length - 1) * 12 + i * 24, { size: i ? 14 : 17, color: i ? MUTED : INK, align: "center", bold: !i }));
  }

  // A chart frame: axes, ticks and a mapping from data to pixels.
  function axes(c, box, xr, yr, { xlabel = "", ylabel = "", xstep = 1, ystep = null, grid = true } = {}) {
    const [x0, y0, w, h] = box;
    const X = (v) => x0 + ((v - xr[0]) / (xr[1] - xr[0])) * w;
    const Y = (v) => y0 + h - ((v - yr[0]) / (yr[1] - yr[0])) * h;
    c.lineWidth = 1; c.strokeStyle = LINE;
    const ys = ystep || niceStep(yr[1] - yr[0]);
    for (let v = Math.ceil(yr[0] / ys) * ys; v <= yr[1] + 1e-9; v += ys) {
      if (grid) { c.beginPath(); c.moveTo(x0, Y(v)); c.lineTo(x0 + w, Y(v)); c.stroke(); }
      text(c, +v.toFixed(2), x0 - 6, Y(v) + 4, { size: 11, color: MUTED, align: "right" });
    }
    if (xstep) for (let v = xr[0]; v <= xr[1] + 1e-9; v += xstep) text(c, +v.toFixed(2), X(v), y0 + h + 14, { size: 11, color: MUTED, align: "center" });
    c.strokeStyle = "#8a9bb3"; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0, y0 + h); c.lineTo(x0 + w, y0 + h); c.stroke();
    if (xlabel) text(c, xlabel, x0 + w / 2, y0 + h + 30, { size: 12, color: MUTED, align: "center" });
    if (ylabel) { c.save(); c.translate(x0 - 36, y0 + h / 2); c.rotate(-Math.PI / 2); text(c, ylabel, 0, 0, { size: 12, color: MUTED, align: "center" }); c.restore(); }
    return { X, Y };
  }
  function niceStep(span) {
    const raw = span / 5, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
  }
  function bars(c, box, items, { color = BLUE, highlight = null, expect = null, ymax = null, label = true } = {}) {
    const [x0, y0, w, h] = box;
    const top = ymax || Math.max(1, ...items.map((b) => b[1]), ...(expect || [0])) * 1.12;
    const { Y } = axes(c, box, [0, 1], [0, top], { xstep: 0 });
    const bw = w / items.length;
    items.forEach(([name, v], i) => {
      const x = x0 + i * bw + bw * 0.15, bh = (v / top) * h;
      c.fillStyle = highlight && highlight(i, name) ? GOLD : color;
      rr(c, x, y0 + h - bh, bw * 0.7, Math.max(0, bh), 4, c.fillStyle);
      if (label) text(c, String(name).slice(0, 7), x + bw * 0.35, y0 + h + 14, { size: 11, color: MUTED, align: "center" });
      if (expect) { c.strokeStyle = RED; c.lineWidth = 2; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(x - 2, Y(expect[i])); c.lineTo(x + bw * 0.7 + 2, Y(expect[i])); c.stroke(); c.setLineDash([]); }
    });
  }
  function pixels(c, x, y, size, px, cols, { on = INK, off = "#fff", heat = null } = {}) {
    const rows = px.length / cols, s = size / Math.max(cols, rows);
    for (let i = 0; i < px.length; i++) {
      const cx = x + (i % cols) * s, cy = y + Math.floor(i / cols) * s;
      if (heat) {
        const v = Math.max(-1, Math.min(1, px[i] / heat));
        c.fillStyle = v >= 0 ? `rgba(25,107,208,${v})` : `rgba(255,49,49,${-v})`;
        c.fillRect(cx, cy, s, s);
      } else { c.fillStyle = px[i] ? on : off; c.fillRect(cx, cy, s - 1, s - 1); }
    }
    c.strokeStyle = LINE; c.lineWidth = 1; c.strokeRect(x - 0.5, y - 0.5, s * cols, s * rows);
  }
  // Pass/fail cards for games that test a function on many inputs.
  function board(c, W, H, rows, n, fmt) {
    const show = rows.slice(0, Math.min(n, 12)), cols = 2, cw = (W - 36) / cols, ch = 34;
    show.forEach((r, i) => {
      const x = 12 + (i % cols) * (cw + 12), y = 50 + Math.floor(i / cols) * (ch + 8);
      const [a, b, pass] = fmt(r);
      rr(c, x, y, cw, ch, 9, pass ? "#e4f4e9" : "#fdeaea", pass ? "#a6d9b5" : "#f3b2b2");
      text(c, pass ? "✅" : "❌", x + 8, y + 22, { size: 14 });
      c.font = "12px Roboto, sans-serif";
      text(c, a.length > 44 ? a.slice(0, 43) + "…" : a, x + 30, y + 14, { size: 12, color: MUTED });
      text(c, b.length > 40 ? b.slice(0, 39) + "…" : b, x + 30, y + 29, { size: 13, bold: true });
    });
    if (rows.length > 12 && n >= rows.length) text(c, `+ ${rows.length - 12} more tests`, W / 2, H - 10, { size: 12, color: MUTED, align: "center" });
  }

  const AIDRAW = {};

  // ---------- Level 1 ----------
  AIDRAW.chat = (c, { W, H, state, result }) => {
    bg(c, W, H, "#eef3fb");
    if (!result || !result.chat) return idle(c, W, H, ["Your chatbot will talk here", "Write some Python, then press Run"]);
    const lines = result.chat.slice(0, count(state, result.chat.length));
    c.font = "15px Roboto, sans-serif";
    const blocks = lines.map(([who, s]) => ({ who, rows: wrap(c, s || " ", W * 0.62) }));
    let y = H - 10;
    for (let i = blocks.length - 1; i >= 0 && y > 20; i--) {
      const b = blocks[i], h = b.rows.length * 19 + 14, w = Math.min(W * 0.66, Math.max(...b.rows.map((r) => c.measureText(r).width)) + 24);
      y -= h + 8;
      const x = b.who === "bot" ? 18 : W - 18 - w;
      rr(c, x, y, w, h, 14, b.who === "bot" ? "#fff" : BLUE, b.who === "bot" ? LINE : null);
      b.rows.forEach((r, k) => text(c, r, x + 12, y + 22 + k * 19, { size: 15, color: b.who === "bot" ? INK : "#fff" }));
    }
  };

  AIDRAW.turtle = (c, { W, H, stage, state, result, T }) => {
    bg(c, W, H, "#fffdf6");
    const S = stage === 1 ? 1.05 : stage === 2 ? 1.25 : 1.3, ox = W / 2 + (stage === 1 ? -75 * S : stage === 2 ? 0 : -50 * S), oy = H / 2 + (stage === 1 ? -20 * S : stage === 2 ? 0 : 50 * S);
    const P = (x, y) => [ox + x * S, oy - y * S];
    const tgt = (result && result.target) || AIDRAW._targets[stage];
    c.lineCap = "round";
    c.strokeStyle = "#d9dee8"; c.lineWidth = 8;
    for (const s of tgt) { c.beginPath(); c.moveTo(...P(s[0], s[1])); c.lineTo(...P(s[2], s[3])); c.stroke(); }
    let tx = 0, ty = 0, th = 0;
    if (result && result.segs) {
      const n = count(state, result.segs.length);
      c.lineWidth = 3;
      result.segs.slice(0, n).forEach((s) => { c.strokeStyle = PEN[s[4]] || BLUE; c.beginPath(); c.moveTo(...P(s[0], s[1])); c.lineTo(...P(s[2], s[3])); c.stroke(); });
      const last = result.segs[n - 1];
      if (last) { tx = last[2]; ty = last[3]; th = Math.atan2(last[3] - last[1], last[2] - last[0]) * 180 / Math.PI; }
      if (n === result.segs.length && result.turtle) [tx, ty, th] = result.turtle;
    }
    const [px, py] = P(tx, ty), a = -th * Math.PI / 180;
    c.save(); c.translate(px, py); c.rotate(a);
    c.fillStyle = GREEN; c.beginPath(); c.ellipse(0, 0, 11, 8, 0, 0, 7); c.fill();
    c.beginPath(); c.arc(13, 0, 4.5, 0, 7); c.fill(); c.restore();
    text(c, "gray = target picture", 12, H - 12, { size: 12, color: MUTED });
  };
  // Targets for the idle picture (the same shapes turtle_art.py checks).
  AIDRAW._targets = (() => {
    const draw = (prog) => { let x = 0, y = 0, h = 0; const segs = []; prog({ f(n) { const nx = x + n * Math.cos(h * Math.PI / 180), ny = y + n * Math.sin(h * Math.PI / 180); segs.push([x, y, nx, ny]); x = nx; y = ny; }, l(d) { h += d; }, r(d) { h -= d; } }); return segs; };
    return [
      draw((t) => { for (let i = 0; i < 4; i++) { t.f(100); t.l(90); } }),
      draw((t) => { for (let i = 0; i < 5; i++) { t.f(150); t.r(144); } }),
      draw((t) => { for (let j = 0; j < 12; j++) { for (let i = 0; i < 4; i++) { t.f(70); t.l(90); } t.l(30); } }),
    ];
  })();

  AIDRAW.guess = (c, { W, H, stage, state, result }) => {
    bg(c, W, H);
    if (stage < 2) {
      const title = stage === 0 ? "🔢 Checker tests" : "✊✋✌️ Rock-paper-scissors tests";
      text(c, title, 14, 32, { size: 16, bold: true });
      if (!result || !result.rows) return idle(c, W, H, ["Your function will be tested here", stage === 0 ? "check(guess, secret)" : "winner(you, bot)"]);
      return board(c, W, H, result.rows, count(state, result.rows.length), (r) => [r[0], `returned “${r[1]}”${r[3] ? "" : `, want “${r[2]}”`}`, r[3]]);
    }
    const x0 = 30, x1 = W - 30, X = (v) => x0 + ((v - 1) / 99) * (x1 - x0), y = 180;
    text(c, "🤖 Guess Bot: find the secret number from 1 to 100", 14, 32, { size: 16, bold: true });
    c.strokeStyle = LINE; c.lineWidth = 6; c.lineCap = "round"; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
    for (const v of [1, 25, 50, 75, 100]) text(c, v, X(v), y + 26, { size: 12, color: MUTED, align: "center" });
    if (!result || !result.frames || result.frames.length < 1 || result.secret == null) return text(c, "Press Run: your bot tries every secret from 1 to 100.", W / 2, 110, { size: 14, color: MUTED, align: "center" });
    const f = result.frames[Math.max(0, count(state, result.frames.length) - 1)];
    c.strokeStyle = BLUE; c.lineWidth = 10; c.beginPath(); c.moveTo(X(f.low), y); c.lineTo(X(f.high), y); c.stroke();
    text(c, "secret", X(result.secret), y - 54, { size: 12, color: GREEN, align: "center", bold: true });
    c.fillStyle = GREEN; c.beginPath(); c.moveTo(X(result.secret), y - 8); c.lineTo(X(result.secret) - 7, y - 44); c.lineTo(X(result.secret) + 7, y - 44); c.fill();
    rr(c, X(f.g) - 22, y + 38, 44, 28, 8, GOLD); text(c, Math.round(f.g), X(f.g), y + 58, { size: 15, bold: true, align: "center" });
    text(c, `Guess ${Math.floor(f.n)}: ${Math.round(f.g)} · range ${Math.round(f.low)} to ${Math.round(f.high)}`, W / 2, 90, { size: 16, align: "center", bold: true });
    text(c, `The blue bar is where the secret can still be (secret = ${result.secret}).`, W / 2, 116, { size: 13, color: MUTED, align: "center" });
  };

  AIDRAW.quiz = (c, { W, H, stage, state, result }) => {
    bg(c, W, H);
    const titles = ["📝 Quiz grader tests", "🎲 Random quiz picks", "🏆 Leaderboard tests"];
    text(c, titles[stage], 14, 32, { size: 16, bold: true });
    if (!result || !result.rows) return idle(c, W, H, ["Your function will be tested here", ["score(answers, key)", "pick_questions(bank, n)", "leaderboard(names, points)"][stage]]);
    if (stage === 1) {
      (result.picks || []).slice(0, count(state, 4) ? 4 : 0).forEach((p, i) => {
        const y = 46 + i * 68; rr(c, 12, y, W - 24, 62, 10, "#fff", LINE);
        text(c, `Game ${i + 1}`, 24, y + 20, { size: 13, bold: true, color: BLUE });
        p.slice(0, 3).forEach((q, k) => text(c, "• " + String(q).slice(0, 60), 24, y + 36 + k * 13, { size: 11, color: INK }));
      });
      return;
    }
    if (stage === 2 && result.board) {
      const names = String(result.board[1]).split(", ");
      const medals = ["🥇", "🥈", "🥉"], hs = [120, 160, 90], order = [1, 0, 2];
      order.forEach((k, i) => { const x = 60 + i * 150, h = hs[i]; rr(c, x, H - 30 - h, 120, h, 8, ["#c9d6ea", GOLD, "#e2b07a"][i]); text(c, medals[k], x + 60, H - 40 - h, { size: 26, align: "center" }); text(c, names[k] || "?", x + 60, H - 30 - h + 30, { size: 16, bold: true, align: "center" }); });
      text(c, `Players: ${result.board[0].slice(0, 70)}`, 14, 56, { size: 12, color: MUTED });
      text(c, result.board[3] ? "✅ matches the real top 3" : `❌ real top 3: ${result.board[2]}`, 14, 76, { size: 13, bold: true, color: result.board[3] ? GREEN : RED });
      return;
    }
    board(c, W, H, result.rows, count(state, result.rows.length), (r) => [r[0], `returned ${r[1]}${r[3] ? "" : `, want ${r[2]}`}`, r[3]]);
  };

  // ---------- Level 2 ----------
  AIDRAW.survey = (c, { W, H, stage, state, result }) => {
    bg(c, W, H);
    const heads = ["name", "grade", "pet", "books", "screen_hours"];
    text(c, "📄 survey.csv", 14, 28, { size: 15, bold: true });
    if (!result || !result.table) return idle(c, W, H, ["A new class survey every run", "Read it with the csv module"]);
    const n = count(state, result.table.length), cw = [64, 48, 72, 50, 96], rows = result.table.slice(0, 12);
    let x = 12;
    heads.forEach((h, i) => { if (i === result.col) rr(c, x - 4, 36, cw[i], 18 + rows.length * 17, 6, "#fff4d6"); text(c, h, x, 50, { size: 12, bold: true, color: i === result.col ? "#9a6b00" : MUTED }); x += cw[i]; });
    rows.slice(0, n).forEach((r, k) => {
      let xx = 12;
      r.forEach((v, i) => { text(c, v, xx, 68 + k * 17, { size: 12, color: v === "99" ? RED : INK, bold: v === "99" }); xx += cw[i]; });
    });
    text(c, `…${result.table.length} rows`, 12, H - 8, { size: 11, color: MUTED });
    const box = [W - 200, 50, 186, H - 100];
    const items = stage === 0 ? result.bars : stage === 1 ? [["avg", result.bars.reduce((s, b) => s + b[1], 0) / result.bars.length], ["most", Math.max(...result.bars.map((b) => b[1]))], ["least", Math.min(...result.bars.map((b) => b[1]))]]
      : [...result.bars].sort((a, b) => a[1] - b[1]).map((b) => [b[0], Math.min(b[1], 8)]);
    bars(c, box, items, { label: stage !== 2, highlight: stage === 2 ? (i) => i === Math.floor(items.length / 2) - 0 || i === Math.floor((items.length - 1) / 2) : null, ymax: stage === 2 ? 8.5 : null });
    if (stage === 2) text(c, "sorted · gold = middle · 99 cut off", W - 107, H - 30, { size: 11, color: MUTED, align: "center" });
  };

  AIDRAW.charts = (c, { W, H, stage, state, result }) => {
    bg(c, W, H, "#fff");
    const p = result && result.plot;
    if (!p || !p.calls.length) return idle(c, W, H, ["Your chart will appear here", ["plt.bar(names, counts)", "plt.plot(DAYS, TEMPS)", "plt.scatter(HOURS, SCORES)"][stage]]);
    const g = state ? Math.min(1, state.g || 0) : 1;
    text(c, p.title || "(no title)", W / 2, 26, { size: 16, bold: true, align: "center", color: p.title ? INK : "#b0bccd" });
    const box = [64, 44, W - 88, H - 96];
    const call = p.calls[p.calls.length - 1];
    if (call.kind === "bar") {
      bars(c, box, call.x.map((x, i) => [x, (+call.y[i] || 0) * g]), { ymax: Math.max(1, ...call.y.map(Number)) * 1.15 });
    } else {
      const xsNum = call.x.every((v) => typeof v === "number");
      const xs = xsNum ? call.x : call.x.map((_, i) => i);
      const ys = call.y.map(Number);
      const xr = [Math.min(...xs), Math.max(...xs)], lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo) * 0.15 || 1;
      if (xr[0] === xr[1]) xr[1] += 1;
      const step = xsNum ? niceStep(xr[1] - xr[0]) : 0;
      const xlo = xsNum ? Math.floor(xr[0] / step) * step : xr[0] - 0.3, xhi = xsNum ? Math.ceil(xr[1] / step) * step : xr[1] + 0.3;
      const { X, Y } = axes(c, box, [xlo, xhi], [Math.floor(lo - pad), Math.ceil(hi + pad)], { xstep: step });
      if (!xsNum) xs.forEach((x, i) => text(c, call.x[i], X(x), box[1] + box[3] + 14, { size: 11, color: MUTED, align: "center" }));
      const n = Math.ceil(xs.length * g);
      c.strokeStyle = c.fillStyle = BLUE; c.lineWidth = 3;
      if (call.kind === "line") { c.beginPath(); xs.slice(0, n).forEach((x, i) => (i ? c.lineTo(X(x), Y(ys[i])) : c.moveTo(X(x), Y(ys[i])))); c.stroke(); }
      xs.slice(0, n).forEach((x, i) => { c.beginPath(); c.arc(X(x), Y(ys[i]), call.kind === "line" ? 4 : 6, 0, 7); c.fill(); });
    }
    text(c, p.xlabel, box[0] + box[2] / 2, H - 14, { size: 12, color: MUTED, align: "center" });
    if (p.ylabel) { c.save(); c.translate(16, box[1] + box[3] / 2); c.rotate(-Math.PI / 2); text(c, p.ylabel, 0, 0, { size: 12, color: MUTED, align: "center" }); c.restore(); }
  };

  AIDRAW.dice = (c, { W, H, stage, state, result }) => {
    bg(c, W, H, "#fff");
    if (!result || (!result.bars && !result.darts)) return idle(c, W, H, ["Your simulation's results show here", ["6,000 rolls of one die", "12,000 rolls of two dice", "Throw random darts to find pi"][stage]]);
    if (result.darts) {
      const n = count(state, result.darts.length), s = H - 40, x0 = 30, y0 = 20;
      c.fillStyle = "#f4f7fc"; c.fillRect(x0, y0, s, s);
      c.strokeStyle = BLUE; c.lineWidth = 2; c.beginPath(); c.arc(x0, y0 + s, s, -Math.PI / 2, 0); c.stroke(); c.strokeRect(x0, y0, s, s);
      let inside = 0;
      result.darts.slice(0, n).forEach(([x, y]) => { const hit = x * x + y * y <= 1; inside += hit; c.fillStyle = hit ? BLUE : RED; c.beginPath(); c.arc(x0 + x * s, y0 + s - y * s, 2.5, 0, 7); c.fill(); });
      const tx = x0 + s + 24;
      text(c, `${n} darts`, tx, 60, { size: 16, bold: true });
      text(c, `${inside} landed in the quarter circle`, tx, 86, { size: 13, color: BLUE });
      text(c, `4 × ${inside} / ${n || 1} = ${(4 * inside / (n || 1)).toFixed(3)}`, tx, 112, { size: 13 });
      text(c, "Your estimate_pi(20000):", tx, 160, { size: 13, color: MUTED });
      text(c, String(result.estimate), tx, 190, { size: 26, bold: true, color: result.ok ? GREEN : RED });
      text(c, "real pi = 3.14159…", tx, 214, { size: 13, color: MUTED });
      return;
    }
    const g = state ? Math.min(1, state.g || 0) : 1;
    text(c, stage === 0 ? "How often each face came up" : "How often each sum came up", W / 2, 24, { size: 15, bold: true, align: "center" });
    bars(c, [64, 40, W - 84, H - 80], result.bars.map(([k, v]) => [k, v * g]), { expect: result.expect, ymax: Math.max(...result.bars.map((b) => b[1]), ...result.expect) * 1.15 });
    text(c, "red dashes = what a perfect die would give", W / 2, H - 8, { size: 12, color: RED, align: "center" });
  };

  // ---------- Level 3 ----------
  AIDRAW.sorter = (c, { W, H, stage, state, result }) => {
    bg(c, W, H, "#fff");
    const box = [56, 16, W - 190, H - 62];
    const { X, Y } = axes(c, box, [0, 10], [0, 10], { xlabel: "size →", ylabel: "redness →", xstep: 2, ystep: 2, grid: false });
    const labels = (result && result.labels) || ["lemon", "apple", "plum"].slice(0, stage ? 3 : 2);
    if (result && result.grid) {
      result.grid.forEach((row, j) => [...row].forEach((ch, i) => {
        const l = labels[+ch]; if (!l) return;
        c.fillStyle = FRUIT[l] + "33"; c.fillRect(X(i / 2), Y((j + 1) * 10 / 14), box[2] / 20 + 0.5, box[3] / 14 + 0.5);
      }));
    }
    for (const [x, y, l] of (result && result.train) || []) { c.fillStyle = FRUIT[l]; c.globalAlpha = 0.85; c.beginPath(); c.arc(X(x), Y(y), 5, 0, 7); c.fill(); c.globalAlpha = 1; }
    if (result && result.test) {
      result.test.slice(0, count(state, result.test.length)).forEach(([x, y, l, p]) => {
        c.fillStyle = FRUIT[p] || "#999"; c.strokeStyle = p === l ? INK : RED; c.lineWidth = p === l ? 1.5 : 3;
        c.beginPath(); c.rect(X(x) - 6, Y(y) - 6, 12, 12); c.fill(); c.stroke();
      });
    }
    const lx = W - 120;
    text(c, "Fruit", lx, 34, { size: 14, bold: true });
    labels.forEach((l, i) => { c.fillStyle = FRUIT[l]; c.beginPath(); c.arc(lx + 6, 54 + i * 22, 6, 0, 7); c.fill(); text(c, l, lx + 18, 59 + i * 22, { size: 13 }); });
    const ly = 70 + labels.length * 22;
    c.fillStyle = INK; c.beginPath(); c.arc(lx + 6, ly, 4, 0, 7); c.fill(); text(c, "training", lx + 18, ly + 4, { size: 12, color: MUTED });
    c.strokeStyle = INK; c.lineWidth = 1.5; c.strokeRect(lx, ly + 14, 11, 11); text(c, "test: your label", lx + 18, ly + 24, { size: 12, color: MUTED });
    c.strokeStyle = RED; c.lineWidth = 3; c.strokeRect(lx, ly + 36, 11, 11); text(c, "red edge = wrong", lx + 18, ly + 46, { size: 12, color: MUTED });
    if (result && result.grid) text(c, "shading = what your", lx, ly + 76, { size: 12, color: MUTED }), text(c, "classify() would say", lx, ly + 92, { size: 12, color: MUTED });
  };

  AIDRAW.fit = (c, { W, H, stage, state, result }) => {
    bg(c, W, H, "#fff");
    if (stage < 2) {
      const box = [56, 16, W - 80, H - 62];
      const { X, Y } = axes(c, box, [0, 10], [0, 26], { xlabel: "toppings →", ylabel: "price ($) →", xstep: 1, ystep: 5 });
      const data = (result && result.data) || [];
      if (result && result.lines) {
        const k = Math.max(0, Math.min(result.lines.length - 1, Math.floor((state && state.k) || 0)));
        const [m, b] = result.lines[k];
        c.strokeStyle = "rgba(255,49,49,.35)"; c.lineWidth = 1.5;
        for (const [x, y] of data) { c.beginPath(); c.moveTo(X(x), Y(y)); c.lineTo(X(x), Y(Math.max(0, Math.min(26, m * x + b)))); c.stroke(); }
        c.save(); c.beginPath(); c.rect(box[0], box[1], box[2], box[3]); c.clip();
        c.strokeStyle = RED; c.lineWidth = 3; c.beginPath(); c.moveTo(X(0), Y(b)); c.lineTo(X(10), Y(m * 10 + b)); c.stroke(); c.restore();
        text(c, `price = ${(+m).toFixed(2)} × toppings + ${(+b).toFixed(2)}`, box[0] + 10, box[1] + 18, { size: 14, bold: true, color: RED });
        if (result.lines.length > 1) text(c, `training step ${k + 1} of ${result.lines.length}`, box[0] + 10, box[1] + 38, { size: 12, color: MUTED });
      } else idle(c, W, H, ["Every dot is a pizza", "Press Run to draw your line"]);
      c.fillStyle = BLUE;
      for (const [x, y] of data) { c.beginPath(); c.arc(X(x), Y(y), 5, 0, 7); c.fill(); }
      return;
    }
    const left = [48, 16, W * 0.52 - 60, H - 62];
    const { X, Y } = axes(c, left, [0, 10], [0, 16], { xlabel: "x →", xstep: 2, ystep: 4 });
    if (result && result.curves) {
      c.save(); c.beginPath(); c.rect(left[0], left[1], left[2], left[3]); c.clip();
      const draw = (pts, color, wdt) => { c.strokeStyle = color; c.lineWidth = wdt; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y)))); c.stroke(); };
      draw(result.curves["8"], "rgba(255,49,49,.6)", 2);
      if (result.pick) draw(result.curves[String(result.pick)], GREEN, 3);
      c.restore();
    }
    const tr = (result && result.train) || [], te = (result && result.test) || [];
    c.fillStyle = BLUE; for (const [x, y] of tr) { c.beginPath(); c.arc(X(x), Y(y), 4.5, 0, 7); c.fill(); }
    c.strokeStyle = GOLD; c.lineWidth = 2.5; for (const [x, y] of te) { c.beginPath(); c.arc(X(x), Y(y), 4.5, 0, 7); c.stroke(); }
    text(c, "● train  ○ test", left[0] + 6, left[1] + 14, { size: 12, color: MUTED });
    if (result && result.curves) text(c, "red = degree 8" + (result.pick ? `, green = degree ${result.pick}` : ""), left[0] + 6, left[1] + 30, { size: 12, color: MUTED });
    const right = [W * 0.52 + 30, 16, W * 0.48 - 44, H - 62];
    const rows = (result && result.rows) || [];
    const cap = 6;
    const ax = axes(c, right, [1, 8], [0, cap], { xlabel: "degree →", ystep: 1 });
    if (!rows.length) return text(c, "errors appear here", right[0] + right[2] / 2, right[1] + right[3] / 2, { size: 13, color: MUTED, align: "center" });
    const line = (k, color) => { c.strokeStyle = c.fillStyle = color; c.lineWidth = 2.5; c.beginPath(); rows.forEach((r, i) => (i ? c.lineTo(ax.X(r[0]), ax.Y(Math.min(cap, r[k]))) : c.moveTo(ax.X(r[0]), ax.Y(Math.min(cap, r[k]))))); c.stroke(); rows.forEach((r) => { c.beginPath(); c.arc(ax.X(r[0]), ax.Y(Math.min(cap, r[k])), 3.5, 0, 7); c.fill(); }); };
    line(1, BLUE); line(2, GOLD);
    text(c, "train error", right[0] + 8, right[1] + 14, { size: 12, color: BLUE, bold: true });
    text(c, "test error (off the top = huge)", right[0] + 8, right[1] + 30, { size: 12, color: "#b07800", bold: true });
  };

  AIDRAW.neuron = (c, { W, H, stage, state, result }) => {
    bg(c, W, H, "#fff");
    if (stage === 0) {
      // a neuron diagram, then the test board
      if (!result || !result.rows) {
        const cx = W / 2 + 60, cy = H / 2;
        ["x1", "x2", "x3"].forEach((n, i) => { const y = cy - 70 + i * 70; c.strokeStyle = LINE; c.lineWidth = 3; c.beginPath(); c.moveTo(110, y); c.lineTo(cx - 40, cy); c.stroke(); rr(c, 70, y - 16, 40, 32, 8, "#eef5ff", BLUE); text(c, n, 90, y + 5, { size: 13, bold: true, align: "center" }); text(c, `× w${i + 1}`, (110 + cx - 40) / 2, (y + cy) / 2 - 6, { size: 12, color: MUTED, align: "center" }); });
        c.fillStyle = BLUE; c.beginPath(); c.arc(cx, cy, 40, 0, 7); c.fill(); text(c, "Σ + bias", cx, cy + 5, { size: 14, bold: true, color: "#fff", align: "center" });
        c.strokeStyle = LINE; c.beginPath(); c.moveTo(cx + 40, cy); c.lineTo(cx + 120, cy); c.stroke();
        text(c, "> 0 ? 1 : 0", cx + 128, cy + 5, { size: 14, bold: true });
        return;
      }
      text(c, "🧠 Neuron tests", 14, 32, { size: 16, bold: true });
      return board(c, W, H, result.rows, count(state, result.rows.length), (r) => [r[0], `gave ${r[2]}${r[4] ? "" : `, want ${r[3]}`}`, r[4]]);
    }
    if (stage === 1) {
      text(c, "Weights", 20, 26, { size: 14, bold: true });
      if (result && result.weights) {
        const mx = Math.max(0.01, ...result.weights.map(Math.abs));
        pixels(c, 20, 36, 130, result.weights, 5, { heat: mx });
        text(c, "blue = 'looks like X'", 20, 186, { size: 11, color: BLUE });
        text(c, "red = 'looks like O'", 20, 202, { size: 11, color: RED });
        text(c, `bias ${result.bias}`, 20, 222, { size: 12, color: MUTED });
      } else { pixels(c, 20, 36, 130, Array(25).fill(0), 5, { heat: 1 }); text(c, "all 0 before training", 20, 186, { size: 11, color: MUTED }); }
      text(c, "New pictures it never trained on", 180, 26, { size: 14, bold: true });
      const tests = (result && result.test) || [];
      tests.slice(0, count(state, tests.length)).forEach(([p, l, g], i) => {
        const x = 180 + (i % 8) * 46, y = 38 + Math.floor(i / 8) * 76;
        pixels(c, x, y, 38, p, 5);
        text(c, g ? "X" : "O", x + 19, y + 56, { size: 14, bold: true, align: "center", color: g === l ? GREEN : RED });
      });
      if (!tests.length) text(c, "Train your neuron, then press Run", 180, 80, { size: 13, color: MUTED });
      return;
    }
    text(c, "A layer of 10 neurons: what each one learned", 14, 22, { size: 14, bold: true });
    if (result && result.layer) result.layer.forEach((w, d) => {
      const mx = Math.max(0.01, ...w.map(Math.abs)), x = 14 + d * 54;
      pixels(c, x, 30, 40, w, 5, { heat: mx }); text(c, d, x + 14, 104, { size: 12, bold: true, align: "center" });
    });
    else text(c, "(appears after you run)", 14, 60, { size: 12, color: MUTED });
    text(c, "Test digits and what your predict() said", 14, 134, { size: 14, bold: true });
    const tests = (result && result.test) || [];
    tests.slice(0, count(state, tests.length)).forEach(([p, d, g], i) => {
      const x = 14 + (i % 15) * 36, y = 144 + Math.floor(i / 15) * 76;
      pixels(c, x, y, 28, p, 5);
      text(c, g, x + 10, y + 56, { size: 14, bold: true, align: "center", color: g === d ? GREEN : RED });
    });
  };

  // Every picture is drawn below the pills: shift down and hand over the height that's left.
  for (const [name, fn] of Object.entries(AIDRAW)) {
    if (typeof fn !== "function") continue;
    AIDRAW[name] = (c, view) => { c.save(); c.translate(0, TOP); fn(c, { ...view, H: view.H - TOP }); c.restore(); };
  }
  window.AIDRAW = AIDRAW;
})();
