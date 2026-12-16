// MathQuest STAAR item component (anywidget front-end module).
// Runs in Colab/Jupyter through anywidget today; the same render() can be mounted in the web app later
// by passing any object with get / set / save_changes / on / off (a "model").
//
// Synced state (Python <-> browser):
//   item        {format, picture:{kind:"money"|"pizza"|"bars"|"strip"|"numberline"|"models"|"note"
//                                  |"groups"|"array"|"triangle"|"tape"|"eqboxes"|"iotable", ...},
//                options:[{letter,text,parts}], tiles:[cents] or [fraction / number labels], inline, hot:"shade"|"tick"|"pick", whole,
//                groups:{mode:"share"|"group", total, groups|size, noun, emoji, container}, grid:{rows, columns}, eq:{keys, letter}}
//   response    the student's answer, in the same strings the Python grader reads
//   submit_count / next_count   counters the browser bumps; Python observes them
//   feedback    {state:"ok"|"bad"|"hint", msg, next:bool, nonce}
//   highlight   {denom | option | tile | slices | bar | bar_eaten | bars | jumps | models | groups | group | row | rows, nonce}
//               guidance-mode focus (animated)
//   solution    {letters | amount | counts | fraction | shade | symbol | symbols | tick | pick | labels | equation | number | groups | grid}
//               shown when the answer is revealed
//   enabled     whether the answer can still be changed / submitted

import { drawG6Picture, mountG6 } from "./staar6.js?v=e2eb5861c9";

const COIN = {
  25: { r: 30, face: "#D3D8E0", edge: "#7D8794", name: "quarter" },
  10: { r: 21, face: "#DCE0E6", edge: "#7D8794", name: "dime" },
  5: { r: 26, face: "#C9CFD7", edge: "#6F7884", name: "nickel" },
  1: { r: 23, face: "#CC7C3E", edge: "#7E4519", name: "penny" },
};
const BILLS = [2000, 1000, 500, 100];
const NAMES = { 2000: ["$20 bill", "$20 bills"], 1000: ["$10 bill", "$10 bills"], 500: ["$5 bill", "$5 bills"],
  100: ["$1 bill", "$1 bills"], 25: ["quarter", "quarters"], 10: ["dime", "dimes"], 5: ["nickel", "nickels"], 1: ["penny", "pennies"] };
const reduceMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, reduceMotion() ? 0 : ms));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function coinSVG(c, scale = 1) {
  const s = COIN[c], r = s.r * scale, w = r * 2 + 4;
  const fs = c === 10 ? 9 * scale : 10.5 * scale;
  return `<svg class="mq-coin-svg" width="${w}" height="${w}" viewBox="0 0 ${w} ${w}" aria-hidden="true">
    <circle cx="${w / 2}" cy="${w / 2}" r="${r}" fill="${s.face}" stroke="${s.edge}" stroke-width="2.5"/>
    <circle cx="${w / 2}" cy="${w / 2}" r="${r * 0.8}" fill="none" stroke="${s.edge}" stroke-width="1" stroke-dasharray="2 2.5"/>
    <text x="${w / 2}" y="${w / 2 + fs / 3}" text-anchor="middle" font-size="${fs}" font-weight="800" fill="#222" font-family="system-ui,sans-serif">${s.name}</text></svg>`;
}
function billSVG(c, scale = 1) {
  const w = 100 * scale, h = 48 * scale, v = c / 100;
  return `<svg class="mq-bill-svg" width="${w}" height="${h}" viewBox="0 0 100 48" aria-hidden="true">
    <rect x="1.5" y="1.5" width="97" height="45" rx="5" fill="#A3CF9F" stroke="#3F6F3E" stroke-width="2.5"/>
    <rect x="6" y="6" width="88" height="36" rx="3" fill="none" stroke="#3F6F3E" stroke-width="1" stroke-dasharray="3 2"/>
    <ellipse cx="50" cy="24" rx="14" ry="15" fill="#CFE6CB" stroke="#3F6F3E" stroke-width="1.2"/>
    <text x="50" y="30" text-anchor="middle" font-size="16" font-weight="900" fill="#1E3A1D" font-family="system-ui,sans-serif">$${v}</text>
    <text x="10" y="16" font-size="10" font-weight="800" fill="#1E3A1D" font-family="system-ui,sans-serif">${v}</text>
    <text x="90" y="41" text-anchor="end" font-size="10" font-weight="800" fill="#1E3A1D" font-family="system-ui,sans-serif">${v}</text></svg>`;
}
const tokenSVG = (c, scale) => (BILLS.includes(c) ? billSVG(c, scale) : coinSVG(c, scale));
const label = (c, k = 1) => NAMES[c][k === 1 ? 0 : 1];

function pictureHTML(pairs, cls = "mq-picture", scale = 1) {
  const list = [];
  [...pairs].sort((a, b) => b[0] - a[0]).forEach(([c, k]) => { for (let i = 0; i < k; i++) list.push(c); });
  const bills = list.filter((c) => BILLS.includes(c)), coins = list.filter((c) => !BILLS.includes(c));
  const tok = (c) => `<span class="mq-token" data-denom="${c}" title="${label(c)}">${tokenSVG(c, scale)}</span>`;
  return `<div class="${cls}">${bills.length ? `<div class="mq-row">${bills.map(tok).join("")}</div>` : ""}
    ${coins.length ? `<div class="mq-row">${coins.map(tok).join("")}</div>` : ""}</div>`;
}

const fracHTML = (t) => {
  const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(String(t));
  return m ? `<span class="mq-frac"><span>${m[1]}</span><span>${m[2]}</span></span>` : esc(t);
};

