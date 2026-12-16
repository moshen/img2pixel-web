// One conversion job: decode -> img2pixel -> encode PNG. Runs in a Web Worker or on the main thread.
function slkCanvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  var c = document.createElement("canvas"); c.width = w; c.height = h; return c;
}
function slkToBlob(c) {
  if (c.convertToBlob) return c.convertToBlob({ type: "image/png" });
  return new Promise(function (r) { c.toBlob(r, "image/png"); });
}
async function slkJob(core, m) {
  var bmp;
  try { bmp = await createImageBitmap(m.blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" }); }
  catch (e) { throw new Error("Can't decode this file as an image"); }
  var W = bmp.width, H = bmp.height;
  var c = slkCanvas(W, H), x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
  var src = x.getImageData(0, 0, W, H);
  var s = Object.assign({}, m.settings);
  if (!s.scale_relative && m.keepAspect) s.size_absolute_y = Math.max(1, Math.round(s.size_absolute_x * H / W));
  core.setSettings(s);
  var r = core.process(src.data, W, H);
  var k = Math.max(1, m.scale | 0);
  var t = slkCanvas(r.width, r.height);
  t.getContext("2d").putImageData(new ImageData(r.data, r.width, r.height), 0, 0);
  var o = t;
  if (k > 1) {
    o = slkCanvas(r.width * k, r.height * k);
    var ox = o.getContext("2d"); ox.imageSmoothingEnabled = false;
    ox.drawImage(t, 0, 0, r.width * k, r.height * k);
  }
  var png = m.encode === false ? null : await slkToBlob(o);
  return { inW: W, inH: H, w: r.width, h: r.height, png: png, palette: r.palette,
           pixels: m.wantPixels ? r.data : null };
}
