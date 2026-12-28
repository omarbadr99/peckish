/* Day dish renderer: each day is a dish, each meal a colony with rings for protein, fats, carbs and fiber.
   Taken from the Day dish study (Watery material). Dish.show draws a day into a canvas, growing new colonies. */
window.Dish = (() => {
const S = { fill: 'random', metric: 'kcal', pal: 'Petri blue' };
const $ = s => document.querySelector(s);
const TAU = Math.PI * 2;
const RW = 0.9;
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hashS = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = rgbOf(a), B = rgbOf(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const al = (h, a) => 'rgba(' + rgbOf(h).join(',') + ',' + a + ')';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = n => Math.round(n).toLocaleString('en-US');


/* Palettes read from the reference dishes: agar, then rings protein → fats → carbs → fiber, the edge shade and the thread. */
const PALS = [
  { n: 'Petri blue', bg: '#eaf5f8', r: ['#001e78', '#003cc8', '#0a80f0', '#48cff9'], e: '#021449', t: '#0a80f0', d: 2.6 },
  { n: 'Deep teal', bg: '#214343', r: ['#d2e4e2', '#c7bd95', '#19748e', '#9fcca4'], e: '#8a9dc4', t: '#e85832' },
  { n: 'Nightshade', bg: '#141016', r: ['#2b1d18', '#b9a3e6', '#d9cdf2', '#f4f1f8'], e: '#4a3a68', t: '#f4f1f8' },
  { n: 'Pond', bg: '#6cc79a', r: ['#e2f5f8', '#5cc3dc', '#2f8a96', '#7d8a3a'], e: '#245e66', t: '#eef9fb' },
  { n: 'Target', bg: '#2a56c4', r: ['#f4f6f8', '#9bb8c8', '#e9b22c', '#c8281e'], e: '#7a1610', t: '#f4f6f8' },
  { n: 'Amber', bg: '#f0b23a', r: ['#f6efe0', '#d6b87a', '#a8742e', '#5e3a14'], e: '#3e250c', t: '#5e3a14' },
  { n: 'Marigold', bg: '#f39a32', r: ['#7fb8d8', '#f7d9b0', '#ef6a3a', '#d8321e'], e: '#a01e10', t: '#d8321e' },
  { n: 'Lagoon', bg: '#d3eef2', r: ['#e3ea6a', '#50c4de', '#a8d6e0', '#6f7f22'], e: '#4a5a14', t: '#ffffff' },
  { n: 'Cobalt', bg: '#2b6bd8', r: ['#f2c6e8', '#c2349c', '#6a1e7a', '#1c1460'], e: '#120c40', t: '#f6e7a8' },
  { n: 'Violet ink', bg: '#f4f0f7', r: ['#ffffff', '#b58ae0', '#7a3fc4', '#3a1470'], e: '#2a0c5a', t: '#7a3fc4' },
  { n: 'Coral', bg: '#f08778', r: ['#e9f4ef', '#d8bf8c', '#9c8350', '#2f7f6e'], e: '#1d5a4c', t: '#2f7f6e' },
  { n: 'Sunflower', bg: '#f2c32e', r: ['#f4f1ee', '#40c4c0', '#1f4fa8', '#0e1d4a'], e: '#060e2a', t: '#0e1d4a' },
  { n: 'Periwinkle', bg: '#8db4ec', r: ['#2e1f6e', '#7a54d4', '#b9e24a', '#e6f5a8'], e: '#3a2a8a', t: '#7a54d4' },
  { n: 'Midnight bloom', bg: '#0d0f14', r: ['#d6ecfa', '#79c4f2', '#3c97e0', '#1f5cae'], e: '#0e2e5e', t: '#79c4f2' },
  { n: 'Rosé', bg: '#f4a6b8', r: ['#f7e3e6', '#e98f9a', '#c96a48', '#9a4a2c'], e: '#7a3218', t: '#ffffff' },
  { n: 'Teal sun', bg: '#15a08a', r: ['#f2b43a', '#f7e7d6', '#e04f6a', '#6a48d0'], e: '#3a2a8a', t: '#f7e7d6' },
  { n: 'Pistil', bg: '#efc02a', r: ['#f7f3b0', '#b8d84a', '#3d8a3a', '#1d4a24'], e: '#10301a', t: '#1d4a24' },
  { n: 'Blue petal', bg: '#eef6f8', r: ['#ffffff', '#8fd2f2', '#3fb0e6', '#1a6fb8'], e: '#0b3d70', t: '#1a6fb8' },
  { n: 'Sea glass', bg: '#cfece6', r: ['#ffffff', '#f08a7a', '#d8281e', '#7a0e0a'], e: '#5a0806', t: '#c8241c' },
];

const kcal = m => m.p * 4 + m.f * 9 + m.c * 4 + m.b * 2;
/* One palette for every day, picked by name so old saves keep working; d deepens a palette's pigment. */
const palOf = () => PALS.find(p => p.n === S.pal) || PALS[0];
const FILLS = { fills: 0.66, squeezed: 0.97, small: 0.24 };
const FILL_NAMES = { random: 'Day decides', fills: 'Fills it', squeezed: 'Squeezed', small: 'Small' };
function newDay(seed) { const r = rng(seed >>> 0); const fr = r(); return { seed: seed >>> 0, pal: Math.floor(r() * PALS.length), fill: fr < 0.42 ? 'fills' : fr < 0.72 ? 'squeezed' : 'small', jit: (r() - 0.5) * 0.1, meals: [], at: Date.now() }; }

/* Layout: colonies are added in meal order, each one beside the last, then relaxed apart inside the dish. */
function relax(cs, mode, its) {
  const hard = mode !== 'squeezed';
  for (let it = 0; it < its; it++) {
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      const want = (a.R + b.R) * (hard ? 1.05 : 0.985) + (hard ? 0.02 : 0);
      if (d < want) {
        if (d < 1e-6) { dx = Math.cos(i * 7 + j); dy = Math.sin(i * 7 + j); d = 1; }
        const push = (want - d) * 0.5, ux = dx / d, uy = dy / d, wa = (b.R * b.R) / (a.R * a.R + b.R * b.R + 1e-9), wb = 1 - wa;
        a.x -= ux * push * wa * 2; a.y -= uy * push * wa * 2; b.x += ux * push * wb * 2; b.y += uy * push * wb * 2;
      }
    }
    for (const c of cs) { const lim = Math.max(0, RW - c.R * (hard ? 1 : 0.92)), d = Math.hypot(c.x, c.y); if (d > lim) { c.x *= lim / d; c.y *= lim / d; } c.x *= 0.997; c.y *= 0.997; }
  }
}
function layout(day) {
  const ms = day.meals; if (!ms.length) return [];
  const mode = S.fill === 'random' ? day.fill : S.fill;
  const fill = Math.min(0.99, FILLS[mode] * (1 + (S.fill === 'random' ? day.jit : 0)));
  let cs = [];
  for (let k = 0; k < ms.length; k++) {
    const sub = ms.slice(0, k + 1), tot = Math.max(sub.reduce((a, m) => a + kcal(m), 0), day.ref || 0);
    const prev = new Map(cs.map(c => [c.id, c]));
    cs = sub.map((m, i) => {
      const o = prev.get(m.id), c = { id: m.id, m, R: Math.sqrt(fill * kcal(m) / tot) * RW, x: 0, y: 0 };
      if (o) { c.x = o.x; c.y = o.y; } else {
        const r = rng(day.seed + hashS(String(m.id)));
        if (i === 0) { const a = r() * TAU, d = r() * Math.max(0, RW - c.R) * 0.5; c.x = Math.cos(a) * d; c.y = Math.sin(a) * d; }
        else { const p = cs[i - 1] || prev.get(sub[i - 1].id), a = r() * TAU, d = (p.R + c.R) * 1.02; c.x = p.x + Math.cos(a) * d; c.y = p.y + Math.sin(a) * d; }
      }
      return c;
    });
    relax(cs, mode, 260);
  }
  return cs;
}

/* Shape: each colony gets its own wobble, shared by its rings so they stay roughly parallel. */
function shapeOf(seed) {
  const r = rng(seed), h = [], hi = [];
  for (let k = 2; k <= 9; k++) h.push([k, (0.35 + 0.65 * r()) * 0.05 / Math.pow(k, 1.05), r() * TAU]);
  for (let k = 0; k < 5; k++) hi.push([11 + Math.floor(r() * 20), 0.0012 + 0.0028 * r(), r() * TAU]);
  return { h, hi, tex: Math.floor(r() * 1e9) };
}
function wob(s, th, k) {
  let v = 0; for (const [n, a, p] of s.h) v += a * Math.sin(n * th + p + k * 0.4);
  if (k === 3) for (const [n, a, p] of s.hi) v += a * Math.sin(n * th + p);
  return v * (0.5 + 0.17 * k);
}
function bounds(m) {
  const w = S.metric === 'grams' ? [m.p, m.f, m.c, m.b] : [m.p * 4, m.f * 9, m.c * 4, m.b * 2];
  const tot = w.reduce((a, b) => a + b, 0) || 1; let cum = 0;
  return w.map(v => { cum += v / tot; return Math.sqrt(Math.min(1, cum)); });
}

/* Drawing */
function sizeCanvas(cv) { const dpr = Math.min(2.5, window.devicePixelRatio || 1); const w = Math.round(cv.clientWidth * dpr) || 600; if (cv.width !== w) { cv.width = w; cv.height = w; } return w; }
function drawDish2D(cv, day, cols) {
  const W = sizeCanvas(cv), ctx = cv.getContext('2d'), pal = palOf();
  const cx = W / 2, cy = W / 2, Rp = W * 0.455;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, W);
  ctx.save(); ctx.shadowColor = 'rgba(20,15,10,.22)'; ctx.shadowBlur = W * 0.035; ctx.shadowOffsetY = W * 0.016;
  ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, TAU); ctx.fillStyle = pal.bg; ctx.fill(); ctx.restore();
  const g = ctx.createRadialGradient(cx - Rp * 0.25, cy - Rp * 0.3, Rp * 0.05, cx, cy, Rp);
  g.addColorStop(0, mix(pal.bg, '#ffffff', 0.09)); g.addColorStop(0.7, pal.bg); g.addColorStop(1, mix(pal.bg, '#000000', 0.1));
  ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, TAU); ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, Rp * 0.96, 0, TAU); ctx.clip();
  const r = rng(day.seed ^ 0x5bd1e995);
  for (let i = 0; i < 320; i++) { const a = r() * TAU, d = Math.sqrt(r()) * Rp; ctx.fillStyle = al(r() < 0.5 ? '#ffffff' : '#000000', 0.035 * r()); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, W * 0.0018 * (0.5 + r() * 2.5), 0, TAU); ctx.fill(); }
  const live = cols.filter(c => c.R > 0.002);
  threads(ctx, cx, cy, Rp, live, pal, day.seed, 1);
  for (const c of live) colony(ctx, cx, cy, Rp, c, live, pal, c.m, day.seed);
  threads(ctx, cx, cy, Rp, live, pal, day.seed, 0.4);
  for (const c of live) bead(ctx, cx + c.x * Rp, cy + c.y * Rp, Math.min(Rp * 0.045, Math.max(W * 0.006, c.R * Rp * 0.12)));
  ctx.restore();
  glass(ctx, cx, cy, Rp);
}
function threads(ctx, cx, cy, Rp, cols, pal, seed, op) {
  ctx.lineCap = 'round';
  for (let i = 1; i < cols.length; i++) {
    const a = cols[i - 1], b = cols[i], r = rng(seed + i * 977), dx = b.x - a.x, dy = b.y - a.y, off = (r() - 0.5) * 0.5;
    const qx = (a.x + b.x) / 2 - dy * off, qy = (a.y + b.y) / 2 + dx * off;
    const path = () => { ctx.beginPath(); ctx.moveTo(cx + a.x * Rp, cy + a.y * Rp); ctx.quadraticCurveTo(cx + qx * Rp, cy + qy * Rp, cx + b.x * Rp, cy + b.y * Rp); };
    if (op === 1) { path(); ctx.strokeStyle = 'rgba(0,0,0,.14)'; ctx.lineWidth = Rp * 0.014; ctx.stroke(); }
    path(); ctx.strokeStyle = al(pal.t, op === 1 ? 1 : 0.9); ctx.lineWidth = Rp * (op === 1 ? 0.008 : 0.0042); ctx.stroke();
  }
}
function colony(ctx, cx, cy, Rp, c, all, pal, meal, seed) {
  if (!meal) return;
  const N = 200, X = cx + c.x * Rp, Y = cy + c.y * Rp, sh = shapeOf(seed + hashS(String(c.id))), b = bounds(meal);
  const clip = new Float32Array(N), free = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const th = i / N * TAU, ux = Math.cos(th), uy = Math.sin(th), cu = c.x * ux + c.y * uy;
    let t = -cu + Math.sqrt(Math.max(0, cu * cu - (c.x * c.x + c.y * c.y) + 0.935 * 0.935));
    for (const o of all) {
      if (o === c) continue;
      const dx = c.x - o.x, dy = c.y - o.y, ud = ux * dx + uy * dy;
      if (ud < 0) { const tj = -(c.R * c.R - o.R * o.R + dx * dx + dy * dy) / (2 * ud); t = Math.min(t, tj - 0.011); }
    }
    clip[i] = Math.max(0, t); free[i] = c.R * (1 + wob(sh, th, 3));
  }
  const rad = (k, i) => { const th = i / N * TAU; const fr = c.R * b[k] * (1 + wob(sh, th, k)); return Math.max(0, Math.min(fr, clip[i] - c.R * (1 - b[k]) * 0.6)); };
  const path = k => { ctx.beginPath(); for (let i = 0; i <= N; i++) { const ii = i % N, th = ii / N * TAU, rr = rad(k, ii) * Rp; const px = X + Math.cos(th) * rr, py = Y + Math.sin(th) * rr; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.closePath(); };
  const tr = rng(sh.tex), Rpx = c.R * Rp;
  for (let k = 3; k >= 0; k--) {
    const col = pal.r[k], rin = (k ? b[k - 1] : 0) * Rpx, rout = b[k] * Rpx;
    if (rout - rin < 0.4 && k < 3) continue;
    path(k);
    const gr = ctx.createRadialGradient(X, Y, Math.max(0, rin * 0.92), X, Y, Math.max(rin + 1, rout * 1.03));
    gr.addColorStop(0, mix(col, '#ffffff', 0.13)); gr.addColorStop(0.55, col); gr.addColorStop(1, mix(col, '#000000', 0.2));
    ctx.fillStyle = gr; ctx.fill();
    ctx.save(); ctx.clip(); texture(ctx, X, Y, rin, rout, col, k, tr, Rp); ctx.restore();
    path(k);
    if (k === 3) {
      ctx.save(); ctx.clip(); ctx.lineWidth = Math.max(2, Rpx * 0.09); ctx.strokeStyle = al(mix(col, pal.e, 0.6), 0.32); ctx.stroke(); ctx.restore(); path(k);
      ctx.lineWidth = Math.max(0.7, Rp * 0.0035); ctx.strokeStyle = al(mix(pal.r[3], pal.e, 0.6), 0.4); ctx.stroke();
    } else { ctx.lineWidth = Math.max(0.6, Rp * 0.003); ctx.strokeStyle = al(mix(col, '#000000', 0.5), 0.28); ctx.stroke(); }
  }
  /* Fringe: fine hairs where the colony edge grows freely, not where it presses on a neighbour. */
  ctx.lineCap = 'round'; ctx.lineWidth = Math.max(0.5, Rp * 0.0026); ctx.strokeStyle = al(mix(pal.r[3], pal.e, 0.15), 0.28);
  ctx.beginPath();
  for (let i = 0; i < N; i += 1) {
    if (free[i] > clip[i] - 0.004 || tr() < 0.35) continue;
    const th = (i + tr()) / N * TAU, r0 = rad(3, i) * Rp, len = Rpx * (0.012 + tr() * 0.03);
    ctx.moveTo(X + Math.cos(th) * (r0 - len * 0.3), Y + Math.sin(th) * (r0 - len * 0.3)); ctx.lineTo(X + Math.cos(th) * (r0 + len), Y + Math.sin(th) * (r0 + len));
  }
  ctx.stroke();
}
function texture(ctx, X, Y, rin, rout, col, k, r, Rp) {
  const band = Math.max(1, rout - rin), dark = mix(col, '#000000', 0.45), light = mix(col, '#ffffff', 0.5);
  const n = Math.round(30 + rout * 0.5);
  ctx.lineWidth = Math.max(0.4, Rp * 0.0022); ctx.strokeStyle = al(dark, k === 3 ? 0.16 : 0.11); ctx.beginPath();
  for (let i = 0; i < n; i++) { const a = r() * TAU, r0 = rin + band * r() * 0.4, r1 = rout * (1.02 + r() * 0.03); ctx.moveTo(X + Math.cos(a) * r0, Y + Math.sin(a) * r0); ctx.lineTo(X + Math.cos(a) * r1, Y + Math.sin(a) * r1); }
  ctx.stroke();
  const m = Math.round(20 + band * 0.8);
  for (let i = 0; i < m; i++) {
    const a = r() * TAU, d = rin + band * r(), s = band * (0.04 + r() * 0.14);
    ctx.fillStyle = al(r() < 0.5 ? dark : light, 0.035 + r() * 0.04); ctx.beginPath(); ctx.arc(X + Math.cos(a) * d, Y + Math.sin(a) * d, s, 0, TAU); ctx.fill();
  }
  if (k === 0 && rout > 6) {
    ctx.lineWidth = Math.max(0.5, Rp * 0.002);
    for (let i = 0; i < 26; i++) { const a = r() * TAU, d = Math.sqrt(r()) * rout, s = rout * (0.03 + r() * 0.09); ctx.beginPath(); ctx.arc(X + Math.cos(a) * d, Y + Math.sin(a) * d, s, 0, TAU); ctx.fillStyle = al(dark, 0.07); ctx.fill(); ctx.strokeStyle = al(light, 0.3); ctx.stroke(); }
  }
}
function bead(ctx, X, Y, r) {
  ctx.beginPath(); ctx.arc(X + r * 0.12, Y + r * 0.22, r * 1.02, 0, TAU); ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fill();
  const g = ctx.createRadialGradient(X - r * 0.35, Y - r * 0.4, r * 0.08, X, Y, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#f3f0ea'); g.addColorStop(1, '#d6d0c6');
  ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
}
function glass(ctx, cx, cy, Rp) {
  const m = ctx.createRadialGradient(cx, cy, Rp * 0.84, cx, cy, Rp);
  m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.8, 'rgba(0,0,0,.06)'); m.addColorStop(1, 'rgba(0,0,0,.24)');
  ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, TAU); ctx.fillStyle = m; ctx.fill();
  const w = Rp * 0.034, lg = ctx.createLinearGradient(cx - Rp, cy - Rp, cx + Rp, cy + Rp);
  lg.addColorStop(0, 'rgba(255,255,255,.78)'); lg.addColorStop(0.5, 'rgba(255,255,255,.22)'); lg.addColorStop(1, 'rgba(255,255,255,.5)');
  ctx.lineWidth = w; ctx.strokeStyle = lg; ctx.beginPath(); ctx.arc(cx, cy, Rp - w / 2, 0, TAU); ctx.stroke();
  ctx.lineWidth = Math.max(1, Rp * 0.006); ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.arc(cx, cy, Rp - w, 0, TAU); ctx.stroke();
  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = Rp * 0.014; ctx.beginPath(); ctx.arc(cx, cy, Rp * 0.915, Math.PI * 1.08, Math.PI * 1.36); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = Rp * 0.009; ctx.beginPath(); ctx.arc(cx, cy, Rp * 0.915, Math.PI * 0.1, Math.PI * 0.24); ctx.stroke();
  const gl = ctx.createRadialGradient(cx - Rp * 0.45, cy - Rp * 0.5, 0, cx - Rp * 0.45, cy - Rp * 0.5, Rp * 0.95);
  gl.addColorStop(0, 'rgba(255,255,255,.15)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, TAU); ctx.fillStyle = gl; ctx.fill();
}


