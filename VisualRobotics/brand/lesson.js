// Renders a page's "Learn it" card from its lesson data.
// The lesson lives in <script type="application/json" id="lesson"> so the same
// words a student reads are available, as data, to a future helper (an LLM tutor
// box): goal, key ideas, words to know, code, common mistakes and the optional videos.
// Shape:
//   { "title", "goal", "ideas": [{ "title", "text" }], "vocab": [{ "term", "means" }],
//     "code": [{ "code", "means" }], "mistakes": [string], "videos": [{ "title", "url", "note" }] }
(() => {
  const data = document.getElementById("lesson");
  const box = document.getElementById("learn");
  if (!data || !box) return;
  const L = JSON.parse(data.textContent);
  window.LESSON = L; // for the helper box, and for anything else on the page that wants it
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  box.classList.add("learn");
  box.append(el("h2", null, `📖 ${L.title || "Learn it"}`));
  if (L.goal) { const p = el("p", "goal"); p.append(el("b", null, "Goal: "), L.goal); box.append(p); }
  if (L.ideas && L.ideas.length) {
    const ol = el("ol", "ideas");
    for (const i of L.ideas) { const li = el("li"); li.append(el("b", null, i.title), " ", i.text); ol.append(li); }
    box.append(ol);
  }
  if (L.code && L.code.length) {
    const t = el("table", "lcode");
    for (const c of L.code) { const tr = el("tr"); const td = el("td"); td.append(el("code", null, c.code)); tr.append(td, el("td", null, c.means)); t.append(tr); }
    box.append(t);
  }
  if (L.vocab && L.vocab.length) {
    const dl = el("dl", "vocab");
    for (const v of L.vocab) dl.append(el("dt", null, v.term), el("dd", null, v.means));
    const d = el("details"); d.append(el("summary", null, "Words to know"), dl); box.append(d);
  }
  if (L.mistakes && L.mistakes.length) {
    const d = el("details"); const ul = el("ul");
    for (const m of L.mistakes) ul.append(el("li", null, m));
    d.append(el("summary", null, "Watch out for"), ul); box.append(d);
  }
  const videos = (L.videos || []).filter((v) => v && v.url);
  if (videos.length) {
    const d = el("div", "lvideo noprint");
    d.append(el("span", null, videos.length > 1 ? "Prefer to watch? Optional videos:" : "Prefer to watch? Optional video:"));
    const ul = el("ul");
    for (const v of videos) {
      const li = el("li"); const a = el("a", null, `▶ ${v.title}`);
      a.href = v.url; a.target = "_blank"; a.rel = "noopener"; li.append(a);
      if (v.note) li.append(` (${v.note})`);
      ul.append(li);
    }
    d.append(ul); box.append(d);
  }
})();
