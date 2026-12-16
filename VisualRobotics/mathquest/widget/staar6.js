// Grade 6 pictures and answer interactions for the MathQuest STAAR widget (widget/staar.js calls in here).
// Pictures: signed number lines (points, arrows, drop ticks), coordinate grids (points, maps, plotting),
// two-color counters, nested Venn diagram, check registers, factor trees, base/exponent boxes, model cards, tables.
// Interactions: hot spot picks, Graphing (click to plot), drag and drop into any target, multi-select match grid,
// and a free-entry equation box.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const reduceMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, reduceMotion() ? 0 : ms));

/** '−2 1/4' -> whole part plus a stacked fraction; plain text otherwise. */
export function numHTML(t) {
  const s = String(t);
  const m = /^(−|-)?(?:(\d+) )?(\d+)\/(\d+)$/.exec(s.trim());
  if (!m) return esc(s);
  return `<span class="g6-num">${m[1] ? "−" : ""}${m[2] ? `${m[2]}` : ""}<span class="mq-frac"><span>${m[3]}</span><span>${m[4]}</span></span></span>`;
}

// ---------------------------------------------------------------- exact numbers
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const F = (n, d = 1) => { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); return { n: n / g, d: d / g }; };
const key = (k) => { const [n, d] = String(k).split("/"); return F(+n, d ? +d : 1); };
const val = (f) => f.n / f.d;
const keyOf = (f) => (f.d === 1 ? String(f.n) : `${f.n}/${f.d}`);
function show(f, decimal = false) {
  const neg = f.n < 0, n = Math.abs(f.n), d = f.d;
  let s;
  if (d === 1) s = String(n);
  else if (decimal && [2, 4, 5, 10, 20, 25, 50, 100].includes(d)) s = String(n / d);
  else if (n < d) s = `${n}/${d}`;
  else s = `${Math.floor(n / d)} ${n % d}/${d}`;
  return (neg ? "−" : "") + s;
}

// ---------------------------------------------------------------- number line
function numlineSVG(pic, opts = {}) {
  const W = opts.w || 540, pad = 30, x0 = pad, x1 = W - pad;
  const arrows = pic.arrows || [];
  const top = arrows.length ? 24 + arrows.length * 30 : pic.drop_ticks ? 54 : 34;
  const y = top + 16, H = y + 46;
  const min = key(pic.min), step = key(pic.step), n = pic.n;
  const X = (t) => x0 + ((x1 - x0) * t) / n;
  const tOf = (v) => (v - val(min)) / val(step);
  const sp = (x1 - x0) / n;
  let s = `<line class="g6-axis" x1="${x0 - 18}" y1="${y}" x2="${x1 + 18}" y2="${y}"/>
    <path class="g6-axis-head" d="M${x0 - 24},${y} l9,-6 v12 z M${x1 + 24},${y} l-9,-6 v12 z"/>`;
  const labelled = new Set((pic.labels || []).map((l) => l.tick));
  for (let t = 0; t <= n; t++) {
    const big = labelled.has(t);
    s += `<line class="g6-tick${big ? " big" : ""}" data-tick="${t}" x1="${X(t)}" y1="${y - (big ? 11 : 7)}" x2="${X(t)}" y2="${y + (big ? 11 : 7)}"/>`;
  }
  (pic.labels || []).forEach((l) => {
    s += `<text class="g6-nl-num" x="${X(l.tick)}" y="${y + 30}" text-anchor="middle">${esc(l.text)}</text>`;
  });
  arrows.forEach(([a, b], i) => {
    const xa = X(tOf(a)), xb = X(tOf(b)), h = 22 + i * 28;
    const dir = xb > xa ? 1 : -1;
    s += `<path class="g6-arrow g6-arrow${i}" d="M${xa},${y - 4} C${xa},${y - h} ${xb},${y - h} ${xb - dir * 2},${y - 6}"/>
      <path class="g6-arrowhead g6-arrow${i}" d="M${xb},${y - 3} l${-dir * 9},-8 l${dir * 1},10 z"/>
      <circle class="g6-arrowdot" cx="${xa}" cy="${y}" r="4"/>`;
  });
  if (pic.drop_ticks) {
    for (let t = 0; t <= n; t++) {
      s += `<g class="g6-drop g6-tickdrop" data-drop="t${t}" role="button" aria-label="tick ${t}">
        <rect x="${X(t) - sp / 2}" y="${y - 50}" width="${sp}" height="66" rx="4"/>
        <text class="g6-dropval" x="${X(t)}" y="${y - 22}" text-anchor="middle"></text></g>`;
    }
  }
  (pic.points || []).forEach((p) => {
    const x = X(p.tick);
    const dot = `<circle class="g6-pt" cx="${x}" cy="${y}" r="7"/><text class="g6-pt-label" x="${x}" y="${y - 16}" text-anchor="middle">${esc(p.label)}</text>`;
    s += p.hot ? `<g class="g6-pick" data-pick="${esc(p.label)}" tabindex="0" role="button" aria-label="Point ${esc(p.label)}">
      <circle class="g6-hit" cx="${x}" cy="${y - 6}" r="17"/>${dot}</g>` : dot;
  });
  s += `<g class="g6-badges"></g>`;
  return { svg: `<svg class="g6-nl" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="number line from ${esc(show(min))}">${s}</svg>`, X, y };
}

