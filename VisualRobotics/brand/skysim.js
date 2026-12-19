// Simple, honest models for the Sky Games sims (VEX GO Level 2, Chapter 9).
// One file so the pages and the tests (tests/robotics_web/skysim.test.mjs) use the same numbers.
// These are classroom models tuned so the lesson shows clearly, not measurements of a real robot.
//
//   Crystal Sweep  (level2-plow)     claw vs. flat blade vs. V funnel, mouth width, rubber-band gate
//   Solar Roof Drop (level2-forklift) one-beam arm vs. 4-bar linkage: does the fork stay level?
//   Rocket Raise   (level2-rocket)   rubber bands as a "helper motor" against gravity
//
// Works in the browser (window.SkySim) and in Node (module.exports).
(function (root) {
  const DEG = Math.PI / 180;

  // ---------------- Crystal Sweep ----------------
  // 8 power crystals in two lanes on a 3 ft (90 cm) field. Each number is how far (cm)
  // a crystal sits from the middle of the robot's path as it drives down that lane.
  const SWEEP = {
    roundSeconds: 60,
    lanes: [[-11, -6, 2, 9], [-10, -3, 5, 11]],
    mouths: { narrow: 8, medium: 16, wide: 24 },      // mouth width in cm
    hold: { flat: 2, v: 4 },                           // crystals a shape can carry without spilling sideways
    keepBacking: { flat: 0, v: 1 },                    // crystals that stay when the robot backs up, with no gate
    passSeconds: 22,                                   // one drive down a lane and into the zone
    clawSecondsEach: 14,                               // line up, grab, carry, drop, come back: one crystal at a time
  };

  // tool: "claw" | "flat" | "v"; mouth: "narrow" | "medium" | "wide"; gate: boolean;
  // zones: "far" (push forward into the zones) or "start" (back up into the zones with the load)
  function sweep({ tool, mouth = "medium", gate = false, zones = "far" }) {
    const S = SWEEP;
    if (tool === "claw") {
      const scored = Math.min(8, Math.floor(S.roundSeconds / S.clawSecondsEach));
      return { tool, scored, seconds: scored * S.clawSecondsEach, lanes: [], why: "claw" };
    }
    const half = S.mouths[mouth] / 2;
    const lanes = S.lanes.map((lane) => {
      const caught = lane.filter((o) => Math.abs(o) <= half).length;
      let kept = Math.min(caught, S.hold[tool]);
      let lost = caught - kept;                              // spilled out the sides
      let dropped = 0;                                       // fell out while backing up
      if (zones === "start" && !gate) { dropped = Math.max(0, kept - S.keepBacking[tool]); kept -= dropped; }
      return { caught, kept, spilled: lost, dropped, missed: lane.length - caught };
    });
    const scored = lanes.reduce((a, l) => a + l.kept, 0);
    const missed = lanes.reduce((a, l) => a + l.missed, 0);
    const spilled = lanes.reduce((a, l) => a + l.spilled, 0);
    const dropped = lanes.reduce((a, l) => a + l.dropped, 0);
    const why = dropped ? "backing" : spilled ? "spill" : missed ? "narrow" : "clean";
    return { tool, mouth, gate, zones, scored, missed, spilled, dropped, seconds: S.lanes.length * S.passSeconds, lanes, why };
  }

  // ---------------- Solar Roof Drop ----------------
  // Lengths are in VEX GO beam holes. Both beams are 8 holes long. The tower has two pivots 3 holes apart.
  // The fork plate has two pins, and the student picks how far apart: 2, 3 (same as the tower) or 4 holes.
  // Only "same as the tower" makes a parallelogram, which keeps the fork level all the way up.
  const FORK = {
    tower: 3,             // gap between the two pivots on the tower
    plates: { two: 2, three: 3, four: 4 },   // gap between the two pins on the fork plate
    bottom: 8,            // beam length (top and bottom)
    top: 8,
    pivotHeight: 4,       // pivot height above the floor, so the fork is on the floor at -4
    pickupAngle: -30,     // arm angle (degrees) with the fork flat on the floor (8 × sin 30° = 4 holes down)
    slipDeg: 15,          // a smooth plate on a smooth fork slides off past this tilt
    roofs: { low: -2.5, mid: 1.5, high: 5 },  // roof height compared with the pivot, in holes (floor is -4)
  };

  // Position of the fork for a bottom-beam angle (degrees). Tilt is in degrees compared with how the
  // fork sat flat on the floor at pickup (+ = tips back). Students build the fork flat at pickup.
  function forkPose(type, angleDeg, plate = "three") {
    const p = rawPose(type, angleDeg, plate);
    if (!p.ok) return p;
    return { ...p, tilt: p.lean - rawPose(type, FORK.pickupAngle, plate).lean };
  }
  function rawPose(type, angleDeg, plate) {
    const F = FORK, a = angleDeg * DEG;
    const B = { x: F.bottom * Math.cos(a), y: F.bottom * Math.sin(a) };
    if (type === "one") {
      // the fork is bolted to the single beam, so it tilts as much as the beam turns
      return { x: B.x, y: B.y, lean: angleDeg, ok: true };
    }
    // 4-bar: the fork's top pin T is the plate gap from B and one beam length from the top pivot P
    const P = { x: 0, y: F.tower }, Lt = F.top, Lp = F.plates[plate];
    const dx = P.x - B.x, dy = P.y - B.y, d = Math.hypot(dx, dy);
    if (d > Lt + Lp || d < Math.abs(Lt - Lp)) return { x: B.x, y: B.y, lean: NaN, tilt: NaN, ok: false };
    const along = (Lp * Lp - Lt * Lt + d * d) / (2 * d), h = Math.sqrt(Math.max(0, Lp * Lp - along * along));
    const mx = B.x + (dx * along) / d, my = B.y + (dy * along) / d;
    // two answers; take the one that keeps the fork plate upright (top pin above the bottom pin)
    const c1 = { x: mx + (h * dy) / d, y: my - (h * dx) / d }, c2 = { x: mx - (h * dy) / d, y: my + (h * dx) / d };
    const T = c1.y > c2.y ? c1 : c2;
    const lean = Math.atan2(T.x - B.x, T.y - B.y) / DEG;     // 0 when the plate stands straight up
    return { x: B.x, y: B.y, T, lean: -lean, ok: true };
  }

  function angleForHeight(h) { return Math.asin(Math.max(-1, Math.min(1, h / FORK.bottom))) / DEG; }

  // Lift from the floor to a roof. The panel falls if the fork tilts past slipDeg anywhere on the way.
  function lift(type, roof, plate = "three") {
    const target = angleForHeight(FORK.roofs[roof]);
    let worst = 0, spillAt = null;
    for (let a = FORK.pickupAngle; a <= target + 1e-9; a += 0.5) {
      const p = forkPose(type, a, plate);
      const t = Math.abs(p.ok ? p.tilt : 90);
      if (t > worst) worst = t;
      if (spillAt == null && t > FORK.slipDeg) spillAt = a;
    }
    const end = forkPose(type, target, plate);
    return { type, roof, plate, targetAngle: target, endTilt: end.tilt, worstTilt: worst, spilled: spillAt != null, spillAt };
  }

  // ---------------- Rocket Raise ----------------
  // The rocket is a hinged beam lifted from flat (0°) to upright (90°) by one lift motor.
  // Gravity pulls hardest when it is flat. Each rubber band pulls hardest when it is stretched most (rocket flat)
  // and goes slack near upright. Units are "pushes": the lift motor can give 4.
  const ROCKET = { gravity: 10, motor: 4, band: 3, slackDeg: 110, maxBands: 5 };
  const gravityPull = (deg) => ROCKET.gravity * Math.cos(deg * DEG);
  const bandPull = (n, deg) => n * ROCKET.band * Math.max(0, 1 - deg / ROCKET.slackDeg);

  // Can one motor raise it, and lower it again (to put the hook down for the rover)?
  function rocket(n) {
    let raiseOk = true, lowerOk = true, stallAt = null, stuckAt = null, effort = 0, peak = 0;
    for (let d = 0; d <= 90; d += 1) {
      const need = gravityPull(d) - bandPull(n, d);         // + : motor must lift, − : motor must hold it down
      if (need > ROCKET.motor && raiseOk) { raiseOk = false; stallAt = d; }
      if (-need > ROCKET.motor && lowerOk) { lowerOk = false; stuckAt = d; }
      effort += Math.abs(need); peak = Math.max(peak, Math.abs(need));
    }
    const springsUp = bandPull(n, 0) > gravityPull(0);       // with the motor off it jumps up by itself
    return { bands: n, raiseOk, lowerOk, stallAt, stuckAt, springsUp, peak, effort: effort / 91 / ROCKET.motor };
  }

  const api = { DEG, SWEEP, sweep, FORK, forkPose, angleForHeight, lift, ROCKET, gravityPull, bandPull, rocket };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SkySim = api;
})(typeof window !== "undefined" ? window : globalThis);
