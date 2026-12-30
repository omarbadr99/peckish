/* A meal in a glass ball: its photo, taken straight from above, seen through coloured glass (Snell's law, worked out per pixel).
   The rim of the plate meets the rim of the ball. The glass is clear in the middle, so the food keeps its own colours, and gets
   deeper towards the edge. One bright window at the top left, its faint echo at the bottom right, a glow of the colour underneath.
   Globe.photo(canvas, 'photos/x.webp', tint), or a picture or canvas instead of the address · Globe.again(…) draws a ball at once if it was drawn before, or says no ·
   Globe.ready(src) waits for a photo, and says whether there is one ·
   Globe.TINT[tint] = [glass, ink] · Globe.suit(pixels, name) is the tint that goes with a photo */
(function () {
  'use strict';
  const TINT = [['#D7EAB2', '#4C7420'], ['#BFE4CC', '#24714C'], ['#FFE59B', '#8A6100'], ['#FBD9BE', '#A24E1C'], ['#EBDACB', '#7F5436'], ['#DCD3F4', '#6248AC'], ['#CBE3F6', '#27669C'], ['#C2E7EA', '#19727B']];
  const lenses = {}, files = new Map(), kept = new Map();   /* kept: small balls already drawn, so a list drawn again shows them at once */
  const image = src => {
    if (!src) return Promise.resolve(null); if (typeof src !== 'string') return Promise.resolve(src); if (files.has(src)) return files.get(src);
    /* The copy of the app inside Claude can't hold thousands of files. There the photos come many to a sheet, and a script of its own cuts them out. */
    const cut = window.PhotoSheets && window.PhotoSheets(src); if (cut) return cut;
    /* A photo that was made on this device may not be anywhere else yet (edits.js). */
    const got = (async () => { const own = src.includes('api/photo') && window.caches ? await caches.match(src).catch(() => null) : null, at = own ? URL.createObjectURL(await own.blob()) : src; return new Promise(done => { const i = new Image(); i.decoding = 'async'; i.onload = () => done(i); i.onerror = () => { files.delete(src); done(null); }; i.src = at; }); })();
    files.set(src, got); if (files.size > 60) files.delete(files.keys().next().value); return got;
  };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const sm = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

  /* What the glass does is the same for every ball of one size, so it is worked out once: where each point looks, how much
     colour the glass has there and how much light it throws back. */
  function lens(W) {
    if (lenses[W]) return lenses[W];
    const R = W / 2, n = 1 / 1.36, at = new Float32Array(W * W * 2), deep = new Float32Array(W * W), light = new Float32Array(W * W), edge = new Uint8ClampedArray(W * W);
    for (let py = 0, i = 0; py < W; py++) for (let px = 0; px < W; px++, i++) {
      const x = (px + .5 - R) / (R - 1), y = (py + .5 - R) / (R - 1), q = x * x + y * y; if (q > 1.03) continue;
      const r = Math.sqrt(q), z = Math.sqrt(Math.max(0, 1 - q)), f = n * z - Math.sqrt(Math.max(0, 1 - n * n * (1 - z * z))), t = -z / (-n + f * z);
      at[i * 2] = Math.min(W - 2, Math.max(0, R + (x + f * x * t) * R - .5)); at[i * 2 + 1] = Math.min(W - 2, Math.max(0, R + (y + f * y * t) * R - .5));
      const lit = (-x * .6 - y * .8) / (r || 1), rim = sm(.7, 1, r), body = sm(.42, 1, r);
      deep[i] = Math.min(.96, .12 + .7 * body * body * (1 + .22 * (x * .5 + y * .8)) + rim * rim * (.34 - .12 * lit));
      let w = sm(.965, .995, Math.hypot(x - .13, y - .175)) * sm(.957, .935, r) * sm(.18, .62, lit) * (.36 + .62 * sm(.8, .95, r));
      w = Math.max(w, sm(.945, .965, Math.hypot(x + .035, y + .05)) * sm(.972, .955, r) * sm(.35, .95, -lit) * .55);
      w = Math.max(w, sm(.972, .982, r) * sm(.998, .988, r) * (.18 + .5 * lit * lit));
      light[i] = Math.max(w, .15 * sm(-.1, .9, -x * .6 - y * .8) * sm(.99, .8, r)); edge[i] = 255 * sm(1, 1 - 3 / R, r);
    }
    return lenses[W] = { at, deep, light, edge };
  }

  async function draw(canvas, src, tint, W) {
    const [glass, ink] = TINT[tint] || TINT[7], base = rgb(glass), dark = rgb(ink), R = W / 2, turn = canvas._globe = {}, pic = await image(src); if (canvas._globe !== turn) return null;
    const room = document.createElement('canvas'); room.width = room.height = W; const c = room.getContext('2d', { willReadFrequently: true });
    /* Without its photo a ball is plain glass. */
    const mix = (k, t) => 'rgb(' + base.map(v => Math.round(v + (t - v) * k)) + ')', g = c.createRadialGradient(W * .62, W * .74, W * .05, R, R, W * .62); g.addColorStop(0, mix(.5, 255)); g.addColorStop(.6, mix(.2, 255)); g.addColorStop(1, mix(0, 255)); c.fillStyle = g; c.fillRect(0, 0, W, W);
    if (pic) { const s = W * 1.01 / Math.min(pic.width, pic.height), w = pic.width * s, h = pic.height * s; c.imageSmoothingQuality = 'high'; c.drawImage(pic, (W - w) / 2, (W - h) / 2, w, h); }
    /* What the glass lets through, for each of the three colours: a little of its own shade everywhere, more of its ink at the rim. */
    const px = c.getImageData(0, 0, W, W).data, out = c.createImageData(W, W), o = out.data, L = lens(W), sink = base.map((v, j) => 1.5 - 1.42 * v / 255 + .1 * (1 - dark[j] / 255)), W4 = W * 4;
    for (let i = 0, k = 0, n = W * W; i < n; i++, k += 4) {
      const e = L.edge[i]; if (!e) continue;
      const sx = L.at[i * 2], sy = L.at[i * 2 + 1], ix = sx | 0, iy = sy | 0, ax = sx - ix, ay = sy - iy, a = (iy * W + ix) * 4, w = L.light[i], d = L.deep[i];
      for (let j = 0; j < 3; j++) { const v = ((px[a + j] * (1 - ax) + px[a + 4 + j] * ax) * (1 - ay) + (px[a + W4 + j] * (1 - ax) + px[a + W4 + 4 + j] * ax) * ay) * (1 - d * sink[j]); o[k + j] = v + (255 - v) * w; }
      o[k + 3] = e;
    }
    c.putImageData(out, 0, 0); show(canvas, room); return pic ? room : null;
  }
  function show(canvas, room) { canvas.width = canvas.height = room.width; canvas.getContext('2d').drawImage(room, 0, 0); canvas.classList.add('on'); }
  const width = canvas => { const css = canvas.clientWidth || +canvas.dataset.w || 120, dpr = Math.min(3, window.devicePixelRatio || 1); return Math.min(680, Math.max(64, Math.round(css * dpr / 8) * 8)); };
  const keyOf = (canvas, src, tint) => src + '|' + tint + '|' + width(canvas);
  function again(canvas, src, tint) { if (typeof src !== 'string') return false; const had = kept.get(keyOf(canvas, src, tint)); if (had) { canvas._globe = {}; show(canvas, had); } return !!had; }
  async function photo(canvas, src, tint) {
    if (again(canvas, src, tint)) return true;
    const id = keyOf(canvas, src, tint), W = width(canvas), room = await draw(canvas, src, tint, W);
    if (room && W <= 240 && typeof src === 'string') { kept.set(id, room); if (kept.size > 90) kept.delete(kept.keys().next().value); }
    return !!room;
  }

  /* The glass that suits a photo: a colour the food doesn't have itself. pixels are RGBA values, square, the name decides among
     the ones that go equally well, so that a week of brown dishes still has balls of many colours. */
  const GOES = { red: [1, 7, 6, 0], brown: [2, 6, 0, 5, 7, 1, 3], yellow: [6, 5, 7, 1], green: [2, 1, 3, 7, 5], blue: [3, 2, 4], pale: [6, 1, 5, 3, 7, 2, 0] };
  function suit(px, name) {
    const W = Math.round(Math.sqrt(px.length / 4)), sum = {}; let all = 0;
    for (let y = 0; y < W; y += 2) for (let x = 0; x < W; x += 2) {
      if (Math.hypot(x / W - .5, y / W - .5) > .36) continue; const i = (y * W + x) * 4, r = px[i], g = px[i + 1], b = px[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo; all++; if (d < 34 || hi < 40) continue;
      const h = (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60, is = h < 14 || h > 330 ? 'red' : h < 40 ? 'brown' : h < 64 ? 'yellow' : h < 170 ? 'green' : 'blue'; sum[is] = (sum[is] || 0) + d;
    }
    const top = Object.keys(sum).sort((a, b) => sum[b] - sum[a])[0], list = GOES[top && sum[top] > all * 6 ? top : 'pale']; let h = 7; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return list[((h ^ h >>> 7) >>> 0) % list.length];
  }
  window.Globe = { photo, again, suit, TINT, ready: src => image(src).then(Boolean) };
})();
