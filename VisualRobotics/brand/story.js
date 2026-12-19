// "Sprocket and the Sky Islands": the story that ties the VEX GO (Level 2) units together.
// One chapter per unit, one island per chapter. The story page (vexgo-story/) draws its map
// from this list, and each VEX GO game page shows its chapter in a ribbon under the title:
//
//   <script src="../brand/story.js" data-page="level2-supercar"></script>
//
// Keep the story here so the map and the game pages always tell it the same way.
(() => {
  const CHAPTERS = [
    { n: 1, island: "Wobble Workshop", emoji: "🔧", color: "#fbae26", unit: "Intro to Building",
      hook: "A storm blew the Sky Islands' machines apart! Sprocket the robot wants to fly to the rescue, but its own motor wobbles. Build it right before take-off.",
      skills: "Parts, pins and beams · sturdy builds",
      games: [{ page: "level2-motor-mount", title: "Fix the Bad Mount", line: "Sprocket's motor rattles too much to fly. Fix the mount so the gear spins smoothly for 3 seconds." }] },
    { n: 2, island: "Clocktower Isle", emoji: "🕰️", color: "#9b51e0", unit: "Simple Machines",
      hook: "The town clock froze and nobody knows when lunch is! Use levers, pulleys and gears to get it ticking again.",
      skills: "Levers, pulleys, gear ratios, idler gears",
      games: [
        { page: "level2-machines", title: "Simple Machines Lab", line: "The clock's heavy weights need lifting. Pick the machine that makes it easy." },
        { page: "level2-go-gear-lab", title: "VEX GO Gear Lab", line: "The clock's gears are scrambled. Mesh the red, pink and blue gears so the big wheel turns at the right speed." },
        { page: "level2-clockwork", title: "Clockwork", line: "Get the clock hand turning the right way, at the right speed." },
        { page: "level2-spirograph", title: "Gear Spirograph", line: "The clockmaker paints gear patterns on the tower. Can you match one?" },
      ] },
    { n: 3, island: "Rubber Band Raceway", emoji: "🏎️", color: "#FF3131", unit: "Super Car",
      hook: "The ferry only waits in its parking spot for one car. Power your Super Car with a rubber band and stop it right on the mark.",
      skills: "Stored energy, friction, measuring and graphing",
      games: [{ page: "level2-supercar", title: "Super Car Parking", line: "Park on the ferry! Record every launch in your notebook to find the pattern." }] },
    { n: 4, island: "Lighthouse Hill", emoji: "🗼", color: "#196bd0", unit: "Physical Science",
      hook: "The lighthouse lamp went dark, and the new bulb is at the bottom of a steep hill. Gear up the motor car to race and to climb.",
      skills: "Motors, speed vs. strength, forces",
      games: [{ page: "level2-supercar-gears", title: "Super Car Gears", line: "Gear the car to race the flat road, then to climb Lighthouse Hill." }] },
    { n: 5, island: "Bridge Town", emoji: "🌉", color: "#319B51", unit: "Code Base",
      hook: "Bridge Town's mail robot keeps crashing into doors and its bridge has cracked planks. Teach robots to use their senses!",
      skills: "Block coding, LED Bumper, Eye Sensor, data",
      games: [
        { page: "level2-bumper", title: "Bumper Blitz", line: "Warm up the LED Bumper: tap it the moment it turns green." },
        { page: "level2-wall-stop", title: "Timer or Bumper?", line: "The mail robot crashes into doors. Is a timer or a bumper the better way to stop?" },
        { page: "level2-bridge", title: "Bridge Inspector", line: "Use the Eye Sensor to flag the cracked planks before anyone crosses." },
      ] },
    { n: 6, island: "Red Rock Island", emoji: "🪨", color: "#c2410c", unit: "Mars Rover",
      hook: "Red Rock Island looks just like Mars! Drive a rover, steer around hazards, and collect iron rocks with an electromagnet.",
      skills: "Sequences, loops, if-then, electromagnets",
      games: [{ page: "level2-magnet", title: "Mars Rock Collector", line: "Switch the magnet ON over iron rocks and OFF over the bin." }] },
    { n: 7, island: "Toy Factory Cloud", emoji: "🦾", color: "#0ea5a4", unit: "Robot Arm",
      hook: "The toy factory's robot arm broke right before the big delivery. Build a new arm and teach it to pick and place.",
      skills: "Joints, linkages, precise movement",
      games: [{ page: "level2-arm", title: "Robot Arm", line: "Bend the shoulder and elbow to stack the toy blocks." }] },
    { n: 8, island: "Map Maker's Tower", emoji: "🗺️", color: "#7c3aed", unit: "Helping Hand / Pantograph",
      hook: "The last clue is a tiny treasure map. Build a pantograph that copies it bigger, line for line.",
      skills: "Linkages, scale, mechanical advantage",
      games: [{ page: "level2-pantograph", title: "Pantograph", line: "Pick the hole that copies the treasure map at the right size." }] },
    { n: 9, island: "The Sky Games", emoji: "🏆", color: "#e11d48", unit: "Competitions",
      hook: "Every island is fixed, and they throw a festival! Team up, build claws and plows, and play the Sky Games in class.",
      skills: "Teamwork, strategy, driving, plows, lifts and rubber-band helpers",
      games: [
        { page: "level2-sky-games", title: "Sky Games Challenge Cards", line: "Eleven team rounds for the festival, from Tug & Climb to Spark Tag. Pick a card and play it in class." },
        { page: "level2-plow", title: "Crystal Sweep", line: "The storm scattered 8 power crystals. Build a plow with a rubber-band gate and sweep them all home." },
        { page: "level2-forklift", title: "Solar Roof Drop", line: "Lift the solar panels onto the rooftops without letting them slide off. Can a 4-bar keep the fork level?" },
        { page: "level2-rocket", title: "Rocket Raise", line: "One lift motor can't stand the rocket up alone. Add rubber bands as helpers, but not too many!" },
      ] },
  ];
  window.SKY_ISLANDS = CHAPTERS;

  const me = document.currentScript;
  const page = me && me.dataset.page;
  if (!page) return;
  const ch = CHAPTERS.find((c) => c.games.some((g) => g.page === page));
  if (!ch) return;
  const game = ch.games.find((g) => g.page === page);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const box = el("aside", "story-ribbon");
  box.setAttribute("aria-label", `Story chapter ${ch.n}`);
  const badge = el("span", "sr-badge", ch.emoji); badge.style.borderBottom = `4px solid ${ch.color}`;
  const body = el("div");
  body.append(el("p", "sr-kicker", `Sprocket and the Sky Islands · Chapter ${ch.n}: ${ch.island}`));
  const text = el("p", "sr-text", `${game.line} `);
  const a = el("a", null, "See the map →"); a.href = `../vexgo-story/#ch${ch.n}`;
  text.append(a); body.append(text);
  box.append(badge, body);
  const place = () => { const h = document.querySelector("main > header"); if (h) h.after(box); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", place); else place();
})();
