// Shape Shop model: turns the student's shapes into a 1 mm grid of plastic, then measures it.
// The page draws and edits; everything that decides "can a printer make this?" lives here so node can test it.
// Units are millimetres. The workplane is 80 x 60 mm and shapes can be up to 40 mm tall. z is up.
(function (root) {
  const NX = 80, NY = 60, NZ = 40;
  const idx = (i, j, k) => (k * NY + j) * NX + i;

  let nextId = 1;
  function newShape(type, over) {
    const base = { box: { w: 20, d: 20, h: 10 }, cyl: { w: 20, d: 20, h: 10 }, cone: { w: 20, d: 20, h: 14 } }[type] || { w: 20, d: 20, h: 10 };
    return { id: nextId++, type, x: 0, y: 0, z: 0, hole: false, ...base, ...(over || {}) };
  }

  // Is the point (x, y, z) inside this one shape?
  function covers(s, x, y, z) {
    if (z < s.z || z >= s.z + s.h) return false;
    const dx = x - s.x, dy = y - s.y;
    if (s.type === "box") return Math.abs(dx) <= s.w / 2 && Math.abs(dy) <= s.d / 2;
    const k = s.type === "cone" ? 1 - (z - s.z) / s.h : 1;
    const rx = s.w / 2 * k, ry = s.d / 2 * k;
    if (rx <= 0 || ry <= 0) return false;
    return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
  }

  // Holes only cut after the student groups them with the shape, just like Tinkercad.
  function voxelize(shapes, grouped) {
    const data = new Uint8Array(NX * NY * NZ);
    const solids = shapes.filter((s) => !s.hole), holes = grouped ? shapes.filter((s) => s.hole) : [];
    for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const x = i - NX / 2 + 0.5, y = j - NY / 2 + 0.5, z = k + 0.5;
      if (solids.some((s) => covers(s, x, y, z)) && !holes.some((s) => covers(s, x, y, z))) data[idx(i, j, k)] = 1;
    }
    return { data };
  }

  const N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

  function analyze(v) {
    const d = v.data;
    let solid = 0, maxZ = -1, layer0 = 0, overhang = 0;
    for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      if (!d[idx(i, j, k)]) continue;
      solid++;
      if (k > maxZ) maxZ = k;
      if (k === 0) layer0++;
      else if (!d[idx(i, j, k - 1)]) overhang++;
    }
    // pieces: flood fill over face-touching cells
    const seen = new Uint8Array(d.length);
    let comps = 0;
    for (let s = 0; s < d.length; s++) {
      if (!d[s] || seen[s]) continue;
      comps++;
      const stack = [s]; seen[s] = 1;
      while (stack.length) {
        const c = stack.pop(), i = c % NX, j = Math.floor(c / NX) % NY, k = Math.floor(c / (NX * NY));
        for (const [a, b, e] of N6) {
          const ni = i + a, nj = j + b, nk = k + e;
          if (ni < 0 || nj < 0 || nk < 0 || ni >= NX || nj >= NY || nk >= NZ) continue;
          const n = idx(ni, nj, nk);
          if (d[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
        }
      }
    }
    const cm3 = solid / 1000;
    return { solid, comps, height: maxZ + 1, layer0, overhang, cm3, grams: cm3 * 1.24 };
  }

  // Air pockets on one layer that are closed in on every side (not connected to the edge of the workplane).
  function pockets(v, k) {
    const d = v.data, seen = new Uint8Array(NX * NY), out = [];
    const air = (i, j) => !d[idx(i, j, k)];
    const fill = (si, sj) => {
      const cells = [], stack = [[si, sj]]; let edge = false;
      seen[sj * NX + si] = 1;
      while (stack.length) {
        const [i, j] = stack.pop();
        cells.push([i, j]);
        if (i === 0 || j === 0 || i === NX - 1 || j === NY - 1) edge = true;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = i + a, nj = j + b;
          if (ni < 0 || nj < 0 || ni >= NX || nj >= NY || seen[nj * NX + ni] || !air(ni, nj)) continue;
          seen[nj * NX + ni] = 1; stack.push([ni, nj]);
        }
      }
      return { cells, edge };
    };
    const outside = [];
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      if (seen[j * NX + i] || !air(i, j)) continue;
      const r = fill(i, j);
      if (r.edge) outside.push(...r.cells); else out.push(r);
    }
    // only outside cells that touch plastic matter for the wall measure
    const rim = outside.filter(([i, j]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const ni = i + a, nj = j + b; return ni >= 0 && nj >= 0 && ni < NX && nj < NY && !air(ni, nj); }));
    for (const p of out) {
      let best = Infinity;
      for (const [i, j] of p.cells) for (const [oi, oj] of rim) { const dd = Math.hypot(i - oi, j - oj); if (dd < best) best = dd; }
      // two cell centres d apart have d - 1 mm of plastic between them
      p.wall = best === Infinity ? Infinity : Math.max(0, best - 1);
      p.area = p.cells.length;
    }
    return out.sort((a, b) => b.area - a.area);
  }

  // A hole may stick out above the top; a solid shape may not.
  const inBounds = (s) => s.x - s.w / 2 >= -NX / 2 && s.x + s.w / 2 <= NX / 2 && s.y - s.d / 2 >= -NY / 2 && s.y + s.d / 2 <= NY / 2 && s.z >= 0 && (s.hole || s.z + s.h <= NZ);
  const item = (name, ok, detail, hint) => ({ name, ok, detail, hint });

  function commonChecks(shapes, grouped, A) {
    const holes = shapes.filter((s) => s.hole).length;
    const list = [];
    list.push(item("Everything is on the workplane", shapes.length > 0 && shapes.every(inBounds), shapes.length === 0 ? "Add a shape to start." : shapes.every(inBounds) ? shapes.length + " shape" + (shapes.length > 1 ? "s" : "") + " on the grid." : "Pull any shape back inside the blue grid.", "Add a box to start your design."));
    list.push(item("Holes are grouped with the shape", holes > 0 && grouped, holes ? (grouped ? "Grouped." : "A hole does nothing until you press Group.") : "No hole yet.", holes ? "Press Group so the hole cuts the shape." : "Add a hole shape (turn on Hole for a shape)."));
    list.push(item("One solid piece", A.solid > 0 && A.comps === 1, A.comps > 1 ? A.comps + " separate pieces: one would fall off the bed." : "Pieces: " + A.comps, "Make every shape touch the main body."));
    list.push(item("Prints without supports", A.solid > 0 && A.overhang <= A.solid * 0.02, A.overhang + " cells hang in the air.", "Make the shape wider at the bottom, or lower so nothing floats."));
    return list;
  }

  // Level 1: a name tag keychain
  function checkNameTag(shapes, grouped) {
    const v = voxelize(shapes, grouped), A = analyze(v);
    const items = commonChecks(shapes, grouped, A);
    const pk = pockets(v, 0).find((p) => p.cells.every(([i, j]) => { for (let k = 0; k < Math.max(1, A.height); k++) if (v.data[idx(i, j, k)]) return false; return true; }));
    items.splice(3, 0,
      item("Name tag size", A.layer0 >= 500 && A.layer0 <= 2500 && A.height >= 3 && A.height <= 12, "Flat side " + A.layer0 + " mm², height " + A.height + " mm.", "Aim for a plate about 40 by 20 mm and 3 to 6 mm thick."),
      item("A hole for the key ring", !!pk && pk.area >= 12 && pk.area <= 80, pk ? "Hole area " + pk.area + " mm²." : "No hole goes all the way through.", "Add a hole cylinder about 5 mm across, taller than the plate, then Group."),
      item("2 mm of plastic around the hole", !!pk && pk.wall >= 2, pk ? "Wall about " + pk.wall.toFixed(1) + " mm." : "Needs a hole first.", "Slide the hole 2 mm further from the edge."),
      item("A raised design on top", shapes.some((s) => !s.hole && s.z > 0 && s.h >= 1), shapes.some((s) => !s.hole && s.z > 0 && s.h >= 1) ? "Design added." : "Nothing sits on top yet.", "Add a shape, lift it with the Lift slider so it sits on the plate."));
    const pass = items.every((i) => i.ok);
    return { items, pass, grams: A.grams, A, bonus: pass && A.grams <= 10, bonusText: "Bonus: 10 g of plastic or less" };
  }

  // Level 2: a pencil cup
  function checkPencilCup(shapes, grouped) {
    const v = voxelize(shapes, grouped), A = analyze(v);
    const items = commonChecks(shapes, grouped, A);
    const km = Math.max(1, Math.floor(A.height * 0.6));
    const pk = pockets(v, km)[0];
    let depth = 0, floor = Infinity, open = true, vol = 0;
    if (pk) {
      for (const [i, j] of pk.cells) {
        let f = 0; while (f < NZ && v.data[idx(i, j, f)]) f++;
        floor = Math.min(floor, f);
        let k = f; while (k < NZ && !v.data[idx(i, j, k)]) k++;
        const dpt = Math.min(k, A.height) - f;
        depth = Math.max(depth, dpt); vol += Math.max(0, dpt);
        if (A.height > 0 && v.data[idx(i, j, A.height - 1)]) open = false;
      }
    }
    items.splice(3, 0,
      item("Tall enough for pencils", A.height >= 25 && A.height <= 40, "Height " + A.height + " mm.", "Make it between 25 and 40 mm tall."),
      item("A cavity that holds pencils", !!pk && depth >= 18 && vol >= 6000, pk ? "Cavity " + (vol / 1000).toFixed(1) + " cm³, " + depth + " mm deep." : "No hollow found.", "Put a hole cylinder inside, narrower than the cup, then Group."),
      item("Open at the top", !!pk && open, pk ? (open ? "Pencils can go in." : "The top is closed.") : "Needs a cavity first.", "Make the hole taller than the cup, or end it at the top."),
      item("A floor of at least 2 mm", !!pk && floor >= 2, pk ? "Floor " + floor + " mm." : "Needs a cavity first.", "Start the hole 2 mm above the bed with Lift."),
      item("2 mm walls", !!pk && pk.wall >= 2, pk ? "Wall about " + pk.wall.toFixed(1) + " mm." : "Needs a cavity first.", "Make the hole narrower so the wall is thicker."),
      item("Plastic budget: 40 g or less", A.solid > 0 && A.grams <= 40, A.grams.toFixed(1) + " g.", "Use a thinner wall or make the cup shorter."));
    const pass = items.every((i) => i.ok);
    return { items, pass, grams: A.grams, A, bonus: pass && A.grams <= 25, bonusText: "Bonus: 25 g of plastic or less" };
  }

  const api = { NX, NY, NZ, newShape, covers, voxelize, analyze, pockets, checkNameTag, checkPencilCup, idx };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ShapeShop = api;
})(typeof window !== "undefined" ? window : globalThis);