/* WebGL renderer: every pixel is computed from the materials (pigment density, absorption and scattering over
   agar and a white table, glass refraction, studio light) instead of drawing shapes. Same layout and data. */
const FAMS = [
  ['Dense', [1.0, 1.9, 0.12, 0.08], [0.15, 0.25, 0.1, 0.08], [0.9, 0.35, 0.8, 0.2]],
  ['Watery', [0.7, 0.55, 0.75, 0.6], [0.0, 0.15, 0.0, 0.5], [1.5, 1.2, 1.1, 0.8]],
  ['Crystalline', [1.0, 1.5, 0.04, 0.04], [1.0, 0.35, 0.25, 0.15], [0.7, 0.7, 0.5, 0.3]],
  ['Bleeding', [0.85, 1.0, 0.9, 0.9], [0.1, 0.3, 0.1, 0.25], [1.3, 1.0, 0.7, 0.5]],
  ['Branching', [0.95, 1.3, 0.25, 0.3], [0.2, 0.85, 1.1, 0.15], [1.1, 0.6, 0.6, 0.3]],
];
function material(day) {
  const r = rng((day.seed ^ 0x2545F491) >>> 0); r();
  const f = FAMS.find(x => x[0] === 'Watery');
  const j = v => v.map(x => x * (0.85 + 0.3 * r()));
  return { name: f[0], m1: j(f[1]), m2: j(f[2]), m3: j(f[3]) };
}
const lin = h => rgbOf(h).map(v => Math.pow(v / 255, 2.2));
const FS = `
uniform vec2 uRes; uniform vec3 uBg; uniform vec3 uP[4]; uniform vec3 uEdge; uniform vec3 uThr;
uniform vec4 uC[12]; uniform vec4 uB[12]; uniform int uN;
uniform vec4 uM1; uniform vec4 uM2; uniform vec4 uM3; uniform float uSeed; uniform sampler2D uThread;
const float RPX = 0.455; const float WALLIN = 0.958; const float WALL = 0.935; const float GAP = 0.011; const float PI = 3.14159265;
const vec3 LT = vec3(-0.45, -0.55, 0.70);
const mat2 MR = mat2(1.6, 1.2, -1.2, 1.6);
float h1(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 h2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float gn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*f*(f*(f*6.0-15.0)+10.0);
  float a = dot(h2(i)*2.0-1.0, f); float b = dot(h2(i+vec2(1.0,0.0))*2.0-1.0, f-vec2(1.0,0.0));
  float c = dot(h2(i+vec2(0.0,1.0))*2.0-1.0, f-vec2(0.0,1.0)); float d = dot(h2(i+vec2(1.0,1.0))*2.0-1.0, f-vec2(1.0,1.0));
  return mix(mix(a,b,u.x), mix(c,d,u.x), u.y); }
float fbm(vec2 p){ float s = 0.0; float a = 0.5; for (int i = 0; i < 5; i++){ s += a*gn(p); p = MR*p; a *= 0.5; } return s; }
float fbm3(vec2 p){ float s = 0.0; float a = 0.5; for (int i = 0; i < 3; i++){ s += a*gn(p); p = MR*p; a *= 0.5; } return s; }
float ridged(vec2 p){ float s = 0.0; float a = 0.5; for (int i = 0; i < 4; i++){ s += a*(1.0 - abs(gn(p))*1.8); p = MR*p; a *= 0.5; } return s; }
vec3 vor(vec2 x){ vec2 n = floor(x); vec2 f = fract(x); float F1 = 8.0; float F2 = 8.0; float id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 r = g + h2(n + g) - f; float d = dot(r, r);
    if (d < F1) { F2 = F1; F1 = d; id = h1(n + g + 0.37); } else if (d < F2) { F2 = d; } }
  return vec3(sqrt(F1), sqrt(F2), id); }
float angDist(float a, float b){ return abs(mod(a - b + PI, 2.0*PI) - PI); }
/* Pigment over what is below: Beer-Lambert absorption plus scattering (hiding) that grows with lightness. */
vec3 pigment(vec3 col, vec3 P, float a, float kA, float kS){
  float lum = dot(P, vec3(0.2126, 0.7152, 0.0722));
  col *= exp(log(max(P, vec3(0.0004))) * a * kA * 0.55 * (1.0 - 0.6*lum));
  return mix(col, P, 1.0 - exp(-a * kS * (0.45 + 0.8*lum)));
}
float density(float kf, float fA, float fB, float fH, float st, float cin, float walls, float cellAmt, float gr, float v){
  float d = mix(0.9, 0.2 + 1.4*(mix(fA, fB, kf/3.0) + 0.5), clamp(uM3.y, 0.0, 1.3));
  d *= mix(1.18, 0.78, clamp(v, 0.0, 1.0));
  d *= 1.0 - 0.85*smoothstep(0.1, 0.28, fH + 0.06*kf) * uM2.w;
  d *= 1.0 - uM2.y*0.38*smoothstep(-0.05, 0.45, st*(0.8 + 0.2*kf))*smoothstep(0.15, 0.95, v);
  d *= mix(1.0, (0.4 + 0.95*cin)*(0.8 + 0.55*walls), cellAmt);
  d *= 1.0 + 0.06*gr;
  return max(d, 0.0);
}
vec3 interior(vec2 p, float r, float px, out float ht){
  ht = 0.0;
  float mz = smoothstep(0.82, WALLIN, r);
  vec2 q = p * (1.0 - 0.055*mz*mz);
  float t = 1.0 + 1.7*pow(mz, 2.4) + 0.06*fbm(q*2.2 + uSeed);
  vec3 col = exp(log(max(uBg, vec3(0.003))) * t);
  float kA = uM1.x; float kS = uM1.y;
  for (int i = 0; i < 12; i++) {
    if (i >= uN) break;
    vec4 c = uC[i]; float R = c.z;
    if (R < 0.003) continue;
    vec2 d = q - c.xy; float rr = length(d);
    if (rr > R*(1.3 + 0.7*uM1.w) + 0.02) continue;
    vec2 so = vec2(c.w*1.37 + 11.0, c.w*2.11 + 5.0);
    float cv = h1(vec2(c.w, 7.7));
    vec2 dn = d / R;
    vec2 dw = dn + uM3.x*0.2*vec2(fbm3(dn*1.7 + so), fbm3(dn*1.7 + so + 7.3));
    dw += uM3.x*0.045*vec2(fbm3(dw*5.5 + so*1.7), fbm3(dw*5.5 + so*1.7 + 3.1));
    float rho = length(dw);
    vec2 dir = dw / max(rho, 1e-4);
    float fing = uM2.z*(0.5 + cv);
    float e = fbm3(dir*1.2 + so)*0.16 + gn(dir*4.5 + so*1.9)*0.05 + gn(dir*19.0 + so*2.3)*0.016;
    vec2 u = d / max(rr, 1e-5);
    float cu = dot(c.xy, u);
    float tc = -cu + sqrt(max(0.0, cu*cu - dot(c.xy, c.xy) + WALL*WALL));
    for (int j = 0; j < 12; j++) {
      if (j >= uN) break;
      if (j == i) continue;
      vec4 o = uC[j];
      if (o.z < 0.003) continue;
      vec2 dd = c.xy - o.xy; float ud = dot(u, dd);
      if (ud < 0.0) tc = min(tc, -(R*R - o.z*o.z + dot(dd, dd))/(2.0*ud) - GAP);
    }
    float clipN = max(tc, 0.0)/R; float s = rr/R; float conv = rho/max(s, 1e-3);
    vec4 b = uB[i];
    float wobK = 0.03*(1.0 + 1.5*uM2.z);
    float B0 = min(b.x*(1.0 + 0.6*e + gn(dir*6.0 + so + 1.3)*wobK), (clipN - (1.0-b.x)*0.6)*conv);
    float B1 = min(b.y*(1.0 + 0.75*e + gn(dir*7.5 + so + 2.6)*wobK), (clipN - (1.0-b.y)*0.6)*conv);
    float B2 = min(b.z*(1.0 + 0.9*e + gn(dir*9.0 + so + 3.9)*wobK), (clipN - (1.0-b.z)*0.6)*conv);
    float Bf = 1.0 + e; float Bp = clipN*conv;
    float B3 = min(Bf, Bp);
    B0 = max(B0, 0.0); B1 = max(B1, B0); B2 = max(B2, B1); B3 = max(B3, B2);
    float pressed = 1.0 - smoothstep(-0.01, 0.02, Bp - Bf);
    float pxR = px / R;
    float en = (fbm3(dw*11.0 + so*1.1)*0.07 + gn(dw*38.0 + so)*0.018) * (0.4 + 0.9*uM1.z + 0.5*uM2.z);
    float br = ridged(dw*8.0 + so*0.6);
    float reach = fing*0.32*pow(clamp((br - 0.58)/0.42, 0.0, 1.0), 1.6) * smoothstep(-0.1, 0.25, fbm3(dir*1.8 + so*0.4));
    float soft = uM1.z * smoothstep(-0.25, 0.3, fbm3(dir*2.5 + so*1.3 + 9.0));
    float w = mix(1.2*pxR, 0.09, soft);
    float wOut = mix(mix(1.2*pxR, 0.11, soft), 1.0*pxR, pressed);
    float fA = fbm(dw*3.2 + so); float fB = fbm(dw*7.5 + so + 3.7); float fH = fbm3(dw*5.0 + so*2.9);
    float st = gn(dir*36.0 + dir*rho*3.0 + so);
    vec3 vc = vor(dw*(7.0 + 8.0*cv) + 0.6*vec2(fA, fB) + so);
    float walls = (1.0 - smoothstep(0.015, 0.09 + 0.08*(fB + 0.5), vc.y - vc.x)) * smoothstep(-0.25, 0.25, fA + 0.3*fB);
    float cin = vc.z;
    float gr = gn(q*420.0 + so);
    float pacc = smoothstep(0.84, 1.0, s/max(clipN, 1e-3)) * pressed;
    float cr = mod(floor(cv*4.0), 4.0);
    float lo; float hi; float band; float dens; float acc; float a;
    /* outer ring (fiber): edge may dissolve or stay sharp; pigment pools at the rim and where colonies press */
    lo = B2 + en*0.5; hi = B3 + (1.0 - pressed)*(en + reach);
    acc = exp(-max(0.0, hi - rho)/(0.012 + 0.03*soft)) * uM3.z + pacc*0.8;
    dens = density(3.0, fA, fB, fH, st, cin, walls, uM2.x*(cr == 3.0 ? 1.0 : 0.22), gr, (rho - lo)/max(hi - lo, 1e-3));
    band = smoothstep(lo - w, lo + w, rho) * (1.0 - smoothstep(hi - wOut, hi + wOut, rho));
    a = band*dens*(1.0 + acc);
    col = pigment(col, mix(uP[3], uEdge, clamp(acc*0.5, 0.0, 0.65)), a, kA, kS); ht += a;
    col = pigment(col, uEdge, walls*band*uM2.x*(cr == 3.0 ? 0.3 : 0.0), kA, kS);
    lo = B1 + en*0.45; hi = B2 + en*0.5;
    acc = exp(-max(0.0, hi - rho)/(0.012 + 0.03*soft)) * uM3.z + pacc*0.5;
    dens = density(2.0, fA, fB, fH, st, cin, walls, uM2.x*(cr == 2.0 ? 1.0 : 0.22), gr, (rho - lo)/max(hi - lo, 1e-3));
    band = smoothstep(lo - w, lo + w, rho) * (1.0 - smoothstep(hi - w, hi + w, rho));
    a = band*dens*(1.0 + acc); col = pigment(col, uP[2], a, kA, kS); ht += a;
    col = pigment(col, mix(uP[3], uEdge, 0.4), walls*band*uM2.x*(cr == 2.0 ? 0.3 : 0.0), kA, kS);
    lo = B0 + en*0.4; hi = B1 + en*0.45;
    acc = exp(-max(0.0, hi - rho)/(0.012 + 0.03*soft)) * uM3.z + pacc*0.3;
    dens = density(1.0, fA, fB, fH, st, cin, walls, uM2.x*(cr == 1.0 ? 1.0 : 0.22), gr, (rho - lo)/max(hi - lo, 1e-3));
    band = smoothstep(lo - w, lo + w, rho) * (1.0 - smoothstep(hi - w, hi + w, rho));
    a = band*dens*(1.0 + acc); col = pigment(col, uP[1], a, kA, kS); ht += a;
    col = pigment(col, mix(uP[2], uEdge, 0.3), walls*band*uM2.x*(cr == 1.0 ? 0.3 : 0.0), kA, kS);
    hi = B0 + en*0.4;
    acc = exp(-max(0.0, hi - rho)/(0.012 + 0.03*soft)) * uM3.z;
    dens = density(0.0, fA, fB, fH, st, cin, walls, uM2.x*(cr == 0.0 ? 1.0 : 0.22), gr, rho/max(hi, 1e-3));
    band = 1.0 - smoothstep(hi - w, hi + w, rho);
    a = band*dens*(1.0 + acc); col = pigment(col, uP[0], a, kA, kS); ht += a;
    col = pigment(col, mix(uP[1], uEdge, 0.3), walls*band*uM2.x*(cr == 0.0 ? 0.3 : 0.0), kA, kS);
    /* bleeding into the agar where the edge grows freely */
    float halo = (1.0 - pressed) * uM1.w * 0.5 * exp(-max(0.0, rho - B3)/(0.025 + 0.1*uM1.w)) * smoothstep(B3 - 0.02, B3 + 0.03, rho) * (0.5 + fbm3(dw*4.0 + so*3.3) + 0.5);
    col = pigment(col, uP[3], halo, kA*0.7, kS*0.35);
    /* thin separation line where two reactions meet */
    col *= 1.0 - 0.18*pressed*exp(-pow((s - clipN)/(2.5*pxR + 0.002), 2.0));
  }
  /* threads between meals, as fine filaments that bleed a little */
  vec4 tx = TEX(uThread, vec2(0.5 + q.x*RPX, 0.5 + q.y*RPX));
  float thr = tx.r*(0.65 + 0.7*(fbm3(q*38.0 + uSeed) + 0.5)) + tx.g*(0.15 + 0.45*uM1.w);
  col = pigment(col, uThr, thr, kA, kS); ht += tx.r*0.6;
  /* a few air bubbles caught in the agar */
  vec2 bq = q*22.0 + vec2(uSeed*3.1, uSeed*1.7); vec2 bi = floor(bq); vec2 bf = fract(bq);
  if (h1(bi + 0.5) > 0.972) {
    vec2 bc = 0.3 + 0.4*h2(bi + 2.3); float brad = 0.06 + 0.12*h1(bi + 5.1); float bd = length(bf - bc)/brad;
    col *= 1.0 - 0.22*(smoothstep(1.0, 0.85, bd) - smoothstep(0.85, 0.55, bd));
    col += 0.25*smoothstep(0.55, 0.0, length(bf - bc - vec2(-0.25, -0.3)*brad)/brad)*smoothstep(1.0, 0.9, bd);
  }
  /* the white discs: physical objects with contact shadows and soft light falloff */
  vec3 Ln = normalize(LT);
  for (int i = 0; i < 12; i++) {
    if (i >= uN) break;
    vec4 c = uC[i];
    if (c.z < 0.003) continue;
    float rb = clamp(c.z*0.12, 0.0132, 0.045);
    vec2 db = q - c.xy;
    float ds = length(db - vec2(0.17, 0.24)*rb);
    col *= 1.0 - 0.34*exp(-pow(max(0.0, ds - rb*0.8)/(rb*0.55), 1.25));
    float dist = length(db)/rb;
    if (dist < 1.06) {
      vec2 nd = db / max(length(db), 1e-5);
      vec3 n = normalize(vec3(nd*smoothstep(0.55, 1.0, dist)*1.1, 1.0));
      float dif = max(dot(n, Ln), 0.0);
      vec3 alb = vec3(0.955, 0.948, 0.93) * (0.97 + 0.05*gn(db/rb*7.0 + c.w));
      vec3 bcol = alb*(0.58 + 0.5*dif) + 0.10*pow(max(dot(reflect(-Ln, n), vec3(0.0, 0.0, 1.0)), 0.0), 16.0);
      bcol *= 1.0 - 0.10*smoothstep(0.8, 1.0, dist);
      float ba = 1.0 - smoothstep(1.0 - 1.5*px/rb, 1.0, dist);
      col = mix(col, bcol, ba); ht *= 1.0 - ba;
    }
  }
  /* soft studio light and a reflection of the softbox on the liquid surface */
  col *= 1.0 + 0.04*dot(p, normalize(vec2(-1.0, -1.2)));
  vec2 rp = mat2(cos(0.7), -sin(0.7), sin(0.7), cos(0.7)) * (p - vec2(-0.36, -0.42));
  col += smoothstep(0.46, 0.05, abs(rp.x)) * smoothstep(0.2, 0.0, abs(rp.y)) * 0.028 * (1.0 - mz);
  return col;
}
void main(){
  vec2 cpx = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float Rpx = uRes.x*RPX;
  vec2 p = (cpx - 0.5*uRes)/Rpx;
  float r = length(p); float px = 1.0/Rpx;
  float ht;
  vec3 inn = interior(p, r, px, ht);
  vec2 g = vec2(dFdx(ht), -dFdy(ht)) * Rpx * 0.0035;
  float gl = length(g); if (gl > 0.35) g *= 0.35/gl;
  vec3 n = normalize(vec3(-g, 1.0)); vec3 Ln = normalize(LT);
  inn *= mix(1.0, dot(n, Ln)/Ln.z, 0.4);
  inn += uM3.w*0.12*pow(max(dot(reflect(-Ln, n), vec3(0.0, 0.0, 1.0)), 0.0), 30.0) * step(0.0005, length(g));
  /* glass wall: the agar's deep edge seen through thick glass, refraction lines and uneven reflections */
  vec3 deep = exp(log(max(uBg, vec3(0.003))) * 3.0);
  float x = clamp((r - WALLIN)/(1.0 - WALLIN), 0.0, 1.0);
  vec3 wall = mix(deep, vec3(0.93, 0.945, 0.94), smoothstep(0.15, 0.95, x)) * vec3(0.975, 0.99, 0.985);
  wall *= 1.0 - 0.3*exp(-pow((r - WALLIN - 0.0025)/0.0035, 2.0)) - 0.25*exp(-pow((r - 0.9965)/0.003, 2.0));
  float ang = atan(p.y, p.x);
  float a1 = exp(-pow(angDist(ang, -2.3)/0.5, 2.0)); float a2 = exp(-pow(angDist(ang, 0.85)/0.22, 2.0));
  wall += (a1*0.5 + a2*0.2) * exp(-pow((r - 0.978)/0.008, 2.0));
  wall += (0.12 + 0.35*a1) * exp(-pow((r - 0.99)/0.0025, 2.0));
  vec3 dish = mix(inn, wall, smoothstep(WALLIN - px, WALLIN + px, r));
  float dA = 1.0 - smoothstep(1.0 - px, 1.0 + px, r);
  float sh = (1.0 - smoothstep(0.96, 1.13, length(p - vec2(0.02, 0.035))))*0.11 + exp(-pow((r - 1.0)/0.008, 2.0))*0.07;
  float A = dA + sh*(1.0 - dA);
  vec3 o = dish*dA/max(A, 1e-4);
  FRAG = vec4(pow(clamp(o, 0.0, 1.0), vec3(1.0/2.2)), A);
}`;
function startGL() {
  try {
    const c = document.createElement('canvas'), opts = { preserveDrawingBuffer: true, antialias: false, premultipliedAlpha: false };
    let gl = c.getContext('webgl2', opts), v2 = !!gl;
    if (!gl) { gl = c.getContext('webgl', opts) || c.getContext('experimental-webgl', opts); if (!gl || !gl.getExtension('OES_standard_derivatives')) return null; }
    const pre = v2 ? '#version 300 es\nprecision highp float;\nout vec4 fragColor;\n#define FRAG fragColor\n#define TEX texture\n' : '#extension GL_OES_standard_derivatives : enable\nprecision highp float;\n#define FRAG gl_FragColor\n#define TEX texture2D\n';
    const vs = v2 ? '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}' : 'attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}';
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, pre + FS)); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = {}; ['uRes', 'uBg', 'uP', 'uEdge', 'uThr', 'uC', 'uB', 'uN', 'uM1', 'uM2', 'uM3', 'uSeed', 'uThread'].forEach(n => { u[n] = gl.getUniformLocation(p, n); });
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(u.uThread, 0);
    const tc = document.createElement('canvas'); tc.width = tc.height = 1024;
    c.addEventListener('webglcontextlost', repaint);
    return { c, gl, u, tex, tc, tx: tc.getContext('2d') };
  } catch (e) { console.warn('WebGL renderer unavailable, using the simpler one:', e.message); return null; }
}
/* A phone can take the graphics away while the app is in the background. Start again when that happens (at most every
   3 seconds, with the simpler renderer in between), and draw every dish on screen once more. */
