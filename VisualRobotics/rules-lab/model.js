// Game Rules Lab model: a tiny block-world game whose rules the student chooses.
// The page draws and plays; everything that decides "can this game be won, and is it a real game?" lives here so node can test it.
// Map characters: S start, . floor, # wall, C coin, L lava, K key, D door, F flag.
(function (root) {
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

  // The choices a student can make for each kind of thing. The first option of each is the "boring" default.
  const RULE_OPTIONS = {
    coin: [["nothing", "Nothing happens"], ["collect", "Collect it (+1 coin)"]],
    lava: [["nothing", "Nothing happens"], ["restart", "Back to start"], ["ouch", "Game over"]],
    key: [["nothing", "Nothing happens"], ["pickup", "Pick it up"]],
    door: [["open", "Always open"], ["needkey", "Opens only with the key"], ["blocked", "Always locked"]],
    flag: [["win", "Win right away"], ["allcoins", "Win after ALL coins"], ["nothing", "Nothing happens"]],
  };
  const NAMES = { coin: "a coin", lava: "lava", key: "the key", door: "the door", flag: "the flag" };
  const CODE = { C: "coin", L: "lava", K: "key", D: "door", F: "flag" };

  const LEVELS = [
    { title: "Coin Cave", slot: "L1", intro: "Zip is stuck in a game with no rules. Pick what happens when Zip touches each thing.",
      map: ["S..C...", ".##L##.", "C...C..", ".##.##.", "...L..F"] },
    { title: "Locked Vault", slot: "L2", intro: "This game has a key and a door too. Make the rules so you need the key, then the coins, then the flag.",
      map: ["S.K#C.C", ".#.#.#.", ".C.L.##", ".#.#.D.", ".....#F"] },
  ];

  const defaults = () => ({ coin: "nothing", lava: "nothing", key: "nothing", door: "open", flag: "win" });
  const grid = (lv) => lv.map.map((r) => r.split(""));
  function find(lv, ch) { const out = []; lv.map.forEach((r, y) => [...r].forEach((c, x) => { if (c === ch) out.push([x, y]); })); return out; }
  const startOf = (lv) => find(lv, "S")[0];
  const coinsIn = (lv) => find(lv, "C");
  const kinds = (lv) => Object.keys(RULE_OPTIONS).filter((k) => lv.map.some((r) => r.includes(Object.keys(CODE).find((c) => CODE[c] === k))));

  // State: x, y, got (set of coin keys), key (bool), status "playing" | "won" | "dead", note (what just happened).
  function newState(lv) { const [x, y] = startOf(lv); return { x, y, got: [], key: false, status: "playing", note: "", moves: 0 }; }

  function step(lv, rules, st, dir) {
    if (st.status !== "playing") return st;
    const [dx, dy] = DIRS[dir], nx = st.x + dx, ny = st.y + dy, g = lv.map;
    if (ny < 0 || ny >= g.length || nx < 0 || nx >= g[0].length) return { ...st, note: "That is the edge of the map." };
    const ch = g[ny][nx];
    if (ch === "#") return { ...st, note: "A wall. Zip bonks." };
    if (ch === "D" && (rules.door === "blocked" || (rules.door === "needkey" && !st.key))) return { ...st, note: rules.door === "blocked" ? "The door is always locked." : "The door is locked. Zip needs the key." };
    const s = { ...st, x: nx, y: ny, moves: st.moves + 1, got: st.got.slice(), note: "" };
    const ck = nx + "," + ny;
    if (ch === "C" && rules.coin === "collect" && !s.got.includes(ck)) { s.got.push(ck); s.note = "Coin! " + s.got.length + " of " + coinsIn(lv).length + "."; }
    else if (ch === "K" && rules.key === "pickup" && !s.key) { s.key = true; s.note = "Zip picked up the key."; }
    else if (ch === "L") {
      if (rules.lava === "restart") { const [sx, sy] = startOf(lv); s.x = sx; s.y = sy; s.note = "Lava! Back to the start."; }
      else if (rules.lava === "ouch") { s.status = "dead"; s.note = "Lava! Game over."; }
    } else if (ch === "F") {
      if (rules.flag === "win") { s.status = "won"; s.note = "You win!"; }
      else if (rules.flag === "allcoins") {
        if (s.got.length >= coinsIn(lv).length) { s.status = "won"; s.note = "You win!"; }
        else s.note = "The flag needs all " + coinsIn(lv).length + " coins first.";
      }
    }
    return s;
  }

  // Breadth-first search over every game state: is there a way to win, and what is the fewest number of moves?
  function solve(lv, rules) {
    const start = newState(lv), key = (s) => [s.x, s.y, s.got.slice().sort().join(";"), s.key ? 1 : 0].join("|");
    const seen = new Set([key(start)]); let frontier = [start];
    for (let depth = 0; frontier.length && depth < 200; depth++) {
      const next = [];
      for (const s of frontier) for (const d of Object.keys(DIRS)) {
        const t = step(lv, rules, s, d);
        if (t === s || t.moves === s.moves) continue;
        if (t.status === "won") return { winnable: true, moves: t.moves };
        if (t.status === "dead") continue;
        const k = key(t); if (!seen.has(k)) { seen.add(k); next.push(t); }
      }
      frontier = next;
    }
    return { winnable: false, moves: null };
  }

  // Is it a real game? These are the design goals the student sees as a checklist.
  function check(lv, rules) {
    const has = (k) => kinds(lv).includes(k), sol = solve(lv, rules);
    const items = [
      { name: "The game can be won", ok: sol.winnable, detail: sol.winnable ? "There is a way to win in " + sol.moves + " moves." : "No path to a win yet.", hint: "Check the flag rule, and make sure doors and lava do not block every path." },
      { name: "Coins matter", ok: rules.coin === "collect" && rules.flag === "allcoins", detail: rules.coin === "collect" && rules.flag === "allcoins" ? "You must collect every coin to win." : "Coins do nothing for the win yet.", hint: "Let Zip collect coins, then make the flag win only after ALL coins." },
      { name: "Lava is a danger", ok: rules.lava !== "nothing", detail: rules.lava === "nothing" ? "Zip walks through lava." : "Lava has a cost.", hint: "Pick what lava does: send Zip back to the start, or end the game." },
    ];
    if (has("key")) items.push({ name: "The key opens the door", ok: rules.key === "pickup" && rules.door === "needkey", detail: rules.key === "pickup" && rules.door === "needkey" ? "The door opens only after Zip has the key." : "The key and door do not work together yet.", hint: "Let Zip pick up the key, and make the door open only with the key." });
    const pass = items.every((i) => i.ok);
    // A fair game can still be won when lava ends the game, because a safe path exists. A tricky game forces you to use the lava.
    return { items, pass, par: sol.winnable ? sol.moves + 2 : null, moves: sol.moves };
  }

  const api = { DIRS, RULE_OPTIONS, NAMES, CODE, LEVELS, defaults, grid, find, startOf, coinsIn, kinds, newState, step, solve, check };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.RulesLab = api;
})(typeof window !== "undefined" ? window : globalThis);