// ---------------------------------------------------------------- coordinate grid
function gridEvery(step, lines) {
  const s = val(step);
  let e = 1;
  for (const k of [1, 2, 3, 4, 5]) { if (Number.isInteger(+(k * s).toFixed(6))) { e = k; break; } }
  while (lines / e > 10) e *= 2;
  return e;
}
function coordSVG(pic, opts = {}) {
  const S = opts.size || 420, m = 26, L = pic.lines, cell = (S - 2 * m) / (2 * L), c = S / 2;
  const step = key(pic.step), every = gridEvery(step, L);
  const P = (x, y) => [c + (val(x) / val(step)) * cell, c - (val(y) / val(step)) * cell];
  let s = `<rect class="g6-gridbg" x="${m}" y="${m}" width="${S - 2 * m}" height="${S - 2 * m}"/>`;
  for (let k = -L; k <= L; k++) {
    const p = c + k * cell;
    s += `<line class="g6-gl${k === 0 ? " axis" : ""}" x1="${p}" y1="${m}" x2="${p}" y2="${S - m}"/><line class="g6-gl${k === 0 ? " axis" : ""}" x1="${m}" y1="${p}" x2="${S - m}" y2="${p}"/>`;
    if (k && k % every === 0) {
      const v = show(F(step.n * k, step.d), [2, 4, 5, 10].includes(step.d) && step.d !== 4 ? true : false);
      s += `<text class="g6-gnum" x="${p}" y="${c + 15}" text-anchor="middle">${esc(v)}</text>`;
      s += `<text class="g6-gnum" x="${c - 5}" y="${c - k * cell + 4}" text-anchor="end">${esc(v)}</text>`;
    }
  }
  s += `<text class="g6-axlabel" x="${S - m + 6}" y="${c + 4}">x</text><text class="g6-axlabel" x="${c - 4}" y="${m - 8}">y</text>`;
  s += `<text class="g6-gnum" x="${c - 5}" y="${c + 15}" text-anchor="end">0</text>`;
  if (pic.origin) s += `<path class="g6-origin" d="M${c},${c - 9} l2.6,6 6.4,.6 -4.9,4.3 1.5,6.3 -5.6,-3.4 -5.6,3.4 1.5,-6.3 -4.9,-4.3 6.4,-.6z"/>
    <text class="g6-maplabel" x="${c + 8}" y="${c - 8}">${esc(pic.origin)}</text>`;
  if (pic.map) {
    s += `<text class="g6-compass" x="${S - m - 4}" y="${m + 14}" text-anchor="end">N ↑  E →</text>`;
  }
  (pic.points || []).forEach((p) => {
    const [x, y] = P(key(p.x), key(p.y));
    const lab = pic.map ? `<text class="g6-maplabel" x="${x + 7}" y="${y - 6}">${esc(p.label)}</text>`
      : `<text class="g6-pt-label" x="${x + 9}" y="${y - 8}">${esc(p.label)}</text>`;
    const dot = `<circle class="g6-pt" cx="${x}" cy="${y}" r="${pic.map ? 5.5 : 7}"/>${lab}`;
    s += p.hot ? `<g class="g6-pick" data-pick="${esc(p.label)}" tabindex="0" role="button" aria-label="${esc(p.label)}"><circle class="g6-hit" cx="${x}" cy="${y}" r="16"/>${dot}</g>` : dot;
  });
  s += `<g class="g6-plotlayer"></g><g class="g6-badges"></g>`;
  if (pic.plot) s += `<rect class="g6-plotcatch" x="${m - cell / 2}" y="${m - cell / 2}" width="${S - 2 * m + cell}" height="${S - 2 * m + cell}"/>`;
  return `<svg class="g6-grid${pic.plot ? " plot" : ""}" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" role="img" aria-label="coordinate plane"
    data-c="${c}" data-cell="${cell}" data-lines="${L}">${s}</svg>`;
}

// ---------------------------------------------------------------- counters
function counter(color, r = 13) {
  const sign = color === "yellow" ? "+" : "−";
  return `<svg class="g6-ctr ${color}" width="${2 * r + 2}" height="${2 * r + 2}" viewBox="0 0 ${2 * r + 2} ${2 * r + 2}" aria-hidden="true">
    <circle cx="${r + 1}" cy="${r + 1}" r="${r}"/><text x="${r + 1}" y="${r + 6}" text-anchor="middle">${sign}</text></svg>`;
}
function countersHTML(pic, small = false) {
  const r = small ? 8 : 13;
  let body = "";
  if (pic.groups) {
    body = Array.from({ length: pic.groups }, () => `<span class="g6-cgroup">${Array.from({ length: pic.each }, () => counter(pic.color, r)).join("")}</span>`).join("");
  } else {
    const pairs = pic.pairs || 0;
    for (let i = 0; i < pairs; i++) body += `<span class="g6-pair">${counter("yellow", r)}${counter("red", r)}</span>`;
    for (let i = pairs; i < pic.yellow; i++) body += counter("yellow", r);
    for (let i = pairs; i < pic.red; i++) body += counter("red", r);
  }
  const legend = small ? "" : `<span class="mq-legend">${counter("yellow", 7)} = +1 &nbsp; ${counter("red", 7)} = −1${pic.pairs ? " &nbsp; dashed ring = zero pair" : ""}${pic.caption ? ` · ${esc(pic.caption)}` : ""}</span>`;
  return `<div class="g6-counters${small ? " small" : ""}"><div class="g6-mat">${body}</div>${legend}</div>`;
}

