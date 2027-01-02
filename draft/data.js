/* Peckish recipe book: portions sized per person from the cookbook (cookbook.js, built from cookbook/*.json). */
window.Book = (() => {
const MEAL = { b: 'Breakfast', l: 'Lunch', d: 'Dinner', s: 'Snack' };
const MAINS = ['b', 'l', 'd'];
const SLOTS = ['b', 'l', 'd', 's'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PEOPLE = { ruba: 'Ruba', omar: 'Omar' };
const other = p => (p === 'omar' ? 'ruba' : 'omar');

const PROTEINS = [
  { id: 'chicken', n: 'Chicken', e: '🍗' }, { id: 'beef', n: 'Beef', e: '🥩' },
  { id: 'fish', n: 'Fish', e: '🐟' }, { id: 'shrimp', n: 'Shrimp', e: '🍤' },
  { id: 'eggs', n: 'Eggs', e: '🥚' }, { id: 'dairy', n: 'Dairy', e: '🧀' },
  { id: 'plant', n: 'Plant', e: '🫘' },
];
const BREADS = [
  { id: 'sourdough', s: 'Sourdough', full: '1 large slice (50g) sourdough' },
  { id: 'franje', s: 'Franje', full: '1 small (45g) franje, stuffing removed' },
  { id: 'bun', s: 'Burger bun', full: '1 (50g) burger bun, stuffing removed' },
  { id: 'prunelle', s: 'Prunelle bun', full: '1 prunelle bun, all stuffing removed from both halves' },
  { id: 'baguette', s: 'Baguette', full: '1 side (50g) baguette' },
  { id: 'tannour', s: 'Tannour oat', full: '1 tannour oat' },
];
const AISLES = [['meat', 'Meat & fish'], ['dairy', 'Dairy & eggs'], ['veg', 'Fruit & veg'], ['bread', 'Bread'], ['pantry', 'Pantry']];
const SHOP_SLOTS = ['Sat morning', 'Sat evening', 'Sun morning', 'Order online'];
const ACTIVITY = [
  { id: 'low', n: 'Mostly sitting', sub: 'Desk days, short walks' },
  { id: 'light', n: 'Lightly active', sub: 'On my feet, some walks' },
  { id: 'moderate', n: 'Active', sub: 'Workouts 3 to 4 times a week' },
  { id: 'high', n: 'Very active', sub: 'Training most days' },
];
const SPLITS = [
  { id: 'balanced', n: 'Balanced', b: .25, l: .35, d: .30, s: .10 },
  { id: 'lunch', n: 'Bigger lunch', b: .20, l: .40, d: .30, s: .10 },
  { id: 'dinner', n: 'Bigger dinner', b: .20, l: .30, d: .40, s: .10 },
];
const RATE_TAGS = ['Filling', 'Too dry', 'Loved it', 'Again soon', 'Never again'];

/* Ingredients and recipes come from the cookbook (cookbook/*.json, built into cookbook.js).
   Here they become per-unit values: k kcal, p protein, f fat, c carbs (total), b fiber, for one of the recipe's units. */
const CB = window.COOKBOOK || { ingredients: [], recipes: [] };
const ING = {};
CB.ingredients.forEach(g => {
  const gpu = g.unit === 'g' ? 1 : (g.units && g.units[g.unit] != null ? g.units[g.unit] : (g.unit === 'ml' ? 1 : 0));
  const per = x => (g.per100[x] || 0) * gpu / 100;
  ING[g.id] = { id: g.id, n: g.name, e: g.emoji, aisle: g.aisle, u: g.unit === 'pinch' ? '' : g.unit, grp: g.group,
    k: per('kcal'), p: per('protein'), f: per('fat'), c: per('carbs'), b: per('fiber'),
    whole: g.whole ? 1 : 0, staple: g.staple ? 1 : 0, herb: g.herb ? 1 : 0, buy: g.buyFactor, cooked: g.basis === 'cooked' ? 1 : 0, state: /^(raw|cooked|dry|drained)$/.test(g.basis) ? g.basis : '' };
});

/* Recipes. Roles: P protein and C carb scale per person, V vegetables, F fat, X extras stay fixed,
   S seasoning goes in after Rhea's portion. A step marked rhea is where her portion comes out. What the family changed is in
   edits.js, and anew() takes it in while the app is open. off: taken out, still there for a plan that has it but offered nowhere. */
const RECIPES = {}, E = window.Edits || { recipes: l => l, off: () => false }, known = r => r.ingredients.every(l => ING[l.ing] || (l.ing === 'ALT' && r.alts && ING[r.alts[0]]));
function anew() {
 Object.keys(RECIPES).forEach(id => { delete RECIPES[id]; });
 E.recipes(CB.recipes).filter(known).forEach(r => {
  RECIPES[r.id] = { off: E.off(r.id) ? 1 : 0,
    id: r.id, n: r.name, s: r.short, m: r.slot, p: r.protein, dish: r.dish, t: r.minutes, fill: r.fill, e: r.emoji,
    bread: r.bread ? 1 : 0, sweet: r.sweet ? 1 : 0, alts: r.alts,
    i: r.ingredients.map(l => ({ id: l.ing, a: l.qty, role: l.role })),
    steps: r.steps.map(s => s.rhea ? '@rhea' : s.text + (s.min ? '|' + s.min : '')),
    rhea: r.rhea ? [r.rhea.level, r.rhea.text, r.rhea.texture] : null,
    uc: r.uc ? [r.uc.kind, r.uc.text] : null,
    quick: r.quick ? [r.quick.name, r.quick.minutes, r.quick.text] : null,
  };
 });
}
anew();

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const splitOf = prof => SPLITS.find(x => x.id === prof.split) || SPLITS[0];
/* What somebody has for one meal, calories and protein: their own numbers for it, if they set some. What the day has left after those
   is shared by the other meals, the way the day splits. */
function mealGoal(prof, m) {
  const own = prof.meals || {}, split = splitOf(prof); if (own[m]) return { k: own[m].k, p: own[m].p };
  const part = split[m] / SLOTS.reduce((a, s) => a + (own[s] ? 0 : split[s]), 0), left = (day, n) => Math.max(0, day - SLOTS.reduce((a, s) => a + (own[s] ? own[s][n] : 0), 0));
  return { k: Math.round(left(prof.target, 'k') * part / 5) * 5, p: Math.round(left(prof.protein || 0, 'p') * part) };
}
const mealTarget = (prof, m) => mealGoal(prof, m).k;
function roundAmt(g, a) {
  if (a <= 0) return 0;
  if (g.u === 'g' || g.u === 'ml') { const st = a < 60 ? 5 : 10; return Math.max(st, Math.round(a / st) * st); }
  if (g.whole) return Math.max(1, Math.round(a));
  return Math.max(.5, Math.round(a * 2) / 2);
}
function lines(recipe) {
  return recipe.i.map(l => {
    const id = l.id === 'ALT' ? recipe.alts[0] : l.id, g = ING[id];
    return { id, n: id === 'bread' ? BREADS[0].s : g.n, u: g.u, a: l.a, role: l.role, g };
  });
}
/* One cook, sized per person: protein and carb lines scale to the person's meal target, the rest stays fixed.
   A baby's portion is a quarter of the plain parts, taken out before seasoning, fat and extras. */
function portion(recipe, prof, factor) {
  const ls = lines(recipe);
  let fx = 1, target = 0;
  if (!prof.baby) {
    let fixed = 0, scal = 0;
    ls.forEach(l => { const k = l.a * l.g.k; if (l.role === 'P' || l.role === 'C') scal += k; else fixed += k; });
    target = mealTarget(prof, recipe.m) * (factor || 1);
    fx = scal > 0 ? clamp((target - fixed) / scal, .5, 4.5) : 1;
  }
  const sum = { k: 0, p: 0, f: 0, c: 0, b: 0 };
  const items = ls.filter(l => !prof.baby || l.role === 'P' || l.role === 'C' || l.role === 'V').map(l => {
    const amt = prof.baby ? roundAmt(l.g, l.a * .25) : (l.role === 'P' || l.role === 'C' ? roundAmt(l.g, l.a * fx) : l.a);
    ['k', 'p', 'f', 'c', 'b'].forEach(x => { sum[x] += amt * l.g[x]; });
    return Object.assign({}, l, { amt });
  });
  const r1 = v => Math.round(v);
  return { items, k: Math.round(sum.k / 5) * 5, p: r1(sum.p), f: r1(sum.f), c: r1(Math.max(0, sum.c - sum.b)), b: r1(sum.b), target: Math.round(target) };
}
/* A number the way a recipe says it: to the nearest quarter or third. */
const PART = [[0, ''], [.25, '¼'], [1 / 3, '⅓'], [.5, '½'], [2 / 3, '⅔'], [.75, '¾'], [1, '']];
function fmtNum(a) { const w = Math.floor(a + 1e-6), f = a - w, to = PART.reduce((x, y) => (Math.abs(y[0] - f) < Math.abs(x[0] - f) ? y : x)), n = w + (to[0] === 1 ? 1 : 0); return (n ? String(n) : '') + to[1] || (a > .05 ? '⅛' : '0'); }
function fmtAmt(a, u) {
  if (!a) return u === 'bunch' ? 'a little' : 'to taste';
  if (u === 'g' || u === 'ml') return Math.max(1, Math.round(a)) + ' ' + u;
  if (u === 'pc') return fmtNum(a);
  if (u === 'clove') return fmtNum(a) + (a > 1 ? ' cloves' : ' clove');
  return fmtNum(a) + ' ' + u;
}
/* Simple meals for a baby, for slots the family recipe can't cover. Macros in grams; carbs exclude fiber. */
const BABY = [
  { n: 'Oats with mashed banana', k: 150, p: 4, f: 3, c: 25, b: 3 }, { n: 'Plain yogurt and soft pear', k: 110, p: 5, f: 4, c: 13, b: 2 },
  { n: 'Avocado on a soft toast strip', k: 140, p: 3, f: 9, c: 11, b: 4 }, { n: 'Steamed sweet potato and lentils', k: 130, p: 5, f: 1, c: 22, b: 4 },
  { n: 'Scrambled egg and soft bread', k: 150, p: 8, f: 8, c: 10, b: 1 }, { n: 'Mashed banana', k: 90, p: 1, f: 0, c: 21, b: 2 },
];
return { MEAL, SLOTS, SPLITS, PROTEINS, BREADS, ING, RECIPES, anew, BABY, portion, mealGoal, mealTarget, fmtAmt, fmtNum };
})();
