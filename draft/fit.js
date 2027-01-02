/* Peckish, making a meal fit a person. A recipe is a list of parts: its ingredient lines, each with the grams, calories and protein
   it brings (larder.js reads them). best() looks for the amounts that reach the calories and the protein somebody has for that meal:
   more of what is lean, less of the sauce, egg whites next to the whole eggs. What comes out are amounts a kitchen knows: whole
   eggs, half spoons, tens of grams. It is worked out here and never by an AI, so the same meal and goal always give the same plate.

   A plate says how somebody's amounts differ from the recipe: { n, x, add }. n: how many portions of it (1 when it is left out),
   x: how much of a part, by its number (2 is twice as much, 0 is none), add: what the recipe doesn't have, in its own unit
   ({ eggwhite: 3 }). An empty plate is the recipe as it is written. */
window.Fit = (() => {
const L = window.Larder, FIVE = ['k', 'p', 'f', 'c', 'b'], clamp = (v, a, z) => Math.max(a, Math.min(z, v)), near = (v, s) => Math.round(v / s) * s, cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/* ───────── What an ingredient is for ─────────
   For each kind: how much it resists less of it and more of it, the least and the most as a share of the recipe, and the most in
   grams. Less sauce and more chicken come easily, less chicken and more sauce don't. */
const RULE = {
  egg: [.6, .9, .3, 3, 200], white: [.5, .3, .5, 4, 200], lean: [.7, .35, .5, 2.4, 270], cheese: [.5, .9, .5, 2, 110], dairy: [.7, .7, .5, 2, 400], carb: [.5, .6, .4, 2.4, 340], bean: [.7, .6, .5, 2.2, 300],
  fat: [.3, 1.2, .3, 2, 160], sweet: [.3, 1.5, .25, 2, 200], fruit: [.6, .7, .5, 2, 300], dish: [.8, .8, .5, 2, 700], veg: [1, 1, 1, 1, 900],
};
const RICH = { lean: [.35, .8], carb: [.7, .35], bean: [.7, .4], fruit: [.6, .5], fat: [.4, .9] };
const ROLE = {}; Object.entries({
  egg: 'egg', white: 'eggwhite',
  lean: 'chickenliver escalope thigh rawchicken chicken shawarma turkey soujouk kafta meatballs steak lamb rawmince beefbacon mince patty shrimp crab smokedsalmon salmon tunafresh tuna fish tofu proteinpowder greek cottage',
  cheese: 'shanklish lighthalloumi halloumi lightmozz freshmozz mozzarella feta akkawi kashkawan parmesan goatcheese emmental cheese labneh creamcheese lightcream',
  dairy: 'fruityog fullgreek labansauce laban kishek fullmilk milk skimmilk almondmilk milkpowder coconutmilk',
  carb: 'lasagnasheet pastadry gnocchi pasta sushirice uncookedrice rice bun bread painmie sourdough ketobread croutons flour couscous quinoa bulgur freekeh fries sweetpotato rawpotato potato tacoshell oats oatflour granola weetabix ricepaper coconutwrap lightwrap tortilla ricecakechoc ricecake toastdry ricenoodle noodles popcorn chips corncob corn cookie',
  bean: 'edamame chickpeas lentils lupini foul beans peascarrots peas',
  fat: 'oliveoil butter mayo mayolight caesar sauce tahini pesto peanutbutter nuts almonds walnuts cashews seeds chia sesame avocado guacamole olives hummus mtabbal muhammara tarator toum cookcream lightcookcream sourcream whipped ashta coconutcream shredcoconut',
  sweet: 'honey sugar mapledry jam jamfree dates hotchoclight chocprotein chocspreadlt nutella cocoa darkchoc choccandy choccondensed icecream balsamicglaze sweetchili teriyaki bbq ketchup pommolasses pomfree honeymustard cranberry orangejuice cornstarch proteinbar proteinpuff jello',
  fruit: 'strawberry blueberry raspberry berries banana mango papaya pineapple peach apple fruit kiwi watermelon cherries pomegranate',
  dish: 'kabsa mjaddara souplentil soupveg stewveg stuffedveg labanimmo kebbeh vineleaves tabbouleh fattoush coleslaw',
}).forEach(([r, ids]) => ids.split(' ').forEach(id => { ROLE[id] = r; }));
/* Sold or eaten whole: no half of it. */
const WHOLE = /^(?:egg|eggwhite|bun|tortilla|lightwrap|coconutwrap|tacoshell|ricepaper|lasagnasheet|turkey|proteinbar|patty|weetabix)$/;
/* How sure the grams of a line are: a weight is, "a side salad" isn't. */
const SURE = { g: .08, ml: .08, scoop: .1, cup: .15, tbsp: .2, tsp: .2 };

/* ───────── Amounts in words ─────────
   A written line for x times its amount. Weights are rounded to 5, cups and spoons to quarters and thirds, whole things to halves. */
const SIGN = { '⅛': .125, '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3 };
const NUMBER = /(?<![\w.,\/½¼¾⅓⅔]|-in-)(?<!Option )(\d+\s\d\/\d|\d+\/\d|\d+[½¼¾⅓⅔]|\d+(?:[.,]\d+)?|[½¼¾⅓⅔])(?=(\s?(?:g|ml|kg|l|cl|dl)\b)|[\s)\-–,.]|$)(?!\s*(?:kcal|%|spices|on each|each\b)|-in-)/g;
const SPOON = /^\s(?:(?:heaped|level|large|small|full)\s)?(?:cup|tablespoon|teaspoon|tbsp|tsp|scoop|can|sachet|kilo|handful|container|litre|pack)/i;
const THING = /^(\s(?:[a-z-]+\s){0,2}?)(cup|tablespoon|teaspoon|scoop|sachet|can|container|slice|clove|egg|white|piece|onion|cucumber|carrot|zucchini|pepper|toast|cake|cracker|tortilla|banana|apple|avocado|mushroom|olive|strip|fillet|wrap|bun|peach|tomato|potato|pack|date|leaf|shell|patty|sheet|bag|breast|bread)(e?s)?\b(?!\s(?:slice|sauce|paste|puree|juice|soup|clove|leaf|leaves|cake|toast|cracker|bread|stick|strip|wedge|powder|broth|white)s?\b)/i;
const valueOf = t => { const f = SIGN[t.slice(-1)], m = t.match(/^(?:(\d+)\s)?(\d+)\/(\d+)$/); return f ? (parseFloat(t) || 0) + f : m ? (Number(m[1]) || 0) + m[2] / m[3] : parseFloat(t.replace(',', '.')); };
const few = v => window.Book.fmtNum(v);
function sized(line, x) {
  if (Math.abs(x - 1) < 1e-3) return line;
  /* "1 to 2 tablespoons" is one amount, in the middle. */
  line = line.replace(/^(\d+(?:\.\d+)?)(?: to |-|–)(\d+(?:\.\d+)?)(?=\s?[a-z])/i, (t, a, z) => String((+a + +z) / 2));
  let out = '', from = 0, m; NUMBER.lastIndex = 0;
  while ((m = NUMBER.exec(line))) {
    const was = valueOf(m[1]), v = was * x, tail = line.slice(NUMBER.lastIndex), spoon = SPOON.test(tail); out += line.slice(from, m.index); from = NUMBER.lastIndex;
    const n = m[2] && /^\s?(?:g|ml)/.test(m[2]) ? String(v >= 20 ? near(v, 5) : Math.max(1, Math.round(v))) : /^\s(?:\w+\s){0,2}garlic clove|^\sclove/i.test(tail) || v >= (spoon ? 10 : 4) ? String(Math.max(1, Math.round(v))) : v < .2 ? '⅛' : spoon || was < 1 ? few(v) : few(near(v, .5));
    out += n;
    /* "1 egg" becomes "2 eggs", and the other way round. */
    const t = tail.match(THING), many = valueOf(n) > 1; if (!t || (was > 1) === many) continue;
    const one = t[2], es = /(?:ch|ato)$/i.test(one) ? 'es' : 's'; out += t[1] + (many ? (/leaf$/i.test(one) ? one.slice(0, -1) + 'ves' : /patty$/i.test(one) ? one.slice(0, -1) + 'ies' : /zucchini|bread$/i.test(one) ? one : one + es) : one); from += t[0].length; NUMBER.lastIndex = from;
  }
  return out + line.slice(from);
}
/* A line in two: how much, and of what. "150g cooked rice" is 150 g and Cooked rice. */
const AMOUNT = /^((?:\d+\s)?\d+\/\d+|\d+(?:[.,]\d+)?[½¼¾⅓⅔]?|[½¼¾⅓⅔⅛])(?:(?: to |-|–)(\d+(?:\.\d+)?))?\s?(g|ml|kg|l|(?:(?:full|heaped|level|large|small) )?(?:cups?|tablespoons?|teaspoons?|scoops?|slices?|cans?|sachets?|containers?|handfuls?|pieces?|packs?|bags?|sheets?)|garlic cloves?|cloves?)?\b\s*(?:of\s+)?(.*)$/i;
const UNITS = { tablespoon: 'tbsp', tablespoons: 'tbsp', teaspoon: 'tsp', teaspoons: 'tsp' };
function split(text) {
  text = text.replace(/^(?:about|around) (?=[\d½¼¾⅓⅔])/i, '').replace(/^(\d+) ?(g|ml) (?:to|-|–) (\d+) ?\2\b/, '$1–$3$2');
  const m = text.match(AMOUNT); if (!m || !m[4]) return ['', cap(text)];
  const clove = /garlic clove/i.test(m[3] || ''), u = clove ? '' : (m[3] || '').toLowerCase().replace(/^(?:full|heaped|level) /, ''), n = m[1].replace(/^(?:\d+\s)?\d\/\d$|^\d+[.,](?:5|25|75)$/, t => few(valueOf(t)));
  /* "1 teaspoon (about 5g) butter" and "60g (1/2) avocado": the other measure isn't needed. */
  return [n + (m[2] ? '–' + m[2] : '') + (u ? ' ' + (UNITS[u] || u) : ''), cap(((clove ? m[3] + ' ' : '') + m[4]).replace(/ (?=,)/, '').replace(/^\([^)]*\) /, ''))];
}

/* ───────── The parts of a recipe ─────────
   For a meal of the collection, from its written lines; for a recipe of the family's own cookbook, from its list. Every part has:
   i its number, at where it stands, text, a and u the amount as it is written, g its grams, role, v what it brings (k p f c b), step
   the amount it changes by, and link, when it goes up and down with others, like everything in a sauce. */
const MEATY = p => p.role === 'lean' && !/^(?:greek|cottage|proteinpowder|yogurt)$/.test(p.id), BREADY = /^(?:bun|bread|painmie|sourdough|ketobread|tortilla|lightwrap|coconutwrap|tacoshell|toastdry|croutons|ricepaper)$/;
const known = new WeakMap(), others = new WeakMap(), SAUCE = /sauce|dressing|marinade|vinaigrette|guacamole|tarator|drizzle|\bdip\b|salsa|\bjam\b|^cream$|glaze/i;
function partsOf(o) {
  let ps = known.get(o); if (ps) return ps;
  ps = o.ing ? written(o) : listed(o); known.set(o, ps); return ps;
}
const stepOf = p => {
  if (p.u === 'g') return p.a >= 50 ? 10 : 5; if (p.u === 'ml') return p.a >= 100 ? 25 : 5; if (p.u === 'cup' || p.a < .5) return .25;
  if (!p.u || p.u === 'pc' || p.u === 'slice') return WHOLE.test(p.id) || p.g / p.a <= 16 ? 1 : p.a <= .5 ? .25 : .5;
  return p.u === 'clove' || p.u === 'leaf' || p.u === 'sheet' ? 1 : .5;
};
function written(o) {
  const ps = [], alts = [], serves = o.serves || 1; others.set(o, alts);
  o.ing.forEach(([title, lines], gi) => lines.forEach((line, li) => {
    if (L.isOther(title, lines, li)) { alts.push({ after: ps.length - 1, title, text: line }); return; }
    /* "1 whole egg and 2 egg whites" are two parts. */
    const eggs = line.match(/^(\d+ (?:whole |boiled |large )*eggs?) (?:and|plus|\+) (\d+ egg whites?.*)$/i);
    (eggs ? [eggs[1], eggs[2]] : [line]).forEach((text, bit) => {
      const fs = L.readLine(text), main = fs.slice().sort((x, y) => y.g * y.food.k - x.g * x.food.k)[0], v = { k: 0, p: 0, f: 0, c: 0, b: 0 };
      fs.forEach(({ food, g }) => { const q = g / 100 / serves; v.k += food.k * q; v.p += food.p * q; v.f += food.f * q; v.c += Math.max(0, food.c - food.b) * q; v.b += food.b * q; });
      const p = { i: ps.length, at: gi + '.' + li + (bit ? '.' + bit : ''), title, text, id: main ? main.food.id : '', art: main ? main.food.art : '', g: main ? main.g : 0, v, role: main ? ROLE[main.food.id] || 'veg' : 'x' };
      const a = fs.length && fs[0].n != null ? fs[0] : null, weight = main && main.in && !/\beach\b/.test(text) && (!a || /potato/.test(main.food.id));
      /* No amount: what people usually take of it, in grams, as long as it matters. */
      if (a && !weight) { p.a = a.n; p.u = a.u || ''; } else if (main && main.g) { p.a = near(main.g, main.g < 20 ? 1 : 5); p.u = 'g'; if (!weight) p.loose = 1; else p.a = main.g; }
      p.sure = p.loose ? .5 : p.role === 'dish' ? .4 : SURE[p.u] || (p.role === 'egg' || p.role === 'white' ? .06 : .2);
      /* The chicken or the bread stays the chicken or the bread, even when it is listed with its sauce. */
      if (SAUCE.test(title) && !MEATY(p) && p.role !== 'egg' && p.role !== 'white' && !BREADY.test(p.id)) p.link = 's' + gi;
      ps.push(p);
    });
  }));
  /* Together they bring exactly what the meal says. Where the sum is off, the lines that are least sure move first. */
  FIVE.forEach(n => {
    let left = (n === 'c' ? o.c : o[n]) - ps.reduce((a, p) => a + p.v[n], 0);
    for (let round = 0; round < 3 && Math.abs(left) > .01; round++) {
      const w = ps.map(p => (p.v[n] * p.sure) ** 2), all = w.reduce((a, x) => a + x, 0); if (!all) break;
      ps.forEach((p, i) => { const was = p.v[n], to = clamp(was + left * w[i] / all, was * .6, was * 1.5); p.v[n] = to; }); left = o[n] - ps.reduce((a, p) => a + p.v[n], 0);
    }
    const sum = ps.reduce((a, p) => a + p.v[n], 0); if (sum > 0) ps.forEach(p => { p.v[n] *= o[n] / sum; }); else if (o[n] && ps.length) { const most = ps.slice().sort((x, y) => y.g - x.g)[0]; most.v[n] = o[n]; }
  });
  ps.forEach(p => { if (p.v.k < 12 && p.v.p < 2.5 && p.role !== 'egg' && p.role !== 'white') p.small = 1; if (p.a) p.step = stepOf(p); });
  return ps;
}
/* The family's own cookbook keeps every ingredient with its amount and unit, so nothing has to be read. */
const KIND = { egg: 'egg', chicken: 'lean', beef: 'lean', fish: 'lean', shrimp: 'lean', cheese: 'cheese', bread: 'carb', grain: 'carb', starch: 'carb', pulse: 'bean', fat: 'fat', nut: 'fat', oil: 'fat', seed: 'fat', spread: 'fat', sweet: 'sweet', fruit: 'fruit' }, OWN = { yogurt: 'lean', labneh: 'cheese', milk: 'dairy', corn: 'carb', darkchoc: 'sweet' };
function listed(o) {
  const B = window.Book;
  return o.i.map((l, i) => {
    const id = l.id === 'ALT' ? o.alts[0] : l.id, g = B.ING[id], a = l.a || 0, v = { k: a * g.k, p: a * g.p, f: a * g.f, c: a * Math.max(0, g.c - g.b), b: a * g.b }, role = OWN[id] || KIND[g.grp] || 'veg', u = g.u === 'pc' ? '' : g.u;
    const p = { i, at: '0.' + i, title: '', text: '', own: g, id, art: g.grp, name: id === 'bread' ? B.BREADS[0].s + ' bread' : g.n, a, u, g: u === 'g' || u === 'ml' ? a : a * 100, v, role: a ? role : 'x', sure: .1 };
    if (a) p.step = u === 'g' || u === 'ml' ? (a < 60 ? 5 : 10) : g.whole || id === 'bread' && a >= 1 ? 1 : .5; if (id === 'bread') p.step = .5;
    if (v.k < 12 && v.p < 2.5) p.small = 1; return p;
  });
}

/* ───────── What can go with it ─────────
   When the recipe alone can't bring enough, one or two things are added that suit it. min, step and most are in its own unit. */
const ADD = {
  eggwhite: { one: 'egg white', many: 'egg whites', g: 33, min: 1, step: 1, most: 5 },
  turkey: { one: 'slice turkey', many: 'slices turkey', g: 22, min: 1, step: 1, most: 5 },
  chicken: { u: 'g', name: 'cooked chicken breast', g: 1, min: 40, step: 10, most: 170 },
  tuna: { u: 'g', name: 'canned tuna in water, drained', g: 1, min: 40, step: 10, most: 130 },
  greek: { u: 'g', name: 'plain greek yoghurt', g: 1, min: 50, step: 25, most: 200 },
  cottage: { u: 'g', name: 'cottage cheese', g: 1, min: 50, step: 10, most: 150 },
  proteinpowder: { one: 'scoop protein powder', many: 'scoops protein powder', g: 30, min: .5, step: .5, most: 1.5 },
  painmie: { one: 'slice toast', many: 'slices toast', g: 28, min: 1, step: 1, most: 3 },
  potato: { u: 'g', name: 'oven potatoes (no oil)', g: 1, min: 50, step: 10, most: 220 },
  rice: { u: 'g', name: 'cooked rice', g: 1, min: 50, step: 10, most: 200 },
  banana: { one: 'banana', many: 'bananas', g: 118, min: .5, step: .5, most: 1 },
  oats: { one: 'tablespoon oats', many: 'tablespoons oats', g: 7, min: 1, step: 1, most: 5 },
};
Object.entries(ADD).forEach(([id, d]) => { const f = L.FOOD[id], q = d.g / 100; d.id = id; d.v = { k: f.k * q, p: f.p * q, f: f.f * q, c: Math.max(0, f.c - f.b) * q, b: f.b * q }; d.art = f.art; d.per = (/^(?:slice|scoop)/.exec(d.one) || [/^tablespoon/.test(d.one) ? 'tbsp' : ''])[0]; d.text = a => (d.u ? a + 'g ' + d.name : few(a) + ' ' + (a > 1 ? d.many : d.one)); });
/* Foods that are left out are never added either. texts: single foods, or words like "no eggs", "vegetarian", "allergic to milk". */
const AGAINST = { eggwhite: /\begg|vegan/, turkey: /turkey|\bmeat\b|vegetarian|vegan/, chicken: /chicken|\bmeat\b|vegetarian|vegan/, tuna: /tuna|\bfish|seafood|vegetarian|vegan/, greek: /yog|dairy|\bmilk|lactose|vegan/, cottage: /cottage|cheese|dairy|\bmilk|lactose|vegan/, proteinpowder: /protein powder|whey|shake/, painmie: /bread|toast|gluten|wheat/, potato: /potato/, rice: /\brice\b/, banana: /banana|\bfruit/, oats: /\boat|gluten/ };
const unwanted = texts => { const t = texts.join(' | ').toLowerCase(); return t ? Object.keys(AGAINST).filter(id => AGAINST[id].test(t)) : []; };
const nameOf = id => cap(shortName((ADD[id].u ? ADD[id].name : ADD[id].many).replace(/^(?:slices|scoops|tablespoons) /, '')));
const SWEET = /^(?:yoghurt bowl|oats|smoothie|pancakes|sweet treat)/i;
/* What suits this meal, each with how much it speaks against adding it. no: foods nobody here wants. own: amounts that are set
   already. Something that was taken off the plate doesn't come back, and something like it takes its place: potatoes when there is
   no rice. small: the recipe is much smaller than the goal, so a slice of toast may stand next to it where nothing else is enough. */
const KIN = { eggwhite: /^egg/, turkey: /turkey/, chicken: /chicken|thigh|escalope|shawarma/, tuna: /tuna|fish/, greek: /greek|laban$|yog/, cottage: /cottage/, proteinpowder: /protein/, painmie: /bread|painmie|bun|sourdough|tortilla|wrap/, potato: /potato|fries/, rice: /rice/, banana: /banana/, oats: /oat/ };
function offers(o, all, no, rich, own, small) {
  const gone = all.filter(p => own && own[p.i] === 0), ps = gone.length ? all.filter(p => !gone.includes(p)) : all, lost = id => gone.some(p => KIN[id].test(p.id)), first = l => l.find(id => !lost(id));
  const has = id => ps.some(p => p.id === id), role = r => ps.some(p => p.role === r && !p.link), dish = o.dish || '', sweet = o.ing ? SWEET.test(dish) || (o.fl & 8 && !role('egg')) : !!o.sweet || role('fruit'), out = {};
  const meat = ps.some(MEATY), bready = /sandwich|pizza|wrap|burger/i.test(dish) || !o.ing && !!o.bread, carbs = ps.some(p => (p.role === 'carb' || p.role === 'bean' || p.role === 'dish') && !WHOLE.test(p.id));
  if (sweet) {
    if (!rich && !has('proteinpowder')) out.proteinpowder = .14; if (!rich && !has('greek') && !has('yogurt') && !/smoothie|drink/i.test(dish)) out.greek = .13;
    if (!role('fruit') || small) out.banana = role('fruit') ? .3 : .14; if (!carbs || small && !has('oats')) out.oats = carbs ? .3 : .15;
  } else {
    const early = /b/.test(o.slots || o.m || '');
    if (!rich) {
      if (role('egg') && !has('eggwhite')) out.eggwhite = .03; else if (early && bready && !meat) out.eggwhite = .14;
      if (!meat) { if (bready || role('egg')) out.turkey = .14; else out[first(['chicken', 'tuna', 'turkey'])] = early ? .2 : .14; }
      if (!has('greek') && !has('laban') && !has('yogurt')) out.greek = meat ? .2 : .15; if (!has('cottage')) out.cottage = meat ? .22 : .17;
    }
    if (!carbs || o.serves) out[first(gone.some(p => p.role === 'carb') ? ['potato', 'painmie', 'rice'] : /rice|bowl|stew|soup/i.test(dish) ? ['rice', 'potato'] : /burger|plate/i.test(dish) ? ['potato', 'painmie'] : ['painmie', 'potato'])] = rich ? .06 : .13;
    else if (small) out[first(['painmie', 'potato'])] = .3;
  }
  Object.keys(out).forEach(id => { if (!ADD[id] || lost(id) || (no || []).includes(id)) delete out[id]; }); return out;
}

/* ───────── Looking for the plate ───────── */
/* How far off the goal is. A few per cent don't count, calories above it weigh more than below, and protein above it weighs little. */
function miss(k, p, goal) {
  const e = (k - goal.k) / goal.k, a = Math.max(0, Math.abs(e) - .025); let j = 100 * a * a * (e > 0 ? 1.5 : 1); if (!goal.p) return j;
  const s = (goal.p - p) / goal.p; if (s > .02) j += 40 * (s - .02) ** 2; else if (s < -.2) j += .5 * (s + .2) ** 2; return j;
}
/* The amounts one part can have, as shares of what the recipe says. */
function levels(p) {
  const [, , lo, hi, most] = RULE[p.role] || RULE.veg, unit = p.g / p.a, top = Math.max(p.a, Math.min(p.a * hi, most / unit, p.role === 'egg' ? 4 : 1e9)), low = Math.min(p.a, Math.max(p.step, p.a * lo)), out = new Set([p.a]);
  for (let a = Math.ceil(low / p.step - 1e-6) * p.step; a <= top + 1e-6; a += p.step) out.add(+a.toFixed(3));
  return [...out].sort((x, y) => x - y).map(a => a / p.a);
}
function look(hs, K, P, goal) {
  let C = 0, N = 0; const two = n => (n > 1 ? .18 * (n - 1) : 0); hs.forEach(h => { const l = h.lv[h.at]; K += l.k; P += l.p; C += l.c; N += l.n || 0; });
  let best = C + two(N) + miss(K, P, goal);
  for (let round = 0; round < 60; round++) {
    let to = null, low = best - 1e-7;
    hs.forEach((h, i) => { const l = h.lv[h.at]; h.lv.forEach((m, j) => { if (j === h.at) return; const v = C + m.c - l.c + two(N + (m.n || 0) - (l.n || 0)) + miss(K + m.k - l.k, P + m.p - l.p, goal); if (v < low) { low = v; to = [[i, j]]; } }); });
    for (let i = 0; i < hs.length; i++) for (let z = i + 1; z < hs.length; z++) {
      const a = hs[i], b = hs[z], la = a.lv[a.at], lb = b.lv[b.at];
      for (let s = Math.max(0, a.at - 2); s <= Math.min(a.lv.length - 1, a.at + 2); s++) if (s !== a.at) for (let t = Math.max(0, b.at - 2); t <= Math.min(b.lv.length - 1, b.at + 2); t++) if (t !== b.at) {
        const ma = a.lv[s], mb = b.lv[t], v = C + ma.c - la.c + mb.c - lb.c + two(N + (ma.n || 0) - (la.n || 0) + (mb.n || 0) - (lb.n || 0)) + miss(K + ma.k - la.k + mb.k - lb.k, P + ma.p - la.p + mb.p - lb.p, goal); if (v < low) { low = v; to = [[i, s], [z, t]]; }
      }
    }
    if (!to) break; to.forEach(([i, j]) => { const h = hs[i], l = h.lv[h.at], m = h.lv[j]; K += m.k - l.k; P += m.p - l.p; C += m.c - l.c; N += (m.n || 0) - (l.n || 0); h.at = j; }); best = low;
  }
  return best;
}
/* The plate that fits a goal { k, p } best. no: foods not to add. set: a plate with what somebody decided already, { x, add }, to
   fit the rest around it. What was found is kept, because lists ask for the same one again and again. */
const found = new WeakMap();
function best(o, goal, no, set) {
  if (set && (Object.keys(set.x || {}).length || Object.keys(set.add || {}).length)) return find(o, goal, no, set); const key = goal.k + '|' + (goal.p || 0) + '|' + (no || []).join(), kept = found.get(o) || found.set(o, new Map()).get(o); if (kept.has(key)) return kept.get(key);
  const z = find(o, goal, no); kept.set(key, z); return z;
}
/* What is mixed into a sauce goes up and down with it, each in steps of its own. */
const mixed = (q, x) => (!q.a || !q.step || (q.loose && q.small) ? 1 : Math.max(q.step, near(q.a * x, q.step)) / q.a);
function find(o, goal, no, set) {
  const ps = partsOf(o), pot = !!o.serves, full = { k: o.k != null ? o.k : sumOf(ps, 'k'), p: o.p != null && o.ing ? o.p : sumOf(ps, 'p') }; if (!ps.length || !full.k || !goal.k) return {};
  const own = set && set.x || {}, kept = set && set.add || {}, off = n => ps.reduce((a, p) => a + (own[p.i] != null ? p.v[n] * (own[p.i] - 1) : 0), 0), fk = Math.max(1, full.k + off('k')), fp = full.p + off('p');
  /* A recipe with more protein for its calories than the goal asks for grows by its rice and bread, not by its chicken, as long as
     that leaves enough protein: a small recipe and a big goal need both. */
  const rich = goal.p && fp / fk > goal.p / goal.k * 1.04 && fp + .03 * Math.max(0, goal.k - fk) > .92 * goal.p;
  const r = goal.k / full.k, sizes = [...new Set([1, Math.sqrt(r), r].map(s => +clamp(s, .45, 2.4).toFixed(2)))], adds = offers(o, ps, no, rich, own, goal.k / fk > 1.2); let win = null;
  sizes.forEach(s => {
    /* What only goes along, like the salad or the lemon, follows a much bigger or smaller plate. */
    const go = s >= 1.75 ? 2 : s >= 1.35 ? 1.5 : s <= .6 ? .5 : 1, side = p => (go === 1 || p.loose || !p.a || !p.step ? 1 : Math.max(p.step, near(p.a * go, p.step)) / p.a), dear = (r, x) => (rich && RICH[r] || RULE[r])[x < s ? 0 : 1] * Math.log(x / s) ** 2 + (Math.abs(x - 1) > 1e-3 ? .018 : 0);
    let K = 0, P = 0; const hs = [], rest = p => { const x = side(p); K += p.v.k * x; P += p.v.p * x; };
    if (pot) hs.push({ n: 1, at: 2, lv: [.5, .75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].map(x => ({ x, k: full.k * x, p: full.p * x, c: .1 * Math.log(x) ** 2 })) });
    else {
      const links = {};
      ps.forEach(p => {
        if (own[p.i] != null) { K += p.v.k * own[p.i]; P += p.v.p * own[p.i]; }
        else if (p.link) (links[p.link] = links[p.link] || []).push(p);
        else if (p.small || p.role === 'veg' || p.role === 'x' || !p.step) rest(p);
        /* A second bun or wrap is a second burger: only for somebody who eats nearly twice as much. */
        else hs.push({ i: [p.i], lv: levels(p).map(x => ({ x, k: p.v.k * x, p: p.v.p * x, c: dear(p.role, x) + (p.role === 'carb' && WHOLE.test(p.id) && p.a < 2 && x > 1 && s < 1.6 ? .3 : 0) })) });
      });
      Object.values(links).forEach(l => {
        if (sumOf(l.filter(q => q.role !== 'veg'), 'k') < 18) { l.forEach(rest); return; }
        hs.push({ i: l.map(q => q.i), link: 1, lv: [.5, 1, 1.5, 2].filter(x => x <= 1 || s > 1.2).map(x => { const w = l.map(q => mixed(q, x)); return { x, k: l.reduce((a, q, i) => a + q.v.k * w[i], 0), p: l.reduce((a, q, i) => a + q.v.p * w[i], 0), c: dear('fat', x) }; }) });
      });
      hs.forEach(h => { let at = 0; h.lv.forEach((l, j) => { if (Math.abs(Math.log(l.x / s)) < Math.abs(Math.log(h.lv[at].x / s))) at = j; }); h.at = at; });
    }
    Object.entries(kept).forEach(([id, a]) => { K += ADD[id].v.k * a; P += ADD[id].v.p * a; });
    Object.entries(adds).forEach(([id, c]) => { if (kept[id] != null) return; const d = ADD[id], lv = [{ x: 0, k: 0, p: 0, c: 0 }]; for (let a = d.min; a <= d.most + 1e-6; a += d.step) lv.push({ x: a, n: 1, k: d.v.k * a, p: d.v.p * a, c: c + .05 * a / d.most }); hs.push({ add: id, at: 0, lv }); });
    const j = look(hs, K, P, goal) + .12 * Math.log(s) ** 2; if (!win || j < win.j - 1e-9) win = { j, side, hs: hs.map(h => Object.assign({}, h)) };
  });
  const z = {}, x = {}, add = {};
  win.hs.forEach(h => { const v = h.lv[h.at].x; if (h.n) { if (v !== 1) z.n = v; } else if (h.add) { if (v) add[h.add] = v; } else if (Math.abs(v - 1) > 1e-3) h.i.forEach(i => { const w = h.link ? mixed(ps[i], v) : v; if (Math.abs(w - 1) > 1e-3) x[i] = +w.toFixed(4); }); });
  Object.assign(x, own); Object.entries(kept).forEach(([id, a]) => { if (a) add[id] = a; });
  if (!pot) ps.forEach(p => { if (own[p.i] != null) return; const v = win.side(p); if (Math.abs(v - 1) > 1e-3 && !win.hs.some(h => h.i && h.i.includes(p.i))) x[p.i] = +v.toFixed(4); });
  z.x = x; z.add = add; return tidy(z);
}
const sumOf = (ps, n) => ps.reduce((a, p) => a + p.v[n], 0);

/* ───────── What is on a plate ───────── */
const share = (z, i) => (z && z.n || 1) * (z && z.x && z.x[i] != null ? z.x[i] : 1);
const plain = z => !z || (!(z.n && z.n !== 1) && !Object.keys(z.x || {}).length && !Object.keys(z.add || {}).length);
/* Its calories, protein, fat, carbs and fiber. The recipe as it is written keeps the numbers it came with. */
function sum(o, z) {
  if (plain(z) && o.ing) return { k: o.k, p: o.p, f: o.f, c: o.c, b: o.b };
  const t = { k: 0, p: 0, f: 0, c: 0, b: 0 }; partsOf(o).forEach(p => { const x = share(z, p.i); FIVE.forEach(n => { t[n] += p.v[n] * x; }); });
  Object.entries(z && z.add || {}).forEach(([id, a]) => { const d = ADD[id]; if (d) FIVE.forEach(n => { t[n] += d.v[n] * a; }); });
  return { k: near(t.k, 5), p: Math.round(t.p), f: Math.round(t.f), c: Math.round(t.c), b: Math.round(t.b) };
}
/* How much of a part that is, in its own unit, without the crumbs that come from multiplying. */
const amountOf = (p, x) => { const v = (p.a || 0) * x, r = near(v, p.step || .25); return Math.abs(r - v) < .02 * v ? +r.toFixed(3) : +v.toFixed(2); };
/* One part in words, for x times the recipe. */
const called = (p, x) => { const a = amountOf(p, x); return p.u || !p.a || p.id === 'bread' ? p.name : a <= 1 ? p.name.replace(/^Eggs$/, 'Egg') : p.name.replace(/^([^(]*[^s(\s])(?= \(|$)/, '$1s'); };
function textOf(p, x) {
  if (p.own) return window.Book.fmtAmt(amountOf(p, x), p.own.u) + ' ' + called(p, x);
  if (p.loose && Math.abs(x - 1) > 1e-3) return near(p.a * x, 5) + 'g ' + p.text.charAt(0).toLowerCase() + p.text.slice(1);
  return sized(p.text, x);
}
function halves(p, x) {
  if (p.own) return [p.a ? window.Book.fmtAmt(amountOf(p, x), p.own.u) + (p.u === 'g' && p.own.state && /^(?:lean|carb|bean)$/.test(p.role) ? ' ' + p.own.state : '') : '', called(p, x)];
  if (p.loose) return [(Math.abs(x - 1) > 1e-3 ? '' : 'about ') + near(p.a * x, 5) + ' g', cap(p.text)];
  const s = split(textOf(p, x)); if (s[0]) return s;
  /* "Chicken breast (100g after cooking), diced": the weight stands in brackets. */
  const m = p.a && s[1].match(/\((\d+) ?(g|ml)\b\s*/); return m ? [m[1] + ' ' + m[2], s[1].replace(m[0], '(').replace(/\s*\(\)/, '')] : s;
}

/* The plate in a few words, by what counts most on it: "2 whole eggs · 3 egg whites · 1 toast". Egg whites never stand without the
   whole eggs they belong to. */
const LESS = /^(?:cooked|boiled|medium|large|small|plain|lean|very|extra|whole-wheat|whole-grain|fresh|drained|canned)\s+/i, low = s => (/^[A-Z][a-z\s]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
function shortName(n) { n = low(n).split(/,|;|:| \(| or | with | in (?!a )| of choice| after | before | on each/)[0].trim(); for (let i = 0; i < 3; i++) n = n.replace(LESS, ''); return n; }
const addText = (id, a) => (ADD[id].u ? a + ' g ' + shortName(ADD[id].name) : few(a) + ' ' + (a > 1 ? ADD[id].many : ADD[id].one));
const beside = (l, add, egg, white) => { const at = l.map(egg).lastIndexOf(true) + 1, w = at ? add.filter(white) : []; return l.slice(0, at).concat(w, l.slice(at), add.filter(x => !w.includes(x))); };
function brief(o, z, most) {
  z = z || {}; const add = Object.entries(z.add || {}).filter(x => ADD[x[0]]).map(([id, a]) => ({ id, w: 1e6, t: addText(id, a) })), white = add.some(x => x.id === 'eggwhite');
  if (o.serves) return [few(z.n || 1) + ((z.n || 1) > 1 ? ' portions' : ' portion')].concat(add.map(x => x.t)).join(' · ');
  const all = partsOf(o).filter(p => p.a && !p.small && p.role !== 'x').map(p => { const x = share(z, p.i), h = halves(p, x); return { egg: p.role === 'egg', veg: p.role === 'veg', w: x && h[0] ? (p.role === 'egg' && white ? 1e6 : (p.v.k + 6 * p.v.p) * x) : 0, t: h[0].replace('about ', '') + ' ' + shortName(h[1]) }; }).filter(x => x.w > 8), main = all.filter(x => !x.veg);
  const l = beside((main.length + add.length > 1 ? main : all), add, x => x.egg, x => x.id === 'eggwhite'), top = new Set(l.slice().sort((a, b) => b.w - a.w).slice(0, (most || 3) + (white && add.length > 1 ? 1 : 0))); return l.filter(x => top.has(x)).map(x => x.t).join(' · ');
}

/* ───────── A plate in the log ─────────
   An entry keeps its plate as mix, next to the numbers that come from it, and with how many parts the recipe had: if someone has
   changed the recipe since, those numbers would mean other parts. fit: the calories and protein the app made it for, missing when
   somebody set it by hand. Entries from before have fac instead, how many portions, and the ones from the family's cookbook only
   their calories. */
const entry = (o, z, goal) => Object.assign({ q: brief(o, z) || undefined }, sum(o, z), { mix: Object.assign({ of: partsOf(o).length }, tidy(z)), fit: goal ? [goal.k, goal.p] : undefined, fac: undefined, part: undefined });
/* What somebody has of a recipe when nobody says otherwise. Snacks are taken as they are written, there can be several a day. */
const usual = (o, goal, slot, no) => (slot === 's' || o.slots === 'x' || goal.k < 100 ? {} : best(o, goal, no));
function kept(o, e) {
  const ps = partsOf(o), z = e.mix, by = (k, all) => (all && k ? tidy({ n: near(k / all, .05) }) : {}); if (z) return z.of === ps.length ? tidy(z) : by(e.k, sum(o, {}).k);
  if (o.ing) return e.fac ? tidy({ n: e.fac }) : by(e.k, o.k);
  /* They were sized by their protein and carbs, the rest stayed as it is. */
  const big = ps.filter(p => p.a && /^[PC]$/.test(o.i[p.i].role)), most = sumOf(big, 'k'), x = {}; if (!most) return {};
  const by2 = clamp((e.k - sumOf(ps, 'k') + most) / most, .5, 4.5); big.forEach(p => { x[p.i] = Math.max(p.step, near(p.a * by2, p.step)) / p.a; }); return tidy({ x });
}
/* By hand: how much there is of a part (its number), of something added (its name), of a sauce ('s1') or of the pot ('n'), and
   another amount of it. What is in a sauce goes up and down together. */
const inSauce = (o, what) => partsOf(o).filter(p => p.link === what && p.a), amountNow = (o, z, what) => {
  if (what === 'n') return z.n || 1; if (ADD[what]) return (z.add || {})[what] || 0; if (partsOf(o)[what]) return partsOf(o)[what].a * share(z, what);
  const l = inSauce(o, what), all = sumOf(l, 'k'); return all ? near(l.reduce((a, p) => a + p.v.k * share(z, p.i), 0) / all, .05) : 1;
};
function set(o, z, what, v) {
  const pot = o.serves || what === 'n', n = pot ? z.n || 1 : 1, t = { n, x: pot ? Object.assign({}, z.x) : Object.fromEntries(partsOf(o).filter(p => p.a).map(p => [p.i, share(z, p.i)])), add: Object.assign({}, z.add) };
  if (what === 'n') t.n = clamp(v, .25, 8); else if (ADD[what]) t.add[what] = clamp(v, 0, ADD[what].u ? 1000 : 20); else if (!partsOf(o)[what]) inSauce(o, what).forEach(p => { t.x[p.i] = clamp(v, 0, 8); }); else t.x[what] = clamp(v / partsOf(o)[what].a / n, 0, 20); return tidy(t);
}
function nudge(o, z, what, way) {
  const s = what === 'n' ? .25 : ADD[what] ? ADD[what].step : partsOf(o)[what] ? partsOf(o)[what].step : .25, v = amountNow(o, z, what);
  return set(o, z, what, Math.max(what === 'n' ? .25 : 0, (way > 0 ? Math.floor(v / s + 1e-3) + 1 : Math.ceil(v / s - 1e-3) - 1) * s));
}
/* A plate line by line. was: the recipe's own amount, where it is another one. hand: it can be changed with − and +. link: the sauce
   it is in. other: another choice for the line before it. more: added foods that stay on the list although there is none of them. */
const STATE = / (raw|cooked|dry|drained)$/, lineOf = (p, x) => { const h = halves(p, x), s = p.own && h[0].match(STATE); return s ? [h[0].replace(STATE, ''), cap(s[1] + ' ' + low(h[1]))] : h; };
function side(id, a) {
  const d = ADD[id]; return { what: id, title: 'Added', add: 1, n: cap(d.u ? d.name : (a > 1 || !a ? d.many : d.one).replace(/^(?:slices?|scoops?|tablespoons?) /, '')), none: !a, was: '', hand: true,
    t: !a ? 'none' : d.u ? near(a, 1) + ' g' : few(a) + (d.per ? ' ' + { slice: a > 1 ? 'slices' : 'slice', scoop: a > 1 ? 'scoops' : 'scoop', tbsp: 'tbsp' }[d.per] : '') };
}
const choices = (o, i, x) => (others.get(o) || []).filter(a => a.after === i).map(a => ({ what: '', title: a.title, n: cap(sized(a.text, x || 1)), t: '', other: 1 }));
function rows(o, z, more) {
  const add = [...new Set(Object.keys(z.add || {}).concat(more || []))].filter(id => ADD[id]).map(id => side(id, (z.add || {})[id] || 0)), l = [];
  partsOf(o).forEach(p => {
    const x = o.serves ? 1 : share(z, p.i), h = lineOf(p, x || 1), has = !!p.a && p.role !== 'x';
    l.push({ what: p.i, egg: p.role === 'egg', link: p.link, title: p.title, n: h[1], t: x ? h[0] : 'none', none: !x, was: has && Math.abs(x - 1) > 1e-3 ? lineOf(p, 1)[0].replace('about ', '') : '', hand: has && !!p.step && !p.small && !p.link && !o.serves }); l.push(...choices(o, p.i, x));
  });
  return beside(l, add, r => !!r.egg, r => r.what === 'eggwhite').map((r, i, all) => (r.what === 'eggwhite' && i && all[i - 1].egg ? Object.assign(r, { title: all[i - 1].title }) : r));
}
/* What to cook for everyone, and who gets how much of it. plates: [[name, plate, baby]]. A baby has about a quarter of what its text
   names (forBaby says which parts) and nothing of the rest. Whole eggs and egg whites come out of the same box, so they are counted
   together. A pot stays as it is written, everyone has their portions of it. */
function together(o, plates, forBaby) {
  const ps = partsOf(o), out = [], bit = p => (p.u === 'g' || p.u === 'ml' ? Math.max(5, near(p.a / 4, 5)) / p.a : .25), shares = p => plates.map(([, z, baby]) => (baby ? (p.a && forBaby(p) ? bit(p) : 0) : share(z, p.i))), egg = p => p.role === 'egg' && p.a, white = p => p.role === 'white' && p.a;
  const whites = plates.map(([, z, baby]) => (baby ? 0 : (z.add || {}).eggwhite || 0)); ps.filter(white).forEach(p => shares(p).forEach((x, i) => { whites[i] += p.a * x; })); const box = !o.serves && whites.some(Boolean) && ps.some(egg), names = l => plates.map(([m], i) => [m, l[i] || '']).filter(y => y[1]);
  ps.forEach(p => {
    if (box && white(p)) return; const x = shares(p), all = o.serves ? 1 : x.reduce((a, b) => a + b, 0);
    if (box && egg(p)) {
      const whole = x.map(v => p.a * v), n = Math.ceil(whole.concat(whites).reduce((a, b) => a + b, 0) - 1e-3); out.push({ title: p.title, n: n === 1 ? 'Egg' : 'Eggs', t: String(n), box: 1, who: names(plates.map((y, i) => [whole[i] ? few(whole[i]) + ' whole' : '', whites[i] ? few(whites[i]) + (whites[i] > 1 ? ' whites' : ' white') : ''].filter(Boolean).join(' + '))) }); return;
    }
    const h = lineOf(p, all || 1); out.push({ title: p.title, n: h[1], t: all ? h[0] : 'none', none: !all, who: p.a && !p.small && all && !o.serves ? names(x.map(v => (v ? lineOf(p, v)[0].replace('about ', '') : ''))) : [] }); out.push(...choices(o, p.i, all).map(c => Object.assign(c, { who: [] })));
  });
  Object.keys(ADD).forEach(id => { if (box && id === 'eggwhite') return; const v = plates.map(([, z, baby]) => (baby ? 0 : (z.add || {})[id] || 0)), all = v.reduce((a, b) => a + b, 0); if (all) { const w = side(id, all); out.push({ title: w.title, n: w.n, t: w.t, who: names(v.map(a => (a ? side(id, a).t : ''))) }); } });
  return out;
}
/* Are two plates the same, and does one reach its goal? over and short say by how much it doesn't. */
const same = (o, a, b) => partsOf(o).every(p => Math.abs(share(a, p.i) - share(b, p.i)) < 2e-3) && Object.keys(ADD).every(id => Math.abs(((a.add || {})[id] || 0) - ((b.add || {})[id] || 0)) < 2e-3);
function check(n, goal) { const k = n.k - goal.k, p = n.p - goal.p, kOk = Math.abs(k) <= Math.max(25, goal.k * .06), pOk = p >= -Math.max(2, goal.p * .07); return { ok: kOk && pOk, k: kOk ? 0 : k, short: pOk ? 0 : -p, more: p > goal.p * .2 ? p : 0 }; }

/* ───────── Changing a plate by its foods ─────────
   "100 g" of the chicken, "half" the rice, "no" bread, "2 more" eggs. The food is looked for in the recipe the way people call it,
   and the amount is meant as the recipe weighs it, raw or cooked, unless they say otherwise. */
const tidy = z => { const t = {}, x = {}, add = {}; if (z.n && Math.abs(z.n - 1) > 1e-3) t.n = +z.n.toFixed(4); Object.entries(z.x || {}).forEach(([i, v]) => { if (Math.abs(v - 1) > 1e-3) x[i] = +v.toFixed(4); }); Object.entries(z.add || {}).forEach(([id, a]) => { if (a > 0) add[id] = +a.toFixed(2); }); if (Object.keys(x).length) t.x = x; if (Object.keys(add).length) t.add = add; return t; };
/* "Half of it": everything on the plate, what was added to it too. */
const scale = (z, by) => tidy({ n: (z.n || 1) * by, x: z.x, add: Object.fromEntries(Object.entries(z.add || {}).map(([id, a]) => [id, a * by])) });
const WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, couple: 2 };
const NUM = '(?:\\d+(?:[.,]\\d+)?\\s?[½¼¾⅓⅔]|\\d+\\s\\d\\/\\d|\\d+\\/\\d|\\d+(?:[.,]\\d+)?|[½¼¾⅓⅔]|a couple(?: of)?|(?:an?|one|two|three|four|five|six|seven|eight|nine|ten)(?: and a half)?)', UNIT = '(?:kilograms?|kilos?|kg|grams?|gr|g|millilitres?|milliliters?|ml|lit(?:re|er)s?|l|cups?|tablespoons?|tbsps?|teaspoons?|tsps?|spoons?|slices?|pieces?|scoops?|cloves?|cans?|handfuls?)';
const TIMES = [[/^(?:0|no|none|zero|nothing|without|not any)$/, 0], [/^(?:(?:a|one|the) )?half$|^50 ?%$/, .5], [/^(?:a |one )?quarter$/, .25], [/^(?:a |one )?third$/, 1 / 3], [/^two[ -]thirds$/, 2 / 3], [/^three[ -]quarters$/, .75], [/^(?:double|twice)$/, 2], [/^(?:triple|three times)$/, 3], [/^(?:all|everything|the whole|full)$/, 1]];
const kind = u => { u = (u || '').toLowerCase(); return !u ? '' : /^(?:g|gr|gram)/.test(u) ? 'g' : /^k/.test(u) ? 'kg' : /^m/.test(u) ? 'ml' : /^l/.test(u) ? 'l' : /^(?:tb|tab|spoon)/.test(u) ? 'tbsp' : /^t/.test(u) ? 'tsp' : u.replace(/s$/, ''); };
function amountSaid(t) {
  if (typeof t === 'number') return { n: t, u: '' };
  t = String(t == null ? '' : t).toLowerCase().replace(/’/g, "'").replace(/\b(?:about|around|only|just|like|maybe|roughly|approximately|of (?:it|them|the|my)|of)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const by = TIMES.find(x => x[0].test(t)), pc = t.match(/^(\d+) ?%$/); if (by) return { x: by[1] }; if (pc) return { x: pc[1] / 100 };
  const more = /\b(?:more|extra|another)\b|^\+/.test(t), less = /\bless\b|^-/.test(t); t = t.replace(/\b(?:more|extra|another|less)\b|^[+-]/g, ' ').replace(/\s+/g, ' ').trim() || (more ? 'one' : '');
  const half = t.match(new RegExp('^half an? ?(' + UNIT + ')?$')), m = half || t.match(new RegExp('^(' + NUM + ')(?:\\s?(' + UNIT + '))?(?:\\s.*)?$')); if (!m) return null;
  const n = half ? .5 : numberSaid(m[1]), u = kind(half ? half[1] : m[2]); return n == null ? null : Object.assign({ n, u: u || '' }, more ? { more: 1 } : less ? { more: -1 } : null);
}
function numberSaid(t) { t = t.trim(); const w = t.match(/^(?:a )?([a-z]+)( and a half)?/); if (w) return WORDS[w[1]] ? WORDS[w[1]] + (w[2] ? .5 : 0) : null; return valueOf(t.replace(/(\d)\s+(?=[½¼¾⅓⅔])/, '$1')); }
const CALLED = [
  [/^(?:egg )?whites?$|^egg ?whites?$/, p => p.role === 'white', 'eggwhite'], [/^(?:whole |boiled |full )*eggs?$|^yolks?$/, p => p.role === 'egg'], [/^(?:meats?|proteins?)$/, MEATY], [/^beef$/, p => /^(?:steak|mince|rawmince|patty|kafta|meatballs|shawarma|beef)$/.test(p.id)],
  [/^(?:breads?|toasts?|buns?|wraps?|tortillas?|pita|loaf)$/, p => BREADY.test(p.id), 'painmie'], [/^cheeses?$/, p => p.role === 'cheese'], [/^(?:sauces?|dressings?|dips?)$/, p => p.link || /sauce|dressing/i.test(p.text || p.name)], [/^(?:carbs?|starch)$/, p => p.role === 'carb'],
  [/^yog(?:h)?urts?$/, p => /^(?:greek|fullgreek|laban|labansauce|fruityog|yogurt)$/.test(p.id)], [/^(?:veg|vegetables?|veggies|salad|greens)$/, p => p.role === 'veg' && p.a && !p.link], [/^fruits?$/, p => p.role === 'fruit'], [/^(?:fats?|oils?)$/, p => p.role === 'fat'], [/^nuts?$/, p => /nut|almond/.test(p.id)],
];
const SKIP = /\b(?:the|my|our|some|any|of|cooked|raw|dry|uncooked|boiled|grilled|fresh|plain|full)\b/g, stem = w => w.toLowerCase().replace(/(?<=\w{3})(?:(?<=[xo]|ch|sh|ss)e)?s$/, '');
/* Which parts of the recipe somebody means by "the chicken", and what was added to it: [{ p } or { add }]. */
function meant(o, z, food) {
  const said = food.toLowerCase().replace(SKIP, ' ').replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim(); if (!said) return [];
  const ps = partsOf(o).filter(p => p.role !== 'x' && (p.a || p.v.k > 0)), extra = Object.keys(z.add || {}), call = CALLED.find(c => c[0].test(said)), big = l => { const b = l.filter(p => !p.small && p.role !== 'veg'); return (b.length ? b : l).map(p => ({ p })); };
  const added = id => (extra.includes(id) ? [{ add: id }] : []);
  if (call && /egg|white|yolk/.test(said)) return ps.filter(call[1]).map(p => ({ p })).concat(call[2] ? added(call[2]) : []);
  const ws = said.split(' ').map(stem), inText = t => { t = ' ' + t.toLowerCase().replace(/[^\p{L}]+/gu, ' '); return ws.every(w => t.includes(' ' + w)); }, words = ps.filter(p => inText(p.text || p.name)); if (words.length) return big(words).concat(extra.filter(id => inText(ADD[id].name || ADD[id].many)).map(add => ({ add })));
  const more = extra.filter(id => inText(ADD[id].name || ADD[id].many)).map(add => ({ add })); if (more.length) return more;
  if (call) { const l = ps.filter(call[1]); if (l.length) return l.map(p => ({ p })); if (call[2] && extra.includes(call[2])) return added(call[2]); }
  const f = (L.readLine(said)[0] || {}).food; if (!f) return []; const same = ps.filter(p => p.id === f.id); if (same.length) return big(same); if (extra.includes(f.id)) return added(f.id);
  return big(ps.filter(p => f.art && (p.art === f.art || (p.own && L.FOOD[p.id] && L.FOOD[p.id].art === f.art))));
}
/* The plate with these changes, [{ food, amount }]. done: what changed, from and to in words. missed: foods that aren't in it. */
function change(o, z, list) {
  const serves = o.serves || 1, done = [], missed = [], held = new Set(); z = { n: z.n || 1, x: Object.assign({}, z.x), add: Object.assign({}, z.add) };
  list.forEach(({ food, amount }) => {
    food = String(food || '').trim(); const said = amountSaid(amount), all = meant(o, z, food), call = CALLED.find(c => c[0].test(food.toLowerCase())), id = [(L.readLine(food)[0] || { food: {} }).food.id, call && call[2]].find(x => ADD[x]), d = ADD[id];
    if (!said) { missed.push(food); return; }
    if (!all.length) {
      /* Not in the recipe, but something that can go with it. */
      const g = said.x == null && said.more !== -1 && d ? (d.u ? L.readLine(amount + ' ' + food)[0] || {} : { g: said.u && said.u !== d.per ? (L.readLine(amount + ' ' + food)[0] || {}).g : said.n * d.g }).g : 0;
      if (g > 0) { const a = d.u ? near(g, 5) : near(g / d.g, .5); if (a > 0) { z.add[id] = a; held.add(id); done.push({ n: d.u ? d.name : a > 1 ? d.many : d.one, from: '', to: d.u ? a + ' g' : few(a) }); return; } }
      if (said.x !== 0) missed.push(food); return;
    }
    const now = t => (t.add ? z.add[t.add] || 0 : share(z, t.p.i)), set = (t, v) => { if (t.add) z.add[t.add] = Math.max(0, v); else z.x[t.p.i] = Math.max(0, v) / z.n; }, named = t => (t.add ? [ADD[t.add].u ? z.add[t.add] + ' g' : few(z.add[t.add] || 0), ADD[t.add].name || ADD[t.add].many] : now(t) ? halves(t.p, now(t) / serves) : ['none', halves(t.p, 1)[1]]);
    let l = all; if (said.x == null) { const k = t => (t.add ? ADD[t.add].v.k * now(t) : t.p.v.k * (now(t) || 1)), top = all.slice().sort((a, b) => k(b) - k(a))[0]; l = all.filter(t => t === top || (top.p && t.p && ((t.p.id && t.p.id === top.p.id) || (t.p.link && t.p.link === top.p.link && /sauce|dressing|dip/i.test(food))))); }
    const was = l.map(t => named(t)), is = l.map(now); l.forEach(t => held.add(t.add || t.p.i));
    if (said.x != null) l.forEach((t, i) => set(t, is[i] * said.x));
    else {
      /* In the unit it is counted in, or else in grams. */
      const t0 = l[0], own = t0.add ? (ADD[t0.add].u || '') : t0.p.u === 'pc' ? '' : t0.p.u || '', counted = !own || own === 'slice' || own === 'clove', same = said.u === own || (counted && (!said.u || said.u === 'slice' || said.u === 'piece'));
      const state = ((food + ' ' + amount).match(/\b(?:raw|uncooked|dry|cooked|boiled|grilled)\b/i) || [''])[0].toLowerCase(), read = L.readLine((said.n + ' ' + (said.u || '') + ' ' + (state && !food.toLowerCase().includes(state) ? state + ' ' : '') + food).replace(/\s+/g, ' '))[0];
      const per = t => (same ? (t.add ? 1 : t.p.a) : t.add ? ADD[t.add].g : t.p.g) / (t.add ? 1 : serves), have = l.reduce((a, t, i) => a + is[i] * per(t), 0);
      let want = same ? said.n : said.u === 'g' || said.u === 'ml' ? said.n : said.u === 'kg' || said.u === 'l' ? said.n * 1000 : read ? read.g : null; if (want == null) { missed.push(food); return; }
      /* "60 g of dry rice" for a line that says cooked: the same calories. */
      const raw = t => /raw|dry/.test(t) && !/after/.test(t), is0 = t0.p && (t0.p.own ? t0.p.own.state : (t0.p.text.match(/\b(?:raw|uncooked|dry|cooked|boiled|grilled)\b|after cooking/i) || [''])[0].toLowerCase());
      if (state && is0 && raw(state) !== raw(is0) && read && t0.p.g && (!same || own === 'g')) { const k = t0.p.v.k * serves / t0.p.g * 100; if (k > 0) want = near(want * read.food.k / k, 5); }
      if (said.more) want = Math.max(0, have + said.more * want);
      if (have > 0) l.forEach((t, i) => set(t, is[i] * want / have)); else set(t0, want / per(t0));
    }
    if (l.length > 1 && said.x != null && l.every(t => t.p && t.p.link)) { done.push({ n: food, from: '', to: said.x ? 'x' + few(said.x) : 'none', x: said.x }); return; }
    l.forEach((t, i) => { const to = t.add && !z.add[t.add] ? ['none'] : named(t); if (to[0] !== was[i][0]) done.push({ n: was[i][1], from: was[i][0], to: to[0] }); else if (Math.abs(now(t) - is[i]) < 1e-6) done.push({ n: was[i][1], same: 1, to: to[0] }); });
  });
  const to = tidy(z), keep = [...held]; return { z: to, done, missed, held: { x: Object.fromEntries(keep.filter(i => !ADD[i]).map(i => [i, share(to, i)])), add: Object.fromEntries(keep.filter(i => ADD[i]).map(i => [i, (to.add || {})[i] || 0])) } };
}

/* ───────── What somebody says about a meal ─────────
   "I ate the breakfast, but I only had 100 g of chicken and no bread." Gives the meal (slot), the changes (list), how much of all
   of it (whole), meal: 1 when the meal itself is named and not only "for lunch", the words that may be the name of a meal (rest), and ate: 2 when it was eaten, 1 for "I only have". Null for
   anything that isn't plainly this. */
const MEALS = { breakfast: 'b', lunch: 'l', dinner: 'd', supper: 'd', snack: 's' }, AMT = '(?:' + NUM + '(?:\\s?' + UNIT + '\\b)?|half an?(?:\\s' + UNIT + ')?|(?:a |one |the )?half|(?:a |one )?quarter|(?:a |one )?third|two[ -]thirds|three[ -]quarters|double|twice|triple|\\d+ ?%)(?: (?:more|extra))?';
const IT = /^(?:it|that|this|them|all|everything|(?:the |my |a )?(?:whole |full |entire )?(?:portion|plate|meal|recipe|dish|food|thing))$/, FOODISH = /^(?:[\p{L}'-]+ ?){1,5}$/u;
function hear(text) {
  let s = ' ' + text.trim().toLowerCase().replace(/’/g, "'").replace(/^(?:please )?(?:can|could|would|will) you (?:please )?/, '').replace(/\b(?:dont|do not)\b/g, "don't").replace(/\bi'?ve\b/g, 'i').replace(/\b(?:didnt|did not)\b/g, "didn't").replace(/(\d)(?=(?:grams?|gr|g|ml|kg)\b)/g, '$1 ') + ' ';
  if (/\?|\b(?:yesterday|tomorrow|also|who|what|how|why|when|should|could|would|can|if|recipe for|swap|plan)\b/.test(s)) return null;
  s = s.replace(/\b(?:okay|ok|well|so|um+|uh+|like|basically|actually|unfortunately|sadly|honestly|really|maybe|about|around|roughly|approximately|i think|i guess|you know|please|hey|hi|hello|claude|peckish|then|today|this (?:morning|evening|afternoon)|already|now|sorry|oh|oops|yeah|yes|(?:or )?(?:something|anything) like that|or (?:something|whatever)|for me|in total|though|instead(?! of)|as planned)\b/g, ' ');
  s = s.replace(/\b(?:a|one) (portion|serving|plate) and a half\b/g, '1.5 $1s').replace(/\bexcept (?:that|for)\b/g, 'except');
  const out = { slot: '', meal: 0, list: [], whole: 0, rest: [] }; let none = false, ok = true, ate = /\b(?:log|logged|ate|eaten|had|finished|skipped|left)\b|\b(?:did|didn't) (?:eat|have)\b|\badd (?:the |my )?(?:breakfast|lunch|dinner|supper)\b/.test(s) ? 2 : /\b(?:have|having|eat)\b/.test(s) ? 1 : 0;
  /* What the app does anyway. */
  s = s.replace(/\s+/g, ' ').replace(/\b(?:and |then |so |just |can you |you can )*(?:adjust|update|fix|correct|recalculate|redo|change|recount)s? (?:the |my )?(?:totals?|numbers|log|calories|macros|dashboard|rest|recipe|meal|it)?(?: (?:and )?(?:then )?(?:adds?|logs?) (?:it|that))?(?= *(?:[,.;!]|$))/g, ' ');
  /* "100 g instead of 150" and "100 g, not 150": the first one counts. */
  let fix = false; s = s.replace(new RegExp('(?:,? (?:instead of|rather than|not) (?:the )?' + AMT + ')(?= *(?:[,.;!]|$| and | but | of | for ))', 'g'), () => { fix = true; return ' '; }); if (/ instead of | rather than /.test(s)) return null;
  const bits = s.split(/[.,;:!]+(?!\d)|\bbut\b|\band\b(?! a half)|\bbecause\b|\bwith(?!out)\b|\+|&|(?<=\S )(?=(?:without|minus|except|no)\b)/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  bits.forEach(b => {
    if (!ok) return; const sure = /\b(?:only|just)\b/.test(b), adds = /^(?:(?:i|we) )?(?:also )?add(?:ed)?\b/.test(b); let left = false;
    b = b.replace(/\b(?:only|just)\b/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:i|we) )?(?:have|had|got|there(?:'s| is| was| are| were)) no /, 'no ').replace(/^(?:(?:i|we)(?:'m|'re| am| are)? )?(?:ran |run )?out of /, 'no '); const no = b.match(/^(?:(?:i|we) )?(?:(?:didn't|don't) (?:have|eat|use|take|put|add|get|want)|skipped|left out|leave out|without|no|minus|remove|except)(?: (?:the|my|any|an?))? (.+)$/), rest = b.match(/^(?:(?:i|we) )?left (.+)$/);
    if (no && !/^\d/.test(no[1])) b = no[1]; else if (rest) { b = rest[1]; left = true; }
    const neg = !!no && !/^\d/.test(no[1]);
    for (let i = 0; i < 8; i++) { const was = b; b = b.replace(/^(?:i|we|it|there|did|do|was|were|is|are|had|have|having|ate|eat|eaten|got|took|take|used|use|put|made|make|finished|cooked|change|changed|set|log|logged|add|added|to|for|at|on|in|my whole|be)\b ?/, '').trim(); if (b === was) break; }
    const meal = b.match(/^(?:(?:the|my|our|a|this|that|today's|whole|full|entire|all(?: of)?|planned) )*(breakfast|lunch|dinner|supper|snack)(?: (?:as it (?:is|was)|all of it|recipe|meal))?$/); if (meal) { if (neg) { ok = false; return; } out.slot = MEALS[meal[1]]; out.meal = 1; if (/\b(?:whole|full|entire|all)\b/.test(b)) out.whole = 1; return; }
    b = b.replace(/\b(?:for|at|of|in|from|to) (?:(?:the|my|our|today's) )?(breakfast|lunch|dinner|supper|snack)$/, (t, m) => { out.slot = MEALS[m]; return ''; }).trim(); if (!b) return;
    /* How much of the whole meal. */
    const all = b.match(new RegExp('^(' + AMT + ')(?: of)?(?: (?:the|my|our))?(?: (breakfast|lunch|dinner|supper|snack|it|that|this|portions?|plate|meal|dish|recipe|serving|servings))?$')), amt = all && amountSaid(all[1]), name = all && all[2] || '';
    if (all && !neg && amt && (amt.x != null || (/^(?:portion|serving)/.test(name) && !amt.u))) { if (MEALS[name]) { out.slot = MEALS[name]; out.meal = 1; } out.whole = amt.x != null ? (left ? 1 - amt.x : amt.x) : amt.n; out.portions = amt.x == null; return; }
    if (IT.test(b)) { if (neg) ok = false; return; }
    const head = b.match(new RegExp('^(?:the |my )?(' + AMT + ')(?: of)?(?: (?:the|my|our|a|an))? (.+)$')), tail = b.match(new RegExp('^(?:the |my )?(.+?) (?:to |was |is |were |at |= ?|: ?)?(' + AMT + ')$'));
    const it = neg ? { food: b, amount: 'none' } : head ? { food: head[2], amount: head[1] } : tail ? { food: tail[1], amount: tail[2] } : left ? { food: b, amount: 'none' } : none && out.list.length ? { food: b, amount: 'none' } : null;
    if (!it) { if (FOODISH.test(b)) out.rest.push(b); else ok = false; none = false; return; }
    /* "My snack was only half." */
    const of = MEALS[it.food.replace(/^(?:the|my|our) /, '')], part = of && !neg && amountSaid(it.amount); if (of) { if (!part || part.x == null) { ok = false; return; } out.slot = of; out.meal = 1; out.whole = left ? 1 - part.x : part.x; return; }
    if (left && amountSaid(it.amount).x) it.amount = Math.round((1 - amountSaid(it.amount).x) * 100) + '%'; it.food = it.food.replace(/^(?:the|my|our|any|some|a|an) /, '').replace(/ (?:left|in it|on it|inside|of it)$/, '').trim(); if (!FOODISH.test(it.food)) { ok = false; return; }
    /* "2 eggs extra", "add an egg". */
    const extra = it.food.match(/^(.+) (?:extra|more)$/); if (extra) it.food = extra[1]; if ((extra || adds) && /^[\d½¼¾⅓⅔]|^(?:an?|one|two|three|four|five|six)\b/.test(it.amount) && !/more|extra|%/.test(it.amount)) it.amount += ' more';
    none = it.amount === 'none'; it.sure = sure || none || fix ? 1 : 0;
    /* The same food twice, "I have 150 g of chicken, I just had 100": what they just had, or else what they said last. */
    const key = f => f.replace(SKIP, ' ').split(/\s+/).filter(Boolean).map(stem).sort().join(' '), old = out.list.findIndex(x => key(x.food) === key(it.food)); if (old < 0) out.list.push(it); else if (it.sure >= out.list[old].sure) out.list[old] = it;
  });
  if (!ok) return null; out.ate = ate; return out.slot || out.list.length || out.whole || out.rest.length ? out : null;
}

return { ADD, partsOf, best, sum, share, plain, sized, split, few, textOf, halves, levels, offers, near, brief, scale, change, hear, tidy, meant, entry, usual, unwanted, nameOf, kept, short: shortName, addText, amountSaid, amountNow, set, nudge, rows, together, same, check, valueOf: t => { const v = valueOf(String(t).trim().replace(/(\d)\s+(?=[½¼¾⅓⅔])/, '$1')); return Number.isFinite(v) ? v : null; } };
})();
