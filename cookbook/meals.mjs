// Turns meals.json (the big collection of simple meals) into draft/meals.js, the file the app plans weeks with.
// Numbers a recipe prints stay as printed. What it leaves out is worked out from its ingredient lines (foods.mjs) and marked as an estimate.
// Usage: node cookbook/meals.mjs            write the file
//        node cookbook/meals.mjs --report   also say how close the estimates come on recipes that print everything
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { readLine } from './foods.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = JSON.parse(fs.readFileSync(path.join(here, 'meals.json'), 'utf8'));
export const DISHES = [...new Set(SRC.meals.map(m => m.dish))].sort(), CUISINES = [...new Set(SRC.meals.map(m => m.cuisine))].sort(), FILL = ['Low', 'Medium', 'High'];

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

/* The picture: one dish in front, up to three of its ingredients around it. Names are files in draft/food/. */
const HERO = { 'Salad': 'salad', 'Eggs': 'pan', 'Burger': 'burger', 'Soup & stew': 'pot', 'Pancakes & baking': 'pancakes', 'Pizza & flatbread': 'pizza', 'Sauce': 'jar', 'Sandwich & toast': 'sandwich' };
const BY_NAME = [[/taco/i, 'taco'], [/burrito|wrap|shawarma sandwich|quesadilla|roll\b/i, 'burrito'], [/burger/i, 'burger'], [/pizza/i, 'pizza'], [/pancake/i, 'pancakes'], [/waffle/i, 'waffle'], [/muffin|cupcake/i, 'cupcake'], [/croissant/i, 'croissant'], [/popcorn/i, 'popcorn'],
  [/ice cream|popsicle/i, 'icecream'], [/cake|cheesecake|brownie|blondie/i, 'cake'], [/pudding|jell?o|flan/i, 'custard'], [/cookie|biscuit/i, 'cookie'], [/chocolate|choco\b/i, 'chocolate'], [/latte|coffee|mocha|nescafe|cappuccino/i, 'coffee'], [/matcha|\btea\b/i, 'tea'],
  [/smoothie|shake|juice/i, 'cup'], [/ramen|noodle|stir fry|pad thai/i, 'noodles'], [/pasta|spaghetti|penne|lasagn|orzo|gnocchi|alfredo|macaroni/i, 'pasta'], [/sushi|nigiri|sashimi/i, 'sushi'], [/soup|stew|yakhne|chili con/i, 'pot'], [/curry|masala|tikka|kabsa|butter chicken/i, 'curry'],
  [/shakshuka|omelet|scramble|fried egg|sunny/i, 'pan'], [/sambusa|dumpling|fatayer/i, 'dumpling'], [/falafel|energy ball|balls\b/i, 'balls'], [/fries|batata harra|wedges/i, 'fries'], [/salad|fattoush|tabb?ouleh|slaw/i, 'salad']];
const ART = { egg: 'egg', chicken: 'chicken', meat: 'steak', burger: 'steak', shrimp: 'shrimp', fish: 'fish', cheese: 'cheese', milk: 'milk', butter: 'butter', avocado: 'avocado', rice: 'rice', wrap: 'flatbread', cracker: 'ricecake', noodles: 'noodles', pasta: 'pasta', grain: 'wheat', salad: 'leaves',
  chips: 'pretzel', potato: 'potato', taco: 'taco', bread: 'bread', oats: 'wheat', popcorn: 'popcorn', corn: 'corn', beans: 'beans', soup: 'pot', leaves: 'leaves', tomato: 'tomato', cucumber: 'cucumber', broccoli: 'broccoli', eggplant: 'eggplant', mushroom: 'mushroom', pepper: 'pepper', chilli: 'chilli', onion: 'onion',
  garlic: 'garlic', carrot: 'carrot', olive: 'olive', lemon: 'lemon', orange: 'orange', banana: 'banana', berries: 'blueberries', mango: 'mango', pineapple: 'pineapple', peach: 'peach', apple: 'apple', kiwi: 'kiwi', melon: 'watermelon', cherries: 'cherries', honey: 'honey', peanut: 'peanuts', nuts: 'chestnut', coconut: 'coconut', choc: 'chocolate',
  cookie: 'cookie', coffee: 'coffee', jelly: 'custard', shake: 'cup', bowl: 'milk', hummus: 'beans', bar: 'chocolate', puffs: 'popcorn' };
