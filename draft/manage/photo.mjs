// From a picture to the photo of a meal: finds the round rim of the plate or bowl, cuts the picture a little outside of it, so
// that the whole plate lies under the glass, makes white white, and writes the two files the app shows, large and small.
// photos/finish.py does the same for the photos that come with the app.
/* How much of the photo's width the plate takes up. */
export const PLATE = .9;
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h || w });
const N = 120, COS = Array.from({ length: N }, (_, i) => Math.cos(i / N * 2 * Math.PI)), SIN = Array.from({ length: N }, (_, i) => Math.sin(i / N * 2 * Math.PI));

/* An image that is drawn the right way up, whatever the camera noted. */
export const open = blob => createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(() => new Promise((done, no) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => no(new Error('picture')); i.src = URL.createObjectURL(blob); }));

/* { x, y, r } in pixels of the picture, and s, how clear the rim is: below .55 it isn't one. White is bright and has no colour,
   that is what a plate is and food is not. A circle is a rim if it is brighter just inside of it than just outside. */
export function rim(pic) {
  const S = 256, K = [-3, -2, -1, 0, 1, 2, 3].map(d => Math.exp(-d * d / (2 * .64))), sum = K.reduce((a, b) => a + b), cv = canvas(S), c = cv.getContext('2d', { willReadFrequently: true }), W = Math.min(pic.width, pic.height), ox = (pic.width - W) / 2, oy = (pic.height - W) / 2;
  c.imageSmoothingQuality = 'high'; c.drawImage(pic, ox, oy, W, W, 0, 0, S, S); const px = c.getImageData(0, 0, S, S).data, a = new Float32Array(S * S), t = new Float32Array(S * S), g = new Float32Array(S * S), lim = v => Math.max(0, Math.min(S - 1, v));
  for (let i = 0; i < a.length; i++) { const r = px[i * 4], e = px[i * 4 + 1], b = px[i * 4 + 2]; a[i] = (r + e + b) / 3 - .6 * (Math.max(r, e, b) - Math.min(r, e, b)); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (let d = -3; d <= 3; d++) v += K[d + 3] * a[y * S + lim(x + d)]; t[y * S + x] = v / sum; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (let d = -3; d <= 3; d++) v += K[d + 3] * t[lim(y + d) * S + x]; g[y * S + x] = v / sum; }
  const at = (x, y) => { x = Math.max(0, Math.min(S - 1.001, x)); y = Math.max(0, Math.min(S - 1.001, y)); const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * S + i; return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + S] * (1 - u) + g[k + S + 1] * u) * v; }, inside = (x, y) => x >= 1 && x <= S - 2 && y >= 1 && y <= S - 2;
  const R0 = 95, RN = 45, score = new Float32Array(RN);
  const look = (cx, cy) => {
    let top = 0;
    for (let i = 0; i < RN; i++) {
      const r = R0 + i; let v = 0, n = 0;
      for (let k = 0; k < N; k++) { const x1 = cx + (r - 2) * COS[k], y1 = cy + (r - 2) * SIN[k], x2 = cx + (r + 2) * COS[k], y2 = cy + (r + 2) * SIN[k]; if (!inside(x1, y1) || !inside(x2, y2)) continue; const d = at(x1, y1) - at(x2, y2); v += Math.max(-.35, Math.min(1, d / 14)); n++; }
      score[i] = n / N > .55 ? v / n : -1; if (score[i] > score[top]) top = i;
    }
    /* The hollow of a plate has an edge too: the outermost circle that is nearly as clear is the rim. */
    let j = top; const least = Math.max(.3, score[top] * .8); for (let i = 0; i < RN; i++) if (score[i] >= least) j = i;
    /* The plate stands in the middle, so a circle far from it must be much clearer to count: shadows and bowls have edges too. */
    return { v: score[j] + (R0 + j) * .0015 - Math.hypot(cx - S / 2, cy - S / 2) * .012, x: cx, y: cy, r: R0 + j, s: score[j] };
  };
  let best = null;
  for (const [step, span] of [[6, 24], [2, 4], [1, 1]]) { const x0 = best ? best.x : 128, y0 = best ? best.y : 128; let b = null; for (let x = x0 - span; x <= x0 + span; x += step) for (let y = y0 - span; y <= y0 + span; y += step) { const s = look(x, y); if (!b || s.v > b.v) b = s; } best = b; }
  return { x: ox + best.x * W / S, y: oy + best.y * W / S, r: best.r * W / S, s: best.s };
}
/* Where to cut: at the rim, or in the middle if there is no clear one. */
export function place(pic) {
  const W = Math.min(pic.width, pic.height), b = rim(pic), clear = b.s >= .55, x = clear ? b.x : pic.width / 2, y = clear ? b.y : pic.height / 2, e = W / 128;
  return { clear, x, y, r: Math.min(clear ? b.r / PLATE : W * .5, x + e, y + e, pic.width - x + e, pic.height - y + e) };
}

