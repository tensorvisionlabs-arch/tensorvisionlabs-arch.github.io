// A tiny 3D viewer for the iCode lab pages: flat-shaded polygons, painter's sort, drag to spin.
// z is up. Draw a frame with view.clear(), then view.box / view.cyl / view.cone / view.poly, then view.render().
//
//   const view = Mini3D.create(canvas, { yaw: .7, pitch: .6, zoom: 5, target: [0, 0, 10] });
//   view.onChange = () => draw();            // called while the student spins the view
//   view.onTap = (x, y) => { const tag = view.pick(x, y); ... };   // a tap (no drag) in canvas pixels
//   view.poly(points, "#196bd0", { alpha: .5, tag: "face7", stroke: "#fff" });
//
// No dependencies, so the page works offline and the node tests can load this file too.
(function (root) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hexRgb = (c) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(c) || ["", "888888"];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const LIGHT = (() => { const l = [0.35, -0.5, 0.8], n = Math.hypot(...l); return l.map((v) => v / n); })();

  function create(canvas, opts = {}) {
    const ctx = canvas.getContext("2d");
    const view = {
      yaw: opts.yaw == null ? 0.7 : opts.yaw, pitch: opts.pitch == null ? 0.6 : opts.pitch,
      zoom: opts.zoom || 5, target: opts.target || [0, 0, 0], faces: [], drawn: [], onChange: null, onTap: null,
    };

    view.project = (p) => {
      const x = p[0] - view.target[0], y = p[1] - view.target[1], z = p[2] - view.target[2];
      const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
      const x1 = cy * x - sy * y, y1 = sy * x + cy * y;
      return [canvas.width / 2 + x1 * view.zoom, canvas.height / 2 - (z * cp + y1 * sp) * view.zoom, y1 * cp - z * sp];
    };

    view.clear = () => { view.faces = []; };
    view.poly = (pts, color, o = {}) => { view.faces.push({ pts, color, alpha: o.alpha == null ? 1 : o.alpha, tag: o.tag, stroke: o.stroke, flat: o.flat }); };

    view.box = (cx, cy, cz, sx, sy, sz, color, o) => {
      const hx = sx / 2, hy = sy / 2, hz = sz / 2;
      const P = [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz], [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]].map((v) => [cx + v[0], cy + v[1], cz + v[2]]);
      for (const q of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]]) view.poly(q.map((i) => P[i]), color, o);
    };

    // A cylinder (or a cone, when topScale is 0) standing on z: elliptical footprint rx by ry, height h from base z0.
    view.cyl = (cx, cy, z0, rx, ry, h, color, o, seg = 24, topScale = 1) => {
      const ring = (z, s) => Array.from({ length: seg }, (_, i) => { const a = i / seg * Math.PI * 2; return [cx + Math.cos(a) * rx * s, cy + Math.sin(a) * ry * s, z]; });
      const lo = ring(z0, 1), hi = ring(z0 + h, topScale);
      for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; view.poly([lo[i], lo[j], hi[j], hi[i]], color, o); }
      view.poly(hi.slice().reverse(), color, o);
      view.poly(lo, color, o);
    };

    view.render = (bg) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      const items = view.faces.map((f) => {
        const pr = f.pts.map(view.project);
        const depth = pr.reduce((a, p) => a + p[2], 0) / pr.length;
        return { f, pr, depth };
      }).sort((a, b) => b.depth - a.depth);
      view.drawn = items;
      for (const { f, pr } of items) {
        let k = 1;
        if (!f.flat) {
          const a = f.pts[0], b = f.pts[1], c = f.pts[2];
          const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
          const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
          const len = Math.hypot(...n) || 1;
          k = 0.55 + 0.45 * Math.abs((n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / len);
        }
        const [r, g, b2] = hexRgb(f.color);
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b2 * k)})`;
        ctx.beginPath();
        pr.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath();
        ctx.fill();
        if (f.stroke) { ctx.strokeStyle = f.stroke; ctx.lineWidth = 1; ctx.stroke(); }
      }
      ctx.globalAlpha = 1;
    };

    // The tag of the front-most face under a canvas pixel (only faces that were drawn with a tag).
    view.pick = (px, py) => {
      for (let i = view.drawn.length - 1; i >= 0; i--) {
        const { f, pr } = view.drawn[i];
        if (f.tag == null) continue;
        let inside = false;
        for (let a = 0, b = pr.length - 1; a < pr.length; b = a++) {
          const [xa, ya] = pr[a], [xb, yb] = pr[b];
          if ((ya > py) !== (yb > py) && px < (xb - xa) * (py - ya) / (yb - ya) + xa) inside = !inside;
        }
        if (inside) return f.tag;
      }
      return null;
    };

    // Drag to spin. A press that barely moves counts as a tap.
    let down = null;
    const pos = (e) => { const r = canvas.getBoundingClientRect(); const s = canvas.width / (r.width || canvas.width); return [(e.clientX - r.left) * s, (e.clientY - r.top) * s]; };
    if (canvas.addEventListener) {
      canvas.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch, moved: false }; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* not supported */ } });
      canvas.addEventListener("pointermove", (e) => {
        if (!down) return;
        const dx = e.clientX - down.x, dy = e.clientY - down.y;
        if (Math.hypot(dx, dy) > 4) down.moved = true;
        if (!down.moved) return;
        view.yaw = down.yaw - dx * 0.01;
        view.pitch = clamp(down.pitch + dy * 0.01, 0.12, 1.5);
        if (view.onChange) view.onChange();
      });
      const up = (e) => {
        if (down && !down.moved && view.onTap) { const [x, y] = pos(e); view.onTap(x, y); }
        down = null;
      };
      canvas.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", () => { down = null; });
    }
    return view;
  }

  const api = { create, hexRgb };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.Mini3D = api;
})(typeof window !== "undefined" ? window : globalThis);