let GL = startGL(), retryAt = 0;
const hadGL = !!GL;
function ready() {
  if (GL && GL.gl.isContextLost()) GL = null;
  if (!GL && hadGL && performance.now() >= retryAt) { retryAt = performance.now() + 3000; GL = startGL(); }
  return !!GL;
}
function repaint() {
  if (document.hidden) { document.addEventListener('visibilitychange', repaint, { once: true }); return; }
  document.querySelectorAll('canvas').forEach(cv => { const s = live.get(cv); if (s) s.again(); });
}
function threadTexture(live, seed) {
  const x = GL.tx, S2 = GL.tc.width, Rp = S2 * 0.455, cx = S2 / 2;
  x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, S2, S2); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
  for (let i = 1; i < live.length; i++) {
    const a = live[i - 1], b = live[i], r = rng(seed + i * 977), dx = b.x - a.x, dy = b.y - a.y, off = (r() - 0.5) * 0.5;
    const qx = (a.x + b.x) / 2 - dy * off, qy = (a.y + b.y) / 2 + dx * off;
    const path = () => { x.beginPath(); x.moveTo(cx + a.x * Rp, cx + a.y * Rp); x.quadraticCurveTo(cx + qx * Rp, cx + qy * Rp, cx + b.x * Rp, cx + b.y * Rp); };
    for (const [w, o] of [[0.04, 0.1], [0.026, 0.14], [0.014, 0.2]]) { path(); x.strokeStyle = 'rgba(0,255,0,' + o + ')'; x.lineWidth = Rp * w; x.stroke(); }
    path(); x.strokeStyle = 'rgb(255,0,0)'; x.lineWidth = Math.max(1, Rp * 0.0055); x.stroke();
  }
  const gl = GL.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, GL.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, GL.tc);
}
function drawDishGL(cv, day, cols, q) {
  const W = sizeCanvas(cv), N = Math.max(64, Math.min(1500, Math.round(W * (q || 1))));
  const { c, gl, u } = GL, pal = palOf(), mat = material(day), live = cols.filter(k => k.R > 0.003 && k.m).slice(0, 12);
  if (c.width !== N) { c.width = N; c.height = N; }
  gl.viewport(0, 0, N, N);
  gl.uniform2f(u.uRes, N, N); gl.uniform3fv(u.uBg, lin(pal.bg)); gl.uniform3fv(u.uP, pal.r.flatMap(lin)); gl.uniform3fv(u.uEdge, lin(pal.e)); gl.uniform3fv(u.uThr, lin(pal.t));
  const C = new Float32Array(48), B = new Float32Array(48);
  live.forEach((k, i) => { C.set([k.x, k.y, k.R, (hashS(day.seed + ':' + k.id) % 997) * 0.731], i * 4); B.set(bounds(k.m), i * 4); });
  gl.uniform4fv(u.uC, C); gl.uniform4fv(u.uB, B); gl.uniform1i(u.uN, live.length);
  gl.uniform4fv(u.uM1, [mat.m1[0] * (pal.d || 1), mat.m1[1], mat.m1[2], mat.m1[3]]); gl.uniform4fv(u.uM2, mat.m2); gl.uniform4fv(u.uM3, mat.m3); gl.uniform1f(u.uSeed, (day.seed % 997) * 0.173);
  threadTexture(live, day.seed);
  const strips = N > 700 ? 4 : 1, sh = Math.ceil(N / strips);
  if (strips > 1) gl.enable(gl.SCISSOR_TEST);
  for (let i = 0; i < strips; i++) { if (strips > 1) gl.scissor(0, i * sh, N, sh); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); }
  gl.disable(gl.SCISSOR_TEST);
  const ctx = cv.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, W); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(c, 0, 0, W, W);
}
const drawDish = (cv, day, cols, q) => (ready() ? drawDishGL(cv, day, cols, q) : drawDish2D(cv, day, cols));

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const live = new WeakMap();
/* Draw a day. With animate, colonies that are new grow from their seed and the others ease to their new size. */
function show(cv, day, pal, opt) {
  opt = opt || {};
  const target = layout(day), prev = live.get(cv);
  if (prev && prev.raf) cancelAnimationFrame(prev.raf);
  const paint = (cols, q) => { S.pal = pal; drawDish(cv, day, cols, q); };
  const again = () => show(cv, day, pal, { q: opt.q });
  if (!prev) cv.addEventListener('contextrestored', () => live.get(cv).again());
  if (!opt.animate || reduce || !prev) { live.set(cv, { cols: target, again }); paint(target, opt.q); return; }
  const from = prev.cols, st = { cols: from, again }, t0 = performance.now();
  live.set(cv, st);
  const tick = now => {
    const p = Math.min(1, (now - t0) / 1100), e = 1 - Math.pow(1 - p, 3);
    const out = target.map(c => { const f = from.find(o => o.id === c.id); return f ? { ...c, x: f.x + (c.x - f.x) * e, y: f.y + (c.y - f.y) * e, R: f.R + (c.R - f.R) * e } : { ...c, R: c.R * e }; });
    for (const f of from) if (!target.some(c => c.id === f.id)) out.push({ ...f, R: f.R * (1 - Math.min(1, p * 1.6)) });
    st.cols = p < 1 ? out : target;
    paint(st.cols, p < 1 ? 0.5 : 1);
    if (p < 1) st.raf = requestAnimationFrame(tick); else st.raf = 0;
  };
  st.raf = requestAnimationFrame(tick);
}
const palette = n => PALS.find(p => p.n === n) || PALS[0];
return { PALS, palette, show, kcal, rng, hashS, mix, rgbOf };
})();
