// Science notebook: a results table plus a bar chart that fills in as a student runs trials.
// Used by the VEX GO games (Super Car Parking, Bridge Inspector, Timer or Bumper?) so students
// record their trials and read a graph, the way the math and science standards ask.
//
//   const nb = DataNotebook(document.getElementById("notebook"), {
//     title: "My launch data", intro: "Every launch is saved here.",
//     columns: [{ key: "stretch", label: "Stretch" }, { key: "dist", label: "Distance", unit: "blocks" }],
//     bar: { label: (r) => `S${r.stretch}`, value: (r) => r.dist, color: (r) => "#196bd0" },
//     max: 20, unit: "blocks", line: { value: 16, label: "parking spot" }, maxRows: 12,
//   });
//   nb.add({ stretch: 3, dist: 9 });
//
// Nothing is stored or sent anywhere: the data lives on the page until it is closed.
(() => {
  const SVG = "http://www.w3.org/2000/svg";
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const sv = (tag, attrs, text) => { const n = document.createElementNS(SVG, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; return n; };
  const fmt = (v) => (typeof v === "number" ? String(+v.toFixed(1)) : String(v ?? ""));

  window.DataNotebook = (box, opts) => {
    let rows = [];
    let line = opts.line || null;
    box.classList.add("notebook");
    box.innerHTML = "";
    const head = el("div", "nb-head");
    head.append(el("h2", null, `📓 ${opts.title}`));
    const intro = el("p", "nb-intro", opts.intro || "");
    const chart = el("div", "nb-chart");
    const empty = el("p", "nb-empty", opts.empty || "No trials yet. Your results will appear here.");
    const table = el("table", "nb-table");
    const thead = el("thead"), tbody = el("tbody"), hr = el("tr");
    hr.append(el("th", null, "#"));
    for (const c of opts.columns) hr.append(el("th", null, c.unit ? `${c.label} (${c.unit})` : c.label));
    thead.append(hr); table.append(thead, tbody);
    const tools = el("div", "nb-tools noprint");
    const copy = el("button", "ui small", "📋 Copy for a spreadsheet"); copy.type = "button";
    const clear = el("button", "ui small", "🧽 Clear"); clear.type = "button";
    tools.append(copy, clear);
    box.append(head, intro, chart, empty, table, tools);

    function drawChart() {
      chart.innerHTML = "";
      const show = rows.slice(-(opts.maxBars || 12));
      if (!show.length) return;
      const Wd = 520, Ht = 220, L = 40, B = 46, T = 14, R = 10;
      const max = Math.max(opts.max || 0, ...show.map((r) => opts.bar.value(r)), line ? line.value : 0) || 1;
      const y = (v) => T + (Ht - T - B) * (1 - Math.min(v, max) / max);
      const svg = sv("svg", { viewBox: `0 0 ${Wd} ${Ht}`, role: "img", "aria-label": `${opts.title}: bar chart of ${show.length} trials` });
      // grid and axis numbers
      const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((k) => max / k <= 6) || 1000;
      for (let v = 0; v <= max + 1e-9; v += step) {
        svg.append(sv("line", { x1: L, x2: Wd - R, y1: y(v), y2: y(v), class: "nb-grid" }));
        svg.append(sv("text", { x: L - 6, y: y(v) + 4, "text-anchor": "end", class: "nb-num" }, v));
      }
      if (opts.unit) svg.append(sv("text", { x: 4, y: T - 2, class: "nb-num" }, opts.unit));
      const slot = (Wd - L - R) / Math.max(show.length, 4), bw = Math.min(46, slot * 0.66);
      show.forEach((r, i) => {
        const v = opts.bar.value(r), cx = L + slot * (i + 0.5);
        const col = opts.bar.color ? opts.bar.color(r) : "#196bd0";
        const bar = sv("rect", { x: cx - bw / 2, y: y(v), width: bw, height: Math.max(1, y(0) - y(v)), rx: 5, fill: col });
        bar.append(sv("title", {}, `${opts.bar.label(r)}: ${fmt(v)} ${opts.unit || ""}`));
        svg.append(bar);
        svg.append(sv("text", { x: cx, y: y(v) - 5, "text-anchor": "middle", class: "nb-val" }, fmt(v)));
        String(opts.bar.label(r)).split("\n").forEach((part, k) => svg.append(sv("text", { x: cx, y: Ht - B + 16 + k * 14, "text-anchor": "middle", class: "nb-lab" }, part)));
      });
      if (line) {
        svg.append(sv("line", { x1: L, x2: Wd - R, y1: y(line.value), y2: y(line.value), class: "nb-line" }));
        svg.append(sv("text", { x: Wd - R - 2, y: y(line.value) - 5, "text-anchor": "end", class: "nb-linelab" }, `${line.label} ${fmt(line.value)}`));
      }
      svg.append(sv("line", { x1: L, x2: Wd - R, y1: y(0), y2: y(0), class: "nb-axis" }));
      chart.append(svg);
    }
    function drawTable() {
      tbody.innerHTML = "";
      const first = Math.max(0, rows.length - (opts.maxRows || 12));
      rows.slice(first).forEach((r, i) => {
        const tr = el("tr");
        tr.append(el("td", null, first + i + 1));
        for (const c of opts.columns) tr.append(el("td", null, fmt(r[c.key])));
        tbody.append(tr);
      });
    }
    function render() { empty.hidden = rows.length > 0; table.hidden = !rows.length; tools.hidden = !rows.length; drawChart(); drawTable(); }

    copy.addEventListener("click", async () => {
      const lines = [["#", ...opts.columns.map((c) => (c.unit ? `${c.label} (${c.unit})` : c.label))].join("\t")];
      rows.forEach((r, i) => lines.push([i + 1, ...opts.columns.map((c) => fmt(r[c.key]))].join("\t")));
      try { await navigator.clipboard.writeText(lines.join("\n")); copy.textContent = "Copied! Paste it in a sheet"; setTimeout(() => (copy.textContent = "📋 Copy for a spreadsheet"), 2000); } catch (_) {}
    });
    clear.addEventListener("click", () => { rows = []; render(); if (opts.onClear) opts.onClear(); });
    render();
    return {
      add(row) { rows.push(row); render(); },
      set(list) { rows = list.slice(); render(); },
      clear() { rows = []; render(); },
      setLine(l) { line = l; render(); },
      setIntro(t) { intro.textContent = t; },
      get rows() { return rows.slice(); },
    };
  };
})();
