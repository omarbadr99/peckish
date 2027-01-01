// What makes a meal of the collection: its numbers, worked out from the ingredient lines where a recipe leaves them out, which
// foods are in it, and its row, the form in which the app gets it. cookbook/meals.mjs builds the collection with this, the page to
// manage meals (manage.js) uses it while someone types, and the server (api/meals.mjs) to check what it is sent.
import { readLine, unknown } from './foods.mjs';

export const FILL = ['Low', 'Medium', 'High'];

/* What people look for or avoid. The bit of an entry is its place in this list, so only ever add at the end. */
export const FIND = [
  ['Eggs', /^egg/], ['Dairy', /milk$|yog$|greek$|laban|kishek|cottage|shanklish|cream|halloumi|mozz|feta|akkawi|kashkawan|parmesan|goatcheese|emmental|^cheese|ashta|butter$|whipped|icecream|labneh/],
  ['Cheese', /halloumi|mozz|feta|akkawi|kashkawan|parmesan|goatcheese|emmental|^cheese|creamcheese|lightcream|cottage|shanklish/], ['Chicken', /chicken|escalope|thigh|shawarma/], ['Beef', /kafta|patty|meatballs|steak|lamb|mince|soujouk|beefbacon|kebbeh/],
  ['Fish', /salmon|tuna|^fish/], ['Shrimp', /shrimp|crab/], ['Nuts', /peanutbutter|almonds|walnuts|cashews|^nuts/], ['Mushrooms', /mushroom|truffle/], ['Bread', /bread|toast|painmie|sourdough|^bun|tortilla|wrap|tacoshell|croutons/],
  ['Rice', /rice(?!vinegar)|kabsa/], ['Pasta', /pasta|noodle|gnocchi|lasagna/], ['Spicy', /sriracha|hotsauce|buffalo|jalapeno|sweetchili/], ['Sweetener', /^$/], ['Protein powder', /proteinpowder/], ['Turkey', /turkey/],
  ['Avocado', /avocado|guacamole/], ['Beans', /beans$|chickpeas|lentil|lupini|foul|edamame|hummus|peas/], ['Potato', /potato|fries/], ['Oats', /oat|granola|weetabix/], ['Fruit', /banana|berry|berries|mango|pineapple|peach|apple|kiwi|papaya|melon|cherries|pomegranate|dates|fruit|orange/],
  ['Yoghurt', /yog$|greek$|laban|labneh|fullgreek/], ['Tuna', /^tuna/], ['Salmon', /salmon/], ['Chocolate', /choc|cocoa|nutella/], ['Tomato', /tomato/], ['Onion', /onion/], ['Garlic', /garlic|toum/]];
const SAYS = { Beef: /\blahmeh\b|with meat/i, Spicy: /\bchil(?:l)?i\b|spicy|cayenne|hot sauce|sriracha|jalape|buffalo|harissa/i, Sweetener: /sweetener|stevia|canderel|sugar-free|no-added-sugar|zero-calorie/i, 'Protein powder': /protein powder|whey/i };

/* A meal with one of these in it isn't vegetarian, whatever its label says. Neither is jello, which is made with gelatine. */
const MEATS = ['Chicken', 'Beef', 'Fish', 'Shrimp', 'Turkey', 'Tuna', 'Salmon'].reduce((a, x) => a | 1 << FIND.findIndex(f => f[0] === x), 0), GELATINE = /\bjell?o\b|gelatin/i;

/* "Choose one": only the first line under it counts. */
const one = t => /choose (?:one|only one)|pick one|one of/i.test(t);
/* The ingredient lines of a meal, read: m = { ingredients: [[title, [lines]]], serves }. For one portion. */
export function readMeal(m) {
  const sum = { k: 0, p: 0, f: 0, c: 0, b: 0 }, rows = [];
  for (const [title, lines] of m.ingredients) for (const l of one(title) ? lines.slice(0, 1) : lines) for (const x of readLine(l)) {
    const q = x.g / 100 / (m.serves || 1); rows.push({ id: x.food.id, g: x.g / (m.serves || 1), k: x.food.k * q });
    for (const n of 'kpfcb') sum[n] += x.food[n] * q;
  }
  return { sum, rows };
}
/* The same line by line, for the page to manage meals: what each one adds, and the foods in it that nothing is known about. other: it
   is another choice for the one before it, so it doesn't count. */
export const perLine = (ingredients, serves) => ingredients.flatMap(([title, lines]) => lines.map((line, i) => {
  const l = readLine(line), sum = n => l.reduce((a, x) => a + x.food[n] * x.g / 100, 0) / (serves || 1); return { line, other: i > 0 && one(title), k: sum('k'), p: sum('p'), foods: l.map(x => ({ id: x.food.id, words: x.words, g: x.g / (serves || 1) })), unknown: unknown(line) };
}));

/* Do the numbers of a meal go together? far: the calories its ingredients come to, if that is far from what it says. made: the
   calories its protein, carbs and fat come to, if that is. Fiber counts half as much as other carbs, or the same, depending on the
   country, so both are right. */
