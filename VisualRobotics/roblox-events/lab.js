// Lab 6: Events. Config only; bridge.js builds the page and runs the checks.
(function (root) {
  const ACTS = { kill: "hit.Parent.Humanoid.Health = 0", pad: "hit.Parent.Humanoid.JumpHeight = 30", color: 'script.Parent.BrickColor = BrickColor.new("Bright red")' };
  const LAB = {
    id: "roblox-events",
    title: "Events",
    lead: "An event is something that happens in the game, like a player touching a part. Connect a function and it runs every time.",
    alt: "A glowing brick on the ground and a high ledge. Zip walks into the brick.",
    W: 680, H: 320,
    header: ["-- script.Parent is the part this script sits inside."],
    initial() { return { touched: false, dead: false, jump: 7.2, color: "grey" }; },
    draw(ctx, s, t, art) {
      art.sky(ctx, 680, 320); art.ground(ctx, 680, 250, 320);
      ctx.fillStyle = "#c9a56b"; ctx.fillRect(470, 120, 180, 20);
      ctx.fillStyle = s.color === "red" ? "#e43f3f" : "#9aa3ab"; ctx.fillRect(330, 220, 80, 30);
      ctx.fillStyle = "#17304f"; ctx.font = "13px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText("brick", 370, 214);
      const walk = Math.min(1, t / 1.5), x = 160 + walk * 170;
      if (s.dead && t > 1.5) { ctx.globalAlpha = 0.5; art.zip(ctx, x, 250, 1.2, "oops"); ctx.globalAlpha = 1; ctx.fillText("Zip is out! 💥", x, 190); }
      else {
        let up = 0;
        if (s.touched && s.jump > 7.2 && t > 1.5) up = Math.min(130, (t - 1.5) * 200);
        art.zip(ctx, x + (up ? 60 : 0), 250 - up, 1.2, "ok");
      }
      ctx.textAlign = "left"; ctx.font = "bold 16px system-ui, sans-serif"; ctx.fillText(t === 0 ? "Waiting for a touch…" : s.touched ? "Touched event fired!" : "Nothing connected", 16, 28);
    },
    palette: [
      { key: "touch", label: "When the part is touched", params: [{ label: "action", options: [["make Zip lose all health", "kill"], ["launch Zip high", "pad"], ["turn the part red", "color"]] }],
        lua: (v) => `script.Parent.Touched:Connect(function(hit)\n  ${ACTS[v[0]]}\nend)`,
        apply: (s, v) => { s.touched = true; if (v[0] === "kill") s.dead = true; else if (v[0] === "pad") s.jump = 30; else s.color = "red"; } },
      { key: "bare", label: "Kill Zip (no event)", params: [], lua: () => "hit.Parent.Humanoid.Health = 0",
        apply: () => "hit is not a known variable here. hit only exists inside the function that the Touched event calls." },
    ],
    challenges: [
      { title: "Lava brick", prompt: "Make the part hurt: when Zip touches it, Zip loses all health.", cases: [{ okMsg: "Zip touches it and is out." }], check: (s) => (s.dead ? true : "Nothing happens to Zip. Connect the touch event to the health action.") },
      { title: "Jump pad", prompt: "Make a jump pad: when touched, Zip is launched up to the high ledge.", check: (s) => (s.jump >= 30 ? true : "Zip does not reach the ledge. Use the launch action.") },
      { title: "Light up", prompt: "Make the part turn red when touched. Do not use the bare kill block: it has no event, so hit is missing.", check: (s) => (s.color === "red" ? true : "The part stayed grey. Choose the turn-red action.") },
    ],
    blanks: [
      { title: "Connect an event", prompt: "Pick the words that run a function when the part is touched.",
        lines: ["script.Parent.", { blank: ["Touched", "Touch", "OnTouch"], answer: "Touched" }, ":", { blank: ["Connect", "Run", "Call"], answer: "Connect" }, "(function(hit)"],
        explain: "Touched is the event. Connect hooks a function up to it.", hint: "The event is Touched, and you Connect to it.", effect: (s) => { s.touched = true; } },
      { title: "Who touched it?", prompt: "Pick the word that is the thing that touched the part.",
        lines: ["function(", { blank: ["hit", "part", "touched"], answer: "hit" }, ")\n  hit.Parent.Humanoid.Health = 0"],
        explain: "hit is the part that bumped in, like Zip's foot. Its Parent is Zip's character.", hint: "Roblox calls it hit.", effect: (s) => { s.touched = true; s.dead = true; } },
      { title: "Close it", prompt: "Pick what closes a Connect.",
        lines: ["  script.Parent.BrickColor = BrickColor.new(\"Bright red\")\n", { blank: ["end)", "end", "}"], answer: "end)" }],
        explain: "end closes the function and ) closes Connect.", hint: "The function end has a bracket after it.", effect: (s) => { s.touched = true; s.color = "red"; } },
    ],
    typed: [
      { title: "Connect", prompt: "Type the line that connects a function to the part's Touched event.", accept: ["script.Parent.Touched:Connect(function(hit)"],
        near: [{ test: (n) => /touched\.connect/i.test(n), msg: "Events use a colon before Connect: Touched:Connect." }], hint: "script.Parent.Touched:Connect(function(hit)", explain: "Now the function runs on each touch.", effect: (s) => { s.touched = true; } },
      { title: "Health to zero", prompt: "Type the line that sets Zip's health to 0.", accept: ["hit.Parent.Humanoid.Health = 0"],
        near: [{ test: (n) => /^hit\.humanoid/i.test(n), msg: "Go through Parent first: the Humanoid lives in the character, which is hit's Parent." }], hint: "hit.Parent.Humanoid.Health = 0", explain: "Zip is out.", effect: (s) => { s.touched = true; s.dead = true; } },
      { title: "Close it", prompt: "Type the line that closes the function and the Connect.", accept: ["end)"],
        near: [{ test: (n) => n === "end", msg: "Don't forget the bracket: end)" }], hint: "end then )", explain: "The event is fully connected.", effect: (s) => { s.touched = true; } },
    ],
    studio: ["Insert a Part, turn Anchored on, and add a Script inside.", "Connect Touched and set hit.Parent.Humanoid.Health = 0. Walk into it.", "Make a second part with JumpHeight 30 to build a jump pad.", "Add a debounce later: a variable that stops the event firing 50 times in a row."],
    vocab: [["Event", "Something that happens in the game."], ["Touched", "The event for a part being touched."], [":Connect", "Hooks a function up to an event."], ["hit", "The part that touched. Its Parent is the character."]],
  };
  if (typeof module !== "undefined" && module.exports) module.exports = LAB;
  root.LAB = LAB;
})(typeof window !== "undefined" ? window : globalThis);
