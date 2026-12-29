// Tune Your Jump model: a jump is a parabola, so the gap you can cross is walk speed x air time.
// Roblox's own defaults are used: WalkSpeed 16, JumpPower 50, Gravity 196.2 (studs and seconds).
// The page animates and explains; everything that decides "did Zip make it?" lives here so node can test it.
(function (root) {
  const WALK = 16;
  const RANGE = { power: [20, 120], gravity: [30, 300] };
  const LEVELS = [
    { title: "Small gap", gap: 12, ceiling: null, hint: "Zip needs more air time. Try more JumpPower or less Gravity." },
    { title: "Wide gap", gap: 24, ceiling: null, hint: "Air time = 2 x JumpPower / Gravity. Distance = WalkSpeed x air time." },
    { title: "Low tunnel", gap: 20, ceiling: 10, hint: "A long jump that is not too high. Lower Gravity gives a floaty, high jump, so use JumpPower and Gravity together." },
  ];

  // Flight of one jump: up speed = JumpPower, so air time t = 2 v / g, apex = v^2 / 2g, distance = WALK x t.
  function fly(power, gravity) {
    const t = (2 * power) / gravity;
    return { time: t, apex: (power * power) / (2 * gravity), dist: WALK * t };
  }

  function judge(level, power, gravity) {
    const L = LEVELS[level], f = fly(power, gravity);
    const out = { ...f, ok: false, why: "" };
    if (L.ceiling !== null && f.apex >= L.ceiling) out.why = "bonk";
    else if (f.dist < L.gap) out.why = "short";
    else if (f.dist > L.gap + 14) out.why = "long";
    else out.ok = true;
    return out;
  }
  // The landing platform is 14 studs long, so a jump can also be too far.
  const MESSAGE = {
    short: "Zip fell in the gap. The jump was too short.",
    long: "Zip flew past the landing platform. The jump was too long.",
    bonk: "Zip bonked the tunnel roof. The jump was too high.",
    "": "Zip landed on the far platform!",
  };

  function lua(power, gravity) {
    return ["-- Zip's jump settings (Lua)", `workspace.Gravity = ${Math.round(gravity)}`, "local humanoid = character:WaitForChild(\"Humanoid\")", "humanoid.UseJumpPower = true", `humanoid.JumpPower = ${Math.round(power)}`];
  }

  const api = { WALK, RANGE, LEVELS, fly, judge, MESSAGE, lua };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.JumpLab = api;
})(typeof window !== "undefined" ? window : globalThis);
