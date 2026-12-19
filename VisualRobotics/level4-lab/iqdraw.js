// Drawing helpers for the VEX IQ Python labs (Brain Screen, Gyro Lab, Gyro Turns).
// Plain canvas 2D, no libraries.
window.IQDraw = {
  // A top-view robot. (cx, cy) in canvas px, heading in degrees clockwise from "right", s = px per mm.
  robot(ctx, cx, cy, headingDeg, s, opts = {}) {
    const L = 200 * s, Wd = 170 * s;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((headingDeg * Math.PI) / 180);
    ctx.fillStyle = "#17304f";
    for (const sy of [-1, 1]) for (const sx of [-1, 1]) { ctx.beginPath(); ctx.roundRect(sx * L * 0.28 - L * 0.13, sy * (Wd / 2 + 2 * s) - 9 * s, L * 0.26, 18 * s, 4 * s); ctx.fill(); }
    ctx.fillStyle = opts.color || "#196bd0";
    ctx.beginPath(); ctx.roundRect(-L / 2, -Wd / 2, L, Wd, 10 * s); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(-L * 0.22, -Wd * 0.28, L * 0.4, Wd * 0.56, 6 * s); ctx.fill(); // brain
    ctx.fillStyle = "#3aa0ff"; ctx.fillRect(-L * 0.16, -Wd * 0.18, L * 0.28, Wd * 0.36);
    ctx.fillStyle = "#fbae26"; ctx.beginPath(); ctx.moveTo(L / 2 + 2 * s, 0); ctx.lineTo(L / 2 - 26 * s, -18 * s); ctx.lineTo(L / 2 - 26 * s, 18 * s); ctx.closePath(); ctx.fill();
    ctx.restore();
  },

  // The IQ (2nd gen) Brain screen: 5 rows x 16 columns of text.
  brain(ctx, x, y, w, rows, opts = {}) {
    const h = w * 0.72, pad = w * 0.07;
    ctx.fillStyle = "#2d3440"; ctx.beginPath(); ctx.roundRect(x, y, w, h + pad * 2.4, 16); ctx.fill();
    ctx.fillStyle = "#c9ccd2"; ctx.font = `bold ${Math.round(w * 0.045)}px Roboto, sans-serif`; ctx.textAlign = "left";
    ctx.fillText("IQ BRAIN", x + pad, y + pad * 0.75);
    const sx = x + pad, sy = y + pad, sw = w - pad * 2, sh = h;
    ctx.fillStyle = "#fff"; ctx.fillRect(sx, sy, sw, sh);
    const cw = sw / 16, rh = sh / 5;
    ctx.font = `${Math.round(rh * 0.62)}px ui-monospace, Menlo, Consolas, monospace`; ctx.fillStyle = "#111"; ctx.textBaseline = "middle";
    (rows || []).forEach((r, i) => { for (let c = 0; c < Math.min(16, r.length); c++) ctx.fillText(r[c], sx + c * cw + cw * 0.12, sy + i * rh + rh / 2); });
    ctx.textBaseline = "alphabetic";
    if (opts.grid) {
      ctx.strokeStyle = "rgba(25,107,208,.12)"; ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(sx, sy + i * rh); ctx.lineTo(sx + sw, sy + i * rh); ctx.stroke(); }
    }
    ctx.fillStyle = "#56697f"; ctx.font = `${Math.round(w * 0.04)}px Roboto, sans-serif`;
    ctx.fillText(opts.label || "5 rows × 16 columns", sx, sy + sh + pad * 1.05);
    // buttons
    ctx.fillStyle = "#4a5260"; for (const k of [0, 1, 2]) { ctx.beginPath(); ctx.arc(x + w - pad - k * w * 0.1 - w * 0.03, sy + sh + pad * 0.8, w * 0.028, 0, 7); ctx.fill(); }
  },

  // A compass dial: 0 at the top, clockwise, like VEXcode headings.
  dial(ctx, cx, cy, r, needles, opts = {}) {
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#d3deee"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#56697f"; ctx.font = "bold 12px Roboto, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const d of [0, 90, 180, 270]) { const a = ((d - 90) * Math.PI) / 180; ctx.fillText(d + "°", cx + Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14)); }
    ctx.textBaseline = "alphabetic";
    for (const tgt of opts.targets || []) {
      const a = ((tgt - 90) * Math.PI) / 180;
      ctx.strokeStyle = "#319B51"; ctx.setLineDash([5, 4]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke(); ctx.setLineDash([]);
    }
    for (const n of needles) {
      const a = ((n.deg - 90) * Math.PI) / 180;
      ctx.strokeStyle = n.color; ctx.lineWidth = n.width || 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (r - 22), cy + Math.sin(a) * (r - 22)); ctx.stroke();
    }
    ctx.fillStyle = "#17304f"; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fill();
  },

  grid(ctx, W, H, step = 40) {
    ctx.fillStyle = "#eef3fa"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#dde6f2"; ctx.lineWidth = 1;
    for (let x = 0; x < W; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  },

  label(ctx, text, x, y, color = "#17304f", size = 14, align = "left") {
    ctx.fillStyle = color; ctx.font = `bold ${size}px Roboto, sans-serif`; ctx.textAlign = align; ctx.fillText(text, x, y);
  },
};