function slicePath(i, d, r, c) {
  if (d === 1) return `M${c - r},${c} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0`;
  const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / d, a1 = a0 + (2 * Math.PI) / d;
  const pt = (a) => `${(c + r * Math.cos(a)).toFixed(2)},${(c + r * Math.sin(a)).toFixed(2)}`;
  return `M${c},${c} L${pt(a0)} A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${pt(a1)} Z`;
}
function pizzaHTML(pic, interactive) {
  const size = 220, c = size / 2, r = c - 8, shaded = new Set(pic.shaded || []);
  let s = `<svg class="mq-pizza mq-shape${interactive ? " hot" : ""}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="pizza cut into ${pic.d} equal slices">`;
  for (let i = 0; i < pic.d; i++) {
    const mid = -Math.PI / 2 + ((i + 0.5) * 2 * Math.PI) / pic.d;
    s += `<path class="mq-slice${shaded.has(i) ? " on" : ""}" data-i="${i}" data-cx="${(c + r * 0.6 * Math.cos(mid)).toFixed(1)}" data-cy="${(c + r * 0.6 * Math.sin(mid)).toFixed(1)}" d="${slicePath(i, pic.d, r, c)}"${interactive ? ` tabindex="0" role="button" aria-label="slice ${i + 1}"` : ""}/>`;
  }
  s += `<circle class="mq-crust" cx="${c}" cy="${c}" r="${r}"/><g class="mq-badges"></g></svg>`;
  return `<div class="mq-picture mq-center">${s}${interactive ? `<span class="mq-chip mq-shaded-count">0 shaded</span>` : ""}</div>`;
}
function barsHTML(pic) {
  const W = 420, H = 46;
  return `<div class="mq-picture mq-bars">${pic.bars.map((b, bi) => {
    const cw = (W - 4) / b.d;
    let pieces = "";
    for (let i = 0; i < b.d; i++) pieces += `<rect class="mq-piece${i < b.eaten ? " eaten" : ""}" data-p="${i}" data-cx="${(2 + i * cw + cw / 2).toFixed(1)}" x="${(2 + i * cw).toFixed(1)}" y="2" width="${cw.toFixed(1)}" height="${H - 4}" rx="4"/>`;
    return `<div class="mq-bar-row" data-bar="${bi}"><div class="mq-bar-name">${esc(b.name)}'s bar</div>
      <svg class="mq-bar" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(b.name)}'s bar: ${b.d} pieces, ${b.eaten} eaten">${pieces}<g class="mq-badges"></g></svg></div>`;
  }).join("")}<div class="mq-legend"><span class="mq-key eaten"></span> eaten &nbsp; <span class="mq-key"></span> not eaten</div></div>`;
}
// Fraction strips / rectangles: one or more strips the same width, cut into equal parts.
function stripHTML(pic, interactive) {
  const W = 420, H = 52;
  return `<div class="mq-picture mq-center">${pic.strips.map((st, si) => {
    const cw = (W - 4) / st.parts;
    let parts = "";
    for (let i = 0; i < st.parts; i++) {
      parts += `<rect class="mq-slice mq-part${i < st.shaded ? " on" : ""}" data-i="${i}" data-cx="${(2 + i * cw + cw / 2).toFixed(1)}" data-cy="${H / 2}" x="${(2 + i * cw).toFixed(1)}" y="2" width="${cw.toFixed(1)}" height="${H - 4}"${interactive && si === 0 ? ` tabindex="0" role="button" aria-label="part ${i + 1}"` : ""}/>`;
    }
    return `<svg class="mq-strip${si === 0 ? " mq-shape" : ""}${interactive && si === 0 ? " hot" : ""}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(pic.noun || "strip")} cut into ${st.parts} equal parts, ${st.shaded} shaded">${parts}<g class="mq-badges"></g></svg>`;
  }).join("")}${interactive ? `<span class="mq-chip mq-shaded-count">0 shaded</span>` : ""}</div>`;
}

// Number line from 0 to 1: tick marks, labelled points, answer boxes, a bracket, or a second line below.
function numberLineSVG(nl, opts = {}) {
  const W = 460, x0 = 30, x1 = W - 30, y = opts.y || 50, n = nl.parts;
  const X = (t) => (x0 + ((x1 - x0) * t) / n).toFixed(1);
  let s = `<line class="mq-nl-axis" x1="${x0 - 14}" y1="${y}" x2="${x1 + 14}" y2="${y}"/>`;
  for (let t = 0; t <= n; t++) {
    const end = t === 0 || t === n;
    s += `<line class="mq-nl-tick" x1="${X(t)}" y1="${y - (end ? 14 : 10)}" x2="${X(t)}" y2="${y + (end ? 14 : 10)}"/>`;
    if (opts.hot && t > 0 && t < n) {
      s += `<circle class="mq-tick" data-t="${t}" data-cx="${X(t)}" data-cy="${y - 26}" cx="${X(t)}" cy="${y}" r="13" tabindex="0" role="button" aria-label="tick mark ${t} after 0"/>`;
    } else {
      s += `<circle class="mq-tickdot" data-t="${t}" data-cx="${X(t)}" data-cy="${y - 26}" cx="${X(t)}" cy="${y}" r="0"/>`;
    }
  }
  s += `<text class="mq-nl-num" x="${X(0)}" y="${y + 34}" text-anchor="middle">0</text><text class="mq-nl-num" x="${X(n)}" y="${y + 34}" text-anchor="middle">1</text>`;
  (nl.points || []).forEach((p) => {
    s += `<circle class="mq-nl-point" cx="${X(p.tick)}" cy="${y}" r="7"/>`;
    if (p.label) s += `<text class="mq-nl-label" x="${X(p.tick)}" y="${y - 20}" text-anchor="middle">${esc(p.label)}</text>`;
  });
  (nl.boxes || []).forEach((b) => {
    s += `<g class="mq-nl-box" data-box="${esc(b.label)}"><rect x="${+X(b.tick) - 24}" y="${y + 20}" width="48" height="30" rx="6"/>
      <text class="mq-nl-boxtext" x="${X(b.tick)}" y="${y + 41}" text-anchor="middle">${esc(b.label)}</text></g>`;
  });
  if (nl.bracket) {
    s += `<path class="mq-nl-bracket" d="M${X(0)},${y - 16} v-8 H${X(nl.bracket)} v8"/>`;
  }
  return s;
}
function numberLineHTML(pic, fmt) {
  const tall = pic.second ? 190 : pic.boxes && pic.boxes.length ? 120 : 96;
  let s = `<svg class="mq-nl mq-shape${fmt === "hot_spot" ? " hot" : ""}" width="460" height="${tall}" viewBox="0 0 460 ${tall}" role="img" aria-label="number line from 0 to 1 cut into ${pic.parts} equal parts">`;
  s += numberLineSVG(pic, { hot: fmt === "hot_spot" });
  if (pic.second) s += numberLineSVG(pic.second, { y: 140 });
  s += `<g class="mq-badges"></g></svg>`;
  return `<div class="mq-picture mq-center">${s}</div>`;
}

// Several small models side by side (labelled A, B, ...). Unequal models get parts of different widths.
function modelsHTML(pic, interactive) {
  const W = 150, H = 70;
  return `<div class="mq-picture mq-models">${pic.models.map((m) => {
    let widths = Array(m.parts).fill(1);
    if (!m.equal) widths = widths.map((_, i) => (i === 0 ? 2.2 : i === 1 ? 0.6 : 1));
    const total = widths.reduce((a, b) => a + b, 0);
    let x = 2, rects = "";
    widths.forEach((w, i) => {
      const pw = ((W - 4) * w) / total;
      rects += `<rect class="mq-slice mq-part${i < m.shaded ? " on" : ""}" x="${x.toFixed(1)}" y="2" width="${pw.toFixed(1)}" height="${H - 4}"/>`;
      x += pw;
    });
    return `<button class="mq-model" type="button" data-model="${esc(m.label)}" ${interactive ? "" : "disabled"} aria-label="Model ${esc(m.label)}">
      <span class="mq-letter">${esc(m.label)}</span><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${rects}</svg></button>`;
  }).join("")}</div>`;
}

// ------------------------------------------------------------ multiplication & division pictures
const dboxHTML = (label) => `<button class="mq-dbox" type="button" data-box="${esc(label)}" aria-label="box ${esc(label)}"><span class="mq-dbox-val">?</span></button>`;

// Things sorted into equal groups (circles), e.g. 20 stickers in 4 groups.
function groupsPictureHTML(pic) {
  const each = Math.floor(pic.total / pic.groups);
  let s = "";
  for (let g = 0; g < pic.groups; g++) {
    s += `<div class="mq-grp" data-g="${g}">${Array.from({ length: each }, () => `<span class="mq-gi">${esc(pic.emoji)}</span>`).join("")}</div>`;
  }
  return `<div class="mq-picture mq-grps" role="img" aria-label="${pic.total} ${esc(pic.noun)} in ${pic.groups} equal groups">${s}</div>`;
}
// Rows of dots.
function arrayHTML(pic) {
  const gap = 34, W = pic.cols * gap + 40, H = pic.rows * gap + 12;
  let s = "";
  for (let r = 0; r < pic.rows; r++) {
    s += `<g class="mq-arow" data-r="${r}" data-cx="14" data-cy="${r * gap + 23}">`;
    for (let c = 0; c < pic.cols; c++) s += `<circle cx="${c * gap + 46}" cy="${r * gap + 23}" r="11"/>`;
    s += "</g>";
  }
  return `<div class="mq-picture mq-center"><svg class="mq-array" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="an array with ${pic.rows} rows and ${pic.cols} columns of dots">${s}<g class="mq-badges"></g></svg></div>`;
}
// Fact triangle: the product on top, the two factors at the bottom.
function triangleHTML(pic) {
  const t = (x, y, v) => `<text x="${x}" y="${y}" text-anchor="middle" class="${v === "?" ? "mq-tri-q" : ""}">${esc(v)}</text>`;
  return `<div class="mq-picture mq-center"><svg class="mq-tri" width="230" height="190" viewBox="0 0 230 190" role="img" aria-label="fact triangle with ${esc(pic.top)} on top and ${esc(pic.left)} and ${esc(pic.right)} at the bottom">
    <path d="M115 12 L218 178 L12 178 Z"/>${t(115, 64, pic.top)}${t(52, 162, pic.left)}${t(178, 162, pic.right)}
    <text x="115" y="140" text-anchor="middle" class="mq-tri-ops">× ÷</text></svg>
    <span class="mq-legend">Fact triangle: the product sits on top.</span></div>`;
}
// Strip diagram for equal groups: the total on top, one box per equal part.
function tapeHTML(pic) {
  const parts = Array.from({ length: pic.parts }, () => dboxHTML("Each part")).join("");
  return `<div class="mq-picture mq-center"><div class="mq-tape" role="group" aria-label="strip diagram with ${pic.parts} equal parts">
    <div class="mq-tape-top"><span class="mq-tape-brace"></span><span class="mq-tape-label">Total</span>${dboxHTML("Total")}</div>
    <div class="mq-tape-row" style="grid-template-columns: repeat(${pic.parts}, 1fr)">${parts}</div></div></div>`;
}
function eqboxesHTML(pic) {
  const [a, b, c] = pic.boxes.map((x) => x.label);
  return `<div class="mq-picture mq-center"><div class="mq-eqboxes">${dboxHTML(a)}<span>${esc(pic.op)}</span>${dboxHTML(b)}<span>=</span>${dboxHTML(c)}</div></div>`;
}
// Input-output table. "?" is a missing number; a row whose input has a box gets a drop box.
function iotableHTML(pic) {
  const boxes = new Set((pic.boxes || []).map((b) => b.label));
  const cell = (v, input) => (v === "?" && boxes.has(input) ? `<td>${dboxHTML(input)}</td>`
    : `<td class="${v === "?" ? "mq-io-q" : ""}">${esc(v)}</td>`);
  return `<div class="mq-picture mq-center"><table class="mq-io"><thead><tr><th>Input</th><th>Output</th></tr></thead><tbody>
    ${pic.rows.map((r, i) => `<tr class="mq-io-row" data-r="${i}">${cell(r[0], null)}${cell(r[1], r[0])}</tr>`).join("")}</tbody></table></div>`;
}

function drawPicture(pic, fmt) {
  if (!pic) return "";
  if (Array.isArray(pic)) return pictureHTML(pic);
  if (pic.g6) return drawG6Picture(pic);
  if (pic.kind === "money") return pictureHTML(pic.pairs);
  if (pic.kind === "pizza") return pizzaHTML(pic, fmt === "hot_spot");
  if (pic.kind === "bars") return barsHTML(pic);
  if (pic.kind === "strip") return stripHTML(pic, fmt === "hot_spot");
  if (pic.kind === "numberline") return numberLineHTML(pic, fmt);
  if (pic.kind === "models") return modelsHTML(pic, fmt === "hot_spot");
  if (pic.kind === "note") return `<div class="mq-picture mq-note-pic">🖼️ ${esc(pic.text)}</div>`;
  if (pic.kind === "groups") return groupsPictureHTML(pic);
  if (pic.kind === "array") return arrayHTML(pic);
  if (pic.kind === "triangle") return triangleHTML(pic);
  if (pic.kind === "tape") return tapeHTML(pic);
  if (pic.kind === "eqboxes") return eqboxesHTML(pic);
  if (pic.kind === "iotable") return iotableHTML(pic);
  return "";
}
function svgBadge(svg, x, y, n) {
  const g = svg.querySelector(".mq-badges");
  if (!g) return;
  g.insertAdjacentHTML("beforeend", `<g class="mq-svgbadge"><circle cx="${x}" cy="${y}" r="11"/><text x="${x}" y="${+y + 4}" text-anchor="middle">${n}</text></g>`);
}

function confetti(host) {
  if (reduceMotion()) return;
  const colors = ["#E4572E", "#F7C948", "#2F63D8", "#1E9E62", "#B9772F"];
  for (let i = 0; i < 22; i++) {
    const p = document.createElement("span");
    p.className = "mq-confetti";
    p.style.left = "50%"; p.style.top = "60%";
    p.style.background = colors[i % colors.length];
    p.style.setProperty("--dx", `${Math.round(Math.random() * 300 - 150)}px`);
    p.style.setProperty("--dy", `${Math.round(-60 - Math.random() * 160)}px`);
    host.appendChild(p);
    setTimeout(() => p.remove(), 1100);
  }
}

function render({ model, el }) {
  const root = document.createElement("div");
  root.className = "mq";
  el.appendChild(root);

  const item = model.get("item") || {};
  const fmt = item.format;
  let selected = new Set();
  let wallet = [];
  const cleanups = [];

  // ------------------------------------------------------------ layout
  root.innerHTML = `
    ${drawPicture(item.picture, fmt)}
    <div class="mq-answer" data-format="${esc(fmt)}"><div class="mq-answer-title">📝 ${esc(item.format_label || "Answer")}</div><div class="mq-body"></div></div>
    <div class="mq-foot">
      <button class="mq-btn mq-submit" type="button">✅ Submit answer</button>
      <button class="mq-btn mq-next" type="button" hidden>Next problem ➡️</button>
      <span class="mq-msg" aria-live="polite"></span>
    </div>`;
  const body = root.querySelector(".mq-body");
  const msg = root.querySelector(".mq-msg");
  const submitBtn = root.querySelector(".mq-submit");
  const nextBtn = root.querySelector(".mq-next");

  // ------------------------------------------------------------ formats
  let getRaw = () => "";
  // Grade 6 items bring their own interactions for these formats (widget/staar6.js)
  const own = !!item.g6 && ["hot_spot", "graphing", "drag_and_drop", "match_grid", "equation", "number_entry"].includes(fmt);

  if (fmt === "number_entry" && !own) {
    body.innerHTML = item.whole
      ? `<label class="mq-ne"><input class="mq-input" inputmode="numeric" aria-label="Your answer" maxlength="6"></label>`
      : `<label class="mq-ne"><span class="mq-dollar">$</span><input class="mq-input" inputmode="decimal" placeholder="0.00" aria-label="Your answer in dollars" maxlength="8"></label>`;
    const input = body.querySelector("input");
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
    getRaw = () => input.value.trim();
  }

  if (fmt === "multiple_choice" || fmt === "multiselect") {
    const multi = fmt === "multiselect";
    body.innerHTML = `${multi ? `<div class="mq-note">Select ALL that are correct.</div>` : ""}<div class="mq-options ${multi ? "multi" : ""}">${item.options.map((o) => `
      <button class="mq-opt" type="button" data-letter="${o.letter}" aria-pressed="false">
        <span class="mq-letter">${o.letter}</span>
        <span class="mq-opt-text">${fracHTML(o.text)}${o.parts && o.parts.length ? pictureHTML(o.parts, "mq-mini", 0.55) : ""}${o.pic ? drawG6Picture(o.pic) : ""}</span>
      </button>`).join("")}</div>`;
    body.querySelectorAll(".mq-opt").forEach((b) => b.addEventListener("click", () => {
      if (!model.get("enabled")) return;
      const L = b.dataset.letter;
      if (multi) { selected.has(L) ? selected.delete(L) : selected.add(L); }
      else { selected = new Set([L]); }
      body.querySelectorAll(".mq-opt").forEach((x) => {
        const on = selected.has(x.dataset.letter);
        x.classList.toggle("sel", on); x.setAttribute("aria-pressed", on);
        x.classList.remove("right", "wrong");
      });
    }));
    getRaw = () => [...selected].sort().join(",");
  }

  if (fmt === "fraction_entry") {
    body.innerHTML = `<div class="mq-fracbox"><input class="mq-input mq-fin" data-part="n" inputmode="numeric" maxlength="2" aria-label="numerator (top number)">
      <div class="mq-fbar"></div><input class="mq-input mq-fin" data-part="d" inputmode="numeric" maxlength="2" aria-label="denominator (bottom number)"></div>`;
    const [nIn, dIn] = body.querySelectorAll("input");
    nIn.addEventListener("keydown", (e) => { if (e.key === "Enter") dIn.focus(); });
    dIn.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
    getRaw = () => (nIn.value.trim() && dIn.value.trim() ? `${nIn.value.trim()}/${dIn.value.trim()}` : "");
  }

  if (own) {
    // handled below by mountG6
  } else if (fmt === "hot_spot" && item.hot === "tick") {
    body.innerHTML = `<div class="mq-note">Click a tick mark on the number line to place the point.</div><div class="mq-chip mq-pick-chip">No point yet</div>`;
    const chip = body.querySelector(".mq-pick-chip");
    let picked = null;
    const choose = (t) => {
      picked = t;
      root.querySelectorAll(".mq-tick").forEach((x) => x.classList.toggle("on", x.dataset.t === String(t)));
      chip.textContent = t === null ? "No point yet" : `Point at tick mark ${t}`;
    };
    root.querySelectorAll(".mq-tick").forEach((tk) => {
      const pick = () => { if (model.get("enabled")) choose(+tk.dataset.t); };
      tk.addEventListener("click", pick);
      tk.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    getRaw = () => (picked === null ? "" : `tick:${picked}`);
    root._tick = (t) => { choose(t); root.querySelectorAll(".mq-tick.on").forEach((x) => x.classList.add("mq-reveal")); };
  } else if (fmt === "hot_spot" && item.hot === "pick") {
    body.innerHTML = `<div class="mq-note">Click the model that answers the question.</div>`;
    let picked = "";
    const choose = (L) => {
      picked = L;
      root.querySelectorAll(".mq-model").forEach((x) => { x.classList.toggle("sel", x.dataset.model === L); x.setAttribute("aria-pressed", x.dataset.model === L); });
    };
    root.querySelectorAll(".mq-model").forEach((b) => b.addEventListener("click", () => { if (model.get("enabled")) choose(b.dataset.model); }));
    getRaw = () => (picked ? `pick:${picked}` : "");
    root._pick = (L) => { choose(L); root.querySelectorAll(".mq-model.sel").forEach((x) => x.classList.add("right")); };
  } else if (fmt === "hot_spot") {
    const noun = item.picture && item.picture.kind === "pizza" ? "slice" : "part";
    body.innerHTML = `<div class="mq-note">Click a ${noun} to shade it. Click it again to un-shade it.</div>`;
    const svg = root.querySelector(".mq-shape"), chip = root.querySelector(".mq-shaded-count");
    const count = () => { const k = svg.querySelectorAll(".mq-slice.on").length; chip.textContent = `${k} shaded`; };
    svg.querySelectorAll(".mq-slice").forEach((sl) => {
      const toggle = () => {
        if (!model.get("enabled")) return;
        sl.classList.toggle("on"); sl.classList.remove("mq-pop"); void sl.getBBox(); sl.classList.add("mq-pop"); count();
      };
      sl.addEventListener("click", toggle);
      sl.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
    });
    getRaw = () => {
      const on = [...svg.querySelectorAll(".mq-slice.on")].map((x) => x.dataset.i);
      return on.length ? "slices:" + on.join(",") : "";
    };
    root._shade = async (n) => {
      svg.querySelectorAll(".mq-slice").forEach((x) => x.classList.remove("on")); count();
      const sl = [...svg.querySelectorAll(".mq-slice")];
      for (let i = 0; i < n; i++) { sl[i].classList.add("on", "mq-pop"); count(); await sleep(350); sl[i].classList.remove("mq-pop"); }
    };
  }

  if (fmt === "inline_choice" && item.inline.parts) {
    let k = 0;
    body.innerHTML = `<div class="mq-inline mq-inline-words">${item.inline.parts.map((part) => (typeof part === "string"
      ? `<span>${esc(part)}</span>`
      : `<select class="mq-select" data-blank="${k++}" aria-label="blank ${k}"><option value="">▼</option>${part.choices.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select>`)).join(" ")}</div>`;
    const sels = [...body.querySelectorAll("select")];
    getRaw = () => (sels.every((x) => x.value) ? "inline:" + sels.map((x) => x.value).join("|") : "");
  } else if (fmt === "inline_choice") {
    const il = item.inline;
    body.innerHTML = `<div class="mq-inline">${fracHTML(il.before)}
      <select class="mq-select" aria-label="comparison symbol"><option value="">▼</option>${il.choices.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select>
      ${fracHTML(il.after)}</div>`;
    const sel = body.querySelector("select");
    getRaw = () => (sel.value ? "inline:" + sel.value : "");
  }

  if (fmt === "equation" && !own) {
    const eq = item.eq;
    const keys = eq ? eq.keys : ["+", "=", "/"];
    const note = eq
      ? `Use × or ÷ and =.${eq.letter ? ` Use the letter <b>${esc(eq.letter)}</b> for the unknown number.` : ""}`
      : "Type fractions with a slash, like 1/4. Use + and = between them.";
    body.innerHTML = `<div class="mq-eq"><input class="mq-input mq-eq-input" inputmode="text" autocomplete="off" spellcheck="false"
        placeholder="${eq ? "Type the equation" : "1/4 + 1/4 = 2/4"}" aria-label="Your equation" maxlength="80">
      <div class="mq-eq-keys">${keys.map((k) => `<button class="mq-btn ghost mq-eq-key" type="button" data-k="${k}">${k}</button>`).join("")}
        <button class="mq-btn ghost mq-eq-key" type="button" data-k="⌫" aria-label="delete">⌫</button></div>
      <div class="mq-note">${note}</div></div>`;
    const input = body.querySelector("input");
    body.querySelectorAll(".mq-eq-key").forEach((b) => b.addEventListener("click", () => {
      if (!model.get("enabled")) return;
      const k = b.dataset.k;
      input.value = k === "⌫" ? input.value.replace(/\s*.$/, "") : (k === "/" ? input.value.trimEnd() + "/" : input.value.trimEnd() + ` ${k} `);
      input.focus();
    }));
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
    getRaw = () => input.value.trim().replace(/\s+/g, " ");
  }

  if (fmt === "match_grid" && !own) {
    const g = item.grid, picks = Array(g.rows.length).fill("");
    body.innerHTML = `<table class="mq-grid"><thead><tr><th></th>${g.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>
      ${g.rows.map((r, i) => `<tr><th>${esc(r)}</th>${g.columns.map((c) => `<td><button class="mq-gridbtn" type="button" data-r="${i}" data-c="${esc(c)}"
        aria-pressed="false" aria-label="${esc(r)}: ${esc(c)}"></button></td>`).join("")}</tr>`).join("")}</tbody></table>`;
    const draw = () => body.querySelectorAll(".mq-gridbtn").forEach((b) => {
      const on = picks[+b.dataset.r] === b.dataset.c;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.textContent = on ? "✔" : "";
    });
    body.querySelectorAll(".mq-gridbtn").forEach((b) => b.addEventListener("click", () => {
      if (!model.get("enabled")) return;
      picks[+b.dataset.r] = b.dataset.c;
      draw();
    }));
    getRaw = () => (picks.some(Boolean) ? "grid:" + picks.join("|") : "");
    root._grid = (answer) => { answer.forEach((a, i) => { picks[i] = a; }); draw(); body.querySelectorAll(".mq-gridbtn.on").forEach((x) => x.classList.add("mq-reveal")); };
  }

  if (own) {
    // handled below by mountG6
  } else if (fmt === "drag_and_drop" && item.groups) {
    // Equal groups: share a total into a fixed number of containers, or make groups of a given size in as many circles as needed.
    const t = item.groups, share = t.mode === "share";
    const ICONS = { bag: "👜", basket: "🧺", box: "📦", bin: "🗃️", plate: "🍽️", pile: "", circle: "" };
    const where = share ? t.container : "circle";
    let counts = share ? Array(t.groups).fill(0) : [0];
    const left = () => t.total - counts.reduce((a, b) => a + b, 0);
    body.innerHTML = `
      <div class="mq-note">Drag each ${esc(t.emoji)} into a ${esc(where)}, or tap a ${esc(where)} to drop one in. Tap one inside a ${esc(where)} to take it back.</div>
      <div class="mq-gtray" aria-label="${esc(t.noun)} still to place"><div class="mq-gtray-items"></div><span class="mq-chip mq-gleft"></span></div>
      <div class="mq-gbins${share ? "" : " circles"}"></div>
      <div class="mq-gactions">
        <button class="mq-btn ghost mq-gdeal" type="button">🃏 Deal 1 to each</button>
        ${share ? "" : `<button class="mq-btn ghost mq-gadd" type="button">➕ Add a circle</button><button class="mq-btn ghost mq-gdel" type="button">➖ Remove a circle</button>`}
        <button class="mq-btn ghost mq-greset" type="button">↺ Start over</button>
      </div>
      <div class="mq-geq" aria-live="polite"></div>`;
    const tray = body.querySelector(".mq-gtray-items"), bins = body.querySelector(".mq-gbins");
    const done = () => {
      if (left()) return false;
      if (share) return counts[0] > 0 && counts.every((k) => k === counts[0]);
      const used = counts.filter(Boolean);
      return used.length > 0 && used.every((k) => k === t.size);
    };
    const draw = (pop = -1) => {
      const k = left();
      tray.innerHTML = k ? Array.from({ length: k }, () => `<span class="mq-gi" data-g="tray">${esc(t.emoji)}</span>`).join("")
        : `<span class="mq-empty-note">All ${t.total} placed!</span>`;
      body.querySelector(".mq-gleft").textContent = `${k} left`;
      bins.innerHTML = counts.map((n, i) => `
        <div class="mq-gbin${i === pop ? " mq-pop" : ""}" data-g="${i}" role="button" tabindex="0" aria-label="${esc(where)} ${i + 1}: ${n}">
          ${ICONS[t.container] && share ? `<span class="mq-gbin-icon" aria-hidden="true">${ICONS[t.container]}</span>` : ""}
          <div class="mq-gbin-items">${Array.from({ length: n }, () => `<span class="mq-gi" data-g="${i}">${esc(t.emoji)}</span>`).join("")}</div>
          <span class="mq-gbin-n">${n}</span></div>`).join("");
      const ok = done();
      bins.classList.toggle("even", ok);
      const eqEl = body.querySelector(".mq-geq");
      eqEl.classList.toggle("done", ok);
      eqEl.textContent = share ? `${t.total} ÷ ${t.groups} = ${ok ? counts[0] : "?"}` : `${t.total} ÷ ${t.size} = ${ok ? counts.filter(Boolean).length : "?"}`;
      const del = body.querySelector(".mq-gdel");
      if (del) del.disabled = counts.length <= 1;
      const add = body.querySelector(".mq-gadd");
      if (add) add.disabled = counts.length >= 12;
    };
    const on = () => model.get("enabled");
    const addTo = (i) => { if (on() && left() > 0) { counts[i] += 1; draw(i); } };
    const takeFrom = (i) => { if (on() && counts[i] > 0) { counts[i] -= 1; draw(); } };
    const moveTo = (from, to) => { if (on() && counts[from] > 0) { counts[from] -= 1; counts[to] += 1; draw(to); } };
    const fewest = () => counts.indexOf(Math.min(...counts));
    const binAt = (x, y) => {
      const over = document.elementFromPoint(x, y);
      const b = over && over.closest && over.closest(".mq-gbin");
      return b && bins.contains(b) ? +b.dataset.g : null;
    };
    body.addEventListener("pointerdown", (e) => {
      const gi = e.target.closest(".mq-gi");
      if (!gi || !on()) return;
      e.preventDefault();
      const from = gi.dataset.g, sx = e.clientX, sy = e.clientY;
      let ghost = null;
      const move = (ev) => {
        if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        if (!ghost) {
          ghost = document.createElement("div");
          ghost.className = "mq-ghost mq-gghost";
          ghost.textContent = t.emoji;
          document.body.appendChild(ghost);
          gi.classList.add("mq-lifting");
        }
        ghost.style.left = `${ev.clientX - 18}px`;
        ghost.style.top = `${ev.clientY - 18}px`;
        const b = binAt(ev.clientX, ev.clientY);
        bins.querySelectorAll(".mq-gbin").forEach((x) => x.classList.toggle("hover", +x.dataset.g === b));
      };
      const up = (ev) => {
        window.removeEventListener("pointermove", move);
        bins.querySelectorAll(".mq-gbin.hover").forEach((x) => x.classList.remove("hover"));
        if (!ghost) {                         // a tap: from the tray, deal to the emptiest; from a container, take it back
          if (from === "tray") addTo(fewest()); else takeFrom(+from);
          return;
        }
        ghost.remove();
        const b = binAt(ev.clientX, ev.clientY);
        if (from === "tray") { if (b !== null) addTo(b); else draw(); }
        else if (b === null) takeFrom(+from);
        else if (b !== +from) moveTo(+from, b);
        else draw();
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up, { once: true });
    });
    bins.addEventListener("click", (e) => {
      if (e.target.closest(".mq-gi")) return;
      const b = e.target.closest(".mq-gbin");
      if (b) addTo(+b.dataset.g);
    });
    bins.addEventListener("keydown", (e) => {
      const b = e.target.closest(".mq-gbin");
      if (b && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); addTo(+b.dataset.g); }
      if (b && (e.key === "Backspace" || e.key === "Delete")) { e.preventDefault(); takeFrom(+b.dataset.g); }
    });
    body.querySelector(".mq-gdeal").addEventListener("click", () => {
      if (!on()) return;
      counts = counts.map((n) => n);
      for (let i = 0; i < counts.length && left() > 0; i++) counts[i] += 1;
      draw();
    });
    body.querySelector(".mq-greset").addEventListener("click", () => { if (on()) { counts = share ? Array(t.groups).fill(0) : [0]; draw(); } });
    const addBtn = body.querySelector(".mq-gadd"), delBtn = body.querySelector(".mq-gdel");
    if (addBtn) addBtn.addEventListener("click", () => { if (on() && counts.length < 12) { counts.push(0); draw(counts.length - 1); } });
    if (delBtn) delBtn.addEventListener("click", () => { if (on() && counts.length > 1) { counts.pop(); draw(); } });
    draw();
    getRaw = () => (left() === t.total ? "" : `groups:${counts.join(",")}|left:${left()}`);
    root._setGroups = async (target) => {
      counts = Array(target.length).fill(0);
      draw();
      for (let r = 0; r < Math.max(...target); r++) {
        for (let i = 0; i < target.length; i++) if (r < target[i]) counts[i] += 1;
        draw();
        await sleep(160);
      }
      bins.querySelectorAll(".mq-gbin").forEach((x) => x.classList.add("mq-reveal"));
    };
  } else if (fmt === "drag_and_drop" && item.boxes) {
    // Fraction tiles into labelled boxes on the number line. Drag a tile onto a box, or click a tile and then a box.
    const filled = {};
    let held = null;
    const fractions = item.picture && item.picture.kind === "numberline";
    const what = fractions ? "fraction" : "number";
    body.innerHTML = `
      <div class="mq-note">Drag each ${what} into a box (or click a ${what}, then click a box). Click a filled box to empty it.</div>
      <div class="mq-tray">${item.tiles.map((t) => `<button class="mq-tile mq-ftile" type="button" data-tile="${esc(t)}">${fracHTML(t)}</button>`).join("")}</div>
      ${fractions ? `<div class="mq-slots">${item.boxes.map((b) => `<button class="mq-slot" type="button" data-box="${esc(b)}"><b>${esc(b)}</b><span class="mq-slot-val">?</span></button>`).join("")}</div>` : ""}`;
    const draw = () => {
      body.querySelectorAll(".mq-slot").forEach((sl) => {
        const v = filled[sl.dataset.box];
        sl.querySelector(".mq-slot-val").innerHTML = v ? fracHTML(v) : "?";
        sl.classList.toggle("on", !!v);
      });
      root.querySelectorAll(".mq-nl-box").forEach((g) => {
        const v = filled[g.dataset.box];
        g.classList.toggle("on", !!v);
        g.querySelector("text").textContent = v || g.dataset.box;
      });
      root.querySelectorAll(".mq-dbox").forEach((d) => {
        const v = filled[d.dataset.box];
        d.querySelector(".mq-dbox-val").innerHTML = v ? fracHTML(v) : "?";
        d.classList.toggle("on", !!v);
      });
      body.querySelectorAll(".mq-ftile").forEach((t) => t.classList.toggle("sel", held === t.dataset.tile));
    };
    const put = (box, tile) => { if (!model.get("enabled")) return; filled[box] = tile; held = null; draw(); };
    const clear = (box) => { if (!model.get("enabled")) return; delete filled[box]; draw(); };
    const boxAt = (x, y) => {
      const over = document.elementFromPoint(x, y);
      const hit = over && over.closest && over.closest("[data-box]");
      return hit ? hit.dataset.box : null;
    };
    body.querySelectorAll(".mq-ftile").forEach((node) => {
      node.style.touchAction = "none";
      let dragged = false;
      node.addEventListener("pointerdown", (e) => {
        if (!model.get("enabled")) return;
        e.preventDefault();
        const sx = e.clientX, sy = e.clientY;
        let ghost = null;
        dragged = false;
        const move = (ev) => {
          if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
          if (!ghost) {
            ghost = document.createElement("div");
            ghost.className = "mq-ghost mq-ftile-ghost";
            ghost.innerHTML = fracHTML(node.dataset.tile);
            document.body.appendChild(ghost);
            dragged = true;
          }
          ghost.style.left = `${ev.clientX - 24}px`;
          ghost.style.top = `${ev.clientY - 24}px`;
        };
        const up = (ev) => {
          window.removeEventListener("pointermove", move);
          if (!ghost) return;
          ghost.remove();
          const box = boxAt(ev.clientX, ev.clientY);
          if (box) put(box, node.dataset.tile);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up, { once: true });
      });
      node.addEventListener("click", () => {
        if (dragged) { dragged = false; return; }
        if (!model.get("enabled")) return;
        held = held === node.dataset.tile ? null : node.dataset.tile;
        const empty = item.boxes.filter((b) => !filled[b]);
        draw();
        if (held && empty.length === 1) put(empty[0], held);
      });
    });
    const onBox = (box) => { if (held) put(box, held); else if (filled[box]) clear(box); };
    body.querySelectorAll(".mq-slot").forEach((sl) => sl.addEventListener("click", () => onBox(sl.dataset.box)));
    root.querySelectorAll(".mq-nl-box, .mq-dbox").forEach((g) => g.addEventListener("click", () => onBox(g.dataset.box)));
    draw();
    getRaw = () => (Object.keys(filled).length ? "labels:" + item.boxes.map((b) => `${b}=${filled[b] || ""}`).join(",") : "");
    root._labels = (labels) => { Object.assign(filled, labels); held = null; draw(); root.querySelectorAll(".mq-slot, .mq-dbox").forEach((x) => x.classList.add("mq-reveal")); };
  } else if (fmt === "drag_and_drop") {
    body.innerHTML = `
      <div class="mq-note">Drag bills and coins into the wallet (or click them). Drag one out — or click it — to take it back.</div>
      <div class="mq-tray">${item.tiles.map((c) => `<button class="mq-tile" type="button" data-denom="${c}" title="Add a ${label(c)}">${tokenSVG(c, 0.8)}<span>${label(c)}</span></button>`).join("")}</div>
      <div class="mq-wallet" aria-label="wallet"><div class="mq-wallet-label">👛 Wallet</div><div class="mq-wallet-items"></div></div>
      <div class="mq-wallet-actions"><button class="mq-btn ghost mq-empty" type="button">🗑 Empty wallet</button></div>`;
    const walletEl = body.querySelector(".mq-wallet"), itemsEl = body.querySelector(".mq-wallet-items");

    const drawWallet = (popLast = false) => {
      itemsEl.innerHTML = wallet.length ? "" : `<span class="mq-empty-note">Empty — drag money here</span>`;
      [...wallet].map((c, i) => [c, i]).sort((a, b) => b[0] - a[0]).forEach(([c, i]) => {
        const t = document.createElement("span");
        t.className = "mq-wtoken" + (popLast && i === wallet.length - 1 ? " mq-pop" : "");
        t.dataset.idx = i; t.dataset.denom = c; t.title = `Take out a ${label(c)}`; t.tabIndex = 0;
        t.innerHTML = tokenSVG(c, 0.8);
        itemsEl.appendChild(t);
        attachDrag(t, "wallet");
        t.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); removeAt(i); } });
      });
    };
    const add = (c) => { if (!model.get("enabled")) return; wallet.push(c); drawWallet(true); };
    const removeAt = (i) => { if (!model.get("enabled")) return; wallet.splice(i, 1); drawWallet(); };

    function attachDrag(node, from) {
      node.style.touchAction = "none";
      let dragged = false;
      node.addEventListener("pointerdown", (e) => {
        if (!model.get("enabled")) return;
        e.preventDefault();
        const r = node.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
        let ghost = null;
        dragged = false;
        const move = (ev) => {
          if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
          if (!ghost) {
            ghost = document.createElement("div");
            ghost.className = "mq-ghost";
            ghost.innerHTML = tokenSVG(+node.dataset.denom, 0.9);
            document.body.appendChild(ghost);
            dragged = true;
            if (from === "wallet") node.classList.add("mq-lifting");
          }
          ghost.style.left = `${ev.clientX - r.width / 2}px`;
          ghost.style.top = `${ev.clientY - r.height / 2}px`;
          const over = document.elementFromPoint(ev.clientX, ev.clientY);
          walletEl.classList.toggle("hover", !!(over && walletEl.contains(over)));
        };
        const up = (ev) => {
          window.removeEventListener("pointermove", move);
          walletEl.classList.remove("hover");
          node.classList.remove("mq-lifting");
          if (!ghost) return;
          ghost.remove();
          const over = document.elementFromPoint(ev.clientX, ev.clientY);
          const inWallet = !!(over && walletEl.contains(over));
          if (from === "tray" && inWallet) add(+node.dataset.denom);
          if (from === "wallet" && !inWallet) removeAt(+node.dataset.idx);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up, { once: true });
      });
      node.addEventListener("click", () => {
        if (dragged) { dragged = false; return; }
        if (from === "tray") add(+node.dataset.denom); else removeAt(+node.dataset.idx);
      });
    }
    body.querySelectorAll(".mq-tile").forEach((t) => attachDrag(t, "tray"));
    body.querySelector(".mq-empty").addEventListener("click", () => { if (model.get("enabled")) { wallet = []; drawWallet(); } });
    drawWallet();
    getRaw = () => {
      const counts = {};
      wallet.forEach((c) => { counts[c] = (counts[c] || 0) + 1; });
      const parts = Object.keys(counts).map(Number).sort((a, b) => b - a).map((c) => `${c}=${counts[c]}`);
      return parts.length ? "wallet:" + parts.join(",") : "";
    };
    // expose for solution playback
    root._setWallet = async (pairs) => {
      wallet = []; drawWallet();
      for (const [c, k] of [...pairs].sort((a, b) => b[0] - a[0])) for (let i = 0; i < k; i++) { wallet.push(c); drawWallet(true); await sleep(260); }
    };
  }

  if (item.g6) {
    const g = mountG6({ fmt, item, root, body, model, submit });
    if (own && g.getRaw) getRaw = g.getRaw;
    root._g6 = g;
  }

  // ------------------------------------------------------------ actions
  function submit() {
    if (!model.get("enabled")) return;
    const raw = getRaw();
    if (!raw) { showMsg("hint", "Fill in your answer first, then press Submit."); return; }
    model.set("response", raw);
    model.set("submit_count", (model.get("submit_count") || 0) + 1);
    model.save_changes();
    submitBtn.disabled = true;           // Python re-enables via `enabled`/feedback
    showMsg("wait", "Checking…");
  }
  submitBtn.addEventListener("click", submit);
  nextBtn.addEventListener("click", () => {
    nextBtn.disabled = true;
    model.set("next_count", (model.get("next_count") || 0) + 1);
    model.save_changes();
  });

  function showMsg(state, text) {
    msg.className = `mq-msg ${state}`;
    msg.textContent = text || "";
  }

  // ------------------------------------------------------------ Python -> browser
  const onEnabled = () => {
    const on = !!model.get("enabled");
    root.classList.toggle("locked", !on);
    submitBtn.disabled = !on;
    root.querySelectorAll(".mq-input, .mq-select, .mq-gactions .mq-btn").forEach((i) => { i.disabled = !on; });
  };

  const onFeedback = () => {
    const f = model.get("feedback") || {};
    if (!f.state) return;
    root.classList.remove("ok", "bad");
    if (f.state === "ok") { root.classList.add("ok"); confetti(root); }
    if (f.state === "bad") {
      root.classList.add("bad");
      const a = root.querySelector(".mq-answer");
      a.classList.remove("mq-shake"); void a.offsetWidth; a.classList.add("mq-shake");
      if (fmt === "multiple_choice" || fmt === "multiselect") body.querySelectorAll(".mq-opt.sel").forEach((x) => x.classList.add("wrong"));
    }
    showMsg(f.state, f.msg);
    nextBtn.hidden = !f.next; nextBtn.disabled = false;
    submitBtn.hidden = !!f.next;
    onEnabled();
  };

  let focusRun = 0;
  const onHighlight = async () => {
    const h = model.get("highlight") || {};
    const run = ++focusRun;
    root.querySelectorAll(".mq-focus").forEach((x) => x.classList.remove("mq-focus"));
    root.querySelectorAll(".mq-badge, .mq-svgbadge").forEach((x) => x.remove());
    if (h.denom) {
      const toks = [...root.querySelectorAll(`.mq-picture .mq-token[data-denom="${h.denom}"]`)];
      // "count with me": light up each matching coin/bill in turn with a number badge
      for (let i = 0; i < toks.length; i++) {
        if (run !== focusRun) return;
        toks[i].classList.add("mq-focus", "mq-pop");
        const b = document.createElement("span"); b.className = "mq-badge"; b.textContent = i + 1;
        toks[i].appendChild(b);
        await sleep(420);
        toks[i].classList.remove("mq-pop");
      }
    }
    const countUp = async (nodes, svg) => {      // light up shapes one at a time with number badges
      for (let i = 0; i < nodes.length; i++) {
        if (run !== focusRun) return;
        nodes[i].classList.add("mq-focus", "mq-pop");
        svgBadge(svg, nodes[i].dataset.cx, nodes[i].dataset.cy || 23, i + 1);
        await sleep(450);
        nodes[i].classList.remove("mq-pop");
      }
    };
    if (h.slices) {
      const svg = root.querySelector(".mq-shape");
      if (svg) await countUp([...svg.querySelectorAll(h.slices === "shaded" ? ".mq-slice.on" : ".mq-slice")], svg);
    }
    if (h.bar !== undefined || h.bar_eaten !== undefined) {
      const bi = h.bar !== undefined ? h.bar : h.bar_eaten;
      const svg = root.querySelector(`.mq-bar-row[data-bar="${bi}"] .mq-bar`);
      if (svg) await countUp([...svg.querySelectorAll(h.bar !== undefined ? ".mq-piece" : ".mq-piece.eaten")], svg);
    }
    if (h.jumps) {                                // count the jumps along the number line from 0
      const svg = root.querySelector(".mq-nl");
      if (svg) {
        const ticks = [...svg.querySelectorAll(".mq-tick, .mq-tickdot")].filter((x) => +x.dataset.t > 0)
          .sort((a, b) => a.dataset.t - b.dataset.t).filter((x, i, all) => all.findIndex((y) => y.dataset.t === x.dataset.t) === i);
        await countUp(ticks.slice(0, h.jumps === "all" ? ticks.length : h.jumps), svg);
      }
    }
    if (h.groups) root.querySelectorAll(".mq-grp").forEach((x) => x.classList.add("mq-focus"));
    if (h.group !== undefined) {                 // count the things in one group, with number badges
      const items = [...root.querySelectorAll(`.mq-grp[data-g="${h.group}"] .mq-gi`)];
      root.querySelectorAll(`.mq-grp[data-g="${h.group}"]`).forEach((x) => x.classList.add("mq-focus"));
      for (let i = 0; i < items.length; i++) {
        if (run !== focusRun) return;
        items[i].classList.add("mq-pop");
        const b = document.createElement("span"); b.className = "mq-badge"; b.textContent = i + 1;
        items[i].appendChild(b);
        await sleep(380);
        items[i].classList.remove("mq-pop");
      }
    }
    if (h.row !== undefined) root.querySelectorAll(`.mq-io-row[data-r="${h.row}"]`).forEach((x) => x.classList.add("mq-focus"));
    if (h.rows) {
      const svg = root.querySelector(".mq-array");
      if (svg) await countUp([...svg.querySelectorAll(".mq-arow")], svg);
    }
    if (h.models) root.querySelectorAll(".mq-model").forEach((x) => x.classList.add("mq-focus"));
    if (h.bars) root.querySelectorAll(".mq-bar-row").forEach((x) => x.classList.add("mq-focus"));
    if (h.option) root.querySelectorAll(`.mq-opt[data-letter="${h.option}"]`).forEach((x) => x.classList.add("mq-focus"));
    if (h.tile) root.querySelectorAll(`.mq-tile[data-denom="${h.tile}"]`).forEach((x) => x.classList.add("mq-focus"));
    if (root._g6) root._g6.highlight(h);
  };

  const onSolution = async () => {
    const s = model.get("solution") || {};
    if (s.g6 && root._g6 && root._g6.solve) root._g6.solve(s.g6);
    if (s.letters) body.querySelectorAll(".mq-opt").forEach((x) => {
      x.classList.toggle("right", s.letters.includes(x.dataset.letter));
      x.classList.toggle("wrong", x.classList.contains("sel") && !s.letters.includes(x.dataset.letter));
    });
    if (s.amount) { const i = body.querySelector(".mq-input"); if (i) { i.value = s.amount.replace("$", ""); i.classList.add("mq-reveal"); } }
    if (s.counts && root._setWallet) await root._setWallet(s.counts);
    if (s.fraction) {
      const [n, d] = s.fraction.split("/");
      const ins = body.querySelectorAll(".mq-fin");
      if (ins.length === 2) { ins[0].value = n; ins[1].value = d; ins.forEach((i) => i.classList.add("mq-reveal")); }
    }
    if (s.shade !== undefined && root._shade) await root._shade(s.shade);
    if (s.symbols) body.querySelectorAll(".mq-select").forEach((sel, i) => { sel.value = s.symbols[i]; sel.classList.add("mq-reveal"); });
    if (s.tick !== undefined && root._tick) root._tick(s.tick);
    if (s.pick && root._pick) root._pick(s.pick);
    if (s.labels && root._labels) root._labels(s.labels);
    if (s.groups && root._setGroups) await root._setGroups(s.groups);
    if (s.grid && root._grid) root._grid(s.grid);
    if (s.equation || s.number !== undefined) {
      const i = body.querySelector(".mq-input");
      if (i) { i.value = s.equation || s.number; i.classList.add("mq-reveal"); }
    }
    if (s.symbol) { const sel = body.querySelector(".mq-select"); if (sel) { sel.value = s.symbol; sel.classList.add("mq-reveal"); } }
  };

  const handlers = { "change:feedback": onFeedback, "change:highlight": onHighlight, "change:solution": onSolution, "change:enabled": onEnabled };
  Object.entries(handlers).forEach(([ev, fn]) => { model.on(ev, fn); cleanups.push(() => model.off(ev, fn)); });
  onEnabled();
  if ((model.get("highlight") || {}).nonce) onHighlight();

  return () => cleanups.forEach((f) => f());
}

export default { render };
