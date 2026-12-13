// Beta Tester Hub for the iCode camp games.
// Static page: no server, no secrets. Answers live in this browser's
// localStorage until the tester chooses a send button, which opens a
// prefilled GitHub issue, an email, or a form in a new tab.

// ---------- Settings: where reports go ----------
// GitHub issues on the public site repo. Issues there are public and need a
// GitHub account, so this button is only shown in the alpha phase (staff).
const ISSUE_REPO = "tensorvisionlabs-arch/tensorvisionlabs-arch.github.io";
// Beta reports. Leave empty to hide that button.
const FEEDBACK_EMAIL = "";   // e.g. "beta@example.com"
const FEEDBACK_FORM_URL = ""; // e.g. a Google Form link; the report is copied for pasting

const GAMES = [
  {
    id: "sampler", icon: "🌋", name: "Volcano Hill Climber", camp: "Robotics camp", path: "../sampler/",
    missions: {
      "5-8": ["Pick Rabbit, then Turtle. Which one climbs?", "Try the quiz with “Ages 5–8” and “Read it to me”."],
      "9-11": ["Find the steepest slope Turtle gears can climb.", "Finish the quiz with “Ages 9–11”."],
      "12+": ["Predict which gear stalls before pressing Climb.", "Finish the “12+ robotics” quiz.", "Note how long the page took to be ready."],
    },
  },
  {
    id: "winter-camp", icon: "☕", name: "Cocoa Climb", camp: "Winter Camp", path: "../winter-camp/",
    missions: {
      "5-8": ["Pick gears and deliver cocoa up the first hill."],
      "9-11": ["Deliver all the cocoa to the snowman.", "Replay a hill to get ⭐⭐⭐."],
      "12+": ["Get ⭐⭐⭐ on every hill.", "Find anything that feels unfair or buggy."],
    },
  },
  {
    id: "claymation-camp", icon: "🎬", name: "Flip-Book Studio", camp: "Claymation Camp", path: "../claymation-camp/",
    missions: {
      "5-8": ["Move Squish and make 3 or more frames.", "Press “Make my GIF” (a grown-up can help save it)."],
      "9-11": ["Make a movie with 6 or more frames.", "Save it as a GIF."],
      "12+": ["Make a smooth 10-frame movie.", "Save the GIF and check it plays."],
    },
  },
  {
    id: "3d-design-camp", icon: "🤖", name: "Build-a-Bot 3D", camp: "3D Design Camp", path: "../3d-design-camp/",
    missions: {
      "5-8": ["Snap 3 parts on and paint your robot.", "Spin it around."],
      "9-11": ["Build a full robot.", "Press “Check if it's ready to print” until it passes."],
      "12+": ["Build a full robot and get it ready to print.", "Check it runs smoothly on this device."],
    },
  },
  {
    id: "roblox-camp", icon: "🧩", name: "Code the Obby", camp: "Roblox camp", path: "../roblox-camp/",
    missions: {
      "5-8": ["Finish course 1 (a grown-up can read the blocks)."],
      "9-11": ["Finish all 3 courses."],
      "12+": ["Finish all 3 courses with the fewest blocks.", "Peek at the Lua code: does it make sense?"],
    },
  },
];

const FUN = ["😞", "🙁", "😐", "🙂", "🤩"];
const EASY = ["Very hard", "Hard", "OK", "Easy", "Very easy"];
const KEY = "icode-beta-hub-v1";

const $ = (id) => document.getElementById(id);

const blank = () => ({ phase: "alpha", role: "", age: "", device: "", games: {}, nps: null, change: "" });
let state = load();

function load() {
  try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || "{}") }; }
  catch { return blank(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: keep in memory */ }
  renderSummary();
}
const g = (id) => (state.games[id] ||= { opened: false, fun: null, easy: null, broke: null, notes: "" });

// ---------- About you ----------
function initPills() {
  document.querySelectorAll(".pills").forEach((group) => {
    const field = group.dataset.field;
    group.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        state[field] = b.dataset.value;
        save();
        renderPills();
        if (field === "age") renderGames();
      });
    });
  });
}
function renderPills() {
  document.querySelectorAll(".pills").forEach((group) => {
    group.querySelectorAll("button").forEach((b) => {
      b.setAttribute("aria-pressed", String(state[group.dataset.field] === b.dataset.value));
    });
  });
  $("phaseLabel").textContent = state.phase === "beta" ? "Beta" : "Alpha";
}

// ---------- Missions ----------
function ratingRow(label, opts, value, onPick, cls = "") {
  const row = document.createElement("div");
  row.className = "rate";
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", label);
  row.innerHTML = `<span class="lbl">${label}</span>`;
  opts.forEach((o, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.textContent = o;
    b.setAttribute("aria-pressed", String(value === i));
    b.addEventListener("click", () => {
      onPick(i);
      row.querySelectorAll("button").forEach((x, j) => x.setAttribute("aria-pressed", String(i === j)));
    });
    row.appendChild(b);
  });
  return row;
}

function isDone(id) {
  const s = state.games[id];
  return !!s && s.fun !== null && s.easy !== null && s.broke !== null;
}

