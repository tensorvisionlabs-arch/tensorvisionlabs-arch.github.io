// Lab 4: Decisions (if / then / else). Config only; bridge.js builds the page and runs the checks.
(function (root) {
  const OPS = [["≥ (at least)", ">="], ["> (more than)", ">"], ["== (exactly)", "=="], ["< (fewer than)", "<"]];
  const NUMS = [["3", 3], ["5", 5], ["7", 7], ["8", 8]];
  const ACT = { open: "door.CanCollide = false", shut: "door.CanCollide = true", msg: 'print("Need more coins")' };
  const compare = (a, op, b) => (op === ">=" ? a >= b : op === ">" ? a > b : op === "==" ? a === b : a < b);
  const act = (s, a) => { if (a === "open") s.doorOpen = true; else if (a === "shut") s.doorOpen = false; else if (a === "msg") s.message = "Need more coins"; };

  const LAB = {
    id: "roblox-decisions",
    title: "Decisions",
    lead: "An if statement lets a script choose. If the player has enough coins, open the door. Otherwise, do something else.",
    alt: "A locked door with a coin counter. Zip waits in front of the door.",
    W: 680, H: 320,
    header: ["-- coins holds how many coins the player has. door is the door part."],
    initial(c) { return { coins: c && c.coins != null ? c.coins : 3, doorOpen: false, message: "" }; },

    draw(ctx, s, t, art) {
      art.sky(ctx, 680, 320); art.ground(ctx, 680, 250, 320);
      const x = 300, y = 70, w = 130, h = 180;
      ctx.fillStyle = "#c9a56b"; ctx.fillRect(x - 14, y - 14, w + 28, h + 14);
      if (s.doorOpen) { ctx.fillStyle = "#17304f"; ctx.fillRect(x, y, w, h); ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = "#8a5a3c"; ctx.fillRect(x, y, w, h); ctx.restore(); ctx.setLineDash([8, 6]); ctx.strokeStyle = "#17304f"; ctx.strokeRect(x, y, w, h); ctx.setLineDash([]); }
      else { ctx.fillStyle = "#8a5a3c"; ctx.fillRect(x, y, w, h); ctx.fillStyle = "#fbae26"; ctx.beginPath(); ctx.arc(x + w - 20, y + h / 2, 7, 0, 7); ctx.fill(); }
      const walk = s.doorOpen && t > 0 ? Math.min(1, t / 1.2) : 0;
      art.zip(ctx, 170 + walk * 230, 250, 1.4, "ok");
      // coins
      for (let i = 0; i < Math.min(s.coins, 12); i++) { ctx.fillStyle = "#fbae26"; ctx.beginPath(); ctx.arc(30 + i * 22, 52, 9, 0, 7); ctx.fill(); ctx.strokeStyle = "#b97c00"; ctx.stroke(); }
      ctx.fillStyle = "#17304f"; ctx.font = "bold 18px system-ui, sans-serif"; ctx.textAlign = "left";
      ctx.fillText(`coins = ${s.coins}`, 20, 28);
      ctx.textAlign = "center"; ctx.font = "bold 16px system-ui, sans-serif";
      ctx.fillText(s.doorOpen ? "The door is open" : "The door is shut", x + w / 2, y - 26);
      if (s.message) { ctx.fillStyle = "#fff"; ctx.fillRect(480, 120, 180, 40); ctx.strokeStyle = "#17304f"; ctx.strokeRect(480, 120, 180, 40); ctx.fillStyle = "#17304f"; ctx.fillText("Output: " + s.message, 570, 146); }
    },

    palette: [
      { key: "if", label: "If coins", params: [
        { label: "comparison", options: OPS, default: 0 },
        { label: "number", options: NUMS, default: 1 },
        { label: "then", options: [["then open the door", "open"], ["then keep it shut", "shut"], ["then print \"Need more coins\"", "msg"]] },
        { label: "else", options: [["else do nothing", "none"], ["else open the door", "open"], ["else keep it shut", "shut"], ["else print \"Need more coins\"", "msg"]], default: 3 },
      ],
        lua: (v) => `if coins ${v[0]} ${v[1]} then\n  ${ACT[v[2]]}` + (v[3] === "none" ? "" : `\nelse\n  ${ACT[v[3]]}`) + "\nend",
        apply: (s, v) => { if (compare(s.coins, v[0], Number(v[1]))) act(s, v[2]); else if (v[3] !== "none") act(s, v[3]); } },
    ],

    challenges: [
      { title: "At least 5", prompt: "Open the door when the player has 5 or more coins. Your program is tested with 2, 5 and 9 coins.",
        cases: [{ coins: 2, label: "coins = 2:", expect: false, okMsg: "stays shut" }, { coins: 5, label: "coins = 5:", expect: true, okMsg: "opens" }, { coins: 9, label: "coins = 9:", expect: true, okMsg: "opens" }],
        check: (s, c) => (s.doorOpen === c.expect ? true : `the door ${s.doorOpen ? "opened" : "stayed shut"}, but it should ${c.expect ? "open" : "stay shut"}.`) },
      { title: "More than 7", prompt: "This door opens only with MORE than 7 coins. Exactly 7 is not enough. Tested with 5, 7 and 8 coins.",
        cases: [{ coins: 5, label: "coins = 5:", expect: false, okMsg: "stays shut" }, { coins: 7, label: "coins = 7:", expect: false, okMsg: "stays shut" }, { coins: 8, label: "coins = 8:", expect: true, okMsg: "opens" }],
        check: (s, c) => (s.doorOpen === c.expect ? true : `the door ${s.doorOpen ? "opened" : "stayed shut"}, but it should ${c.expect ? "open" : "stay shut"}. Check the difference between ≥ and >.`) },
      { title: "Say what is wrong", prompt: "Open the door with 3 or more coins. With fewer, print \"Need more coins\". Tested with 1 and 3 coins.",
        cases: [{ coins: 1, label: "coins = 1:", expect: false, okMsg: "shut, and the message prints" }, { coins: 3, label: "coins = 3:", expect: true, okMsg: "opens, no message" }],
        check: (s, c) => (s.doorOpen !== c.expect ? `the door ${s.doorOpen ? "opened" : "stayed shut"}, but it should ${c.expect ? "open" : "stay shut"}.`
          : !c.expect && s.message !== "Need more coins" ? "the door is shut but no message printed. Add an else with a print." : c.expect && s.message ? "the door opened but the message printed too." : true) },
    ],

    blanks: [
      { title: "At least 5", prompt: "Pick the words that test whether coins is at least 5.",
        lines: ["if coins ", { blank: [">=", "<", "="], answer: ">=" }, " ", { blank: ["5", "\"5\"", "five"], answer: "5" }, " then"],
        explain: ">= means greater than or equal to.", hint: "At least 5 means 5 or more. The number has no quote marks.", effect: (s) => { s.coins = 5; s.doorOpen = true; } },
      { title: "Exactly 3", prompt: "Pick the symbol that CHECKS whether coins is exactly 3.",
        lines: ["if coins ", { blank: ["=", "==", "==="], answer: "==" }, " 3 then"],
        explain: "One = stores a value. Two == compares two values.", hint: "To compare, use the double symbol.", effect: (s) => { s.coins = 3; s.doorOpen = true; } },
      { title: "The other case", prompt: "Pick the word that starts the code that runs when the test is false.",
        lines: ["if coins >= 5 then\n  door.CanCollide = false\n", { blank: ["else", "otherwise", "elseif then"], answer: "else" }, "\n  print(\"Need more coins\")\nend"],
        explain: "else runs when the if test is false. end closes the whole decision.", hint: "Lua uses one short word for the other case.", effect: (s) => { s.coins = 2; s.message = "Need more coins"; } },
    ],

    typed: [
      { title: "At least 5", prompt: "Type the first line of an if that tests whether coins is at least 5.", accept: ["if coins >= 5 then"],
        near: [{ test: (n) => /^ifcoins>=5$/.test(n.replace(/ /g, "")), msg: "Don't forget the word then at the end." },
          { test: (n) => /^if coins=>/.test(n), msg: "It is >= (greater, then equals), not =>." }],
        hint: "if, the variable, the comparison, the number, then.", explain: "With 5 coins the door opens.", effect: (s) => { s.coins = 5; s.doorOpen = true; } },
      { title: "Exactly 3", prompt: "Type the first line of an if that tests whether coins is exactly 3.", accept: ["if coins == 3 then"],
        near: [{ test: (n) => n === "if coins=3 then", msg: "One = stores a value. To compare, use two: ==." }],
        hint: "Use the double equals to compare.", explain: "== compares, so this only runs when coins is exactly 3.", effect: (s) => { s.coins = 3; s.doorOpen = true; } },
      { title: "Print a message", prompt: "Type the line that prints Need more coins.", accept: ["print(\"Need more coins\")"],
        near: [{ test: (n) => /^print\(need more coins\)$/i.test(n), msg: "Text needs quote marks around it: print(\"...\")." }],
        hint: "print, brackets, and the text inside quote marks.", explain: "Check the Output window in Studio to see it.", effect: (s) => { s.coins = 1; s.message = "Need more coins"; } },
    ],

    studio: [
      "Insert a Part for the door and a Script inside it. Turn Anchored on.",
      "At the top of the script write local coins = 5, then an if that makes the door passable with door.CanCollide = false.",
      "Change coins to 2 and run it again. The door should stay shut.",
      "Add an else with print(\"Need more coins\") and check the Output window.",
    ],
    vocab: [
      ["if / then", "Run some code only when a test is true."],
      ["else", "Run other code when the test is false."],
      ["end", "Closes the decision. Every if needs one."],
      ["== vs =", "One = stores a value. Two == compares two values."],
      [">=", "Greater than or equal to."],
    ],
  };

  if (typeof module !== "undefined" && module.exports) module.exports = LAB;
  root.LAB = LAB;
})(typeof window !== "undefined" ? window : globalThis);
