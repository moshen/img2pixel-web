// SLK_img2pixel WebAssembly wrapper. Works in browsers, Web Workers and Node.
// Settings use the same keys as SLK_img2pixel's preset .json files.
var SLK_FKEYS = ["blur_amount","x_offset","y_offset","sharp_amount","brightness","contrast",
  "saturation","hue","gamma","dither_dither_amount"];
var SLK_IKEYS = ["sample_mode","scale_relative","size_relative_x","size_relative_y","size_absolute_x",
  "size_absolute_y","kmeanspp","tint_red","tint_green","tint_blue","dither_alpha_threshold",
  "dither_target_colors","dither_dither_mode","dither_color_dist","dither_palette_colors",
  "generate_palette","seed"];

async function SLK_create(wasmBytes) {
  var mem = null;
  var log = "";
  var wasi = {
    fd_write: function (fd, iov, n, nw) {
      var dv = new DataView(mem.buffer), tot = 0;
      for (var i = 0; i < n; i++) {
        var p = dv.getUint32(iov + i * 8, true), l = dv.getUint32(iov + i * 8 + 4, true);
        log += new TextDecoder().decode(new Uint8Array(mem.buffer, p, l)); tot += l;
      }
      dv.setUint32(nw, tot, true);
      if (log.indexOf("\n") >= 0) { console.warn("[img2pixel]", log.trim()); log = ""; }
      return 0;
    },
    fd_close: function () { return 8; },
    fd_seek: function () { return 8; },
    fd_fdstat_get: function () { return 8; },
    fd_prestat_get: function () { return 8; },
    fd_prestat_dir_name: function () { return 8; },
    proc_exit: function (c) { throw new Error("img2pixel exited with code " + c); },
    random_get: function (p, l) {
      var b = new Uint8Array(mem.buffer, p, l);
      for (var o = 0; o < l; o += 65536) crypto.getRandomValues(b.subarray(o, Math.min(l, o + 65536)));
      return 0;
    }
  };
  var res = await WebAssembly.instantiate(wasmBytes, { wasi_snapshot_preview1: wasi });
  var inst = res.instance || res; // bytes -> {module, instance}; Module -> Instance
  var ex = inst.exports;
  mem = ex.memory;
  ex._initialize();
  var fp = ex.slk_fparams(), ip = ex.slk_iparams(), pp = ex.slk_palette();

  function setSettings(s) {
    var f = new Float32Array(mem.buffer, fp, SLK_FKEYS.length);
    SLK_FKEYS.forEach(function (k, i) { f[i] = +s[k] || 0; });
    var it = new Int32Array(mem.buffer, ip, SLK_IKEYS.length);
    SLK_IKEYS.forEach(function (k, i) { it[i] = s[k] === true ? 1 : (s[k] | 0); });
    var pal = new Uint32Array(mem.buffer, pp, 256);
    for (var i = 0; i < 256; i++) pal[i] = (s.dither_palette && s.dither_palette[i]) >>> 0;
  }

  // rgba: Uint8ClampedArray/Uint8Array, width*height*4 bytes
  function process(rgba, width, height) {
    var n = width * height * 4;
    var inp = ex.slk_malloc(n);
    if (!inp) throw new Error("Out of memory (image too large)");
    new Uint8Array(mem.buffer, inp, n).set(rgba);
    var out = ex.slk_process(inp, width, height);
    ex.slk_free(inp);
    if (!out) throw new Error("Processing failed (out of memory?)");
    var dv = new DataView(mem.buffer);
    var w = dv.getInt32(out, true), h = dv.getInt32(out + 4, true);
    var data = new Uint8ClampedArray(mem.buffer.slice(out + 8, out + 8 + w * h * 4));
    ex.slk_free(out);
    var palette = Array.from(new Uint32Array(mem.buffer, pp, 256));
    return { width: w, height: h, data: data, palette: palette };
  }

  return { setSettings: setSettings, process: process };
}

if (typeof module !== "undefined") module.exports = { SLK_create: SLK_create };