// ---------------------------------------------------------------- Venn diagram
const VENN = {
  outer: { id: "C", cx: 240, cy: 160, rx: 228, ry: 146, ly: 36 }, middle: { id: "B", cx: 240, cy: 180, rx: 158, ry: 104, ly: 98 },
  inner: { id: "A", cx: 240, cy: 204, rx: 104, ry: 62, ly: 176 },
};
const VENN_SPOT = { C: [52, 168], B: [116, 196], A: [240, 214] };
function vennSVG(pic) {
  const labels = pic.labels;   // [outer, middle, inner] or null when the student drags them in
  let s = "";
  ["outer", "middle", "inner"].forEach((k, i) => {
    const o = VENN[k];
    const shape = `<ellipse class="g6-oval g6-oval-${k}" cx="${o.cx}" cy="${o.cy}" rx="${o.rx}" ry="${o.ry}"/>`;
    if (pic.regions && pic.drop_regions) s += `<g class="g6-drop g6-region" data-drop="${o.id}">${shape}</g>`;
    else if (pic.regions && !pic.drop_regions && !pic.drop_ovals) s += `<g class="g6-pick g6-region" data-pick="${o.id}" tabindex="0" role="button" aria-label="Region ${o.id}">${shape}</g>`;
    else s += shape;
    if (labels) s += `<text class="g6-venn-label" x="${o.cx}" y="${o.ly}" text-anchor="middle">${esc(labels[i])}</text>`;
    else if (pic.drop_ovals) {
      s += `<g class="g6-drop g6-ovaldrop" data-drop="${k}" role="button" aria-label="${k} oval label">
        <rect x="${o.cx - 78}" y="${o.ly - 19}" width="156" height="27" rx="7"/><text class="g6-dropval" x="${o.cx}" y="${o.ly}" text-anchor="middle">${k} oval</text></g>`;
    }
  });
  if (pic.regions) {
    Object.entries(VENN_SPOT).forEach(([id, [x, y]]) => {
      s += `<g class="g6-rbadge" pointer-events="none"><circle cx="${x}" cy="${y}" r="13"/><text x="${x}" y="${y + 5}" text-anchor="middle">${id}</text></g>
        <text class="g6-dropval g6-regionval" data-for="${id}" x="${x}" y="${y + 30}" text-anchor="middle" pointer-events="none"></text>`;
    });
  }
  return `<svg class="g6-venn" viewBox="0 0 480 320" width="480" height="320" role="img" aria-label="Venn diagram of rational numbers, integers and whole numbers">${s}</svg>`;
}

// ---------------------------------------------------------------- check register
const money = (k) => { const v = val(key(k)); return (v < 0 ? "−" : "") + "$" + Math.abs(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ","); };
function registerHTML(pic) {
  const rows = pic.rows.map((r) => {
    const amt = money(r.amount);
    let bal;
    if (pic.drop_balances) bal = `<td class="g6-drop g6-cell" data-drop="r${r.row}" role="button" aria-label="Row ${r.row} balance"><span class="g6-dropval">?</span></td>`;
    else if (pic.hot_balances) bal = `<td class="g6-pick g6-cell" data-pick="b${r.row}" tabindex="0" role="button" aria-label="Row ${r.row} balance">${money(r.balance)}</td>`;
    else bal = `<td class="g6-bal">${r.balance === null ? "<b class=\"g6-q\">□</b>" : money(r.balance)}</td>`;
    const pick = pic.hot_rows ? ` class="g6-pick" data-pick="r${r.row}" tabindex="0" role="button" aria-label="Row ${r.row}"` : "";
    return `<tr data-reg-row="${r.row}"${pick}><td class="g6-rn">${r.row}</td><td>${esc(r.desc)}</td><td class="g6-amt">${r.kind === "deposit" ? amt : ""}</td>
      <td class="g6-amt">${r.kind === "withdrawal" ? amt : ""}</td>${bal}</tr>`;
  }).join("");
  return `<div class="mq-picture g6-regwrap"><table class="g6-reg"><caption>Check register</caption>
    <thead><tr><th>Row</th><th>Description</th><th>Deposit</th><th>Payment / Withdrawal</th><th>Balance</th></tr></thead>
    <tbody><tr class="g6-start"><td></td><td>Starting balance</td><td></td><td></td><td class="g6-bal">${money(pic.start)}</td></tr>${rows}</tbody></table></div>`;
}