export function doubt(m) {
  const { sum, rows } = readMeal({ ingredients: m.ing, serves: m.serves }), off = Math.abs(sum.k - m.k), lo = 4 * m.p + 4 * (m.c - m.b) + 9 * m.f, hi = 4 * m.p + 4 * m.c + 9 * m.f;
  return { far: rows.length && off > 120 && off > .35 * m.k ? round(sum.k, 5) : 0, made: (m.k < lo * .85 && lo - m.k > 40) || (m.k > hi * 1.15 && m.k - hi > 40) ? round((lo + hi) / 2, 5) : 0 };
}
const round = (v, s = 1) => Math.round(v / s) * s;

/* Calories first: as printed, or the estimate held inside the printed range. The rest follows them. */
export function numbers(m, use = true) {
  const { sum, rows } = readMeal(m), [lo, hi] = m.kcal ? [m.kcal, m.kcal] : m.kcalRange ? [m.kcalRange[0], m.kcalRange[1] || m.kcalRange[0]] : [0, 9999];
  const k = m.kcal || round(Math.min(hi, Math.max(lo, sum.k)), 5), size = sum.k ? k / sum.k : 1;
  /* Far below 1 means the recipe is a whole pot and a portion is a part of it. */
  const pot = !m.serves && size > 0 && size < .62 ? Math.max(2, round(1 / size, .5)) : 0;
  let est = m.kcal ? 0 : 1, { protein: p, carbs: c, fat: f } = use ? m : {};
  if (p == null) { p = sum.p * (size > 1.25 ? 1.25 : size); est |= 2; }
  const left = Math.max(0, k - 4 * p - (c != null ? 4 * c : 0) - (f != null ? 9 * f : 0)), ec = sum.c || .5, ef = sum.f || .2;
  if (c == null && f == null) { const s = left / (4 * ec + 9 * ef); c = ec * s; f = ef * s; est |= 12; }
  else if (c == null) { c = left / 4 || sum.c * size; est |= 4; }
  else if (f == null) { f = left / 9 || sum.f * size; est |= 8; }
  const b = Math.min(sum.b * Math.min(1.15, size), c * .8);
  return { k: Math.round(k), p: Math.round(p), f: Math.round(f), c: Math.round(c), b: Math.round(b * 2) / 2, est, pot, rows };
}

/* The foods in it, as bits (see FIND), and what the filters ask for: 1 low carb, 2 vegetarian, 4 no cooking, 8 sweet. */
export function foodsIn(name, ingredients, rows) {
  const words = [name, ...ingredients.flatMap(g => g[1])].join(' | '); let bits = 0;
  FIND.forEach(([n, re], i) => { if (rows.some(r => re.test(r.id)) || (SAYS[n] && SAYS[n].test(words))) bits |= 1 << i; });
  return { bits: bits >>> 0, words, meat: !!(bits & MEATS) || GELATINE.test(words) };
}
export const flags = (low, veg, cold, sweet) => (low ? 1 : 0) | (veg ? 2 : 0) | (cold ? 4 : 0) | (sweet ? 8 : 0);

/* A row: id, name, times of day, calories, protein, fat, carbs with fiber, fiber, which of these are estimates (1 calories, 2 protein,
   4 carbs, 8 fat; fiber always is, unless 16 is in it), how many portions the amounts make (0 = one), minutes, dish, cuisine, how filling, foods, ingredients, steps,
   tips, what a baby gets, flags. In the collection dish and cuisine are places in its lists, in a changed meal they are words. */
export const ROW = ['id', 'name', 'slots', 'k', 'p', 'f', 'c', 'b', 'est', 'serves', 't', 'dish', 'from', 'fill', 'has', 'ing', 'steps', 'tips', 'baby', 'fl'];
export const toRow = m => ROW.map(n => m[n]);
export function fromRow(r, X) {
  const m = Object.fromEntries(ROW.map((n, i) => [n, r[i]])); if (typeof m.dish === 'number') m.dish = X.dishes[m.dish]; if (typeof m.from === 'number') m.from = X.cuisines[m.from];
  return Object.assign(m, { ing: m.ing.map(([t, l]) => [t, l.slice()]), steps: m.steps.slice(), tips: m.tips ? m.tips.slice() : [], baby: m.baby ? m.baby.slice() : [0, '', '', '', '', 0, 0] });
}

/* ───────── What may be stored ─────────
   A change to one meal: { row } a meal of the collection as it is now, or a new one · { own } a recipe of the family's cookbook as it
   is now · off 1, taken out of the app · ok 1, somebody looked at its numbers and they are right · shot, the code of its own photo and the number of its glass · look and on, what the photo
   shows and on which plate. tidy() gives back a clean copy, or says what is wrong with it. */
