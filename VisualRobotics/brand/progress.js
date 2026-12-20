// Best stars, saved in this browser only (localStorage). No accounts, nothing is sent anywhere.
// One small record shared by every game page, so a returning student sees what they scored last time.
//
//   ICodeProgress.record(got, max)            best total for this page's game (the page folder name is the id)
//   ICodeProgress.record(got, max, "L2")      best for one level, when a game reports level by level; the badge adds them up
//   ICodeProgress.best()                      { got, max } for this page, or null
//   ICodeProgress.all()                       { gameId: { got, max } } for a future "my stars" page
//   ICodeProgress.clear()                     forget everything on this device
//
// Stored under one key as { gameId: { max, slots: { slot: bestStars } } }. Best only goes up.
// Every call is safe when storage is blocked (private mode, school lockdown): it just does nothing.
(() => {
  const KEY = "icode.bestStars.v1";
  const read = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); return d && typeof d === "object" ? d : {}; } catch (e) { return {}; } };
  const write = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* storage blocked: skip saving */ } };
  const pageId = () => location.pathname.split("/").filter((p) => p && !/\.html?$/.test(p)).pop() || "home";
  const total = (g) => Object.values(g.slots || {}).reduce((a, b) => a + b, 0);
  const summary = (g) => (g && g.max > 0 ? { got: Math.min(total(g), g.max), max: g.max } : null);

  function best(id) { return summary(read()[id || pageId()]); }

  function record(got, max, slot, id) {
    got = Math.max(0, Math.round(Number(got)));
    max = Math.round(Number(max));
    if (!(max > 0) || !Number.isFinite(got)) return null;
    id = id || pageId();
    if (got <= 0) return best(id); // a fresh page starting at 0 stars saves nothing
    slot = slot == null ? "all" : String(slot);
    const d = read();
    const g = d[id] && typeof d[id] === "object" ? d[id] : { max, slots: {} };
    g.slots = g.slots || {};
    g.max = max;
    if (got > (g.slots[slot] || 0)) g.slots[slot] = Math.min(got, max);
    d[id] = g;
    write(d);
    render();
    return summary(g);
  }

  function all() {
    const d = read(), out = {};
    for (const id of Object.keys(d)) { const s = summary(d[id]); if (s) out[id] = s; }
    return out;
  }

  function clear() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } render(); }

  // A small pill under the page title: "Your best on this device: ⭐ 7/9".
  function render() {
    if (!document.body) return;
    let box = document.getElementById("bestStars");
    const b = best();
    if (!b) { if (box) box.remove(); return; }
    if (!box) {
      box = document.createElement("p");
      box.id = "bestStars";
      box.setAttribute("aria-live", "polite");
      box.style.cssText = "display:inline-block;margin:6px 0;padding:4px 12px;border-radius:999px;background:#fff3c4;color:#5a4300;font:600 .9rem system-ui,sans-serif";
      const h1 = document.querySelector("h1");
      if (h1) h1.insertAdjacentElement("afterend", box); else document.body.prepend(box);
    }
    box.textContent = `Your best on this device: ⭐ ${b.got}/${b.max} `;
    const x = document.createElement("button");
    x.type = "button";
    x.textContent = "clear";
    x.setAttribute("aria-label", "Clear the saved best stars on this device");
    x.style.cssText = "margin-left:6px;min-height:28px;padding:0 8px;border:0;border-radius:999px;background:transparent;color:inherit;text-decoration:underline;font:inherit;cursor:pointer";
    x.onclick = () => { if (confirm("Forget the saved best stars on this device?")) clear(); };
    box.append(x);
  }

  window.ICodeProgress = { record, best, all, clear, render };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", render); else render();
})();