// ---------------------------------------------------------------- factor tree, powers, cards, tables, quadrants
function factortreeSVG(pic) {
  const [a, b] = pic.split;
  const node = (x, y, v) => `<circle class="g6-node" cx="${x}" cy="${y}" r="22"/><text class="g6-nodetext" x="${x}" y="${y + 7}" text-anchor="middle">${esc(v)}</text>`;
  const right = b === "□" && pic.drop
    ? `<g class="g6-drop g6-treebox" data-drop="box" role="button" aria-label="empty box"><rect x="186" y="80" width="48" height="44" rx="8"/>
        <text class="g6-dropval" x="210" y="109" text-anchor="middle">?</text></g>`
    : node(210, 102, b);
  return `<svg class="g6-tree" viewBox="0 0 300 150" width="300" height="150" role="img" aria-label="factor tree for ${pic.n}">
    <line class="g6-branch" x1="150" y1="46" x2="90" y2="84"/><line class="g6-branch" x1="150" y1="46" x2="210" y2="84"/>
    ${node(150, 28, pic.n)}${node(90, 102, a)}${right}
    <text class="g6-treehint" x="150" y="146" text-anchor="middle">${pic.drop ? "Keep branching until every number is prime." : `${pic.n} = ${a} × ${b}`}</text></svg>`;
}
function powerboxesHTML(pic) {
  const box = (id, sup) => `<button type="button" class="g6-drop g6-pbox${sup ? " sup" : ""}" data-drop="${id}" aria-label="${sup ? "exponent" : "base"}"><span class="g6-dropval">${sup ? "exp" : "base"}</span></button>`;
  return `<div class="mq-picture mq-center"><div class="g6-powers">${pic.n} = <span class="g6-pw">${box("b1")}${box("e1", true)}</span> × <span class="g6-pw">${box("b2")}${box("e2", true)}</span></div></div>`;
}
function cardsHTML(pic) {
  return `<div class="mq-picture g6-cards${pic.wide ? " g9-wide" : ""}">${pic.cards.map((c) => {
    let mini = "";
    if (c.pic && c.pic.type === "numline") mini = numlineSVG(c.pic, { w: 250 }).svg;
    else if (c.pic && c.pic.type === "counters") mini = countersHTML(c.pic, true);
    else if (c.pic && c.pic.type === "ray") mini = raySVG(c.pic);
    return `<button type="button" class="g6-pick g6-card" data-pick="${esc(c.id)}" aria-label="${esc(c.label)}"><b>${esc(c.label)}</b>${mini}<span>${esc(c.text)}</span></button>`;
  }).join("")}</div>`;
}
function tableHTML(pic) {
  return `<div class="mq-picture mq-center"><table class="g6-table"><thead><tr>${pic.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
    <tbody>${pic.rows.map((r) => `<tr>${r.map((c) => `<td>${numHTML(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function quadrantsSVG() {
  const q = (x, y, n, sg) => `<text class="g6-qname" x="${x}" y="${y}" text-anchor="middle">${n}</text><text class="g6-qsign" x="${x}" y="${y + 20}" text-anchor="middle">${sg}</text>`;
  return `<div class="mq-picture mq-center"><svg class="g6-quads" viewBox="0 0 240 200" width="240" height="200" role="img" aria-label="the four quadrants">
    <line class="g6-gl axis" x1="20" y1="100" x2="220" y2="100"/><line class="g6-gl axis" x1="120" y1="10" x2="120" y2="190"/>
    <text class="g6-axlabel" x="224" y="104">x</text><text class="g6-axlabel" x="124" y="14">y</text>
    ${q(175, 50, "I", "(+, +)")}${q(65, 50, "II", "(−, +)")}${q(65, 145, "III", "(−, −)")}${q(175, 145, "IV", "(+, −)")}</svg>
    <span class="mq-legend">Points with a 0 coordinate sit on an axis, not in a quadrant.</span></div>`;
}

// ---------------------------------------------------------------- grade 9: inequality rays, mapping diagrams, relations
/** Number line from min to max with an open or closed circle at `at`, shaded left or right (an inequality's solution set). */
function raySVG(pic) {
  const W = 300, x0 = 22, x1 = W - 22, y = 30, n = pic.max - pic.min;
  const X = (v) => x0 + ((x1 - x0) * (v - pic.min)) / n;
  const at = val(key(pic.at)), xa = X(at);
  let s = `<line class="g6-axis" x1="${x0 - 12}" y1="${y}" x2="${x1 + 12}" y2="${y}"/>
    <path class="g6-axis-head" d="M${x0 - 16},${y} l8,-5 v10 z M${x1 + 16},${y} l-8,-5 v10 z"/>`;
  for (let v = pic.min; v <= pic.max; v++) {
    const lab = (v - pic.min) % 2 === 0 || v === at;
    s += `<line class="g6-tick" x1="${X(v)}" y1="${y - 6}" x2="${X(v)}" y2="${y + 6}"/>`;
    if (lab) s += `<text class="g9-raynum" x="${X(v)}" y="${y + 22}" text-anchor="middle">${v < 0 ? "−" + Math.abs(v) : v}</text>`;
  }
  const end = pic.dir === "left" ? x0 - 14 : x1 + 14;
  s += `<line class="g9-ray" x1="${xa}" y1="${y}" x2="${end}" y2="${y}"/>
    <path class="g9-rayhead" d="M${end + (pic.dir === "left" ? -2 : 2)},${y} l${pic.dir === "left" ? 10 : -10},-7 v14 z"/>
    <circle class="g9-dot${pic.closed ? " closed" : ""}" cx="${xa}" cy="${y}" r="7"/>`;
  return `<svg class="g9-raysvg" viewBox="0 0 ${W} 62" width="${W}" height="62" role="img"
    aria-label="${pic.closed ? "closed" : "open"} circle at ${esc(show(key(pic.at)))}, shaded to the ${esc(pic.dir)}">${s}</svg>`;
}

/** Mapping diagram: inputs in the left oval, outputs in the right one, arrows between. hot: inputs are clickable. */
function mappingSVG(pic) {
  const ins = [...new Set(pic.pairs.map((p) => p[0]))], outs = [...new Set(pic.pairs.map((p) => p[1]))];
  const rows = Math.max(ins.length, outs.length), H = 56 + rows * 34, W = 300;
  const Y = (i, n) => 44 + ((rows - n) * 34) / 2 + i * 34;
  let s = `<text class="g9-maphead" x="70" y="20" text-anchor="middle">Input</text><text class="g9-maphead" x="230" y="20" text-anchor="middle">Output</text>
    <ellipse class="g9-oval" cx="70" cy="${(H + 24) / 2}" rx="46" ry="${(H - 30) / 2}"/><ellipse class="g9-oval" cx="230" cy="${(H + 24) / 2}" rx="46" ry="${(H - 30) / 2}"/>`;
  pic.pairs.forEach(([a, b]) => {
    const y1 = Y(ins.indexOf(a), ins.length), y2 = Y(outs.indexOf(b), outs.length);
    s += `<line class="g9-maparrow" x1="92" y1="${y1}" x2="200" y2="${y2}" marker-end="url(#g9-arrow)"/>`;
  });
  ins.forEach((a, i) => {
    const y = Y(i, ins.length), t = show(key(a));
    s += pic.hot ? `<g class="g6-pick g9-in" data-pick="i${i}" data-name="input ${esc(t)}" tabindex="0" role="button" aria-label="input ${esc(t)}">
        <circle class="g6-hit" cx="70" cy="${y}" r="16"/><text class="g9-mapnum" x="70" y="${y + 5}" text-anchor="middle">${esc(t)}</text></g>`
      : `<text class="g9-mapnum" x="70" y="${y + 5}" text-anchor="middle">${esc(t)}</text>`;
  });
  outs.forEach((b, i) => { s += `<text class="g9-mapnum" x="230" y="${Y(i, outs.length) + 5}" text-anchor="middle">${esc(show(key(b)))}</text>`; });
  return `<svg class="g9-map" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="mapping diagram">
    <defs><marker id="g9-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="g9-arrowhead"/></marker></defs>${s}</svg>`;
}

/** {(−7, 5), (4, −4), …} with each ordered pair clickable. */
function pairsetHTML(pic) {
  const pairs = pic.pairs.map(([a, b], i) => {
    const t = `(${show(key(a))}, ${show(key(b))})`;
    return pic.hot ? `<button type="button" class="g6-pick g9-pair" data-pick="p${i}" data-name="${esc(t)}" aria-pressed="false">${esc(t)}</button>` : `<span class="g9-pair">${esc(t)}</span>`;
  });
  return `<div class="mq-picture mq-center"><div class="g9-pairset"><span class="g9-brace">{</span>${pairs.join('<span class="g9-comma">,</span>')}<span class="g9-brace">}</span></div></div>`;
}

/** x/y table whose columns can be clicked. */
function xytableHTML(pic) {
  const cell = (v, i) => `<td class="${pic.hot ? "g6-pick g9-col" : ""}" ${pic.hot ? `data-pick="c${i}" data-name="x = ${esc(show(key(pic.x[i])))}, y = ${esc(show(key(pic.y[i])))}" tabindex="0" role="button"` : ""}>${esc(show(key(v)))}</td>`;
  return `<div class="mq-picture mq-center"><table class="g6-table g9-xy"><tbody>
    <tr><th>x</th>${pic.x.map(cell).join("")}</tr><tr><th>y</th>${pic.y.map(cell).join("")}</tr></tbody></table></div>`;
}

/** Small graph for the vertical-line test: an upward parabola, a horizontal line or a vertical line. */
function minigraphSVG(pic) {
  const S = 120, c = 60;
  let shape = "";
  if (pic.shape === "parabola") shape = `<path class="g9-curve" d="M22,14 Q60,150 98,14"/>`;
  if (pic.shape === "hline") shape = `<line class="g9-curve" x1="10" y1="38" x2="110" y2="38"/>`;
  if (pic.shape === "vline") shape = `<line class="g9-curve" x1="84" y1="10" x2="84" y2="110"/>`;
  return `<svg class="g9-mini" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" role="img" aria-label="graph: ${esc(pic.shape)}">
    <rect class="g6-gridbg" x="6" y="6" width="108" height="108"/>
    <line class="g6-gl axis" x1="6" y1="${c}" x2="114" y2="${c}"/><line class="g6-gl axis" x1="${c}" y1="6" x2="${c}" y2="114"/>${shape}</svg>`;
}

export function drawG6Picture(pic) {
  switch (pic.kind) {
    case "numline": return `<div class="mq-picture mq-center g6-scroll">${numlineSVG(pic).svg}</div>`;
    case "coordgrid": return `<div class="mq-picture mq-center">${coordSVG(pic)}</div>`;
    case "counters": return `<div class="mq-picture mq-center">${countersHTML(pic)}</div>`;
    case "venn": return `<div class="mq-picture mq-center">${vennSVG(pic)}</div>`;
    case "register": return registerHTML(pic);
    case "factortree": return `<div class="mq-picture mq-center">${factortreeSVG(pic)}</div>`;
    case "powerboxes": return powerboxesHTML(pic);
    case "cards": return cardsHTML(pic);
    case "table": return tableHTML(pic);
    case "quadrants": return quadrantsSVG();
    case "mapping": return `<div class="mq-picture mq-center">${mappingSVG(pic)}</div>`;
    case "pairset": return pairsetHTML(pic);
    case "xytable": return xytableHTML(pic);
    case "minigraph": return `<div class="mq-picture mq-center">${minigraphSVG(pic)}</div>`;
    case "ray": return `<div class="mq-picture mq-center">${raySVG(pic)}</div>`;
    default: return "";
  }
}

// ================================================================ interactions
export function mountG6({ fmt, item, root, body, model, submit }) {
  const on = () => !!model.get("enabled");
  if (fmt === "hot_spot") return mountPicks(item, root, body, on);
  if (fmt === "graphing") return mountPlot(item, root, body, on);
  if (fmt === "drag_and_drop") return mountPlace(item, root, body, on);
  if (fmt === "match_grid") return mountGrid(item, root, body, on);
  if (fmt === "equation" || fmt === "number_entry") return mountEntry(item, root, body, on, submit);
  return { highlight: (h) => highlight(root, h) };
}

function keyClick(el, fn) {
  el.addEventListener("click", fn);
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } });
}