const OWN = { strawberry: 'strawberry', sweetpotato: 'sweetpotato', peas: 'peas', edamame: 'peas', smokedsalmon: 'sushi', salmon: 'sushi', cookingspray: null, ricevinegar: null, oliveoil: null, tomatopaste: 'tomato', cranberry: 'cherries', garlicpaste: 'garlic', greenbeans: 'peas', cornstarch: null, lemonjuice: 'lemon', fries: 'fries' };
/* Things that say what a meal is, before what only seasons it. */
const LOOKS = { avocado: 5, shrimp: 6, sushi: 6, fish: 6, chicken: 5, steak: 5, egg: 5, strawberry: 5, blueberries: 5, banana: 5, mango: 5, pineapple: 5, peach: 5, apple: 5, kiwi: 5, watermelon: 5, cherries: 5, cheese: 4, tomato: 4, broccoli: 5, corn: 4, mushroom: 4, eggplant: 5, potato: 4, sweetpotato: 5, beans: 4, peas: 4, carrot: 3.6, pepper: 3.6, cucumber: 3.4, leaves: 3,
  chocolate: 4.4, coffee: 4, peanuts: 4.2, chestnut: 3.6, coconut: 4, olive: 3.4, lemon: 2.4, rice: 3.4, noodles: 3.4, pasta: 3.4, bread: 3, flatbread: 3, wheat: 3, milk: 2.8, honey: 2.6, onion: 2.2, garlic: 1.6, chilli: 2.6, butter: 1.2, ricecake: 3 };
/* Colours of the glass, by what is inside. */
export const TINTS = ['green', 'mint', 'sun', 'peach', 'sand', 'lilac', 'sky', 'aqua'];
/* The glass that suits a food is written down once, in the app's globe.js. */
const TINT = (() => { const w = {}; vm.runInNewContext(fs.readFileSync(path.join(here, '..', 'draft', 'globe.js'), 'utf8'), { window: w }); return w.Globe.SUITS; })();

const one = t => /choose (?:one|only one)|pick one|one of/i.test(t);
export function readMeal(m) {
  const sum = { k: 0, p: 0, f: 0, c: 0, b: 0 }, rows = [];
  for (const [title, lines] of m.ingredients) for (const l of one(title) ? lines.slice(0, 1) : lines) for (const x of readLine(l)) {
    const q = x.g / 100 / (m.serves || 1); rows.push({ id: x.food.id, art: x.food.art, g: x.g / (m.serves || 1), k: x.food.k * q });
    for (const n of 'kpfcb') sum[n] += x.food[n] * q;
  }
  return { sum, rows };
}
const round = (v, s = 1) => Math.round(v / s) * s;

/* Calories first: as printed, or the estimate held inside the printed range. The rest follows them. */
export function numbers(m, use = true) {
  const { sum, rows } = readMeal(m), [lo, hi] = m.kcal ? [m.kcal, m.kcal] : m.kcalRange ? [m.kcalRange[0], m.kcalRange[1] || m.kcalRange[0]] : [0, 9999];
  const k = m.kcal || round(Math.min(hi, Math.max(lo, sum.k)), 5), size = sum.k ? k / sum.k : 1;
  /* Far below 1 means the recipe is a whole pot and a portion is a part of it. */
  const pot = !m.serves && size < .62 ? Math.max(2, round(1 / size, .5)) : 0;
  let est = m.kcal ? 0 : 1, { protein: p, carbs: c, fat: f } = use ? m : {};
  if (p == null) { p = sum.p * (size > 1.25 ? 1.25 : size); est |= 2; }
  const left = Math.max(0, k - 4 * p - (c != null ? 4 * c : 0) - (f != null ? 9 * f : 0)), ec = sum.c || .5, ef = sum.f || .2;
  if (c == null && f == null) { const s = left / (4 * ec + 9 * ef); c = ec * s; f = ef * s; est |= 12; }
  else if (c == null) { c = left / 4 || sum.c * size; est |= 4; }
  else if (f == null) { f = left / 9 || sum.f * size; est |= 8; }
  const b = Math.min(sum.b * Math.min(1.15, size), c * .8);
  return { k: Math.round(k), p: Math.round(p), f: Math.round(f), c: Math.round(c), b: Math.round(b * 2) / 2, est, pot, rows };
}

