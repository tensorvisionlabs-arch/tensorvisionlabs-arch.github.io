// Runs the student's Python in a (module) Web Worker, so a loop that never ends can be
// stopped without freezing the page. Pyodide (real CPython in WebAssembly) is
// loaded once; the lab and mission files come from ./py/.
let py = null;
let mission = null;

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type === "init") {
    try {
      const { loadPyodide } = await import(msg.pyodide + "pyodide.mjs");
      py = await loadPyodide({ indexURL: msg.pyodide });
      py.setStdout({ batched: (text) => self.postMessage({ type: "out", text }) });
      py.setStderr({ batched: (text) => self.postMessage({ type: "out", text }) });
      for (const name of ["lab", ...(msg.extra || []), msg.mission]) {
        const dir = name === "lab" || (msg.extra || []).includes(name) || !msg.missionBase ? msg.base : msg.missionBase;
        const src = await (await fetch(dir + "py/" + name + ".py")).text();
        py.FS.writeFile(name + ".py", src);
      }
      py.runPython("import sys; sys.path.insert(0, '.')");
      mission = msg.mission;
      self.postMessage({ type: "ready" });
    } catch (err) {
      self.postMessage({ type: "failed", text: String(err) });
    }
    return;
  }
  if (msg.type === "run") {
    try {
      py.globals.set("_code", msg.code);
      py.globals.set("_library", py.toPy(msg.library || []));
      const json = py.runPython(`import lab, ${mission}\nlab.LIBRARY = list(_library)\nlab.run(${mission}, ${msg.stage | 0}, _code)`);
      self.postMessage({ type: "result", id: msg.id, json });
    } catch (err) {
      self.postMessage({ type: "result", id: msg.id, json: JSON.stringify({ ok: false, error: String(err).split("\n").slice(-2).join(" "), frames: [] }) });
    }
  }
};