function highlight(root, h) {
  root.querySelectorAll(".g6-focus").forEach((x) => x.classList.remove("g6-focus"));
  if (h.row !== undefined) root.querySelectorAll(`[data-reg-row="${h.row}"]`).forEach((x) => x.classList.add("g6-focus"));
  if (h.ticks !== undefined) {
    (async () => {
      const ticks = [...root.querySelectorAll(".g6-tick")].sort((a, b) => a.dataset.tick - b.dataset.tick);
      for (let i = 1; i <= Math.min(h.ticks, ticks.length - 1); i++) { ticks[i].classList.add("g6-focus"); await sleep(260); }
    })();
  }
}

function mountPicks(item, root, body, on) {
  const multi = item.picks.multi;
  body.innerHTML = `<div class="mq-note">${multi ? `Click every ${esc(item.picks.noun)} that answers the question. Click again to unselect.`
    : `Click the ${esc(item.picks.noun)} that answers the question.`}</div><div class="mq-chip g6-pickchip">Nothing picked yet</div>`;
  const chip = body.querySelector(".g6-pickchip");
  let picked = [];
  const nodes = [...root.querySelectorAll("[data-pick]")];
  const named = Object.fromEntries(nodes.filter((n) => n.dataset.name).map((n) => [n.dataset.pick, n.dataset.name]));
  const name = (id) => named[id] || id.replace(/^b(\d+)$/, "Row $1 balance").replace(/^r(\d+)$/, "Row $1").replace(/^([A-F])$/, (m) => (item.picks.noun === "region" ? `Region ${m}` : item.picks.noun === "model" ? `Model ${m}` : m));
  const draw = () => {
    nodes.forEach((n) => { const s = picked.includes(n.dataset.pick); n.classList.toggle("sel", s); n.setAttribute("aria-pressed", s); });
    chip.textContent = picked.length ? `Picked: ${picked.map(name).join(", ")}` : "Nothing picked yet";
  };
  nodes.forEach((n) => keyClick(n, () => {
    if (!on()) return;
    const id = n.dataset.pick;
    if (multi) picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
    else picked = picked[0] === id ? [] : [id];
    draw();
  }));
  return {
    getRaw: () => (picked.length ? "picks:" + [...picked].sort().join(",") : ""),
    solve: (s) => { if (s.picks) { picked = [...s.picks]; draw(); nodes.filter((n) => picked.includes(n.dataset.pick)).forEach((n) => n.classList.add("right")); } },
    highlight: (h) => highlight(root, h),
  };
}

