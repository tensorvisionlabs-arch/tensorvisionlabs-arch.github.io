// Lab 7: Functions. Config only; bridge.js builds the page and runs the checks.
(function (root) {
  const NOT_DEF = "attempt to call a nil value. You called the function before it was defined. Define it above the call.";
  const LAB = {
    id: "roblox-functions",
    title: "Functions",
    lead: "A function is a named set of steps. Write it once, then call it whenever you need it.",
    alt: "A row of coin spots. A function places coins when called.",
    W: 680, H: 320,
    header: ["-- Functions must be defined above the lines that call them."],
    initial() { return { one: false, many: false, coins: 0, calls: 0 }; },
    draw(ctx, s, t, art) {
      art.sky(ctx, 680, 320); art.ground(ctx, 680, 250, 320);
      for (let i = 0; i < 10; i++) {
        const x = 40 + i * 56;
        ctx.strokeStyle = "#17304f"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(x, 220, 16, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        if (i < s.coins && (t === 0 || t > i * 0.12)) { ctx.fillStyle = "#fbae26"; ctx.beginPath(); ctx.arc(x, 220, 16, 0, 7); ctx.fill(); ctx.strokeStyle = "#b97c00"; ctx.stroke(); }
      }
      art.zip(ctx, 330, 250, 1.2, "ok");
      ctx.fillStyle = "#17304f"; ctx.font = "bold 16px system-ui, sans-serif"; ctx.textAlign = "left";
      ctx.fillText(`coins: ${s.coins}   function calls: ${s.calls}`, 16, 28);
      ctx.fillText(s.one || s.many ? "function defined ✔" : "no function yet", 16, 52);
    },
    palette: [
      { key: "defone", label: "Define placeCoin()", params: [], lua: () => "local function placeCoin()\n  -- puts one coin down\nend", apply: (s) => { s.one = true; } },
      { key: "defmany", label: "Define placeCoins(n)", params: [], lua: () => "local function placeCoins(n)\n  -- puts n coins down\nend", apply: (s) => { s.many = true; } },
      { key: "callone", label: "Call placeCoin()", params: [], lua: () => "placeCoin()", apply: (s) => { if (!s.one) return NOT_DEF; s.coins++; s.calls++; } },
      { key: "callmany", label: "Call placeCoins", params: [{ label: "n", options: [["2", 2], ["4", 4], ["6", 6], ["7", 7]], default: 1 }], lua: (v) => `placeCoins(${v[0]})`, apply: (s, v) => { if (!s.many) return NOT_DEF; s.coins += Number(v[0]); s.calls++; } },
    ],
    challenges: [
      { title: "Call it 3 times", prompt: "Define placeCoin() once and call it 3 times to place 3 coins.", check: (s) => (s.coins === 3 && s.calls === 3 ? true : `${s.coins} coins from ${s.calls} calls. You need 3 coins from 3 calls.`) },
      { title: "Seven at once", prompt: "Define placeCoins(n) and place 7 coins.", check: (s) => (s.coins === 7 ? true : `${s.coins} coins were placed. You need 7.`) },
      { title: "One call", prompt: "Place 6 coins with a single call of the function.", check: (s) => (s.coins !== 6 ? `${s.coins} coins were placed. You need 6.` : s.calls !== 1 ? "That is 6 coins, but more than one call. Use one call with a bigger number." : true) },
    ],
    blanks: [
      { title: "Define it", prompt: "Pick the words that start a new function called placeCoin.",
        lines: ["local ", { blank: ["function", "func", "def"], answer: "function" }, " ", { blank: ["placeCoin()", "placeCoin", "placeCoin{}"], answer: "placeCoin()" }],
        explain: "Lua says function, then the name with brackets.", hint: "In Lua the word is function in full.", effect: (s) => { s.one = true; } },
      { title: "Call it", prompt: "Pick the line that runs the function once.",
        lines: [{ blank: ["placeCoin()", "placeCoin", "call placeCoin"], answer: "placeCoin()" }],
        explain: "The brackets make it run. Without them it only names the function.", hint: "Name and brackets.", effect: (s) => { s.one = true; s.coins = 1; s.calls = 1; } },
      { title: "A parameter", prompt: "Pick the word that lets you say how many coins.",
        lines: ["local function placeCoins(", { blank: ["n", "5", "\"n\""], answer: "n" }, ")"],
        explain: "n is a parameter, a variable filled in at each call.", hint: "A name, not a number.", effect: (s) => { s.many = true; } },
    ],
    typed: [
      { title: "Define it", prompt: "Type the line that defines a function called placeCoin.", accept: ["local function placeCoin()"],
        near: [{ test: (n) => /^local function placecoin$/i.test(n), msg: "Add the brackets after the name." }], hint: "local function placeCoin()", explain: "Now fill in the steps and add end.", effect: (s) => { s.one = true; } },
      { title: "Call it", prompt: "Type the line that calls placeCoin.", accept: ["placeCoin()"],
        near: [{ test: (n) => n === "placeCoin", msg: "Add brackets so it runs: placeCoin()." }], hint: "placeCoin()", explain: "One coin placed.", effect: (s) => { s.one = true; s.coins = 1; s.calls = 1; } },
      { title: "Call with a number", prompt: "Type the line that calls placeCoins with 5.", accept: ["placeCoins(5)"],
        near: [{ test: (n) => n === "placeCoins5", msg: "Put the 5 inside brackets." }], hint: "placeCoins(5)", explain: "Five coins placed.", effect: (s) => { s.many = true; s.coins = 5; s.calls = 1; } },
    ],
    studio: ["Make a Script and write local function placeCoin() with a Part clone inside.", "Call placeCoin() three times. Then change it to placeCoins(n) and use a for loop inside.", "Move the call above the function on purpose. Read the error.", "Rename the function and fix every call."],
    vocab: [["Function", "A named set of steps."], ["Call", "Run the function with its name and brackets."], ["Parameter", "A variable a function receives, like n."], ["Define", "Write the function so it exists."]],
  };
  if (typeof module !== "undefined" && module.exports) module.exports = LAB;
  root.LAB = LAB;
})(typeof window !== "undefined" ? window : globalThis);
