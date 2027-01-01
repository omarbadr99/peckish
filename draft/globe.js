/* A meal in a glass ball: its photo, taken straight from above, under clear glass. The glass has no colour and lies flat over the
   food, so the photo keeps every bit of its own. Only the round edge bends and catches the light: a small window at the top left,
   its echo at the bottom right, a thin line all around. Underneath lies a soft grey shadow (.ball in the style sheet).
   Globe.photo(canvas, 'photos/x.webp') draws one, a picture or a canvas will do instead of the address · Globe.again(…) draws a ball
   at once if it was drawn before, or says no · Globe.ready(src) waits for a photo, and says whether there is one ·
   Globe.TONE[n] = [light, ink] are the colours around a meal, the name's first word for one · Globe.tone(pixels) is the number that
   goes with a photo: the colour of the food itself, kept warm and quiet */
(function () {
  'use strict';
  const TONE = [['#E3EBCF', '#56702A'], ['#DDE9D8', '#3E6C48'], ['#FAEBC0', '#87620C'], ['#FAE2CD', '#9B5322'], ['#F0E5D6', '#7B583A'], ['#F0E2DF', '#84495A'], ['#F1ECE3', '#6B5B45'], ['#EFEBE4', '#62594C']];
  const lenses = {}, files = new Map(), kept = new Map();   /* kept: small balls already drawn, so a list drawn again shows them at once */
  const image = src => {
    if (!src) return Promise.resolve(null); if (typeof src !== 'string') return Promise.resolve(src); if (files.has(src)) return files.get(src);
    /* The copy of the app inside Claude can't hold thousands of files. There the photos come many to a sheet, and a script of its own cuts them out. */
    const cut = window.PhotoSheets && window.PhotoSheets(src); if (cut) return cut;
    /* A photo that was made on this device may not be anywhere else yet (edits.js). */
    const got = (async () => { const own = src.includes('api/photo') && window.caches ? await caches.match(src).catch(() => null) : null, at = own ? URL.createObjectURL(await own.blob()) : src; return new Promise(done => { const i = new Image(); i.decoding = 'async'; i.onload = () => done(i); i.onerror = () => { files.delete(src); done(null); }; i.src = at; }); })();
    files.set(src, got); if (files.size > 60) files.delete(files.keys().next().value); return got;
  };
  const sm = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

  /* What the glass does is the same for every ball of one size, so it is worked out once: where each point looks, how much light
     passes there and how much the glass throws back. zoom < 1 comes closer: small balls leave out the table around the plate. */
  function lens(W, zoom) {
    const id = W + '|' + zoom; if (lenses[id]) return lenses[id];
    const R = W / 2, at = new Float32Array(W * W * 2), pass = new Float32Array(W * W), light = new Float32Array(W * W), edge = new Uint8ClampedArray(W * W), thin = Math.max(.012, 2.2 / R);
    for (let py = 0, i = 0; py < W; py++) for (let px = 0; px < W; px++, i++) {
      const x = (px + .5 - R) / (R - 1), y = (py + .5 - R) / (R - 1), r = Math.hypot(x, y); if (r > 1.02) continue;
      const b = sm(.9, 1, r), s = ((1 + .03 * (1 - r * r)) - .075 * b * b * b) * zoom, lit = (-x * .6 - y * .8) / (r || 1);
      at[i * 2] = Math.min(W - 2, Math.max(0, R + x * s * R - .5)); at[i * 2 + 1] = Math.min(W - 2, Math.max(0, R + y * s * R - .5));
      pass[i] = 1 - .16 * sm(.93, 1, r) * (.75 - .25 * lit) - .06 * sm(.945, .96, r) * sm(.985, .968, r);
      let w = sm(.905, .925, r) * sm(.962, .944, r) * sm(.66, .94, lit) * .95;                      /* the window, at the top left */
      w = Math.max(w, sm(.925, .938, r) * sm(.96, .948, r) * sm(.8, .97, -lit) * .7);               /* its echo, at the bottom right */
      w = Math.max(w, sm(1 - 2 * thin, 1 - 1.3 * thin, r) * sm(1, 1 - .7 * thin, r) * (.28 + .5 * lit * lit));   /* light along the very edge */
      light[i] = w; edge[i] = 255 * sm(1, 1 - 3 / R, r);
    }
    return lenses[id] = { at, pass, light, edge };
  }

  async function draw(canvas, src, W, zoom) {
    const turn = canvas._globe = {}, pic = await image(src); if (canvas._globe !== turn) return null;
    const room = document.createElement('canvas'), R = W / 2; room.width = room.height = W; const c = room.getContext('2d', { willReadFrequently: true });
    /* Without its photo a ball is plain glass. */
    const g = c.createRadialGradient(W * .62, W * .74, W * .05, R, R, W * .62); g.addColorStop(0, '#FDFCFA'); g.addColorStop(.6, '#F7F5F1'); g.addColorStop(1, '#ECE9E3'); c.fillStyle = g; c.fillRect(0, 0, W, W);
    if (pic) { const s = W * 1.01 / Math.min(pic.width, pic.height), w = pic.width * s, h = pic.height * s; c.imageSmoothingQuality = 'high'; c.drawImage(pic, (W - w) / 2, (W - h) / 2, w, h); }
    const px = c.getImageData(0, 0, W, W).data, out = c.createImageData(W, W), o = out.data, L = lens(W, zoom), W4 = W * 4;
    for (let i = 0, k = 0, n = W * W; i < n; i++, k += 4) {
      const e = L.edge[i]; if (!e) continue;
      const sx = L.at[i * 2], sy = L.at[i * 2 + 1], ix = sx | 0, iy = sy | 0, ax = sx - ix, ay = sy - iy, a = (iy * W + ix) * 4, w = L.light[i], t = L.pass[i];
      for (let j = 0; j < 3; j++) { const v = ((px[a + j] * (1 - ax) + px[a + 4 + j] * ax) * (1 - ay) + (px[a + W4 + j] * (1 - ax) + px[a + W4 + 4 + j] * ax) * ay) * t; o[k + j] = v + (255 - v) * w; }
      o[k + 3] = e;
    }
    c.putImageData(out, 0, 0); show(canvas, room); return pic ? room : null;
  }
  function show(canvas, room) { canvas.width = canvas.height = room.width; canvas.getContext('2d').drawImage(room, 0, 0); canvas.classList.add('on'); }
  const size = canvas => { const css = canvas.clientWidth || +canvas.dataset.w || 120, dpr = Math.min(3, window.devicePixelRatio || 1); return [Math.min(680, Math.max(64, Math.round(css * dpr / 8) * 8)), css < 90 ? .9 : 1]; };
  const keyOf = (src, [W, zoom]) => src + '|' + W + '|' + zoom;
  function again(canvas, src) { if (typeof src !== 'string') return false; const had = kept.get(keyOf(src, size(canvas))); if (had) { canvas._globe = {}; show(canvas, had); } return !!had; }
  async function photo(canvas, src) {
    if (again(canvas, src)) return true;
    const z = size(canvas), room = await draw(canvas, src, ...z);
    if (room && z[0] <= 240 && typeof src === 'string') { kept.set(keyOf(src, z), room); if (kept.size > 90) kept.delete(kept.keys().next().value); }
    return !!room;
  }

  /* What colour the food has. pixels are RGBA values, square. Greens stay green, everything else ends up warm: no blue next to food. */
  function tone(px) {
    const W = Math.round(Math.sqrt(px.length / 4)), sum = new Array(8).fill(0); let all = 0;
    for (let y = 0; y < W; y += 2) for (let x = 0; x < W; x += 2) {
      if (Math.hypot(x / W - .5, y / W - .5) > .34) continue; const i = (y * W + x) * 4, r = px[i], g = px[i + 1], b = px[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo; all++; if (d < 34 || hi < 40) continue;
      const h = (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60, n = h > 295 || h < 4 ? 5 : h < 24 ? 3 : h < 40 ? (hi > 170 && d > 90 ? 2 : 4) : h < 60 ? (hi > 150 ? 2 : 4) : h < 95 ? 0 : h < 170 ? 1 : 5; sum[n] += d;
    }
    const top = sum.indexOf(Math.max(...sum)); return sum[top] > all * 6 ? top : 6;
  }
  window.Globe = { photo, again, tone, TONE, ready: src => image(src).then(Boolean) };
})();