function mountPlot(item, root, body, on) {
  const svg = root.querySelector(".g6-grid.plot");
  const pic = item.picture, step = key(pic.step), snap = key(pic.snap || pic.step);
  const c = +svg.dataset.c, cell = +svg.dataset.cell, L = +svg.dataset.lines;
  const many = item.plot.count > 1;
  const decimal = [1, 2, 5, 10].includes(step.d) && step.d !== 4;
  body.innerHTML = `<div class="mq-note">Click the coordinate plane to plot ${many ? `${item.plot.count} points` : "the point"}. Click a plotted point to remove it.</div>
    <div class="g6-plotrow"><span class="mq-chip g6-readout">No points yet</span><button type="button" class="mq-btn ghost g6-clear">Clear</button></div>`;
  const readout = body.querySelector(".g6-readout"), layer = svg.querySelector(".g6-plotlayer");
  let pts = [];
  const unit = val(snap) / val(step) * cell;   // pixels per snap step
  const draw = (cls = "") => {
    layer.innerHTML = pts.map(([x, y]) => {
      const px = c + (val(x) / val(step)) * cell, py = c - (val(y) / val(step)) * cell;
      return `<g class="g6-plotted ${cls}" data-x="${keyOf(x)}" data-y="${keyOf(y)}"><circle cx="${px}" cy="${py}" r="8"/>
        <text x="${px + 10}" y="${py - 10}">(${esc(show(x, decimal))}, ${esc(show(y, decimal))})</text></g>`;
    }).join("");
    readout.textContent = pts.length ? "Plotted: " + pts.map(([x, y]) => `(${show(x, decimal)}, ${show(y, decimal)})`).join("  ") : "No points yet";
  };
  const catcher = svg.querySelector(".g6-plotcatch");
  catcher.addEventListener("click", (e) => {
    if (!on()) return;
    const r = svg.getBoundingClientRect(), scale = svg.viewBox.baseVal.width / r.width;
    const px = (e.clientX - r.left) * scale, py = (e.clientY - r.top) * scale;
    const kx = Math.round((px - c) / unit), ky = Math.round((c - py) / unit);
    const lim = Math.round((L * cell) / unit);
    if (Math.abs(kx) > lim || Math.abs(ky) > lim) return;
    const x = F(snap.n * kx, snap.d), y = F(snap.n * ky, snap.d);
    const i = pts.findIndex(([a, b]) => keyOf(a) === keyOf(x) && keyOf(b) === keyOf(y));
    if (i >= 0) pts.splice(i, 1);
    else if (many) pts.push([x, y]);
    else pts = [[x, y]];
    draw();
  });
  body.querySelector(".g6-clear").addEventListener("click", () => { if (on()) { pts = []; draw(); } });
  return {
    getRaw: () => (pts.length ? "points:" + pts.map(([x, y]) => `${keyOf(x)},${keyOf(y)}`).join(";") : ""),
    solve: (s) => { if (s.points) { pts = s.points.map(([x, y]) => [key(x), key(y)]); draw("right"); } },
    highlight: (h) => highlight(root, h),
  };
}