/* The empty ring of the plate says what white is. Without this a plate can look blue beside the others. The food keeps its own
   colours, and a plate that isn't white stays as it is. Gives the picture back with where to cut it. */
export function daylight(pic) {
  const box = place(pic), S = 128, R = [], B = [], mid = l => l.sort((a, b) => a - b)[l.length >> 1], lim = v => Math.min(1.18, Math.max(.85, v)); if (!box.clear) return { pic, box };
  const d = cut(pic, box, S).getContext('2d').getImageData(0, 0, S, S).data;
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) { const q = Math.hypot(x + .5 - S / 2, y + .5 - S / 2) / (S / 2) / PLATE, hi = Math.max(d[i], d[i + 1], d[i + 2]); if (q > .78 && q < .97 && hi > 90 && (hi - Math.min(d[i], d[i + 1], d[i + 2])) / hi < .3) { R.push(d[i] / d[i + 1]); B.push(d[i + 2] / d[i + 1]); } }
  if (R.length < 300) return { pic, box }; const kr = lim(1.009 / mid(R)), kb = lim(.982 / mid(B)); if (Math.abs(kr - 1) < .01 && Math.abs(kb - 1) < .01) return { pic, box };
  const k = Math.min(1, 1600 / Math.min(pic.width, pic.height)), cv = canvas(Math.round(pic.width * k), Math.round(pic.height * k)), c = cv.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(pic, 0, 0, cv.width, cv.height);
  const im = c.getImageData(0, 0, cv.width, cv.height), a = im.data; for (let i = 0; i < a.length; i += 4) { a[i] *= kr; a[i + 2] *= kb; } c.putImageData(im, 0, 0); return { pic: cv, box: { clear: true, x: box.x * k, y: box.y * k, r: box.r * k } };
}

/* A square cut around a circle. */
export function cut(pic, { x, y, r }, size) {
  const cv = canvas(size), c = cv.getContext('2d'), k = size / (2 * r); c.fillStyle = '#efeae2'; c.fillRect(0, 0, size, size); c.imageSmoothingQuality = 'high';
  c.drawImage(pic, (r - x) * k, (r - y) * k, pic.width * k, pic.height * k); return cv;
}
const save = (cv, type, q) => new Promise(done => cv.toBlob(done, type, q));
/* Not every browser can write WebP. Then it is a JPEG. */
async function file(cv, q) { const b = await save(cv, 'image/webp', q); return b && b.type === 'image/webp' ? b : save(cv, 'image/jpeg', q + .06); }

/* The two files, and a code that is different for every photo, with the number of its tone at the end. */
export async function files(pic, box) {
  const big = cut(pic, box, 640), small = canvas(192), c = small.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(big, 0, 0, 192, 192);
  const l = await Promise.all([file(big, .8), file(small, .8)]), hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await l[0].arrayBuffer()));
  return { big: l[0], small: l[1], shot: [...hash.slice(0, 5)].map(v => v.toString(16).padStart(2, '0')).join('') + window.Globe.tone(c.getImageData(0, 0, 192, 192).data) };
}
export function tone(pic, box) { const cv = cut(pic, box, 64); return window.Globe.tone(cv.getContext('2d').getImageData(0, 0, 64, 64).data); }
