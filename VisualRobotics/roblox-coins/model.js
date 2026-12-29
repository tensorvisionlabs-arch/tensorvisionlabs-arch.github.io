// Coin Rush model: Zip runs right on its own, the player only taps Jump.
// A fixed time step keeps every run the same, so node can test it. Units are pixels and seconds.
(function (root) {
  const RUN = 130, JUMP_V = 430, GRAV = 1100, DT = 1 / 60, FLOOR = 0, FLAG_X = 700;
  const PITS = [[230, 300], [470, 545]];           // lava pits: x ranges with no ground
  const COINS = [{ x: 140, y: 45 }, { x: 265, y: 85 }, { x: 600, y: 45 }]; // y is height above the ground
  const CHECKPOINT_X = 390;

  function newState() { return { x: 20, y: 0, vy: 0, score: 0, checkpoint: 20, got: [], t: 0, deaths: 0, won: false, note: "" }; }
  const inPit = (x) => PITS.some((p) => x > p[0] + 6 && x < p[1] - 6);

  function step(s, jump) {
    if (s.won) return s;
    const n = { ...s, got: s.got.slice(), note: "" };
    n.t += DT; n.x += RUN * DT;
    const onGround = n.y <= FLOOR && n.vy <= 0 && !inPit(n.x);
    if (jump && s.y <= FLOOR && s.vy <= 0 && !inPit(s.x)) n.vy = JUMP_V;
    n.vy -= GRAV * DT; n.y += n.vy * DT;
    if (n.y <= FLOOR && n.y > -25 && !inPit(n.x)) { n.y = FLOOR; if (n.vy < 0) n.vy = 0; }
    COINS.forEach((c, i) => { if (!n.got.includes(i) && Math.abs(n.x - c.x) < 22 && Math.abs(n.y - c.y) < 40) { n.got.push(i); n.score += 1; n.note = "Coin! score = " + n.score; } });
    if (n.x >= CHECKPOINT_X && n.checkpoint < CHECKPOINT_X) { n.checkpoint = CHECKPOINT_X; n.note = "Checkpoint saved!"; }
    if (n.y <= -25) { n.deaths += 1; n.x = n.checkpoint; n.y = 0; n.vy = 0; n.note = "Lava! Back to the checkpoint."; }
    if (n.x >= FLAG_X) { n.won = true; n.note = "You reached the flag!"; }
    return n;
  }

  // Run the whole level with a function that decides, each step, whether to press jump.
  function play(strategy, maxSteps = 4000) {
    let s = newState(), i = 0;
    while (!s.won && i++ < maxSteps) s = step(s, strategy(s, i));
    return s;
  }
  const stars = (s) => (s.won ? Math.max(1, s.score) : 0);

  function lua(s) {
    return ["-- Zip's script (Lua)", "local score = " + s.score, "local checkpoint = " + Math.round(s.checkpoint), "", "coin.Touched:Connect(function()", "  score = score + 1", "end)", "", "lava.Touched:Connect(function()", "  character:MoveTo(checkpoint)", "end)"];
  }

  const api = { RUN, PITS, COINS, CHECKPOINT_X, FLAG_X, DT, newState, step, play, stars, lua, inPit };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.CoinRush = api;
})(typeof window !== "undefined" ? window : globalThis);