function picture(m, rows) {
  const by = {}; for (const r of rows) { const a = r.id in OWN ? OWN[r.id] : ART[r.art]; if (a) by[a] = (by[a] || 0) + 1 + Math.min(3, r.k / 70); }
  const text = m.name.toLowerCase();
  const rank = Object.keys(by).map(a => [a, (LOOKS[a] || 2.5) + by[a] * .5 + (text.includes(a.replace(/s$/, '')) ? 3 : 0)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const named = BY_NAME.find(([re]) => re.test(m.name));
  let hero = named ? named[1] : HERO[m.dish];
  if (m.dish === 'Pasta & noodles' && !named) hero = m.cuisine === 'Asian' ? 'noodles' : 'pasta';
  if (m.dish === 'Wrap & tacos' && !named) hero = 'burrito';
  if (m.dish === 'Rice dish' && !named) hero = 'rice';
  if (m.dish === 'Smoothie & drink' && !named) hero = 'cup';
  if (m.dish === 'Bowl' && !named) hero = 'salad';
  if (m.dish === 'Sandwich & toast' && /toast/i.test(m.name) && !named) hero = 'bread';
  if (!hero || (hero === 'salad' && m.dish !== 'Salad' && m.dish !== 'Bowl' && !named)) hero = rank.find(a => !['milk', 'leaves', 'garlic', 'onion', 'lemon', 'butter', 'honey'].includes(a)) || rank[0] || 'salad';
  const same = { salad: ['leaves'], burger: ['bread'], sandwich: ['bread'], burrito: ['flatbread'], pan: ['egg'], pizza: ['flatbread', 'bread'], pancakes: ['wheat'], cup: ['milk'], pasta: ['noodles'], noodles: ['pasta', 'pot'], rice: ['curry'], pot: [], bread: [], coffee: ['milk'] }[hero] || [];
  const sides = rank.filter(a => a !== hero && !same.includes(a) && !['pot', 'cup'].includes(a)).slice(0, 3);
  /* Two hundred salads must not look alike: every other one puts its best part in front and the greens behind it. */
  const turn = [...m.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 2;
  if (hero === 'salad' && turn && LOOKS[sides[0]] >= 5) { hero = sides[0]; sides[0] = 'salad'; }
  const lead = ['salad', 'sandwich', 'burrito', 'rice', 'pasta', 'burger', 'pot'].includes(hero) && sides[0] in TINT ? sides[0] : hero;
  return { art: [hero, ...sides].join(' '), tint: TINT[lead] != null ? TINT[lead] : 7 };
}

export function build() {
  const list = SRC.meals.map(m => {
    const n = numbers(m), pic = picture(m, n.rows), words = [m.name, ...m.ingredients.flatMap(g => g[1])].join(' | ');
    let bits = 0; FIND.forEach(([name, re], i) => { if (n.rows.some(r => re.test(r.id)) || (SAYS[name] && SAYS[name].test(words))) bits |= 1 << i; });
    const flags = (m.lowCarb ? 1 : 0) | (m.extras.includes('Vegetarian') && !(bits & MEATS) && !GELATINE.test(words) ? 2 : 0) | (m.extras.includes('No cooking') ? 4 : 0) | (m.extras.includes('Sweet') ? 8 : 0);
    return [m.id, m.name, m.slot + (m.also || ''), n.k, n.p, n.f, n.c, n.b, n.est, m.serves || n.pot || 0, m.minutes, DISHES.indexOf(m.dish), CUISINES.indexOf(m.cuisine), FILL.indexOf(m.filling), bits >>> 0, pic.art, pic.tint, m.ingredients, m.steps, m.tips || 0, m.baby || 0, flags];
  });
  return { find: FIND.map(f => f[0]), dishes: DISHES, cuisines: CUISINES, hidden: SRC.hidden, marinades: SRC.marinades, breads: SRC.breads, fruits: SRC.fruits, list };
}

export function write() {
  const data = build(), out = path.join(here, '..', 'draft', 'meals.js');
  const text = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');
  fs.writeFileSync(out, '/* Generated by cookbook/meals.mjs from cookbook/meals.json. Edit that, not this. */\nwindow.MEALS = JSON.parse(' + JSON.stringify(text).replace(/\u2028|\u2029/g, ' ') + ');\n');
  console.log('Wrote draft/meals.js ·', data.list.length, 'meals ·', Math.round(fs.statSync(out).size / 1024), 'KB');
  return data;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = write();
  if (process.argv.includes('--report')) {
    const full = SRC.meals.filter(m => m.kcal && m.protein && m.carbs != null && m.fat != null), med = a => a.sort((x, y) => x - y)[a.length >> 1];
    const e = { p: [], c: [], f: [] }; for (const m of full) { const n = numbers(m, false); e.p.push(Math.abs(n.p - m.protein)); e.c.push(Math.abs(n.c - m.carbs)); e.f.push(Math.abs(n.f - m.fat)); }
    console.log('Estimates against', full.length, 'recipes that print everything, middle difference in grams: protein', med(e.p), '· carbs', med(e.c), '· fat', med(e.f));
    const est = data.list.filter(r => r[8]).length, arts = {}; for (const r of data.list) for (const a of r[15].split(' ')) arts[a] = (arts[a] || 0) + 1;
    console.log('With at least one estimated number:', est, '\nPictures used:', Object.entries(arts).sort((a, b) => b[1] - a[1]).map(x => x.join(' ')).join(', '));
    console.log('Heroes:', Object.entries(data.list.reduce((a, r) => { const h = r[15].split(' ')[0]; a[h] = (a[h] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]).map(x => x.join(' ')).join(', '));
  }
}
