// Lab 5: Loops. Config only; bridge.js builds the page and runs the checks.
(function (root) {
  const LAB = {
    id: "roblox-loops",
    title: "Loops",
    lead: "A loop repeats code so you don't have to copy and paste it. Count with for. Keep going with while.",
    alt: "A row of empty coin spots and a lamp. Loops place the coins and blink the lamp.",
    W: 680, H: 320,
    header: ["-- spot is where a coin goes. lamp is the light on the pole."],
    initial() { return { coins: 0, forever: false, wait: 0, loops: 0 }; },
    draw(ctx, s, t, art) {
      art.sky(ctx, 680, 320); art.ground(ctx, 680, 250, 320);
      for (let i = 0; i < 10; i++) {
        const x = 40 + i * 56, on = i < s.coins && (t === 0 || t > i * 0.15);
        ctx.strokeStyle = "#17304f"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(x, 220, 16, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        if (on) { ctx.fillStyle = "#fbae26"; ctx.beginPath(); ctx.arc(x, 220, 16, 0, 7); ctx.fill(); ctx.strokeStyle = "#b97c00"; ctx.stroke(); }
      }
      const lit = s.forever && t > 0 && Math.floor(t / (s.wait || 1)) % 2 === 0;
      ctx.fillStyle = "#555"; ctx.fillRect(600, 100, 8, 150);
      ctx.fillStyle = lit ? "#ffe45e" : "#999"; ctx.beginPath(); ctx.arc(604, 92, 20, 0, 7); ctx.fill(); ctx.strokeStyle = "#17304f"; ctx.stroke();
      art.zip(ctx, 300, 250, 1.2, "ok");
      ctx.fillStyle = "#17304f"; ctx.font = "bold 16px system-ui, sans-serif"; ctx.textAlign = "left";
      ctx.fillText(`coins placed: ${s.coins}`, 16, 28); ctx.fillText(s.forever ? "lamp: blinking forever" : "lamp: off", 16, 52);
    },
    palette: [
      { key: "for", label: "Repeat with for", params: [{ label: "times", options: [["3 times", 3], ["5 times", 5], ["10 times", 10]], default: 1 }],
        lua: (v) => `for i = 1, ${v[0]} do\n  placeCoin()\nend`, apply: (s, v) => { s.coins += Number(v[0]); s.loops++; } },
      { key: "while", label: "Repeat forever with while", params: [{ label: "wait", options: [["wait 0", 0], ["wait 0.5", 0.5], ["wait 1", 1]], default: 1 }],
        lua: (v) => `while true do\n  lamp.Enabled = not lamp.Enabled\n` + (Number(v[0]) ? `  task.wait(${v[0]})\n` : "") + "end",
        apply: (s, v) => { if (!Number(v[0])) return "Script timeout: exhausted allowed execution time. A loop with no task.wait never gives Roblox a break."; s.forever = true; s.wait = Number(v[0]); } },
    ],
    challenges: [
      { title: "Five coins", prompt: "Use a for loop to place exactly 5 coins.", check: (s) => (s.coins === 5 ? true : `${s.coins} coins were placed. You need 5.`) },
      { title: "Ten coins, one loop", prompt: "Place 10 coins using only ONE loop.", check: (s) => (s.coins !== 10 ? `${s.coins} coins were placed. You need 10.` : s.loops > 1 ? "That is 10 coins, but with more than one loop. Use a single loop for 10." : true) },
      { title: "Blink forever", prompt: "Make the lamp blink forever. A loop that never waits freezes the game, so check the error if it does.", check: (s) => (s.forever ? true : "The lamp is not blinking. Use the while block.") },
    ],
    blanks: [
      { title: "Count with for", prompt: "Pick the words that repeat the code 5 times.",
        lines: [{ blank: ["for", "while", "loop"], answer: "for" }, " i = 1, ", { blank: ["5", "\"5\"", "i"], answer: "5" }, " ", { blank: ["do", "then", "end"], answer: "do" }],
        explain: "for i = 1, 5 do counts from 1 to 5, and runs the code once each time.", hint: "for counts, and do opens the loop body.", effect: (s) => { s.coins = 5; } },
      { title: "Forever", prompt: "Pick the words that repeat forever.",
        lines: ["while ", { blank: ["true", "false", "1 = 1"], answer: "true" }, " ", { blank: ["do", "then", "for"], answer: "do" }],
        explain: "while true do never stops, because true is always true.", hint: "The test must always be true.", effect: (s) => { s.forever = true; s.wait = 1; } },
      { title: "Take a break", prompt: "Pick the line that makes a loop wait one second so Roblox does not freeze.",
        lines: [{ blank: ["task.wait(1)", "wait.task(1)", "task.pause(1)"], answer: "task.wait(1)" }],
        explain: "Every while loop needs a task.wait inside.", hint: "task, a dot, then wait.", effect: (s) => { s.forever = true; s.wait = 1; } },
    ],
    typed: [
      { title: "Count to 5", prompt: "Type the first line of a loop that counts from 1 to 5.", accept: ["for i = 1, 5 do"],
        near: [{ test: (n) => n === "fori=1,5", msg: "Add the word do at the end." }], hint: "for, a counter name, = 1, 5, do.", explain: "The loop runs 5 times.", effect: (s) => { s.coins = 5; } },
      { title: "Forever", prompt: "Type the first line of a loop that never stops.", accept: ["while true do"],
        near: [{ test: (n) => n === "whiletrue", msg: "Add the word do at the end." }], hint: "while true do", explain: "Put a task.wait inside it.", effect: (s) => { s.forever = true; s.wait = 1; } },
      { title: "Wait a second", prompt: "Type the line that waits for one second.", accept: ["task.wait(1)"],
        near: [{ test: (n) => n === "task.wait1", msg: "The number goes inside brackets." }], hint: "task.wait and brackets.", explain: "Your loop now breathes.", effect: (s) => { s.forever = true; s.wait = 1; } },
    ],
    studio: ["Insert a Part named Lamp and a Script inside it.", "Write while true do, then change lamp.Transparency between 0 and 1, then task.wait(1), then end.", "Press Play and watch it blink. Try a for loop that makes five parts.", "Take out the task.wait on purpose and read the error. Then put it back."],
    vocab: [["for loop", "Repeats code a set number of times."], ["while loop", "Repeats code for as long as a test is true."], ["task.wait", "Pauses a script. Every forever loop needs one."], ["i", "The counter of a for loop: 1, then 2, then 3."]],
  };
  if (typeof module !== "undefined" && module.exports) module.exports = LAB;
  root.LAB = LAB;
})(typeof window !== "undefined" ? window : globalThis);
