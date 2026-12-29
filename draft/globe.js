/* A meal in a glass ball: a flat colour, the food standing in the middle of the ball, seen through real glass (Snell's law, worked
   out per pixel), one bright window at the top left, its faint echo at the bottom right and a glow of the same colour underneath.
   Globe.paint(canvas, 'salad shrimp avocado', tint, name) · Globe.photo(canvas, 'images/x.jpg', tint) · Globe.TINT[tint] = [glass, ink]
   Globe.SUITS[picture] is the glass that suits a food · Globe.again(…) draws a ball at once if it was drawn before, or says no */
(function () {
  'use strict';
  const TINT = [['#D7EAB2', '#4C7420'], ['#BFE4CC', '#24714C'], ['#FFE59B', '#8A6100'], ['#FBD9BE', '#A24E1C'], ['#EBDACB', '#7F5436'], ['#DCD3F4', '#6248AC'], ['#CBE3F6', '#27669C'], ['#C2E7EA', '#19727B']];
  const SUITS = { avocado: 2, salad: 1, leaves: 0, broccoli: 6, cucumber: 0, peas: 2, kiwi: 5, pepper: 2, olive: 2, egg: 6, pan: 2, cheese: 6, corn: 0, banana: 6, lemon: 7, pineapple: 7, butter: 6, shrimp: 7, sushi: 0, chicken: 0, steak: 6, burger: 6, sandwich: 7, burrito: 0, taco: 6, pizza: 0, flatbread: 0, pancakes: 6, waffle: 7, croissant: 6, bread: 6, cookie: 7, chocolate: 3, coffee: 2, chestnut: 2, peanuts: 6, strawberry: 6, blueberries: 3, cherries: 7, eggplant: 2, cup: 7, milk: 5, rice: 7, noodles: 3, pasta: 7, pot: 2, curry: 7, fish: 2, tomato: 0, carrot: 6, sweetpotato: 7, potato: 6, mushroom: 1, beans: 2, peach: 7, mango: 5, apple: 2, watermelon: 2, orange: 7, honey: 7, coconut: 7, popcorn: 2, custard: 5, cake: 7, cupcake: 7, icecream: 6, jar: 3, tea: 1, dumpling: 1, balls: 1, fries: 6, wheat: 6, ricecake: 7, pretzel: 7 };
  /* Where things stand: x, y and size in ball radii, then the turn. The dish itself comes last but one, small things last. */
  const PLACES = {
    1: [[[0, .02, 1.36, 0]]],
    2: [[[-.5, .2, .8, -.18], [.16, -.02, 1.18, .06]], [[.5, .16, .8, .2], [-.14, -.02, 1.2, -.05]], [[.44, -.34, .74, .24], [-.08, .1, 1.22, -.04]]],
    3: [[[-.54, -.12, .74, -.22], [0, .04, 1.16, .02], [.5, .4, .6, .2]], [[.54, -.16, .72, .24], [-.04, .04, 1.16, -.03], [-.48, .42, .6, -.2]], [[-.46, -.36, .7, -.2], [.1, .08, 1.18, .04], [-.44, .46, .56, -.12]]],
    4: [[[-.58, -.12, .7, -.24], [.54, -.24, .66, .24], [0, .06, 1.1, 0], [.48, .48, .54, .16]], [[.56, -.08, .7, .22], [-.5, -.28, .66, -.22], [0, .06, 1.1, 0], [-.46, .5, .54, -.14]]],
  };
  const load = {}, files = {}, kept = new Map();   /* kept: small balls already drawn, so a list drawn again shows them at once */
  const image = src => files[src] || (files[src] = new Promise(done => { const i = new Image(); i.decoding = 'async'; i.onload = () => done(i); i.onerror = () => { delete files[src]; done(null); }; i.src = src; }));
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const sm = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

  /* What the glass does is the same for every ball of one size, so it is worked out once: where each point looks, how much
     colour the rim swallows and how much light it throws back. */
  function lens(W) {
    if (load[W]) return load[W];
    const R = W / 2, n = 1 / 1.36, at = new Float32Array(W * W * 2), deep = new Float32Array(W * W), light = new Float32Array(W * W), edge = new Uint8ClampedArray(W * W);
    for (let py = 0, i = 0; py < W; py++) for (let px = 0; px < W; px++, i++) {
      const x = (px + .5 - R) / (R - 1), y = (py + .5 - R) / (R - 1), q = x * x + y * y; if (q > 1.03) continue;
      const r = Math.sqrt(q), z = Math.sqrt(Math.max(0, 1 - q)), f = n * z - Math.sqrt(Math.max(0, 1 - n * n * (1 - z * z))), t = -z / (-n + f * z);
      at[i * 2] = Math.min(W - 2, Math.max(0, R + (x + f * x * t) * R - .5)); at[i * 2 + 1] = Math.min(W - 2, Math.max(0, R + (y + f * y * t) * R - .5));
      const lit = (-x * .6 - y * .8) / (r || 1), rim = sm(.7, 1, r); deep[i] = rim * rim * (.3 - .1 * lit);
      let w = sm(.965, .995, Math.hypot(x - .13, y - .175)) * sm(.957, .935, r) * sm(.18, .62, lit) * (.3 + .62 * sm(.8, .95, r));
      w = Math.max(w, sm(.945, .965, Math.hypot(x + .035, y + .05)) * sm(.972, .955, r) * sm(.35, .95, -lit) * .55);
      w = Math.max(w, sm(.972, .982, r) * sm(.998, .988, r) * (.18 + .5 * lit * lit));
      light[i] = Math.max(w, .16 * sm(-.1, .9, -x * .6 - y * .8) * sm(.99, .8, r)); edge[i] = 255 * sm(1, 1 - 3 / R, r);
    }
    return load[W] = { at, deep, light, edge };
  }

  async function draw(canvas, tint, W, fill) {
    const [glass] = TINT[tint] || TINT[7], base = rgb(glass), R = W / 2, turn = canvas._globe = {}, room = document.createElement('canvas'); room.width = room.height = W;
    const c = room.getContext('2d', { willReadFrequently: true }), mix = (k, t) => 'rgb(' + base.map(v => Math.round(v + (t - v) * k)) + ')';
    const g = c.createRadialGradient(W * .62, W * .74, W * .05, R, R, W * .62); g.addColorStop(0, mix(.36, 255)); g.addColorStop(.55, mix(0, 255)); g.addColorStop(1, mix(.15, 40)); c.fillStyle = g; c.fillRect(0, 0, W, W);
    await fill(c, W, R, base); if (canvas._globe !== turn) return null;
    const src = c.getImageData(0, 0, W, W).data, out = c.createImageData(W, W), o = out.data, L = lens(W), sink = base.map(v => 1 - v / 420), W4 = W * 4;
    for (let i = 0, k = 0, n = W * W; i < n; i++, k += 4) {
      const e = L.edge[i]; if (!e) continue;
      const sx = L.at[i * 2], sy = L.at[i * 2 + 1], ix = sx | 0, iy = sy | 0, ax = sx - ix, ay = sy - iy, a = (iy * W + ix) * 4, w = L.light[i], d = L.deep[i];
      for (let j = 0; j < 3; j++) { const v = ((src[a + j] * (1 - ax) + src[a + 4 + j] * ax) * (1 - ay) + (src[a + W4 + j] * (1 - ax) + src[a + W4 + 4 + j] * ax) * ay) * (1 - d * sink[j]); o[k + j] = v + (255 - v) * w; }
      o[k + 3] = e;
    }
    c.putImageData(out, 0, 0); return show(canvas, room);
  }
  function show(canvas, room) { canvas.width = canvas.height = room.width; canvas.getContext('2d').drawImage(room, 0, 0); canvas.classList.add('on'); return room; }
  const keyOf = (art, name) => (/\.jpg$/.test(art) ? art : art + '|' + name);
  function again(canvas, art, tint, name) { const had = kept.get(keyOf(art, name) + '|' + tint + '|' + width(canvas)); if (had) { canvas._globe = {}; show(canvas, had); } return !!had; }
  async function once(canvas, key, tint, fill) {
    const W = width(canvas), id = key + '|' + tint + '|' + W, had = kept.get(id); if (had) { canvas._globe = {}; return !!show(canvas, had); }
    const room = await draw(canvas, tint, W, fill); if (room && W <= 240) { kept.set(id, room); if (kept.size > 90) kept.delete(kept.keys().next().value); }
    return !!room;
  }
  /* Same meal, same picture: its name decides where things stand. */
  const seed = s => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  const width = canvas => { const css = canvas.clientWidth || +canvas.dataset.w || 120, dpr = Math.min(2.5, window.devicePixelRatio || 1); return Math.min(680, Math.max(64, Math.round(css * dpr / 8) * 8)); };

  function paint(canvas, art, tint, name) {
    const [hero, ...rest] = String(art || 'salad').split(' ').slice(0, 4), places = PLACES[1 + rest.length], spot = places[seed(name || art) % places.length], small = rest.length > 1 ? rest.length - 1 : rest.length;
    /* Behind the dish stand all but the last thing; with three or more, the last one lies in front. */
    const row = [...rest.slice(0, small), hero, ...rest.slice(small)];
    return once(canvas, keyOf(art, name), tint, async (c, W, R, base) => {
      const pics = await Promise.all(row.map(a => image('food/' + a + '.webp')));
      row.forEach((a, i) => { if (!pics[i]) return; const [x, y, s, turn] = spot[i], w = s * R; c.save(); c.translate(R + x * R * .74, R + y * R * .74); c.rotate(turn); if ('filter' in c) c.filter = 'saturate(.92) contrast(1.03)'; c.shadowColor = 'rgba(' + base.map(v => Math.round(v * .35)) + ',.4)'; c.shadowBlur = W * .04; c.shadowOffsetY = W * .022; c.imageSmoothingQuality = 'high'; c.drawImage(pics[i], -w / 2, -w / 2, w, w); c.restore(); });
    });
  }
  function photo(canvas, src, tint) {
    return once(canvas, src, tint, async (c, W) => { const p = await image(src); if (!p) return; const s = W * 1.02 / Math.min(p.width, p.height), w = p.width * s, h = p.height * s; c.drawImage(p, (W - w) / 2, (W - h) / 2, w, h); });
  }
  window.Globe = { paint, photo, again, TINT, SUITS };
})();
