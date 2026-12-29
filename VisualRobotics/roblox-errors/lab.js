// Lab 9: Read the error. Config only; bridge.js builds the page and runs the checks.
(function (root) {
  const LAB = {
    id: "roblox-errors",
    title: "Read the error",
    lead: "Every programmer sees errors. The Output window tells you what is wrong and where. Read it, find the typo, fix it. This one is for bragging rights.",
    alt: "A part with a script, an Output window, and Zip the robot reading the error.",
    W: 680, H: 320,
    header: ["-- Each block is a line of your script. Some choices hide a bug."],
    initial() { return { color: "grey", waited: false, speed: null }; },
    draw(ctx, s, t, art) {
      art.sky(ctx, 680, 320); art.ground(ctx, 680, 250, 320);
      ctx.fillStyle = s.color === "red" ? "#e43f3f" : "#9aa3ab"; ctx.fillRect(280, 210, 120, 40);
      art.zip(ctx, 180, 250, 1.2, s.err ? "oops" : "ok");
      ctx.fillStyle = "#17304f"; ctx.font = "bold 16px system-ui, sans-serif"; ctx.textAlign = "left";
      ctx.fillText(`part color: ${s.color}   waited: ${s.waited ? "yes" : "no"}   speed: ${s.speed === null ? "none" : s.speed}`, 16, 28);
    },
    palette: [
      { key: "color", label: "Set the part color",
        params: [{ label: "target", options: [["script.Parent", "Parent"], ["script.Paren", "Paren"]] },
          { label: "property", options: [["BrickColor", "BrickColor"], ["Brickcolor", "Brickcolor"]] },
          { label: "color", options: [["Bright red", "Bright red"], ["bright red", "bright red"]] }],
        lua: (v) => `${v[0] === "Parent" ? "script.Parent" : "script.Paren"}.${v[1]} = BrickColor.new("${v[2]}")`,
        apply: (s, v) => {
          if (v[0] !== "Parent") { s.err = true; return 'Paren is not a valid member of Script "Workspace.Part.Script". Check the spelling after script.'; }
          if (v[1] !== "BrickColor") { s.err = true; return 'Brickcolor is not a valid member of Part "Workspace.Part". Capital letters matter.'; }
          if (v[2] !== "Bright red") { s.color = "grey"; return "No error in Output, but the part is still grey. Color names must match exactly, capital letter included."; }
          s.color = "red";
        } },
      { key: "wait", label: "Wait a second", params: [{ label: "call", options: [["task.wait(1)", "wait"], ["task.Wait(1)", "Wait"]] }],
        lua: (v) => (v[0] === "wait" ? "task.wait(1)" : "task.Wait(1)"),
        apply: (s, v) => { if (v[0] !== "wait") { s.err = true; return "attempt to call a nil value. The function name has the wrong capital letter: it is task.wait."; } s.waited = true; } },
      { key: "speed", label: "Make speed, then add 8", params: [{ label: "start", options: [["local speed = 10", "ok"], ["no line (forgot it)", "none"]] }],
        lua: (v) => (v[0] === "ok" ? "local speed = 10\nspeed = speed + 8" : "speed = speed + 8"),
        apply: (s, v) => { if (v[0] !== "ok") { s.err = true; return "attempt to perform arithmetic (add) on nil and number. speed was never given a value."; } s.speed = 18; } },
    ],
    challenges: [
      { title: "Misspelled word", prompt: "Output says: Paren is not a valid member of Script. Fix the script so the part turns red.", check: (s) => (s.color === "red" ? true : "The part is not red yet.") },
      { title: "The quiet bug", prompt: "A script has no error in Output, but the part stays grey. Nothing is shown in red text, so look at the color name closely. Make it red.", check: (s) => (s.color === "red" ? true : "The part is still grey.") },
      { title: "Nil math", prompt: "Output says: attempt to perform arithmetic (add) on nil and number. Make speed 18 with no error.", check: (s) => (s.speed === 18 ? true : "speed is not 18 yet.") },
      { title: "Bragging rights: fix all three", prompt: "One script, three jobs: turn the part red, wait one second, and make speed 18. All lines must run with no error.", check: (s) => (s.color !== "red" ? "The part is not red." : !s.waited ? "There is no wait yet." : s.speed !== 18 ? "speed is not 18." : true) },
    ],
    blanks: [
      { title: "Misspelling", prompt: "Output: Paren is not a valid member of Script. Pick the right word.",
        lines: ["script.", { blank: ["Parent", "Paren", "parent"], answer: "Parent" }, ".BrickColor = BrickColor.new(\"Bright red\")"],
        explain: "The error names the word that does not exist. Compare it with the real name.", hint: "Look at the word in the error and the correct spelling.", effect: (s) => { s.color = "red"; } },
      { title: "Capital letter", prompt: "Pick the version that works.",
        lines: ["task.", { blank: ["wait", "Wait", "WAIT"], answer: "wait" }, "(1)"],
        explain: "Lua is case sensitive.", hint: "All small letters.", effect: (s) => { s.waited = true; } },
      { title: "Nil", prompt: "Pick the line to put above speed = speed + 8.",
        lines: [{ blank: ["local speed = 10", "speed + 8", "local speed"], answer: "local speed = 10" }, "\nspeed = speed + 8"],
        explain: "A variable needs a value before you do math with it.", hint: "Give speed a starting number.", effect: (s) => { s.speed = 18; } },
    ],
    typed: [
      { title: "Fix the color", prompt: "Type a line that makes the part bright red. Remember capital letters.", accept: ["script.Parent.BrickColor = BrickColor.new(\"Bright red\")"],
        near: [{ test: (n) => /bright red/.test(n) && !/Bright red/.test(n), msg: "No error would show, but the part would stay grey. The name is Bright red with a capital B." }], hint: "script.Parent.BrickColor = BrickColor.new(\"Bright red\")", explain: "Part is red.", effect: (s) => { s.color = "red"; } },
      { title: "Fix the wait", prompt: "Type the correct wait line.", accept: ["task.wait(1)"], near: [{ test: (n) => n === "task.Wait(1)", msg: "Small w: task.wait." }], hint: "task.wait(1)", explain: "Paused.", effect: (s) => { s.waited = true; } },
      { title: "Fix nil math", prompt: "Type the line that gives speed the value 10.", accept: ["local speed = 10"], near: [{ test: (n) => n === "speed=10", msg: "Add the word local to make a new variable." }], hint: "local speed = 10", explain: "Now speed + 8 works.", effect: (s) => { s.speed = 18; } },
    ],
    studio: ["Open View → Output in Studio before you run anything.", "On purpose, break your script: change Parent to Paren. Read the error and the line number.", "Click the red error in Output: Studio jumps to the line.", "Tell a friend the bug and the fix. Bragging rights."],
    vocab: [["Output", "The Studio window that shows prints and errors."], ["nil", "Roblox's word for nothing: no value."], ["Case sensitive", "Capital letters matter: wait and Wait differ."], ["Silent bug", "A mistake that shows no error but still gives the wrong result."]],
  };
  if (typeof module !== "undefined" && module.exports) module.exports = LAB;
  root.LAB = LAB;
})(typeof window !== "undefined" ? window : globalThis);
