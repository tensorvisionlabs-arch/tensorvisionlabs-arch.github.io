// Fix the Broken Obby model: three scripts, each with exactly one bug.
// A student taps the broken line, then picks the fix. Everything that decides "is that the right repair?" lives here so node can test it.
(function (root) {
  const LEVELS = [
    { title: "Lava that does nothing", symptom: "Zip walks through the lava and nothing happens.",
      error: "Toched is not a valid member of Part \"Lava\"",
      lines: ["local lava = workspace.Lava", "lava.Toched:Connect(function(hit)", "  local humanoid = hit.Parent:FindFirstChild(\"Humanoid\")", "  if humanoid then humanoid.Health = 0 end", "end)"],
      bad: 1, fixes: ["lava.Touched:Connect(function(hit)", "lava.touch:Connect(function(hit)", "lava.Touching:Connect(function(hit)"], right: 0,
      explain: "Names in code must match exactly, including capitals and spelling. The event is called Touched." },
    { title: "A door that never opens", symptom: "Zip has 3 coins but the door stays shut.",
      error: "Expected 'then' when parsing if statement, got '='",
      lines: ["local coins = 3", "local door = workspace.Door", "if coins = 3 then", "  door.CanCollide = false", "end"],
      bad: 2, fixes: ["if coins => 3 then", "if coins == 3 then", "if coins := 3 then"], right: 1,
      explain: "One = stores a value. Two == asks a question: are these equal? An if needs the question." },
    { title: "A score that will not count", symptom: "Zip collects a coin but the score stays at 0.",
      error: "Incomplete statement: expected assignment or a function call",
      lines: ["local score = 0", "coin.Touched:Connect(function()", "  score + 1", "  print(score)", "end)"],
      bad: 2, fixes: ["  score = score + 1", "  score == score + 1", "  score + 1 = score"], right: 0,
      explain: "score + 1 only works out an answer and throws it away. To keep it, store it back: score = score + 1." },
  ];

  // Returns "ok", "wrongLine" (the student tapped a healthy line) or "wrongFix".
  function check(level, lineIdx, fixIdx) {
    const L = LEVELS[level];
    if (lineIdx !== L.bad) return "wrongLine";
    return fixIdx === L.right ? "ok" : "wrongFix";
  }
  function repaired(level) { const L = LEVELS[level], out = L.lines.slice(); out[L.bad] = L.fixes[L.right]; return out; }

  const api = { LEVELS, check, repaired };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.FixLab = api;
})(typeof window !== "undefined" ? window : globalThis);
