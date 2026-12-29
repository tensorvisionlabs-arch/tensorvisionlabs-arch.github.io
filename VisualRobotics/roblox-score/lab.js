// Lab 8: Score and checkpoints. Config only; bridge.js builds the page and runs the checks.
(function (root) {
  const NO_STATS = "attempt to index nil with 'Value'. The Coins score does not exist yet. Create it first.";
  const LAB = {
    id: "roblox-score",
    title: "Score and checkpoints",
    lead: "Roblox shows any value you put in a folder named leaderstats on the leaderboard. Change the value and the score changes.",
    alt: "A leaderboard with a Coins score and a checkpoint flag.",
    W: 680, H: 320,
    header: ["-- player is the Player who joined the game."],
    initial() { return { made: false, coins: 0, checkpoint: false }; },
    draw(ctx, s, t, art) {
      art.sky(ctx, 680, 320); art.ground(ctx, 680, 250, 320);
      ctx.fillStyle = "rgba(23,48,79,0.9)"; ctx.fillRect(500, 16, 164, 70);
      ctx.fillStyle = "#fff"; ctx.font = "bold 15px system-ui, sans-serif"; ctx.textAlign = "left";
      ctx.fillText("Leaderboard", 512, 38); ctx.fillStyle = "#ffe45e";
      ctx.fillText(s.made ? `Zip   Coins: ${s.coins}` : "(no score yet)", 512, 66);
      ctx.fillStyle = s.checkpoint ? "#2f9e44" : "#999"; ctx.fillRect(330, 190, 6, 60); ctx.beginPath(); ctx.moveTo(336, 190); ctx.lineTo(372, 202); ctx.lineTo(336, 214); ctx.fill();
      ctx.fillStyle = "#17304f"; ctx.font = "13px system-ui, sans-serif"; ctx.fillText(s.checkpoint ? "checkpoint saved" : "checkpoint", 322, 270);
      art.zip(ctx, 180 + Math.min(1, t / 1.2) * 150, 250, 1.2, "ok");
    },
    palette: [
      { key: "make", label: "Create the Coins score", params: [],
        lua: () => 'local leaderstats = Instance.new("Folder")\nleaderstats.Name = "leaderstats"\nleaderstats.Parent = player\nlocal coins = Instance.new("IntValue")\ncoins.Name = "Coins"\ncoins.Parent = leaderstats',
        apply: (s) => { s.made = true; } },
      { key: "add", label: "Add to coins", params: [{ label: "amount", options: [["+ 1", 1], ["+ 5", 5], ["+ 10", 10]] }],
        lua: (v) => `coins.Value = coins.Value + ${v[0]}`, apply: (s, v) => { if (!s.made) return NO_STATS; s.coins += Number(v[0]); } },
      { key: "check", label: "Save a checkpoint", params: [], lua: () => "player.RespawnLocation = script.Parent", apply: (s) => { s.checkpoint = true; } },
    ],
    challenges: [
      { title: "Make a score", prompt: "Create the Coins score and give the player 1 coin.", check: (s) => (s.coins === 1 ? true : `Coins is ${s.coins}. It should be 1.`) },
      { title: "Ten coins", prompt: "The player collected 10 coins. Make the score show 10.", check: (s) => (s.coins === 10 ? true : `Coins is ${s.coins}. It should be 10.`) },
      { title: "Checkpoint with a reward", prompt: "Save a checkpoint and give 5 coins.", check: (s) => (!s.checkpoint ? "The checkpoint is not saved." : s.coins === 5 ? true : `Coins is ${s.coins}. It should be 5.`) },
    ],
    blanks: [
      { title: "The special folder", prompt: "Pick the name Roblox looks for to build the leaderboard.",
        lines: ["leaderstats.Name = \"", { blank: ["leaderstats", "leaderboard", "scores"], answer: "leaderstats" }, "\""],
        explain: "The name must be exactly leaderstats.", hint: "Roblox looks for exactly one name.", effect: (s) => { s.made = true; } },
      { title: "A number value", prompt: "Pick the type that stores a whole number.",
        lines: ["local coins = Instance.new(\"", { blank: ["IntValue", "StringValue", "Number"], answer: "IntValue" }, "\")"],
        explain: "IntValue holds whole numbers. StringValue holds text.", hint: "Int is short for integer.", effect: (s) => { s.made = true; } },
      { title: "Add one", prompt: "Pick the words that add 1 coin.",
        lines: ["coins.", { blank: ["Value", "Count", "Score"], answer: "Value" }, " = coins.Value ", { blank: ["+ 1", "= 1", "1 +"], answer: "+ 1" }],
        explain: "Every value object keeps its data in .Value.", hint: "Value, and an addition.", effect: (s) => { s.made = true; s.coins = 1; } },
    ],
    typed: [
      { title: "Name the folder", prompt: "Type the line that names the folder leaderstats.", accept: ["leaderstats.Name = \"leaderstats\""],
        near: [{ test: (n) => /^leaderstats\.name="leaderboard"/i.test(n), msg: "The name Roblox looks for is leaderstats." }], hint: "leaderstats.Name = \"leaderstats\"", explain: "Roblox now knows where the score lives.", effect: (s) => { s.made = true; } },
      { title: "Make the value", prompt: "Type the line that makes a number value called coins.", accept: ["local coins = Instance.new(\"IntValue\")"],
        near: [{ test: (n) => /instance\.new\(intvalue\)/i.test(n), msg: "The type name goes inside quote marks." }], hint: "local coins = Instance.new(\"IntValue\")", explain: "A score slot is ready.", effect: (s) => { s.made = true; } },
      { title: "Add a coin", prompt: "Type the line that adds 1 to coins.", accept: ["coins.Value = coins.Value + 1"],
        near: [{ test: (n) => n === "coins=coins+1", msg: "It is coins.Value: the number lives in .Value." }], hint: "coins.Value = coins.Value + 1", explain: "The leaderboard updates.", effect: (s) => { s.made = true; s.coins = 1; } },
    ],
    studio: ["Add a Script in ServerScriptService that runs when a player joins: game.Players.PlayerAdded:Connect(function(player).", "Inside, build leaderstats and the Coins IntValue as shown above.", "Make a coin part whose Touched event adds 1 to coins.Value.", "Put a SpawnLocation named Checkpoint and set the player's RespawnLocation when it is touched."],
    vocab: [["leaderstats", "The folder name Roblox reads to show a leaderboard."], ["IntValue", "A whole-number value object."], [".Value", "The number or text stored in a value object."], ["Checkpoint", "A place to respawn after a fall."]],
  };
  if (typeof module !== "undefined" && module.exports) module.exports = LAB;
  root.LAB = LAB;
})(typeof window !== "undefined" ? window : globalThis);
