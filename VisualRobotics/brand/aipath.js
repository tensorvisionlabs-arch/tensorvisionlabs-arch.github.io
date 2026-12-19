// The AI & Python path's shared page parts, in the same style as the robotics path:
//   - the unit ribbon under the title: this unit's badge, level and unit, with the previous and next unit
//   - Part A, a quick check built from the lesson's "check" questions (brand/lesson.js reads the lesson)
//   - Part C, "Try it in a real Python editor", built from the lesson's "offline" steps
// and the unit list the Debug Log (brand/designlog.js, book "ai") and the AI Lab Notebook use.
//
//   <div id="unit-ribbon"></div> ... <section class="card notebook" id="quickcheck"></section> ... <section class="card" id="offline"></section>
//   <script src="../brand/aipath.js" data-unit="l1u4"></script>   (after brand/lesson.js)
//
// Every unit has its own game and its own badge. Nothing is stored or sent anywhere, except the Debug Log,
// which keeps entries in this browser only.
(() => {
  const units = [
    { id: "l1u1", level: 1, unit: 1, title: "Print, Variables & Input", badge: "💬", game: "Chatbot Builder", page: "ai1-chatbot",
      hint: { problem: "My chatbot said my age plus 1 as 101 instead of 11.", cause: "input() gives text, so \"10\" + \"1\" glued the text together.", change: "Wrapped it in int() before adding.", measure: "challenges passed", before: 1, after: 3 } },
    { id: "l1u2", level: 1, unit: 2, title: "Turtle Drawing & Loops", badge: "🐢", game: "Pattern Painter", page: "ai1-patterns",
      hint: { problem: "My star came out as a pentagon.", cause: "I turned 72° (the outside angle of a pentagon) instead of 144°.", change: "Changed right(72) to right(144).", measure: "lines matching the target", before: 0, after: 5 } },
    { id: "l1u3", level: 1, unit: 3, title: "Decisions with if/else", badge: "🤖", game: "Guess Bot", page: "ai1-guessbot",
      hint: { problem: "My bot needed 100 guesses for the secret 100.", cause: "It counted up from low one number at a time.", change: "Guessed the middle: (low + high) // 2.", measure: "most guesses needed", before: 100, after: 7 } },
    { id: "l1u4", level: 1, unit: 4, title: "Functions", badge: "🔷", game: "Shape Toolkit", page: "ai1-shapes",
      hint: { problem: "polygon(5, 60) didn't close up.", cause: "I always turned 90°, which only works for squares.", change: "Turned 360 / sides instead.", measure: "shapes that close", before: 1, after: 4 } },
    { id: "l1u5", level: 1, unit: 5, title: "Lists & Randomness", badge: "📝", game: "Quiz Machine", page: "ai1-quiz",
      hint: { problem: "The quiz asked the same question twice.", cause: "random.choice() can pick the same item again.", change: "Used random.sample() to pick without repeats.", measure: "repeated questions in 10 games", before: 4, after: 0 } },
    { id: "l2u1", level: 2, unit: 1, title: "Reading Data", badge: "📋", game: "Survey Scanner", page: "ai2-survey-scanner",
      hint: { problem: "My tally had pizza, Pizza and \" pizza\" as three answers.", cause: "People typed the same answer with capitals and spaces.", change: "Cleaned each answer with .strip().lower() first.", measure: "different lunch answers", before: 11, after: 5 } },
    { id: "l2u2", level: 2, unit: 2, title: "Charts & Graphs", badge: "📊", game: "Chart Maker", page: "ai2-chart-maker",
      hint: { problem: "My line chart zig-zagged all over the place.", cause: "I used plt.plot() for data that wasn't in order.", change: "Used plt.scatter() for the hours vs. scores data.", measure: "checks passed", before: 1, after: 3 } },
    { id: "l2u3", level: 2, unit: 3, title: "Averages & Patterns", badge: "🔎", game: "Data Detective", page: "ai2-data-detective",
      hint: { problem: "The average screen time came out as 7 hours.", cause: "One student typed 99, and the mean gets dragged by outliers.", change: "Used the median, which ignores one wild value.", measure: "typical hours", before: 7.1, after: 2.5 } },
    { id: "l2u4", level: 2, unit: 4, title: "Simulations", badge: "🎲", game: "Probability Lab", page: "ai2-probability-lab",
      hint: { problem: "Every sum from 2 to 12 came up equally often.", cause: "randint(2, 12) isn't two dice. Real dice make 7 the most common.", change: "Rolled two dice separately and added them.", measure: "% of rolls that were 7", before: 9, after: 17 } },
    { id: "l2u5", level: 2, unit: 5, title: "Robots in Python", badge: "🦾", game: "Robot Coder", page: null,
      hint: { problem: "The robot drove past the red cube.", cause: "My while loop checked the color sensor too slowly.", change: "Checked optical.color() every loop with a short wait.", measure: "cubes found out of 3", before: 1, after: 3 } },
    { id: "l3u1", level: 3, unit: 1, title: "What Is AI?", badge: "⚙️", game: "Rule Engine", page: "ai3-rule-engine",
      hint: { problem: "My scam rules stopped working on new messages.", cause: "The scammers changed their words, and my rules only knew the old ones.", change: "Let the program learn word scores from examples instead.", measure: "% of new messages sorted right", before: 40, after: 95 } },
    { id: "l3u2", level: 3, unit: 2, title: "Classification", badge: "🍎", game: "Fruit Sorter", page: "ai3-fruit-sorter",
      hint: { problem: "Some apples were sorted as plums.", cause: "One mislabeled training fruit was the nearest neighbor.", change: "Let the 5 nearest fruits vote instead of 1.", measure: "% of test fruit right", before: 80, after: 95 } },
    { id: "l3u3", level: 3, unit: 3, title: "Lines of Best Fit", badge: "🍕", game: "Price Predictor", page: "ai3-price-predictor",
      hint: { problem: "My line never moved during training.", cause: "My step size was 0, so the slope never changed.", change: "Set a small learning rate and stepped against the error.", measure: "average error ($)", before: 6.2, after: 0.9 } },
    { id: "l3u4", level: 3, unit: 4, title: "Training & Testing", badge: "🧪", game: "Overfit Lab", page: "ai3-overfit-lab",
      hint: { problem: "k = 1 looked perfect but did worse on new leaves.", cause: "It memorized every noisy training leaf: overfitting.", change: "Picked k by TEST accuracy instead of training accuracy.", measure: "test accuracy %", before: 70, after: 87 } },
    { id: "l3u5", level: 3, unit: 5, title: "Neural Networks", badge: "🧠", game: "Neuron Lab", page: "ai3-neuron-lab",
      hint: { problem: "My neuron got stuck at 50%.", cause: "I forgot to update the bias, so it couldn't shift its line.", change: "Added bias += rate * error on every mistake.", measure: "% of new pictures right", before: 50, after: 100 } },
    { id: "l3u6", level: 3, unit: 6, title: "AI Ethics & Projects", badge: "⚖️", game: "Fair AI Check", page: "ai3-fair-ai",
      hint: { problem: "Robo was right most of the time overall, but only 68% for kids.", cause: "Only 2 of the 92 training clips were kids' voices.", change: "Added the kid clips the class recorded.", measure: "kids accuracy %", before: 68, after: 98 } },
  ];
  window.AIPATH = { units };

  const me = document.currentScript && document.currentScript.dataset.unit;
  const U = units.find((u) => u.id === me);
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  if (!U) return;

  // ---------- Unit ribbon ----------
  const rib = $("unit-ribbon");
  if (rib) {
    const i = units.indexOf(U), prev = units[i - 1], next = units[i + 1];
    const link = (u, dir) => { const a = el("a", "ur-nav", dir === "prev" ? `← ${u.badge} ${u.game}` : `${u.badge} ${u.game} →`); a.href = u.page ? `../${u.page}/` : `../ai-python-path/#${u.id}`; a.setAttribute("aria-label", `${dir === "prev" ? "Previous" : "Next"} unit: ${u.game}`); return a; };
    rib.className = "unit-ribbon";
    const badge = el("span", "ur-badge", U.badge); badge.setAttribute("aria-hidden", "true");
    const body = el("div");
    body.append(el("p", "ur-kicker", `AI & Python · Level ${U.level} · Unit ${U.unit}`), el("p", "ur-title", `${U.title}: ${U.game} badge`));
    const nav = el("p", "ur-links");
    if (prev) nav.append(link(prev, "prev"));
    const home = el("a", "ur-nav", "Path"); home.href = `../ai-python-path/#${U.id}`; nav.append(home);
    if (next) nav.append(link(next, "next"));
    body.append(nav);
    rib.append(badge, body);
  }

  const L = window.LESSON || {};
  // ---------- Part A: quick check ----------
  const qc = $("quickcheck");
  if (qc && L.check && L.check.length) {
    qc.append(el("span", "part", "Part A · before you code"), el("h2", null, "Quick check"));
    for (const q of L.check) {
      const box = el("div", "nb-q"), opts = el("div", "opts"), why = el("p", "why"); why.hidden = true; why.setAttribute("aria-live", "polite");
      box.append(el("p", "stem", q.q));
      q.options.forEach((o, k) => {
        const b = el("button", "ui", o); b.type = "button";
        b.addEventListener("click", () => {
          const right = k === q.answer;
          b.classList.add(right ? "right" : "wrong");
          if (right) opts.querySelectorAll("button").forEach((x) => (x.disabled = true));
          why.hidden = false; why.className = right ? "why" : "why no";
          why.textContent = right ? `✅ ${q.why}` : "Not quite. Read the Learn it card again and try another answer.";
        });
        opts.append(b);
      });
      box.append(opts, why); qc.append(box);
    }
  } else if (qc) qc.remove();

  // ---------- Part C: try it in a real Python editor ----------
  const off = $("offline");
  if (off && L.offline && L.offline.length) {
    off.classList.add("learn");
    off.append(el("span", "part", "Part C · take it further"), el("h2", null, "💻 Try it in a real Python editor"));
    off.append(el("p", null, "Your code here is real Python. Open a Python editor at the center (or Thonny, IDLE or Google Colab at home) and try this:"));
    const ol = el("ol", "ideas"); for (const s of L.offline) ol.append(el("li", null, s)); off.append(ol);
  } else if (off) off.remove();
})();