function renderGames() {
  const age = state.age || "9-11";
  const box = $("games");
  box.innerHTML = "";
  for (const game of GAMES) {
    const s = g(game.id);
    const el = document.createElement("article");
    el.className = "game" + (isDone(game.id) ? " done" : "");
    el.innerHTML = `
      <div class="game-head">
        <h3>${game.icon} ${game.name} <small class="muted">· ${game.camp}</small></h3>
        <a class="btn" href="${game.path}" target="_blank" rel="noopener">Play ↗</a>
      </div>
      <ul>${game.missions[age].map((m) => `<li>${m}</li>`).join("")}</ul>`;
    el.querySelector("a").addEventListener("click", () => { s.opened = true; save(); });

    const mark = () => { el.classList.toggle("done", isDone(game.id)); save(); };
    el.appendChild(ratingRow("How fun?", FUN, s.fun, (i) => { s.fun = i; mark(); }));
    el.appendChild(ratingRow("Easy to understand?", EASY, s.easy, (i) => { s.easy = i; mark(); }, "txt"));
    el.appendChild(ratingRow("Did anything break?", ["No", "Yes"], s.broke === null ? null : Number(s.broke),
      (i) => { s.broke = i === 1; mark(); }, "txt"));

    const label = document.createElement("label");
    label.textContent = "What happened? What confused you? (optional)";
    const ta = document.createElement("textarea");
    ta.rows = 2;
    ta.maxLength = 1000;
    ta.value = s.notes;
    ta.id = label.htmlFor = `notes-${game.id}`;
    ta.addEventListener("input", () => { s.notes = ta.value; save(); });
    el.append(label, ta);
    box.appendChild(el);
  }
  renderSummary();
}

// ---------- Overall ----------
function initNps() {
  const box = $("nps");
  for (let i = 0; i <= 10; i++) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = i;
    b.setAttribute("aria-label", `${i} out of 10`);
    b.addEventListener("click", () => { state.nps = i; save(); renderNps(); });
    box.appendChild(b);
  }
  $("change").addEventListener("input", (e) => { state.change = e.target.value; save(); });
}
function renderNps() {
  $("nps").querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(state.nps === i)));
  $("npsVal").textContent = state.nps === null ? "–" : `${state.nps}/10`;
  $("change").value = state.change;
}

// ---------- Report ----------
function report() {
  const lines = [
    `Phase: ${state.phase} · Role: ${state.role || "?"} · Age band: ${state.age || "?"} · Device: ${state.device || "?"}`,
    `Browser: ${navigator.userAgent}`,
    "",
  ];
  for (const game of GAMES) {
    const s = state.games[game.id];
    if (!s || (s.fun === null && s.easy === null && s.broke === null && !s.notes)) {
      lines.push(`### ${game.name}: not tested`, "");
      continue;
    }
    lines.push(
      `### ${game.name}`,
      `- Fun: ${s.fun === null ? "?" : `${s.fun + 1}/5 ${FUN[s.fun]}`}`,
      `- Easy to understand: ${s.easy === null ? "?" : EASY[s.easy]}`,
      `- Something broke: ${s.broke === null ? "?" : s.broke ? "YES" : "no"}`,
    );
    if (s.notes.trim()) lines.push(`- Notes: ${s.notes.trim()}`);
    lines.push("");
  }
  lines.push(`Recommend iCode camp: ${state.nps === null ? "?" : `${state.nps}/10`}`);
  if (state.change.trim()) lines.push(`One thing to change: ${state.change.trim()}`);
  return lines.join("\n");
}

function title() {
  const broke = GAMES.filter((x) => state.games[x.id]?.broke).length;
  return `[${state.phase} feedback] ${state.age || "?"} on ${state.device || "?"}` + (broke ? ` (${broke} bug${broke > 1 ? "s" : ""})` : "");
}

function renderSummary() {
  const done = GAMES.filter((x) => isDone(x.id)).length;
  $("progress").textContent = `${done} of ${GAMES.length} games rated`;
  $("barFill").style.width = `${(100 * done) / GAMES.length}%`;
  $("report").textContent = report();
  $("sendIssue").hidden = state.phase !== "alpha" || !ISSUE_REPO;
  $("sendEmail").hidden = !FEEDBACK_EMAIL;
  $("sendForm").hidden = !FEEDBACK_FORM_URL;
}

async function copyReport() {
  const text = `${title()}\n\n${report()}`;
  try { await navigator.clipboard.writeText(text); return true; }
  catch { return false; }
}

function initSend() {
  const note = (t) => { $("sendNote").textContent = t; };
  $("sendIssue").addEventListener("click", () => {
    const url = `https://github.com/${ISSUE_REPO}/issues/new?` +
      new URLSearchParams({ title: title(), body: report() }).toString();
    window.open(url, "_blank", "noopener");
    note("Opened GitHub in a new tab. Check the report, then press “Create”. Issues there are public.");
  });
  $("sendEmail").addEventListener("click", () => {
    window.location.href = `mailto:${FEEDBACK_EMAIL}?` +
      new URLSearchParams({ subject: title(), body: report() }).toString().replace(/\+/g, "%20");
    note("Your email app should open with the report filled in. Press send there.");
  });
  $("sendForm").addEventListener("click", async () => {
    const ok = await copyReport();
    window.open(FEEDBACK_FORM_URL, "_blank", "noopener");
    note(ok ? "Report copied. Paste it into the form that just opened." : "Open the preview above and copy the report into the form.");
  });
  $("copy").addEventListener("click", async () => {
    note((await copyReport()) ? "Report copied." : "Couldn't copy. Open the preview and copy it by hand.");
  });
  $("reset").addEventListener("click", () => {
    state = { ...blank(), phase: state.phase };
    save();
    renderPills(); renderGames(); renderNps();
    note("Cleared. Thanks for testing!");
  });
}

initPills();
initNps();
initSend();
renderPills();
renderGames();
renderNps();
