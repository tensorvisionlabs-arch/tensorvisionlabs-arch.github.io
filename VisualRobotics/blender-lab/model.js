// Mesh Studio model: a small edit-mode mesh (vertices, faces) with the moves Blender students learn first.
// A mesh is { v: [[x,y,z],...], f: [[i,j,k,l],...] } with every face wound counter-clockwise seen from outside.
// z is up. The page draws and clicks; everything that measures the mesh lives here so node can test it.
(function (root) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const clone = (m) => JSON.parse(JSON.stringify(m));

  // Blender's start-up cube, sitting on the ground: 2 x 2 x 2.
  function newCube() {
    const v = [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-1, -1, 2], [1, -1, 2], [1, 1, 2], [-1, 1, 2]];
    const f = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
    return { v, f };
  }

  function normal(m, fi) { // Newell's method: works for any planar polygon
    const pts = m.f[fi].map((i) => m.v[i]);
    let n = [0, 0, 0];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      n = [n[0] + (a[1] - b[1]) * (a[2] + b[2]), n[1] + (a[2] - b[2]) * (a[0] + b[0]), n[2] + (a[0] - b[0]) * (a[1] + b[1])];
    }
    const l = Math.hypot(...n) || 1;
    return n.map((c) => c / l);
  }
  function center(m, fi) {
    const pts = m.f[fi].map((i) => m.v[i]);
    return [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
  }

  // Extrude: pull the face out into a new face and join it to the old edge with side faces. Returns the new face index.
  function extrude(m, fi, dist) {
    const old = m.f[fi], n = normal(m, fi);
    const nv = old.map((i) => { m.v.push(m.v[i].map((c, k) => c + n[k] * dist)); return m.v.length - 1; });
    m.f.splice(fi, 1);
    old.forEach((a, i) => { const j = (i + 1) % old.length; m.f.push([a, old[j], nv[j], nv[i]]); });
    m.f.push(nv);
    return m.f.length - 1;
  }

  // Inset: shrink a copy of the face inside itself and join them with a ring of faces.
  function inset(m, fi, k) {
    const old = m.f[fi], c = center(m, fi);
    const nv = old.map((i) => { m.v.push(m.v[i].map((x, q) => c[q] + (x - c[q]) * k)); return m.v.length - 1; });
    m.f.splice(fi, 1);
    old.forEach((a, i) => { const j = (i + 1) % old.length; m.f.push([a, old[j], nv[j], nv[i]]); });
    m.f.push(nv);
    return m.f.length - 1;
  }

  function moveFace(m, fi, dist) { const n = normal(m, fi); for (const i of m.f[fi]) m.v[i] = m.v[i].map((c, k) => c + n[k] * dist); }
  function scaleFace(m, fi, s) { const c = center(m, fi); for (const i of m.f[fi]) m.v[i] = m.v[i].map((x, k) => c[k] + (x - c[k]) * s); }

  function edges(m) {
    const count = new Map();
    for (const f of m.f) f.forEach((a, i) => { const b = f[(i + 1) % f.length], key = a < b ? a + "-" + b : b + "-" + a; count.set(key, (count.get(key) || 0) + 1); });
    return count;
  }
  function stats(m) {
    const e = edges(m);
    return { verts: m.v.length, edges: e.size, faces: m.f.length, watertight: m.f.length > 0 && [...e.values()].every((c) => c === 2) };
  }

  // The vertices the student sees: with the Mirror modifier on, every vertex also appears flipped across x = 0.
  function shown(m, mirror) { return mirror ? m.v.concat(m.v.map((p) => [-p[0], p[1], p[2]])) : m.v; }
  function bounds(m, mirror) {
    const v = shown(m, mirror), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of v) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
    return { lo, hi, size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]] };
  }
  // How wide the shape is at each height where it has vertices: [{ z, width }] from the ground up.
  function rings(m, mirror) {
    const by = new Map();
    for (const p of shown(m, mirror)) {
      const key = Math.round(p[2] * 100) / 100, r = by.get(key) || { lo: [Infinity, Infinity], hi: [-Infinity, -Infinity] };
      r.lo = [Math.min(r.lo[0], p[0]), Math.min(r.lo[1], p[1])]; r.hi = [Math.max(r.hi[0], p[0]), Math.max(r.hi[1], p[1])];
      by.set(key, r);
    }
    return [...by.entries()].map(([z, r]) => ({ z, width: Math.max(r.hi[0] - r.lo[0], r.hi[1] - r.lo[1]) })).sort((a, b) => a.z - b.z);
  }

  const item = (name, ok, detail, hint) => ({ name, ok, detail, hint });
  const fx = (n) => (Math.round(n * 10) / 10).toString();
  function common(m, mirror) {
    const s = stats(m);
    return { s, watertight: item("Watertight: every edge joins exactly 2 faces", s.watertight, s.watertight ? "No holes in the skin." : "There is a hole in the skin.", "Undo the last step. Extrude adds faces, it should never leave a gap.") };
  }

  // Level 1: grow a tower
  function checkTower(m, mirror) {
    const c = common(m, mirror), b = bounds(m, mirror), r = rings(m, mirror), s = c.s;
    const base = r[0] ? r[0].width : 0, top = r.length ? r[r.length - 1].width : 0;
    const items = [
      item("Tall: at least 4 units high", b.size[2] >= 4 - 1e-6, "Height " + fx(b.size[2]) + ".", "Click the top face, press Extrude, then Push out to make it taller."),
      item("Narrower at the top", r.length >= 3 && top <= base * 0.8 + 1e-6, "Base " + fx(base) + " wide, top " + fx(top) + " wide.", "Select the top face and press Scale in so it gets smaller."),
      item("At least 2 extrusions", s.faces >= 14, s.faces + " faces (a plain cube has 6).", "Extrude the top face two or more times."),
      c.watertight,
    ];
    return { items, pass: items.every((i) => i.ok), s };
  }

  // Level 2: a mushroom
  function checkMushroom(m, mirror) {
    const c = common(m, mirror), b = bounds(m, mirror), r = rings(m, mirror), s = c.s;
    const H = b.size[2], z0 = b.lo[2];
    const cap = Math.max(0, ...r.filter((x) => x.z >= z0 + H * 0.65).map((x) => x.width));
    const below = r.filter((x) => x.z <= z0 + H * 0.6).map((x) => x.width);
    const stem = below.length ? Math.min(...below) : 0;
    const items = [
      item("Tall enough: at least 3.5 units", H >= 3.5 - 1e-6, "Height " + fx(H) + ".", "Extrude the top face upward to grow the stem."),
      item("A thin stem", stem > 0 && stem <= 1.3 + 1e-6, "Thinnest part " + fx(stem) + " wide.", "Select the bottom or a ring of the stem and Scale in. Use Next face to reach the bottom."),
      item("A cap at least 1.5x wider than the stem", stem > 0 && cap >= stem * 1.5 - 1e-6, "Cap " + fx(cap) + " wide, stem " + fx(stem) + ".", "Extrude the top face, then Scale out to make a wide cap."),
      item("At least 20 faces", s.faces >= 20, s.faces + " faces.", "Use more Extrude and Inset steps to shape the cap."),
      c.watertight,
    ];
    return { items, pass: items.every((i) => i.ok), s };
  }

  // Level 3: half a spaceship, with the Mirror modifier doing the other half
  function checkShip(m, mirror) {
    const c = common(m, mirror), b = bounds(m, mirror), s = c.s;
    const items = [
      item("Mirror modifier is on", !!mirror, mirror ? "Mirror on." : "Mirror off.", "Turn Mirror on, so you model one wing and get both."),
      item("Wings: at least 6 units wide", b.size[0] >= 6 - 1e-6, "Width " + fx(b.size[0]) + ".", "Select the right-hand side face and Extrude it outward."),
      item("A long nose: at least 5 units front to back", b.size[1] >= 5 - 1e-6, "Length " + fx(b.size[1]) + ".", "Select the front face and Extrude it forward."),
      item("At least 14 faces", s.faces >= 14, s.faces + " faces.", "Extrude the wing and the nose at least once each."),
      c.watertight,
    ];
    return { items, pass: items.every((i) => i.ok), s };
  }

  const api = { newCube, clone, normal, center, extrude, inset, moveFace, scaleFace, stats, bounds, rings, checkTower, checkMushroom, checkShip, shown };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.MeshStudio = api;
})(typeof window !== "undefined" ? window : globalThis);
