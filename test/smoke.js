// Smoke test for dist/img2pixel.wasm. Node 18+, no dependencies.
// Usage: node test/smoke.js [path/to/img2pixel.wasm]
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { SLK_create } = require("../core.js");

const root = path.join(__dirname, "..");
const wasmPath = process.argv[2] || path.join(root, "dist", "img2pixel.wasm");
const defaults = JSON.parse(fs.readFileSync(path.join(root, "defaults_nopal.json"), "utf8"));
const palettes = JSON.parse(fs.readFileSync(path.join(root, "palettes.json"), "utf8"));
const hex2u = h => (parseInt(h.slice(0, 2), 16) | parseInt(h.slice(2, 4), 16) << 8 | parseInt(h.slice(4, 6), 16) << 16 | 255 << 24) >>> 0;

// Deterministic test image: colour gradients, a soft circle, a transparent strip on the left
const W = 320, H = 200, rgba = new Uint8Array(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = (y * W + x) * 4, d = Math.hypot(x - 200, y - 90);
  rgba[i] = x * 255 / W; rgba[i + 1] = y * 255 / H;
  rgba[i + 2] = d < 50 ? 255 - d * 2 : 128 + 127 * Math.sin(x / 17);
  rgba[i + 3] = x < 16 ? 0 : 255;
}

const cases = [
  { name: "defaults" },
  { name: "floyd-steinberg, bilinear", dither_dither_mode: 6, sample_mode: 1 },
  { name: "median-cut, CIEDE2000", dither_dither_mode: 8, dither_target_colors: 16, dither_color_dist: 5, sample_mode: 3 },
  { name: "relative size, colour adjust", scale_relative: true, size_relative_x: 4, size_relative_y: 5, blur_amount: 1.5,
    sharp_amount: 0.4, brightness: 0.1, contrast: 1.3, saturation: 1.5, hue: 30, gamma: 1.2, tint_red: 200, dither_dither_mode: 11 },
  { name: "cluster sampling, 16 colours", sample_mode: 4, dither_palette_colors: 16, dither_dither_mode: 16, dither_color_dist: 3 },
  { name: "k-means palette", generate_palette: 1, seed: 1, dither_palette_colors: 12, kmeanspp: true },
];

(async () => {
  const slk = await SLK_create(fs.readFileSync(wasmPath));
  const basePal = palettes[0][1].match(/.{6}/g).map(hex2u);
  for (const c of cases) {
    const s = { ...defaults, dither_palette: basePal, dither_palette_colors: basePal.length, ...c };
    slk.setSettings(s);
    const t = Date.now();
    const r = slk.process(rgba, W, H);
    const ew = s.scale_relative ? Math.floor(W / s.size_relative_x) : s.size_absolute_x;
    const eh = s.scale_relative ? Math.floor(H / s.size_relative_y) : s.size_absolute_y;
    assert.strictEqual(r.width, ew, `${c.name}: width`);
    assert.strictEqual(r.height, eh, `${c.name}: height`);
    assert.strictEqual(r.data.length, ew * eh * 4, `${c.name}: buffer size`);

    // Every opaque pixel must be one of the palette colours actually in use
    const n = s.dither_palette_colors;
    const allowed = new Set((s.generate_palette ? r.palette : s.dither_palette).slice(0, n).map(u => (u & 0xffffff) >>> 0));
    const px = new Uint32Array(r.data.buffer, r.data.byteOffset, ew * eh);
    let opaque = 0, transparent = 0;
    const used = new Set();
    for (const p of px) {
      if (p >>> 24 === 0) { transparent++; continue; }
      opaque++; used.add((p & 0xffffff) >>> 0);
      assert.ok(allowed.has((p & 0xffffff) >>> 0), `${c.name}: colour #${(p & 0xffffff).toString(16)} is not in the palette`);
    }
    assert.ok(opaque > 0, `${c.name}: image is fully transparent`);
    assert.ok(transparent > 0, `${c.name}: transparent strip was lost`);
    assert.ok(used.size > 1, `${c.name}: only one colour used`);
    console.log(`ok  ${c.name.padEnd(30)} ${ew}x${eh}, ${used.size} colours, ${Date.now() - t} ms`);
  }
  console.log("All smoke tests passed");
})().catch(e => { console.error(e.message || e); process.exit(1); });