export const ID = /^[A-Za-z][A-Za-z0-9-]{1,23}$/, SHOT = /^[a-z0-9]{4,16}[0-7]$/, ON = ['p', 'b', 's', 'k', 'o', 'g', 'm'];
class Wrong extends Error {}
const need = (ok, what) => { if (!ok) throw new Wrong(what); };
const text = (v, most, what, least = 0) => { need(typeof v === 'string', what); const t = v.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/ {2,}/g, ' ').trim(); need(t.length >= least && t.length <= most, what); return t; };
const num = (v, most, what) => { need(typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= most, what); return Math.round(v * 10) / 10; };
const list = (v, most, what) => { need(Array.isArray(v) && v.length <= most, what); return v; };
const lines = (v, most, what) => list(v, most, what).map(x => text(x, 1200, what)).filter(Boolean);
function row(r, id) {
  need(Array.isArray(r) && r.length === ROW.length, 'row'); const m = Object.fromEntries(ROW.map((n, i) => [n, r[i]])); need(m.id === id, 'id');
  const slots = [...new Set(String(m.slots))].join(''); need(/^(?:[blds]{1,4}|x)$/.test(slots), 'slots');
  const ing = list(m.ing, 12, 'ingredients').map(g => { need(Array.isArray(g) && g.length === 2, 'ingredients'); return [text(g[0], 120, 'ingredients'), lines(g[1], 60, 'ingredients')]; }).filter(g => g[1].length); need(ing.length, 'ingredients');
  const baby = m.baby ? list(m.baby, 7, 'baby') : 0, say = i => (baby[i] ? text(baby[i], 300, 'baby') : '');
  return toRow({
    id, name: text(m.name, 120, 'name', 1), slots, k: num(m.k, 5000, 'numbers'), p: num(m.p, 500, 'numbers'), f: num(m.f, 500, 'numbers'), c: num(m.c, 900, 'numbers'), b: num(m.b, 200, 'numbers'), est: num(m.est, 31, 'numbers') | 0,
    serves: num(m.serves, 40, 'portions'), t: Math.round(num(m.t, 1440, 'minutes')), dish: text(m.dish, 30, 'dish', 1), from: text(m.from, 30, 'cuisine', 1), fill: num(m.fill, 2, 'fill') | 0, has: num(m.has, 4294967295, 'foods') >>> 0,
    ing, steps: lines(m.steps, 40, 'steps'), tips: m.tips ? lines(m.tips, 20, 'tips') : 0, fl: num(m.fl, 15, 'flags') | 0,
    baby: baby ? [num(baby[0], 2, 'baby') | 0, say(1), say(2), say(3), say(4), baby[5] ? 1 : 0, baby[6] ? 1 : 0] : 0,
  });
}
function own(r, id) {
  need(r && typeof r === 'object' && r.id === id, 'id'); const o = { id, name: text(r.name, 120, 'name', 1), short: text(r.short || r.name, 60, 'name', 1), slot: r.slot }; need(/^[blds]$/.test(o.slot), 'slots');
  for (const [k, most] of [['protein', 20], ['dish', 30], ['emoji', 16]]) if (r[k]) o[k] = text(r[k], most, k);
  o.minutes = Math.round(num(r.minutes, 1440, 'minutes')); o.fill = num(r.fill || 0, 5, 'fill'); for (const k of ['bread', 'sweet']) if (r[k]) o[k] = true;
  if (r.alts) o.alts = list(r.alts, 8, 'ingredients').map(a => text(a, 40, 'ingredients', 1));
  o.ingredients = list(r.ingredients, 40, 'ingredients').map(l => { need(l && /^[A-Za-z]{2,40}$/.test(l.ing) && /^[PCVFXS]$/.test(l.role), 'ingredients'); return { ing: l.ing, qty: num(l.qty, 5000, 'ingredients'), unit: text(l.unit || '', 12, 'ingredients'), role: l.role }; }); need(o.ingredients.length, 'ingredients');
  o.steps = list(r.steps, 40, 'steps').map(s => (s && s.rhea ? { rhea: true } : Object.assign({ text: text(s && s.text, 1200, 'steps', 1) }, s.min ? { min: Math.round(num(s.min, 1440, 'steps')) } : {})));
  o.rhea = r.rhea ? { level: text(r.rhea.level || 'easy', 20, 'baby'), text: text(r.rhea.text, 300, 'baby'), texture: text(r.rhea.texture, 200, 'baby') } : null;
  if (r.uc) o.uc = { kind: text(r.uc.kind, 20, 'notes'), text: text(r.uc.text, 400, 'notes') }; if (r.quick) o.quick = { name: text(r.quick.name, 80, 'notes'), minutes: Math.round(num(r.quick.minutes, 1440, 'notes')), text: text(r.quick.text, 600, 'notes') };
  return o;
}
export function tidy(id, x) {
  try {
    need(ID.test(id), 'id'); need(x && typeof x === 'object' && !Array.isArray(x), 'change'); const o = {};
    if (x.row) o.row = row(x.row, id); else if (x.own) o.own = own(x.own, id);
    if (x.off) o.off = 1; if (x.ok) o.ok = 1; if (x.shot) { need(SHOT.test(x.shot), 'photo'); o.shot = x.shot; }
    if (x.look) { o.look = text(x.look, 700, 'photo description'); if (ON.includes(x.on)) o.on = x.on; }
    return { change: Object.keys(o).length ? o : null };
  } catch (e) { if (e instanceof Wrong) return { wrong: e.message }; throw e; }
}
