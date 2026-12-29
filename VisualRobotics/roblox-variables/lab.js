// Lab 3: Variables. Config only; bridge.js builds the page and runs the checks.
(function (root) {
  const SPEED_MSG = "speed does not exist yet. Make the variable first (in Lua it would be nil).";
  const HEIGHT_MSG = "height does not exist yet. Make the variable first (in Lua it would be nil).";
  const STUD = 5;           // pixels per stud
  const RUN = 120;          // studs from start to flag
  const GAP = [55, 67];     // studs where the gap is

  const LAB = {
    id: "roblox-variables",
    title: "Variables",
    lead: "A variable is a name that holds a value, like speed = 24. Change the variable and everything that uses it changes too.",
    alt: "A runway from a start line to a flag. Zip runs along it, and sometimes there is a gap in the middle.",
    W: 680, H: 320,
    header: ["-- humanoid is the player's Humanoid: it controls how a character moves."],
    initial(c) { return { vars: {}, walkSpeed: 16, jumpHeight: 7.2, gap: !!(c && c.gap), adds: 0 }; },

    draw(ctx, s, t, art) {
      art.sky(ctx, 680, 320);
      const y = 230;
      ctx.fillStyle = "#5fbf5f"; ctx.fillRect(30, y, GAP[0] * STUD + 10 - 10, 70);
      if (s.gap) {
        ctx.fillStyle = "#5fbf5f"; ctx.fillRect(40 + GAP[1] * STUD, y, 680 - 40 - GAP[1] * STUD, 70);
        ctx.fillStyle = "#17304f"; ctx.fillRect(40 + GAP[0] * STUD, y + 14, (GAP[1] - GAP[0]) * STUD, 56);
      } else { ctx.fillStyle = "#5fbf5f"; ctx.fillRect(40, y, 640, 70); }
      ctx.fillStyle = "#8a5a3c"; ctx.fillRect(30, y + 18, 650, 52);
      if (s.gap) { ctx.fillStyle = "#17304f"; ctx.fillRect(40 + GAP[0] * STUD, y + 14, (GAP[1] - GAP[0]) * STUD, 60); }
      art.flag(ctx, 40 + RUN * STUD, y);
      ctx.fillStyle = "#fff"; ctx.fillRect(38, y - 30, 3, 30);
      // where is Zip?
      const ws = s.walkSpeed, jump = s.jumpHeight;
      let st = Math.min(RUN, ws * t), up = 0, mood = "ok", fall = 0;
      if (t > 0 && s.gap) {
        if (jump >= 10) { if (st > GAP[0] - 4 && st < GAP[1] + 4) up = Math.sin(Math.PI * (st - (GAP[0] - 4)) / (GAP[1] - GAP[0] + 8)) * jump * 4; }
        else if (ws * t >= GAP[0] + 2) { st = GAP[0] + 2; const ft = t - (GAP[0] + 2) / ws; fall = Math.min(160, 420 * ft * ft); mood = "oops"; }
      }
      art.zip(ctx, 40 + st * STUD, y - up + fall, 1.2, mood);
      ctx.fillStyle = "#17304f"; ctx.font = "bold 15px system-ui, sans-serif"; ctx.textAlign = "left";
      ctx.fillText(`WalkSpeed: ${ws}   JumpHeight: ${jump}`, 14, 24);
      const names = Object.entries(s.vars).map(([k, v]) => `${k} = ${v}`).join("   ");
      ctx.font = "14px system-ui, sans-serif"; ctx.fillText(names ? "Variables: " + names : "Variables: none yet", 14, 46);
      if (t > 0) {
        const total = RUN / ws, done = st >= RUN && !fall;
        ctx.textAlign = "right"; ctx.font = "bold 18px system-ui, sans-serif";
        ctx.fillText(done ? `Arrived in ${total.toFixed(1)} s` : `⏱ ${Math.min(t, total).toFixed(1)} s`, 666, 28);
      }
    },

    palette: [
      { key: "mkspeed", label: "Make variable speed =", params: [{ label: "speed", options: [["8", 8], ["16", 16], ["24", 24], ["40", 40]], default: 1 }],
        lua: (v) => `local speed = ${v[0]}`, apply: (s, v) => { s.vars.speed = Number(v[0]); } },
      { key: "mkheight", label: "Make variable height =", params: [{ label: "height", options: [["5", 5], ["7.2", 7.2], ["10", 10], ["14", 14]], default: 1 }],
        lua: (v) => `local height = ${v[0]}`, apply: (s, v) => { s.vars.height = Number(v[0]); } },
      { key: "addspeed", label: "Add to speed", params: [{ label: "amount", options: [["+ 8", 8], ["+ 16", 16], ["+ 24", 24]] }],
        lua: (v) => `speed = speed + ${v[0]}`, apply: (s, v) => { if (s.vars.speed === undefined) return SPEED_MSG; s.vars.speed += Number(v[0]); s.adds++; } },
      { key: "walk", label: "Set WalkSpeed to speed", params: [],
        lua: () => "humanoid.WalkSpeed = speed", apply: (s) => { if (s.vars.speed === undefined) return SPEED_MSG; s.walkSpeed = s.vars.speed; } },
      { key: "jump", label: "Set JumpHeight to height", params: [],
        lua: () => "humanoid.JumpHeight = height", apply: (s) => { if (s.vars.height === undefined) return HEIGHT_MSG; s.jumpHeight = s.vars.height; } },
    ],

    challenges: [
      { title: "Beat the clock", prompt: "Zip must reach the flag in 5 seconds or less. The track is 120 studs long. Make a speed variable and use it for WalkSpeed.",
        check: (s) => (s.walkSpeed >= 24 ? true : `WalkSpeed is ${s.walkSpeed}, so the trip takes ${(RUN / s.walkSpeed).toFixed(1)} s. Aim for 24 or more.`) },
      { title: "Jump the gap", prompt: "There is a gap that needs JumpHeight of 10 or more. Zip must also still run fast: WalkSpeed 24 or more.",
        cases: [{ gap: true, okMsg: "Zip clears the gap." }],
        check: (s) => (s.jumpHeight < 10 ? `JumpHeight is ${s.jumpHeight}, which is too low for the gap.` : s.walkSpeed < 24 ? `JumpHeight is fine, but WalkSpeed is only ${s.walkSpeed}.` : true) },
      { title: "Speed boost", prompt: "Start with speed = 16, then use the Add block to boost it by 8, then set WalkSpeed. The variable changes, so use the Add block.",
        check: (s) => (s.adds < 1 ? "Use the Add to speed block to change the variable, instead of picking 24 straight away." : s.walkSpeed === 24 ? true : `WalkSpeed is ${s.walkSpeed}. Start at 16, add 8, then set WalkSpeed.`) },
    ],

    blanks: [
      { title: "Make a variable", prompt: "Pick the words that make a variable called speed that holds the number 24.",
        lines: ["local ", { blank: ["speed", "Speed", "\"speed\""], answer: "speed" }, " = ", { blank: ["24", "\"24\"", "twenty-four"], answer: "24" }],
        explain: "local makes a new variable. Numbers are written without quote marks.", hint: "The name is speed in small letters, and a number has no quote marks.",
        effect: (s) => { s.vars.speed = 24; } },
      { title: "Use the variable", prompt: "Pick the words that set the humanoid's WalkSpeed to the speed variable.",
        lines: ["humanoid.", { blank: ["WalkSpeed", "speed", "JumpHeight"], answer: "WalkSpeed" }, " = ", { blank: ["speed", "WalkSpeed", "\"speed\""], answer: "speed" }],
        explain: "The property is on the left of the =, and the variable on the right gives it a value.", hint: "WalkSpeed is the property. speed is the variable that goes without quotes.",
        effect: (s) => { s.vars.speed = 24; s.walkSpeed = 24; } },
      { title: "Change a variable", prompt: "Pick the words that make speed 8 bigger.",
        lines: ["speed = speed ", { blank: ["+ 8", "= 8", "8 +"], answer: "+ 8" }],
        explain: "speed = speed + 8 reads the old value, adds 8 and stores the new value.", hint: "Take the old speed and add 8 to it.",
        effect: (s) => { s.vars.speed = 24; s.walkSpeed = 24; } },
    ],

    typed: [
      { title: "Your own speed", prompt: "Type a line that makes a new variable called speed with the value 30.", accept: ["local speed = 30"],
        near: [{ test: (n) => n === "speed=30", msg: "Add the word local in front, because that is what makes a brand new variable." }],
        hint: "local, then the name, then =, then the number.", explain: "speed now holds 30.", effect: (s) => { s.vars.speed = 30; s.walkSpeed = 30; } },
      { title: "Use it", prompt: "Type the line that sets the humanoid's WalkSpeed to the speed variable.", accept: ["humanoid.WalkSpeed = speed"],
        near: [{ test: (n) => /walkspeed="speed"/i.test(n), msg: "Without quote marks, speed is the variable. With quote marks it would just be the word." }],
        hint: "humanoid.WalkSpeed = and then the variable name.", explain: "Zip now runs at the speed in the variable.", effect: (s) => { s.vars.speed = 24; s.walkSpeed = 24; } },
      { title: "Add to it", prompt: "Type the line that adds 8 to speed.", accept: ["speed = speed + 8"],
        near: [{ test: (n) => n === "speed=8", msg: "That throws away the old speed! Use speed = speed + 8 to add to it." }],
        hint: "speed = speed + 8", explain: "The variable now holds a bigger number.", effect: (s) => { s.vars.speed = 24; s.walkSpeed = 24; } },
    ],

    studio: [
      "Insert a Part with a Script inside it. Make it a speed pad using the Touched event, which you meet in lab 6.",
      "For now, put local speed = 24 at the top of a script and print(speed) to see it in the Output window.",
      "Change the number, run again, and watch the Output change. One variable, many uses.",
      "Add two variables, speed and height, and print speed + height.",
    ],
    vocab: [
      ["Variable", "A name that holds a value so you can use it again."],
      ["local", "The word that makes a new variable."],
      ["Number or text", "Numbers have no quote marks. Text goes inside quote marks."],
      ["WalkSpeed / JumpHeight", "Properties of a Humanoid. WalkSpeed is how fast, JumpHeight is how high."],
    ],
  };

  if (typeof module !== "undefined" && module.exports) module.exports = LAB;
  root.LAB = LAB;
})(typeof window !== "undefined" ? window : globalThis);
