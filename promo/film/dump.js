/* Exports the app's own layouts, ring sizes, palettes and real meals, so the film uses the same data and rules. */
const fs = require('fs'), vm = require('vm'), R = __dirname + '/../../draft/';
const win = { matchMedia: () => ({ matches: false }) }; win.window = win;
const src = fs.readFileSync(R + 'dish.js', 'utf8').replace('return { PALS, palette', 'return { layout, bounds, material, PALS, palette');
const ctx = vm.createContext({ window: win, console: { warn() {} }, document: { createElement() { throw new Error('no dom'); } }, performance });
vm.runInContext(src, ctx);
for (const f of ['cookbook.js', 'data.js']) vm.runInContext('var window=this.window;' + fs.readFileSync(R + f, 'utf8'), ctx);
const D = win.Dish, B = win.Book, prof = { target: 2100, split: 'balanced' };
const lin = h => D.rgbOf(h).map(v => Math.pow(v / 255, 2.2));
const TAU = Math.PI * 2;
function pack(day, n) {
  const d = { ...day, meals: day.meals.slice(0, n) };
  const cols = D.layout(d).map(c => ({ id: c.id, x: c.x, y: c.y, R: c.R, w: (D.hashS(day.seed + ':' + c.id) % 997) * 0.731, b: D.bounds(c.m), kcal: D.kcal(c.m) }));
  const thr = [];
  for (let i = 1; i < cols.length; i++) { const a = cols[i - 1], b = cols[i], r = D.rng(day.seed + i * 977), dx = b.x - a.x, dy = b.y - a.y, off = (r() - 0.5) * 0.5; thr.push([a.x, a.y, (a.x + b.x) / 2 - dy * off, (a.y + b.y) / 2 + dx * off, b.x, b.y]); }
  return { cols, thr };
}
const meal = id => { const x = B.portion(B.RECIPES[id], prof); return { id, p: x.p, f: x.f, c: x.c, b: x.b, k: x.k }; };
const heroMeals = ['b-shakshuka', 'l-chicken-rice', 's-hummus', 'd-salmon-tray'].map(meal);
const mat = seed => { const m = D.material({ seed }); return { m1: m.m1, m2: m.m2, m3: m.m3, useed: (seed % 997) * 0.173 }; };
const out = { pals: D.PALS.map(p => ({ n: p.n, bg: lin(p.bg), r: p.r.map(lin), e: lin(p.e), t: lin(p.t), d: p.d || 1 })), heroes: {}, month: [] };
for (let s = 1; s <= 60; s++) {
  const day = { seed: s, fill: 'squeezed', jit: 0, ref: 2100, meals: heroMeals };
  out.heroes[s] = { mat: mat(s), steps: [1, 2, 3, 4].map(n => pack(day, n)) };
}
/* A month of real days: meals drawn from the cookbook by slot, portioned for the same target. */
const slot = c => Object.keys(B.RECIPES).filter(k => k.startsWith(c + '-'));
const S = { b: slot('b'), l: slot('l'), s: slot('s'), d: slot('d') };
const r = D.rng(20261227), pick = a => a[Math.floor(r() * a.length)];
for (let i = 0; i < 80; i++) {
  const ids = [pick(S.b), pick(S.l)]; if (r() < 0.8) ids.push(pick(S.s)); ids.push(pick(S.d)); if (r() < 0.22) ids.push(pick(S.s));
  const ms = ids.map((id, k) => ({ ...meal(id), id: id + k })).filter((m, k) => !(k === 1 && r() < 0.08));
  const day = { seed: D.hashS('day' + i) % 100000, fill: 'squeezed', jit: 0, ref: 2100, meals: ms };
  out.month.push({ mat: mat(day.seed), ...pack(day, ms.length), kcal: ms.reduce((a, m) => a + m.k, 0) });
}
fs.writeFileSync(__dirname + '/data.json', JSON.stringify(out));