function mountGrid(item, root, body, on) {
  const g = item.grid, picks = g.rows.map(() => []);
  body.innerHTML = `${g.multi ? `<div class="mq-note">A row can have more than one check mark.</div>` : ""}
    <div class="g6-scroll"><table class="mq-grid g6-gridtable"><thead><tr><th></th>${g.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>
    ${g.rows.map((r, i) => `<tr><th>${numHTML(r)}</th>${g.columns.map((c) => `<td><button class="mq-gridbtn" type="button" data-r="${i}" data-c="${esc(c)}"
      aria-pressed="false" aria-label="${esc(r)}: ${esc(c)}"></button></td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  const draw = () => body.querySelectorAll(".mq-gridbtn").forEach((b) => {
    const s = picks[+b.dataset.r].includes(b.dataset.c);
    b.classList.toggle("on", s); b.setAttribute("aria-pressed", s); b.textContent = s ? "✔" : "";
  });
  body.querySelectorAll(".mq-gridbtn").forEach((b) => b.addEventListener("click", () => {
    if (!on()) return;
    const r = +b.dataset.r, c = b.dataset.c;
    if (g.multi) picks[r] = picks[r].includes(c) ? picks[r].filter((x) => x !== c) : [...picks[r], c];
    else picks[r] = [c];
    draw();
  }));
  return {
    getRaw: () => (picks.some((p) => p.length) ? "grid:" + picks.map((p) => p.join("+")).join("|") : ""),
    solve: (s) => { if (s.grid) { s.grid.forEach((a, i) => { picks[i] = [...a]; }); draw(); body.querySelectorAll(".mq-gridbtn.on").forEach((x) => x.classList.add("mq-reveal")); } },
    highlight: (h) => highlight(root, h),
  };
}

function mountEntry(item, root, body, on, submit) {
  const e = item.entry;
  const notes = {
    value: e.money ? "Type the amount in dollars, like 126.50 (use − for a negative balance)." : "Type a number: whole numbers, negatives (−3), decimals (2.5), fractions (7/2) or mixed numbers (3 1/2).",
    division: "Type a division expression, like 15 ÷ 4.",
    factorization: "Type primes with × between them. Use the ² ³ keys (or ^) for exponents, like 2² × 3.",
    pair: "Type an ordered pair, like (−2, 6).",
  };
  body.innerHTML = `<div class="mq-eq"><label class="g6-entry">${e.money ? `<span class="mq-dollar">$</span>` : ""}<input class="mq-input mq-eq-input${e.kind === "algebra" ? " g9-alg" : ""}" inputmode="text" autocomplete="off" spellcheck="false"
      placeholder="${esc(e.placeholder || { value: e.money ? "0.00" : "Your answer", division: "15 ÷ 4", factorization: "2² × 3", pair: "(x, y)" }[e.kind] || "")}" aria-label="Your answer" maxlength="${e.kind === "algebra" ? 80 : 40}">${e.percent ? `<span class="mq-dollar">%</span>` : ""}</label>
    <div class="mq-eq-keys">${e.keys.map((k) => `<button class="mq-btn ghost mq-eq-key${/[²³⁴⁵⁶]/.test(k) ? " g6-supkey" : ""}" type="button" data-k="${k}" aria-label="${/[²³⁴⁵⁶]/.test(k) ? `exponent ${"²³⁴⁵⁶".indexOf(k) + 2}` : k}">${k}</button>`).join("")}
      <button class="mq-btn ghost mq-eq-key" type="button" data-k="⌫" aria-label="delete">⌫</button></div>
    <div class="mq-note">${esc(e.note || notes[e.kind] || notes.value)}</div></div>`;
  const input = body.querySelector("input");
  body.querySelectorAll(".mq-eq-key").forEach((b) => b.addEventListener("click", () => {
    if (!on()) return;
    const k = b.dataset.k;
    if (k === "⌫") input.value = input.value.slice(0, -1).trimEnd();
    else if (k === "×" || k === "÷" || (e.kind === "algebra" && /^[=<>≤≥]$/.test(k))) input.value = input.value.trimEnd() + ` ${k} `;
    else if (k === ",") input.value = input.value.trimEnd() + ", ";
    else input.value += k;
    input.focus();
  }));
  input.addEventListener("keydown", (ev) => { if (ev.key === "Enter") submit(); });
  return {
    getRaw: () => input.value.trim().replace(/\s+/g, " ").replace(/^\$/, ""),
    solve: () => {},
    highlight: (h) => highlight(root, h),
  };
}

// ---------------------------------------------------------------- drag and drop into any target
function mountPlace(item, root, body, on) {
  const p = item.place;
  const targets = p.targets, byId = Object.fromEntries(targets.map((t) => [t.id, t]));
  const placed = Object.fromEntries(targets.map((t) => [t.id, []]));
  let held = null;
  const bodyTargets = targets.filter((t) => t.where === "body");
  body.innerHTML = `<div class="mq-note">${p.row ? "Drag the tiles into the boxes in order" : "Drag each tile onto its spot"} (or click a tile, then click a spot).
      ${p.reuse ? "Tiles can be used more than once." : ""} Click a placed tile to take it back.</div>
    <div class="mq-tray g6-tray${p.wide ? " wide" : ""}" aria-label="tiles"></div>
    ${bodyTargets.length ? `<div class="g6-slots${p.row ? " row" : ""}${p.wide ? " wide" : ""}">${bodyTargets.map((t, i) => `${p.row && i ? `<span class="g6-lt">${"→"}</span>` : ""}
      <div class="g6-drop g6-slot" data-drop="${esc(t.id)}" role="button" tabindex="0" aria-label="${esc(t.label)}"><b>${numHTML(t.label)}</b><span class="g6-slotitems"></span></div>`).join("")}</div>` : ""}`;
  const tray = body.querySelector(".g6-tray");
  const used = () => Object.values(placed).flat();
  const remaining = () => {
    if (p.reuse) return p.chips.map((c, i) => [c, i]);
    const left = [...used()];
    return p.chips.map((c, i) => [c, i]).filter(([c]) => { const k = left.indexOf(c); if (k >= 0) { left.splice(k, 1); return false; } return true; });
  };
  const chipBtn = (c, extra = "") => `<button type="button" class="mq-tile mq-ftile g6-chip${held === c ? " sel" : ""}" data-chip="${esc(c)}" ${extra}>${numHTML(c)}</button>`;
  const draw = () => {
    tray.innerHTML = remaining().map(([c]) => chipBtn(c)).join("") || `<span class="mq-empty-note">All tiles placed</span>`;
    tray.querySelectorAll(".g6-chip").forEach(attach);
    targets.forEach((t) => {
      const v = placed[t.id];
      root.querySelectorAll(`[data-drop="${CSS.escape(t.id)}"]`).forEach((el) => {
        el.classList.toggle("on", v.length > 0);
        const slot = el.querySelector(".g6-slotitems");
        if (slot) {
          slot.innerHTML = v.map((c, i) => `<button type="button" class="g6-placed" data-t="${esc(t.id)}" data-i="${i}">${numHTML(c)}</button>`).join("");
          slot.querySelectorAll(".g6-placed").forEach((b) => b.addEventListener("click", (ev) => { ev.stopPropagation(); if (!on()) return; placed[b.dataset.t].splice(+b.dataset.i, 1); draw(); }));
          return;
        }
        const tv = el.querySelector(".g6-dropval");
        if (tv) tv.textContent = v.length ? v.join(", ") : (el.classList.contains("g6-ovaldrop") ? `${t.id} oval` : el.classList.contains("g6-tickdrop") ? "" : el.classList.contains("g6-pbox") ? (t.id.startsWith("e") ? "exp" : "base") : "?");
      });
      const rv = root.querySelector(`.g6-regionval[data-for="${CSS.escape(t.id)}"]`);
      if (rv) rv.textContent = v.join(", ");
    });
  };
  const put = (id, c) => {
    if (!on() || !byId[id]) return;
    const t = byId[id];
    if (!p.reuse) Object.keys(placed).forEach((k) => { const i = placed[k].indexOf(c); if (i >= 0 && !(k === id)) placed[k].splice(i, 1); });
    if (t.cap === 1) placed[id] = [c];
    else if (!placed[id].includes(c) || !p.reuse) { if (placed[id].length < t.cap) placed[id].push(c); }
    held = null;
    draw();
  };
  const targetAt = (x, y) => {
    const over = document.elementFromPoint(x, y);
    const hit = over && over.closest && over.closest("[data-drop]");
    return hit && root.contains(hit) ? hit.dataset.drop : null;
  };
  function attach(node) {
    node.style.touchAction = "none";
    let dragged = false;
    node.addEventListener("pointerdown", (e) => {
      if (!on()) return;
      e.preventDefault();
      const sx = e.clientX, sy = e.clientY;
      let ghost = null;
      dragged = false;
      const move = (ev) => {
        if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        if (!ghost) {
          ghost = document.createElement("div");
          ghost.className = "mq-ghost mq-ftile-ghost";
          ghost.innerHTML = numHTML(node.dataset.chip);
          document.body.appendChild(ghost);
          dragged = true;
        }
        ghost.style.left = `${ev.clientX - 24}px`;
        ghost.style.top = `${ev.clientY - 24}px`;
        root.querySelectorAll(".g6-drop.hover").forEach((x) => x.classList.remove("hover"));
        const id = targetAt(ev.clientX, ev.clientY);
        if (id) root.querySelectorAll(`[data-drop="${CSS.escape(id)}"]`).forEach((x) => x.classList.add("hover"));
      };
      const up = (ev) => {
        window.removeEventListener("pointermove", move);
        root.querySelectorAll(".g6-drop.hover").forEach((x) => x.classList.remove("hover"));
        if (!ghost) return;
        ghost.remove();
        const id = targetAt(ev.clientX, ev.clientY);
        if (id) put(id, node.dataset.chip);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up, { once: true });
    });
    node.addEventListener("click", () => {
      if (dragged) { dragged = false; return; }
      if (!on()) return;
      held = held === node.dataset.chip ? null : node.dataset.chip;
      draw();
    });
  }
  root.querySelectorAll("[data-drop]").forEach((el) => keyClick(el, () => {
    if (!on()) return;
    const id = el.dataset.drop;
    if (held) put(id, held);
    else if (placed[id] && placed[id].length && !el.querySelector(".g6-slotitems")) { placed[id].pop(); draw(); }
  }));
  draw();
  return {
    getRaw: () => (used().length ? "place:" + JSON.stringify(placed) : ""),
    solve: (s) => {
      if (!s.place) return;
      Object.keys(placed).forEach((k) => { placed[k] = [...(s.place[k] || [])]; });
      held = null;
      draw();
      root.querySelectorAll(".g6-drop.on").forEach((x) => x.classList.add("mq-reveal"));
    },
    highlight: (h) => highlight(root, h),
  };
}
