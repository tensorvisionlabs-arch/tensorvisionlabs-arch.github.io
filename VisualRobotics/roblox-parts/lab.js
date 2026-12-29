// Lab 2: Change a part (properties). Config only; bridge.js builds the page and runs the checks.
(function (root) {
  const COLORS = { "Medium stone grey": "#9aa3ad", "Bright red": "#d93030", "Bright blue": "#2a6fe0", "Bright green": "#2fa84f", "Bright yellow": "#f2c200" };
  const isTrue = (v) => v === true || v === "true";

  const LAB = {
    id: "roblox-parts",
    title: "Change a part",
    lead: "Every Roblox part has properties like color and see-through. A script can change them. Snap blocks, then fill the blanks, then type the real Lua.",
    alt: "A platform, which is a Roblox part, with Zip the robot standing on it.",
    W: 680, H: 320,
    header: ["-- This script sits inside the part, so script.Parent means the part."],
    initial() { return { color: "Medium stone grey", trans: 0, canCollide: true }; },

    draw(ctx, s, t, art) {
      art.sky(ctx, 680, 320); art.ground(ctx, 680, 270, 320);
      const x = 190, y = 190, w = 300, h = 30;
      ctx.save();
      ctx.globalAlpha = Math.max(0.04, 1 - s.trans);
      ctx.fillStyle = COLORS[s.color] || "#9aa3ad"; ctx.fillRect(x, y, w, h);
      ctx.restore();
      if (s.trans > 0) { ctx.save(); ctx.setLineDash([8, 6]); ctx.strokeStyle = "rgba(23,48,79,.6)"; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h); ctx.restore(); }
      const fall = !s.canCollide && t > 0 ? Math.min(220, 520 * t * t) : 0;
      art.zip(ctx, 340, 190 + fall, 1.3, fall > 60 ? "oops" : "ok");
      ctx.fillStyle = "#17304f"; ctx.font = "bold 15px system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillText("script.Parent", 340, 245);
      ctx.font = "14px system-ui, sans-serif"; ctx.textAlign = "left";
      ctx.fillText(`BrickColor: ${s.color}   Transparency: ${s.trans}   CanCollide: ${s.canCollide}`, 14, 24);
    },

    palette: [
      { key: "color", label: "Set color to", params: [{ label: "color", options: [["red", "Bright red"], ["blue", "Bright blue"], ["green", "Bright green"], ["yellow", "Bright yellow"]] }],
        lua: (v) => `script.Parent.BrickColor = BrickColor.new("${v[0]}")`, apply: (s, v) => { s.color = v[0]; } },
      { key: "trans", label: "Set transparency to", params: [{ label: "transparency", options: [["0 (solid)", 0], ["0.5 (half)", 0.5], ["1 (invisible)", 1]] }],
        lua: (v) => `script.Parent.Transparency = ${v[0]}`, apply: (s, v) => { s.trans = Number(v[0]); } },
      { key: "collide", label: "Set CanCollide to", params: [{ label: "CanCollide", options: [["true", true], ["false", false]] }],
        lua: (v) => `script.Parent.CanCollide = ${v[0]}`, apply: (s, v) => { s.canCollide = isTrue(v[0]); } },
    ],

    challenges: [
      { title: "Paint it red", prompt: "Use a block to make the part Bright red.",
        check: (s) => (s.color === "Bright red" ? true : `The part is ${s.color}. Add a Set color block and pick red.`) },
      { title: "Green and see-through", prompt: "Make the part Bright green and half see-through (transparency 0.5).",
        check: (s) => (s.color !== "Bright green" ? `The part is ${s.color}, not Bright green.` : s.trans !== 0.5 ? `Transparency is ${s.trans}. It should be 0.5.` : true) },
      { title: "A ghost platform", prompt: "Make the part invisible AND let Zip fall through it. Two properties change, not one.",
        check: (s) => (s.trans !== 1 ? "It is still visible. Set transparency to 1." : s.canCollide ? "Zip is standing on an invisible part! Turn CanCollide off so he falls through." : true) },
    ],

    blanks: [
      { title: "Half see-through", prompt: "Pick the words that make the part half see-through.",
        lines: ["script.Parent.", { blank: ["Transparency", "BrickColor", "CanCollide"], answer: "Transparency" }, " = ", { blank: ["0.5", "true", "\"Bright blue\""], answer: "0.5" }],
        explain: "Transparency goes from 0 (solid) to 1 (invisible).", hint: "Think: which property is about seeing through, and which number is half?",
        effect: (s) => { s.trans = 0.5; } },
      { title: "Fall through", prompt: "Pick the words that let Zip fall through the part.",
        lines: ["script.Parent.", { blank: ["CanCollide", "Transparency", "Anchored"], answer: "CanCollide" }, " = ", { blank: ["false", "0", "\"no\""], answer: "false" }],
        explain: "CanCollide = false means other things pass straight through.", hint: "Which property decides if things bump into the part? Its value is true or false.",
        effect: (s) => { s.canCollide = false; } },
      { title: "Paint it blue", prompt: "Pick the words that paint the part Bright blue.",
        lines: ["script.Parent.", { blank: ["BrickColor", "Transparency", "Color"], answer: "BrickColor" }, " = BrickColor.new(", { blank: ["\"Bright blue\"", "\"blue\"", "Bright blue"], answer: "\"Bright blue\"" }, ")"],
        explain: "BrickColor.new(\"Bright blue\") builds a color from its name, and names go in quotes.", hint: "Roblox color names start with Bright, and text goes inside quote marks.",
        effect: (s) => { s.color = "Bright blue"; } },
    ],

    typed: [
      { title: "Paint it blue", prompt: "Type the line that makes the part Bright blue.", accept: ["script.Parent.BrickColor = BrickColor.new(\"Bright blue\")"],
        near: [{ test: (n) => /BrickColor\.new\("(?!Bright )/.test(n), msg: "Roblox color names start with \"Bright\", like \"Bright blue\"." }],
        hint: "Start with script.Parent.BrickColor = BrickColor.new(...) and put the color name in quotes.",
        explain: "The part is now blue.", effect: (s) => { s.color = "Bright blue"; } },
      { title: "Make it invisible", prompt: "Type the line that makes the part completely invisible.", accept: ["script.Parent.Transparency = 1"],
        hint: "script.Parent.Transparency = and then a number from 0 to 1.", explain: "Transparency 1 is invisible.", effect: (s) => { s.trans = 1; } },
      { title: "Let Zip fall through", prompt: "Type the line that lets things fall through the part.", accept: ["script.Parent.CanCollide = false"],
        near: [{ test: (n) => /cancollide=true/i.test(n), msg: "true keeps the part solid. Use false to let things through." }],
        hint: "script.Parent.CanCollide = and then true or false.", explain: "With CanCollide off, Zip drops straight through.", effect: (s) => { s.canCollide = false; } },
    ],

    studio: [
      "Open Roblox Studio and insert a Part. Hold it in place with Anchored turned on in the Properties window.",
      "Insert a Script inside the part and type your lines. A script inside a part can use script.Parent.",
      "Press Play and watch the part change. Try three different colors.",
      "Make a half see-through part, then a ghost part players walk through.",
    ],
    vocab: [
      ["Part", "A block in the Roblox world, like a floor or a wall."],
      ["Property", "A setting on a part, such as BrickColor, Transparency or CanCollide."],
      ["script.Parent", "The thing the script is sitting inside. Here, the part."],
      ["true / false", "Two values for yes or no settings. They are written without quote marks."],
    ],
  };

  if (typeof module !== "undefined" && module.exports) module.exports = LAB;
  root.LAB = LAB;
})(typeof window !== "undefined" ? window : globalThis);
