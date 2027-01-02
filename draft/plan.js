/* Peckish, planning the week: the collection of meals (meals.js), the cards to swipe, their filters, a meal's own page and the
   week itself. Plan(app) takes what it needs from app.js and gives back what app.js shows and calls. The styles are in index.html.

   A meal in the plan is an entry like any other, with a few more fields: via 'week', r its id in the collection, mix the amounts on
   the plate (fit.js), and t its minutes. Its photo is found by that id, so it can be shown before the collection has loaded. */
window.Plan = app => {
const { $, $$, esc, nf, cap, few, plain, uid, hash, later, addDays, dateOf, weekStart, EASE, reduce, MEMBERS, SLOT, ICON, prof, ents, dayRec, goals, hush, save, toast, openSheet, closeSheet, layer, unlayer, dayText, putBack, logPlanned } = app;
const S = () => app.state(), NOW = () => app.today(), B = window.Book, E = window.Edits, sheet = $('#sheet');
const ORDER = ['b', 'l', 'd', 's'], LOTS = { b: 'breakfasts', l: 'lunches', d: 'dinners', s: 'snacks' }, KINDS = { b: 'Breakfast', l: 'Lunch', d: 'Dinner', s: 'Snacks' };
const ic = (d, s, w) => '<svg width="' + (s || 22) + '" height="' + (s || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
const I = {
  close: ic('M6 6l12 12M18 6 6 18', 22, 2), no: ic('M6.5 6.5l11 11M17.5 6.5l-11 11', 28, 2.4), yes: ic('m5 12.8 4.6 4.6L19.4 7', 30, 2.6), undo: ic('M8.5 5 4.5 9l4 4M4.5 9H14a5.5 5.5 0 0 1 0 11h-3', 22, 2),
  filter: ic('M5 7.5h14M8 12h8M10.5 16.5h3', 24, 2), up: ic('m6.5 14 5.5-5.5 5.5 5.5', 20, 2.2), never: ic('M9.9 9.9a3 3 0 1 0 4.2 4.2M10.7 5.1Q11.3 5 12 5c6 0 9 7 9 7a13 13 0 0 1-1.5 2.5M6.6 6.6A13 13 0 0 0 3 12s3 7 9 7a9.7 9.7 0 0 0 5.4-1.6M4 4l16 16', 21, 1.7),
  plus: ic('M12 6v12M6 12h12', 20, 1.8), go: ic('m9 6 6 6-6 6', 18, 2), check: ic('m5 12.5 4.5 4.5L19 7.5', 14, 3),
};

/* ───────── The collection ───────── */
let by = null, all = [], hid = null;
function ready() {
  if (by) return true; const X = window.MEALS; if (!X) return false;
  by = new Map(); hid = new Set(X.hidden);
  all = E.rows(X.list).map(r => {
    /* Many names carry their translation in brackets. It is shown on a line of its own. */
    const t = r[1].match(/^(.+?)(?:\s*\(([^()]+)\))?$/), o = { id: r[0], n: t[1], sub: t[2] || '', slots: r[2], k: r[3], p: r[4], f: r[5], c: Math.max(0, Math.round(r[6] - r[7])), b: Math.round(r[7]), est: r[8], serves: r[9], t: r[10], dish: typeof r[11] === 'number' ? X.dishes[r[11]] : r[11], from: typeof r[12] === 'number' ? X.cuisines[r[12]] : r[12], fill: r[13], has: r[14], ing: r[15], steps: r[16], tips: r[17] || [], baby: r[18], fl: r[19] };
    o.ti = look(o).ti; by.set(o.id, o); return o;
  }).filter(o => !E.off(o.id));   /* taken out: still there for a plan that has it, but offered nowhere */
  return true;
}
/* Something was changed on the page to manage meals. */
function anew() { by = null; hay.clear(); }
const meal = id => (ready() && by.get(id)) || null;
/* A planned food that isn't from the collection, as if it were a meal of it. */
const loose = e => ({ id: e.r || '', n: e.n, sub: '', slots: e.slot, k: e.k, p: e.p, f: e.f, c: e.c, b: e.b, est: 0, serves: 0, t: 0, from: 'Other', ti: look(e).ti, ing: [], steps: [], tips: [], baby: [0] });
/* Every word of a recipe, from the collection or from the family's own cookbook, for searching. */
const hay = new Map(), wordsOf = o => hay.get(o) || hay.set(o, ' ' + plain((o.ing ? [o.n, o.sub, o.dish, o.from].concat(o.ing.flatMap(g => g[1])) : [o.n].concat(o.i.map(l => (B.ING[l.id] || { n: '' }).n))).join(' ')).replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ').get(o);
const root = w => plain(w).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/(?<=\w{3})(?:(?<=[xo]|ch|sh|ss)e)?s$/, '');
/* The word as it stands in a recipe, "anchovy" and "anchovies" alike. In a search it can be the beginning of a word, with whole it can't. */
const forms = new Map();
function form(w, whole) { const k = (whole ? '=' : '') + w; return forms.get(k) || forms.set(k, new RegExp(' ' + root(w).replace(/(?<=[^aeiou ])(?:y|ie)$/, '(?:y|ie)') + (whole ? '(?:e?s)? ' : ''))).get(k); }
/* One of the known ingredients, or any word someone typed. */
function has(o, w, whole) { const i = window.MEALS.find.indexOf(w); return i >= 0 ? !!(o.has >>> i & 1) : form(w, whole).test(wordsOf(o)); }

/* Meals this person never wants to see again. A few start out that way. */
const never = id => { const n = prof(S().me).never; return n && n[id] != null ? !!n[id] : ready() && hid.has(id); };
function setNever(id, on) { const p = prof(S().me), n = Object.assign({}, p.never); if (on === hid.has(id)) delete n[id]; else n[id] = on ? 1 : 0; p.never = n; }
const nevers = () => (ready() ? all.filter(o => never(o.id)) : []);

/* ───────── Plates ─────────
   Everyone eats the same meal, adjusted to them: their calories and protein for that time of day decide how much of each ingredient
   is on their plate (fit.js), and every amount can be changed by hand. Snacks and sauces are taken as they are written. */
const Fit = window.Fit, goalOf = (m, slot) => B.mealGoal(prof(m), slot), times = (o, x) => ({ k: x === 1 ? o.k : Math.round(o.k * x / 5) * 5, p: Math.round(o.p * x), f: Math.round(o.f * x), c: Math.round(o.c * x), b: Math.round(o.b * x) });
const portions = x => few(x) + (x > 1 ? ' portions' : ' portion'), lower = s => s.charAt(0).toLowerCase() + s.slice(1), fiveOf = n => ({ k: n.k, p: n.p, f: n.f, c: n.c, b: n.b });
/* A recipe of the family's own cookbook, as if it were a meal of the collection. What fit.js reads is the recipe itself, its src. */
const homely = new Map();
function home(r) {
  let M = homely.get(r.id); if (M && M.src === r) return M;
  M = Object.assign({ src: r, id: r.id, n: r.n, sub: '', slots: r.m, est: 0, serves: 0, t: r.t, from: 'Other', dish: r.dish, fl: 0, ing: [], steps: r.steps, tips: [], baby: [r.rhea ? 1 : 0], ti: look(r).ti }, Fit.sum(r, {})); homely.set(r.id, M); return M;
}
const src = M => M.src || M, recipe = id => meal(id) || (B.RECIPES[id] ? home(B.RECIPES[id]) : null);
/* What nobody here wants is never added to a plate: what the filters leave out, and what somebody's preferences are against. */
function unwanted(M, m) {
  const decks = MEMBERS.map(x => prof(x).deck).filter(Boolean), against = (prof(m).prefs || []).map(x => x.t).filter(t => /\b(?:no|not|never|without|avoids?|hates?|dislikes?|allerg\w+|intoleran\w+|don.t|doesn.t|can.t|free|vegetarian|vegan)\b/i.test(t));
  return Fit.unwanted(decks.flatMap(d => d.out || []).concat(against, M.fl & 2 && decks.some(d => Object.values(d).some(f => f && f.quick && f.quick.includes('veg'))) ? 'vegetarian' : []));
}
/* The plate that fits somebody. */
const plate = (M, m, slot) => Fit.usual(src(M), goalOf(m, slot), slot, unwanted(M, m));
/* Puts a plate into an entry: the one someone decided on, or the one that fits. */
const serve = (e, M, m, z) => Object.assign(e, Fit.entry(src(M), z || plate(M, m, e.slot), z || e.slot === 's' ? null : goalOf(m, e.slot)));
/* The plate for other calories than usual, like a bigger lunch after no breakfast. Without a word about protein, it keeps its share. */
function plateFor(M, m, slot, k, p) { const g = goalOf(m, slot); return Fit.best(src(M), { k, p: p == null ? Math.round(g.p * k / Math.max(1, g.k)) : p }, unwanted(M, m)); }

/* What a baby gets of it: that part comes out before salt, spices and sauce. */
function forBaby(o) {
  const [ok, cook, offer, off, ask, scoop, soft] = o.baby, bare = t => t.replace(/\s*\([^)]*\)/g, '');
  if (!ok) return { ok, text: 'Nothing in this one suits a baby as it is written. Plan something else for ' + prof('rhea').name + '.' };
  if (o.src) { const r = o.src.rhea; return { ok, n: cap(r[1].split(/,? before|\. | until/)[0]), text: r[1] + '. ' + r[2] + '.' }; }
  return {
    ok, n: cap(bare([cook && (soft ? 'soft ' : 'plain ') + cook, offer].filter(Boolean).join(', '))) || 'A part of it',
    text: [scoop ? 'Scoop out a portion before adding salt, stock or spices, then blend or mash it.' : '', cook ? 'Cook some ' + cook + (soft ? ' until very soft.' : ' plain, before any salt, spices or sauce, then mash it or cut it into finger-size strips.') : '', offer ? 'Offer some ' + offer + '.' : '', off ? 'Leave out ' + off + '.' : '', ask ? 'Ask your paediatrician before offering ' + ask + '.' : ''].filter(Boolean).join(' '),
  };
}
/* Does a part of the recipe belong to that? */
function babyPart(M) {
  const t = ' ' + plain(M.src ? (M.src.rhea || ['', ''])[1].split(/ before | no /i)[0] : M.baby.slice(1, 3).filter(Boolean).join(' ').replace(/\([^)]*\)/g, ' ')).replace(/[^\p{L}]+/gu, ' ').split(' ').map(root).join(' ') + ' ';
  const other = /^(?:cook|plain|fresh|whole|boil|light|extra|large|small|medium|lean|dry|raw|chop|dice|slice|mince|grill|sweet|soft|mash|greek|piece|strip|with|and|or)/;
  return p => p.role !== 'x' && (p.name || Fit.split(p.text)[1]).replace(/\([^)]*\)|,.*$/g, ' ').split(/[^\p{L}]+/u).map(root).some(w => w.length > 2 && !other.test(w) && t.includes(' ' + w + ' '));
}
/* A meal as an entry in someone's plan, or null when it has nothing for them. z: their plate, when they decided on it themselves. */
function make(m, o, slot, z, st, via) {
  const M = o.i ? home(o) : o, e = { id: uid(), slot, r: M.id, n: M.n, st: st || 'planned', via: via || 'week', t: M.t };
  if (prof(m).baby) { const y = forBaby(M); return y.ok ? Object.assign(e, { n: y.n, baby: 1 }, M.src ? fiveOf(B.portion(M.src, { baby: true })) : times(M, .25)) : null; }
  return M.slots === 'x' ? Object.assign(e, { q: '1 portion' }, times(M, 1)) : serve(e, M, m, z);
}
/* Planned meals were made for a goal. When that changes, or the recipe, or what nobody wants, they are adjusted again: from today on,
   and only where nobody set the amounts by hand. The ones from before only came in portions: those the app had sized are adjusted, a size that
   somebody chose stays, in amounts. Says whether anything changed. */
const USUAL = { b: 330, l: 500, d: 343, s: 100 }, wasPlate = (m, slot) => { const p = prof(m); return (p.plate && p.plate[slot]) || (slot === 's' ? 1 : Math.max(.5, Math.min(4, Math.round(goalOf(m, slot).k / USUAL[slot] * 4) / 4))); };
function refit() {
  let any = false;
  Object.keys(S().days).forEach(iso => { if (iso >= NOW()) MEMBERS.forEach(m => { if (!prof(m).baby) ents(iso, m).forEach(e => {
    const M = e.st === 'planned' && !e.baby && e.r ? recipe(e.r) : null; if (!M || M.slots === 'x') return; const g = goalOf(m, e.slot);
    if (e.mix && !e.fit) return; const o = src(M), z = e.mix || (M.src ? !e.fac : !e.fac || e.fac === wasPlate(m, e.slot)) ? plate(M, m, e.slot) : null, n = z && Fit.sum(o, z);
    if (e.mix && e.fit[0] === g.k && e.fit[1] === g.p && e.mix.of === Fit.partsOf(o).length && n.k === e.k && n.p === e.p && Fit.same(o, Fit.kept(o, e), z)) return;
    serve(e, M, m, z ? null : Fit.kept(o, e)); any = true;
  }); }); });
  return any;
}
/* Steps are never rewritten, so an amount in them is the recipe's own. */
const counted = l => l.some(s => /[\d¼½¾⅓⅔]\s*(g|kg|ml|l|cups?|tbsp|tsp|tablespoons?|teaspoons?|slices?|pieces?|scoops?|eggs?|cans?|loaf|loaves)\b/i.test(s));
/* A recipe in words, with the amounts on this plate. */
function written(M, z) {
  const X = window.MEALS, text = M.src ? '' : (M.n + ' ' + M.ing.flatMap(g => g[1]).concat(M.steps).join(' ')).toLowerCase(), q = text.includes('see marinades') && X.marinades.find(y => y.name === marinadeOf(text));
  return {
    ingredients: Fit.rows(src(M), z).map(r => (r.title && !r.add ? r.title + ': ' : '') + [r.none ? 'no' : r.t, r.n].filter(Boolean).join(' ') + (r.was ? ' (' + r.was + ' in the recipe)' : r.add ? ' (added)' : '')), amounts_make: M.serves ? portions(M.serves) : undefined, this_plate: M.serves ? Fit.brief(M, z) : undefined,
    marinade: q ? q.text : undefined, steps: M.steps.filter(s => s !== '@rhea').map(s => (M.src ? s.replace('|', ', about ') + (s.includes('|') ? ' min' : '') : s)), tips: M.tips.length ? M.tips : undefined,
  };
}

/* ── The plate on a page ──
   Line by line, with − and + wherever an amount can be changed. mem is what the page remembers while it is open: how much of
   everything there is, and which added things stay in the list at none. hand: it can be changed. */
const memory = () => ({ x: 1, z: null, more: [] });
function plateHTML(M, z, mem, hand, m) {
  const o = src(M), st = (key, text, name, least) => '<span class="st"><button type="button" data-amt="' + key + '|-1" aria-label="Less: ' + esc(name) + '"' + (least ? ' disabled' : '') + '>−</button><output class="tnum" data-k="' + key + '">' + esc(text) + '</output><button type="button" data-amt="' + key + '|1" aria-label="More: ' + esc(name) + '">+</button></span>';
  const row = (name, small, right, cls) => '<li' + (cls ? ' class="' + cls + '"' : '') + '><span>' + name + (small ? '<small class="tnum">' + small + '</small>' : '') + '</span>' + right + '</li>', part = x => Math.round(x * 100) + '%';
  const groups = []; Fit.rows(o, z, mem.more).forEach(r => { const g = groups[groups.length - 1]; if (g && g.t === r.title) g.l.push(r); else groups.push({ t: r.title, l: [r] }); });
  const top = !hand ? '' : M.serves ? row('Your part of it', 'The recipe makes about ' + portions(M.serves), st('n', portions(z.n || 1), 'your part', (z.n || 1) <= .25), 'lead') : row('Everything', '', st('all', part(mem.x), 'everything', mem.x <= .25), 'lead');
  /* What is in a sauce goes up and down together, so it has one − and one + for all of it. */
  const list = groups.map(g => {
    const sauce = hand && !M.serves && (g.l.find(r => r.link) || {}).link, x = sauce && Fit.partsOf(o).reduce((a, p) => a + (p.link === sauce ? p.v.k : 0), 0) > 18 ? Fit.amountNow(o, z, sauce) : -1;
    return (x >= 0 ? '<ul class="ing mix">' + row(esc(g.t), '', st(sauce, part(x), g.t, !x), 'lead') + '</ul>' : g.t ? '<p class="f-kind">' + esc(g.t) + '</p>' : '') + '<ul class="ing' + (hand ? ' mix' : '') + '">' + g.l.map(r => {
      const small = [r.was ? esc(r.was) + ' in the recipe' : '', r.add && g.t !== 'Added' ? 'added' : ''].filter(Boolean).join(' · ');
      return r.other ? '<li class="or"><span>' + esc(r.n) + '</span></li>' : row(esc(r.n), small, hand && r.hand ? st(r.what, r.t, r.n, r.none) : r.t ? '<b class="tnum" data-k="' + r.what + '">' + esc(r.t) + '</b>' : '', r.none ? 'none' : '');
    }).join('') + '</ul>';
  }).join('');
  const offer = !hand ? [] : Object.entries(Fit.offers(o, Fit.partsOf(o), m ? unwanted(M, m) : [], false, z.x)).sort((a, b) => a[1] - b[1]).map(x => x[0]).filter(id => !(z.add || {})[id] && !mem.more.includes(id)).slice(0, 5);
  return (top ? '<ul class="ing mix">' + top + '</ul>' : '') + list + (offer.length ? '<p class="f-kind">Add</p><div class="chips">' + offer.map(id => '<button class="chip plus" type="button" data-plus="' + id + '">' + esc(Fit.nameOf(id)) + '</button>').join('') + '</div>' : '');
}
/* The plate after a tap on one of these. */
function tapped(M, z, d, mem) {
  const o = src(M); let to; if (d.plus) { mem.more.push(d.plus); to = Fit.set(o, z, d.plus, Fit.ADD[d.plus].min); }
  else {
    const [key, way] = d.amt.split('|'), by = Number(way); if (Fit.ADD[key] && !mem.more.includes(key)) mem.more.push(key);
    if (key === 'all') { const base = mem.z || (mem.z = Fit.scale(z, 1 / mem.x)); mem.x = Math.max(.25, Math.min(4, mem.x + by * .25)); return Fit.scale(base, mem.x); }
    to = Fit.nudge(o, z, /^\d+$/.test(key) ? Number(key) : key, by);
  }
  mem.z = mem.x === 1 ? null : Fit.scale(to, 1 / mem.x); return to;
}

/* Every meal is shown by its photo, in a glass ball (shots.js). */
const { of: shotOf, look, file: fileOf, ink: inkOf, ball, balls, draw: drawBall, title } = window.Shots({ esc, later });

/* ───────── The week ─────────
   Which days there are, what is on them, and what is still open. */
const days = s => [0, 1, 2, 3, 4, 5, 6].map(i => addDays(s, i));
const auto = x => x.st === 'planned' && !x.via;   /* put there by the app itself, see fillPlan() in app.js: gives way to what someone chose */
/* A week that somebody planned: from then on the app adds nothing to it. */
const planning = iso => days(weekStart(iso)).some(d => MEMBERS.some(m => ents(d, m).some(x => x.via === 'week')));
const LATE = { b: 11, l: 16, d: 22, s: 22 };
const over = (iso, slot) => iso < NOW() || (iso === NOW() && new Date().getHours() >= LATE[slot]);
const taken = (iso, m, slot) => ents(iso, m).some(x => x.slot === slot && !auto(x));
const cfg = () => prof(S().me).deck || {}, edit = () => { const p = prof(S().me); return p.deck = JSON.parse(JSON.stringify(p.deck || {})); };
/* Who the meals are planned for. There is always at least one grown-up. */
const team = () => { const no = cfg().without || [], t = MEMBERS.filter(m => !no.includes(m)); return t.some(m => !prof(m).baby) ? t : MEMBERS; };
const grown = () => team().filter(m => !prof(m).baby);
/* While one place of the week is filled, only those who eat there count. */
const eaters = () => (dk.on && dk.one ? dk.one.who : team()), diners = () => eaters().filter(m => !prof(m).baby);
const full = (iso, slot) => grown().every(m => taken(iso, m, slot));
const open = (iso, slot) => !over(iso, slot) && !full(iso, slot);
const count = (s, slot) => days(s).filter(iso => grown().some(m => taken(iso, m, slot))).length;
const dayWord = (iso, how) => dateOf(iso).toLocaleDateString('en-GB', { weekday: how || 'long' });
const whichDay = iso => (iso === NOW() ? 'today' : iso === addDays(NOW(), 1) ? 'tomorrow' : dayWord(iso));
const span = s => { const a = dateOf(s), z = dateOf(addDays(s, 6)), mo = d => d.toLocaleDateString('en-GB', { month: 'short' }); return a.getDate() + (mo(a) === mo(z) ? '' : ' ' + mo(a)) + ' – ' + z.getDate() + ' ' + mo(z); };
function weekName(s) { const n = Math.round((dateOf(s) - dateOf(weekStart(NOW()))) / 6048e5); return { '-1': 'Last week', 0: 'This week', 1: 'Next week' }[n] || (n > 1 ? 'In ' + n + ' weeks' : -n + ' weeks ago'); }
/* The week to plan: this one on a Monday or when it was planned already, otherwise the next. */
const week = { s: '', day: '' };
function shown() {
  if (week.s && week.day === NOW()) return week.s;
  const s = weekStart(NOW()); week.day = NOW(); return week.s = planning(s) || s === NOW() ? s : addDays(s, 7);
}

/* Plans a meal for these people. Whoever chose something else for that day keeps it, unless it is replaced on purpose. size: plates
   that were decided on by hand. */
function put(iso, slot, o, who, size, instead, via) {
  who.forEach(m => {
    const list = dayRec(iso).e[m], e = make(m, o, slot, size && size[m], 'planned', via); if (!instead && taken(iso, m, slot)) return;
    for (let i = list.length; i--;) if (list[i].slot === slot && list[i].st === 'planned' && (e || instead)) list.splice(i, 1);
    if (e) list.push(e);
  });
}
/* Does something to these days that can be taken back, and says how. */
function change(isos, go) { const was = {}, now = {}; isos.forEach(iso => { was[iso] = dayText(iso); }); go(); isos.forEach(iso => { now[iso] = dayText(iso); }); return () => isos.forEach(iso => putBack(iso, was[iso], now[iso])); }

/* ───────── Filters ─────────
   Ranges, ingredients to include and the quick ones belong to one kind of meal, ingredients to leave out to all of them. They are
   kept with the settings of the person whose phone it is. The ranges are about the recipe as it is written, because on the plate
   every meal fits the person. Of two proteins or two kinds of carbs one is enough, the rest must all be in. */
const FOODS = [['Protein', 1, ['Chicken', 'Beef', 'Turkey', 'Salmon', 'Tuna', 'Shrimp', 'Fish', 'Eggs', 'Beans', 'Protein powder']], ['Carbs', 1, ['Bread', 'Rice', 'Pasta', 'Potato', 'Oats']], ['The rest', 0, ['Cheese', 'Yoghurt', 'Avocado', 'Mushrooms', 'Tomato', 'Onion', 'Garlic', 'Nuts', 'Fruit', 'Chocolate', 'Spicy', 'Sweetener', 'Dairy']]];
const KNOWN = FOODS.flatMap(x => x[2]);
/* How much of a recipe would have to change to fit everyone who eats it, 0 nothing and 1 a lot. More or less of everything is easy,
   what counts is how much protein comes with the calories. */
const effort = (o, slot) => (slot === 's' ? 0 : Math.max(0, ...diners().map(m => { const g = goalOf(m, slot); return g.k < 100 || !o.k ? 0 : Math.min(1, 1.6 * Math.max(0, 1 - o.p / o.k / (g.p / g.k || 1)) + .5 * Math.max(0, Math.abs(Math.log(g.k / o.k)) - .35)); })));
const QUICK = { near: ['Close to your goals', (o, slot) => effort(o, slot) < .12], fast: ['20 min or less', o => o.t <= 20], cold: ['No cooking', o => o.fl & 4], low: ['Low carb', o => o.fl & 1], veg: ['Vegetarian', o => o.fl & 2], full: ['Very filling', o => o.fill === 2], baby: ['', o => o.baby[0] === 2] };
const quickName = k => QUICK[k][0] || 'Easy to share with ' + prof('rhea').name;
const inside = (v, r) => !r || ((r[0] == null || v >= r[0]) && (r[1] == null || v <= r[1]));
function fits(o, slot) {
  const F = cfg(), f = F[slot] || {}, want = f.in || [];
  if (!inside(o.k, f.k) || !inside(o.p, f.p) || (F.out || []).some(w => has(o, w))) return false;
  for (const [, any, list] of FOODS) { const w = want.filter(x => list.includes(x)); if (w.length && !(any ? w.some(x => has(o, x)) : w.every(x => has(o, x)))) return false; }
  return want.every(w => KNOWN.includes(w) || has(o, w)) && (f.quick || []).every(k => !QUICK[k] || QUICK[k][1](o, slot)) && (!f.from || !f.from.length || f.from.includes(o.from));
}
const choice = slot => all.filter(o => o.slots.includes(slot) && !never(o.id) && (o.baby[0] || diners().length) && fits(o, slot));
function filtersOn(slot) { const F = cfg(), f = F[slot] || {}; return (f.k ? 1 : 0) + (f.p ? 1 : 0) + (f.in || []).length + (f.quick || []).length + (f.from || []).length + (F.out || []).length; }

/* ───────── Motion ─────────
   What a finger can touch is moved from here: springs that can be caught at any moment and go on with the speed they had. */
const moving = new Set(), flying = new Set(); let raf = 0, lastT = 0;
const spring = (x, k, d, near) => ({ x, v: 0, to: x, k, d, near });
function run() { if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(tick); } }
function tick(t) {
  const dt = Math.min(40, Math.max(0, t - lastT)), touched = new Set(); lastT = t;
  moving.forEach(s => {
    for (let left = dt; left > 0; left -= 4) { const h = Math.min(4, left) / 1000; s.v += (s.k * (s.to - s.x) - s.d * s.v) * h; s.x += s.v * h; }
    if (Math.abs(s.to - s.x) < s.near && Math.abs(s.v) < s.near * 12) { s.x = s.to; s.v = 0; moving.delete(s); } touched.add(s.c);
  });
  flying.forEach(c => { c.X.x += c.X.v * dt / 1000; c.Y.x += c.Y.v * dt / 1000; touched.add(c); if (Math.abs(c.X.x) > c.far || Math.abs(c.Y.x) > c.far * 1.6) { flying.delete(c); touched.delete(c); c.el.remove(); } });
  touched.forEach(place); raf = moving.size || flying.size ? requestAnimationFrame(tick) : 0;
}
function go(s, to, v) { s.to = to; if (v != null) s.v = v; if (reduce) { s.x = to; s.v = 0; place(s.c); return; } moving.add(s); run(); }
/* Where a card is: in front, or waiting behind it, turned a little to its side. */
function place(c) {
  const p = Math.max(0, c.P.x), n = Math.min(1, p), x = c.X.x, y = c.Y.x;
  c.el.style.transform = 'translate3d(' + (x + c.side * 17 * n).toFixed(2) + 'px,' + (y + p * 5).toFixed(2) + 'px,0) rotate(' + (Math.max(-16, Math.min(16, x * .045)) + c.side * 3.4 * n).toFixed(3) + 'deg) scale(' + (1 - .05 * p).toFixed(4) + ')';
  c.el.style.opacity = p > 2 ? Math.max(0, 3 - p) : 1;
}

/* ───────── The deck ─────────
   One kind of meal after the other, card by card: right is yes, left is no, up opens the recipe, down means never again and two
   taps put it in the week twice. It goes on until the week is full, and "Next" moves on at any time. */
const box = $('#deck'), dk = { on: false, slot: 'b', s: '', day: '', line: [], cards: [], past: [], size: {}, one: null, n: 0 };
/* Whose numbers a card shows: the person whose day is open, otherwise the phone's owner. */
const viewer = () => { const l = diners(); return l.includes(S().scope) ? S().scope : l.includes(S().me) ? S().me : l[0] || eaters()[0]; };
const target = () => (dk.one ? dk.one.iso : dk.day && open(dk.day, dk.slot) ? dk.day : days(dk.s).find(iso => open(iso, dk.slot)) || '');
/* Saving takes a moment, so it waits until the cards have come to rest. */
let saveT = 0; const soon = () => { clearTimeout(saveT); saveT = setTimeout(store, 420); }, store = () => { if (saveT) { clearTimeout(saveT); saveT = 0; save(); } };
document.addEventListener('visibilitychange', () => { if (document.hidden) store(); });

/* The order is drawn once per week. Meals that have their photo come first, then those made for this time of day, and recipes that
   need little changed sooner than others. Dishes and colours take turns, and what someone said no to stays away for that week,
   unless there is nothing else left. */
function lineUp() {
  const D = S().swipes, used = new Set(dk.line.map(o => o.id)); if (dk.one) used.add(dk.one.r); days(dk.s).forEach(iso => MEMBERS.forEach(m => ents(iso, m).forEach(x => { if (x.r && x.st !== 'skipped') used.add(x.r); })));
  const fit = choice(dk.slot).filter(o => !used.has(o.id)); let list = fit.filter(o => !D.seen[o.id]); dk.again = !list.length && fit.length > 0;
  if (dk.again) { fit.forEach(o => { delete D.seen[o.id]; }); list = fit; }
  const seen = o => { const l = shotOf(o.id); return !l ? 4 : l.old ? 1 : 0; }, rank = new Map(list.map(o => [o, seen(o) + (o.slots[0] === dk.slot ? 0 : 1) + .9 * effort(o, dk.slot) + hash(D.seed + o.id) / 4294967296])), kind = o => o.dish; list.sort((a, b) => rank.get(a) - rank.get(b));
  while (list.length && dk.line.length < 24) {
    const near = dk.line.slice(-2).map(kind), last = dk.line[dk.line.length - 1], other = list.slice(0, 16).filter(o => !near.includes(kind(o))), o = other.find(x => !last || x.ti !== last.ti) || other[0] || list[0];
    list.splice(list.indexOf(o), 1); dk.line.push(o);
  }
}
function openDeck(o) {
  if (!ready()) return toast('The recipes are still loading. Try again in a moment.');
  const s = o.one ? weekStart(o.one.iso) : o.s || shown(), D = S().swipes;
  if (!D || D.wk !== s) S().swipes = { wk: s, seed: uid(), seen: {} };
  Object.assign(dk, { on: true, s, slot: o.one ? o.one.slot : o.slot || ORDER.find(x => days(s).some(iso => open(iso, x))) || 'b', day: '', line: [], cards: [], past: [], size: {}, one: o.one || null });
  box.innerHTML = '<header class="dk-top"><button class="ib" type="button" data-dk="close" aria-label="Close">' + I.close + '</button><div><b id="dkName"></b><small class="tnum" id="dkSub"></small></div><button class="ib" type="button" data-dk="filter" id="dkFilter">' + I.filter + '<i class="tnum" id="dkN" hidden></i></button></header>' +
    (dk.one ? '' : '<div class="dk-days" id="dkDays" role="group" aria-label="Days"></div>') + '<div class="dk-stage" id="dkStage"></div><p class="dk-hint" id="dkHint" role="status"></p>' +
    '<div class="dk-acts"><button class="dk-b" type="button" data-dk="undo" aria-label="Undo">' + I.undo + '</button><button class="dk-b big" type="button" data-dk="no" aria-label="No, show another">' + I.no + '</button><button class="dk-b big yes" type="button" data-dk="yes" aria-label="Yes, plan it">' + I.yes + '</button><button class="dk-b" type="button" data-dk="twice" aria-label="Yes, on two days"' + (dk.one ? ' style="visibility:hidden"' : '') + '><b>×2</b></button></div>' +
    '<button class="dk-next" type="button" data-dk="next"></button>';
  app.quiet(); box.hidden = false; document.body.classList.add('page-open'); if (!dk.open) { dk.open = true; layer(closeDeck); } head(); deal(true);
  if (!reduce) box.animate([{ transform: 'translate(-50%,100%)' }, { transform: 'translate(-50%,0)' }], { duration: 460, easing: EASE });
  $('[data-dk=close]', box).focus({ preventScroll: true });
}
function closeDeck(now) {
  if (!dk.on) return; dk.on = dk.open = false; clearTimeout(dk.auto); clearTimeout(tapT); unlayer(closeDeck); store(); drag = null; document.body.classList.remove('page-open'); app.render({ animate: true });
  const end = () => { if (dk.on) return; box.hidden = true; box.innerHTML = ''; moving.clear(); flying.clear(); dk.cards = []; }; if (reduce || now === true) return end();
  box.animate([{ transform: 'translate(-50%,0)' }, { transform: 'translate(-50%,100%)' }], { duration: 300, easing: EASE }).onfinish = end;
}
const say = t => { const h = $('#dkHint', box); if (h) h.textContent = t; };
/* What the gestures do is told one at a time, on the first few cards. */
function hint() {
  const n = S().hints || 0, T = ['Swipe right for yes, left for no', dk.one ? 'Swipe up for the recipe' : 'Tap a card twice to have it on two days', 'Swipe up for the recipe', 'Pull a card down and you never see it again'];
  say(dk.again ? 'You have seen them all, so here they are again' : n < T.length ? T[n] : '');
}
function head() {
  const n = days(dk.s).filter(iso => full(iso, dk.slot)).length, i = ORDER.indexOf(dk.slot), f = filtersOn(dk.slot), one = dk.one;
  $('#dkName', box).textContent = one ? cap(whichDay(one.iso)) + '’s ' + SLOT[one.slot].toLowerCase() : KINDS[dk.slot];
  $('#dkSub', box).textContent = one ? (one.n ? 'instead of ' + one.n : 'Nothing planned yet') : n + ' of 7 · ' + span(dk.s);
  const fb = $('#dkN', box); fb.hidden = !f; fb.textContent = f; $('#dkFilter', box).setAttribute('aria-label', 'Filters' + (f ? ', ' + f + ' on' : ''));
  const nb = $('[data-dk=next]', box); nb.innerHTML = one ? (one.n ? 'Keep it as it is' : 'Leave it open') : i < 3 ? 'Next: ' + KINDS[ORDER[i + 1]].toLowerCase() + I.go : 'See the week'; nb.classList.remove('go');
  $('[data-dk=undo]', box).disabled = !dk.past.length; if (!one) beads();
}
/* Seven small balls, one for every day, with what was chosen for it. */
const chosen = (iso, first) => [first].concat(grown()).map(m => ents(iso, m).find(x => x.slot === dk.slot && x.st !== 'skipped' && !auto(x))).find(Boolean);
function beads() {
  const to = target(), el = $('#dkDays', box), v = viewer();
  el.innerHTML = days(dk.s).map(iso => {
    const e = chosen(iso, v), late = over(iso, dk.slot);
    return '<button class="bead' + (iso === to ? ' to' : '') + (e ? ' full' : '') + '" type="button" data-bead="' + iso + '"' + (late && !e ? ' disabled' : '') + ' aria-label="' + dayWord(iso) + ', ' + (e ? esc(e.n) : 'nothing yet') + (iso === to ? ', next' : '') + '"><span class="bd">' + (e ? ball(e) : '') + '</span><small>' + dayWord(iso, 'short') + '</small></button>';
  }).join(''); balls(el);
}
function cardHTML(o) {
  const v = viewer(), size = dk.size[o.id] || {}, slot = dk.slot, on = m => size[m] || plate(o, m, slot), quiet = hush(v), z = quiet ? null : on(v), n = z && Fit.sum(o, z), mac = (n, u, t) => '<span><b>' + n + (u ? '<small>' + u + '</small>' : '') + '</b>' + t + '</span>', gets = quiet && forBaby(o).n;
  const rest = eaters().filter(m => m !== v && !prof(m).baby).map(m => { const y = Fit.sum(o, on(m)); return esc(prof(m).name) + ' ' + nf(y.k) + ' kcal, ' + y.p + ' g protein'; }), kid = eaters().find(m => m !== v && prof(m).baby);
  return (kid && o.baby[0] ? '<span class="dk-kid">' + esc(prof(kid).name) + ' too</span>' : '') + ball(o, 'big') + '<div class="dk-text"><h2>' + title(o.n, o.ti) + '</h2>' + (o.sub ? '<p>' + esc(o.sub) + '</p>' : '') + '</div>' + (quiet ? '<p class="dk-more">' + esc(prof(v).name) + ' gets ' + esc(lower(gets)) + ' · ' + o.t + '\u00a0min</p>' :
    '<div class="dk-mac tnum">' + mac(nf(n.k), '', 'kcal') + mac(n.p, 'g', 'protein') + mac(n.f, 'g', 'fat') + mac(n.c, 'g', 'carbs') + '</div><p class="dk-more dk-has tnum">' + (v === S().me && S().scope !== 'rhea' ? '' : esc(prof(v).name) + ': ') + esc([Fit.brief(o, z), o.t + '\u00a0min'].filter(Boolean).join(' · ')) + '</p>') + (rest.length ? '<p class="dk-more tnum">' + rest.join(' · ') + '</p>' : '') +
    '<button class="dk-up" type="button" data-dk="recipe">' + I.up + 'Recipe</button><button class="ib dk-x" type="button" data-dk="never" aria-label="Never show this again">' + I.never + '</button><span class="dk-tag" aria-hidden="true"></span>';
}
/* A card with other numbers on it, where it is. */
function fresh(c) { const cv = $('canvas', c.el); c.el.innerHTML = cardHTML(c.o); $('canvas', c.el).replaceWith(cv); c.tag = $('.dk-tag', c.el); }
function addCard(o, i, first) {
  const el = document.createElement('article'), T = inkOf(o.ti); el.className = 'dk-card'; el.style.cssText = '--g:' + T[0] + ';--i:' + T[1]; el.innerHTML = cardHTML(o); el.setAttribute('aria-label', o.n + (o.sub ? ', ' + o.sub : ''));
  const c = { o, el, side: (dk.n++ % 2 ? -1 : 1), X: spring(0, 210, 23, .3), Y: spring(0, 210, 23, .3), P: spring(first ? i : 3.4, 170, 25, .003), tag: $('.dk-tag', el) }; [c.X, c.Y, c.P].forEach(s => { s.c = c; }); return c;
}
/* Four cards are on the table: the one in front, two showing behind it, and one ready to follow. */
function deal(first) {
  const stage = $('#dkStage', box); if (!stage) return; if (dk.line.length < 6) lineUp(); $('.dk-none', stage) && $('.dk-none', stage).remove();
  for (let i = dk.cards.length; i < 4 && dk.line[i]; i++) {
    const c = addCard(dk.line[i], i, first); dk.cards.push(c); stage.prepend(c.el); place(c);
    const cv = $('canvas', c.el), draw = () => { if (c.el.isConnected) drawBall(cv); }; if (i < 1) draw(); else c.draw = setTimeout(draw, first ? 90 + i * 60 : 340 + i * 40);
  }
  dk.cards.forEach((c, i) => { c.el.style.zIndex = 9 - i; c.el.toggleAttribute('inert', i > 0); if (c.P.to !== i || first) go(c.P, i); });
  if (!dk.cards.length) nothing(); else hint();
  $$('[data-dk=no],[data-dk=yes],[data-dk=twice]', box).forEach(b => { b.disabled = !dk.cards.length || !target(); });
}
function clear() { dk.cards.forEach(c => { [c.X, c.Y, c.P].forEach(s => moving.delete(s)); c.el.remove(); }); dk.cards = []; dk.line = []; }
function redeal() { if (!dk.on) return; clear(); head(); deal(); }
/* No card left, or no day left: what to do next stands in their place. */
function nothing() {
  const none = !choice(dk.slot).length, stage = $('#dkStage', box);
  stage.insertAdjacentHTML('beforeend', '<div class="dk-none"><h2>' + (none ? 'Nothing matches these filters' : 'That was the last one') + '</h2><p>' + (none ? 'Make a range wider or take out an ingredient.' : 'With these filters there are no other ' + LOTS[dk.slot] + ' left for this week.') + '</p><button class="btn dark" type="button" data-dk="filter">Change the filters</button></div>'); say('');
}
function filled() {
  $('[data-dk=next]', box).classList.add('go'); const stage = $('#dkStage', box), last = dk.slot === 's', got = days(dk.s).map(iso => chosen(iso, viewer())).filter(Boolean); clear(); $('.dk-none', stage) && $('.dk-none', stage).remove();
  stage.insertAdjacentHTML('beforeend', '<div class="dk-none done"><div class="trail">' + got.map(e => ball(e)).join('') + '</div><h2>' + (last ? 'Your week is planned' : cap(LOTS[dk.slot]) + ', done') + '</h2><p>' + (last ? 'You can change any meal in the week.' : 'Every day has one.') + '</p></div>'); balls(stage); say('');
  $$('[data-dk=no],[data-dk=yes],[data-dk=twice]', box).forEach(b => { b.disabled = true; });
}

/* The front card leaves, the others move up. */
function leave(c, vx, vy) {
  dk.cards.shift(); dk.line.shift(); c.el.style.pointerEvents = 'none'; [c.X, c.Y, c.P].forEach(s => moving.delete(s)); c.el.style.zIndex = 20; c.el.inert = true; c.far = box.offsetWidth;
  if (reduce) { c.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 }).onfinish = () => c.el.remove(); return; }
  if (!vx && !vy) { const at = c.el.style.transform; c.el.animate([{ opacity: 1, transform: at }, { opacity: 0, transform: at + ' scale(.93)' }], { duration: 260, easing: 'cubic-bezier(.23,1,.32,1)' }).onfinish = () => c.el.remove(); return; }
  c.X.v = vx; c.Y.v = vy; flying.add(c); run();
}
/* The meal itself goes to its day. */
function send(c, isos) {
  const cv = $('canvas', c.el), r = cv.getBoundingClientRect(), O = box.getBoundingClientRect(); if (!dk.one) cv.style.visibility = 'hidden';
  isos.forEach((iso, i) => {
    const spot = $('[data-bead="' + iso + '"] .bd', box); if (!spot || reduce) return; const t = spot.getBoundingClientRect(), f = document.createElement('div'), k = document.createElement('canvas');
    k.width = cv.width; k.height = cv.height; k.getContext('2d').drawImage(cv, 0, 0); f.className = 'dk-fly'; f.style.cssText = 'left:' + (r.left - O.left) + 'px;top:' + (r.top - O.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px'; f.append(k); box.append(f); spot.classList.add('wait');
    const o = { duration: 440, delay: i * 80, fill: 'both' }, dx = t.left + t.width / 2 - r.left - r.width / 2, dy = t.top + t.height / 2 - r.top - r.height / 2;
    f.animate([{ transform: 'none' }, { transform: 'translateX(' + dx + 'px)' }], Object.assign({ easing: 'cubic-bezier(.45,.05,.35,1)' }, o));
    k.animate([{ transform: 'none' }, { transform: 'translateY(' + dy + 'px) scale(' + t.width / r.width + ')' }], Object.assign({ easing: EASE }, o)).onfinish = () => { f.remove(); const now = $('[data-bead="' + iso + '"] .bd', box); if (now) { now.classList.remove('wait'); now.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.23,1,.32,1)' }); } };
  });
}
/* how: yes, twice, no or never. v: the speed the finger had. */
function decide(how, v) {
  const c = dk.cards[0], to = target(); if (!c || !dk.on || !to) return; const o = c.o, slot = dk.slot, step = { how, o, slot, day: dk.day }, fast = x => Math.max(1700, Math.abs(x || 0));
  v = v || {}; S().hints = Math.min(9, (S().hints || 0) + 1);
  if (how === 'yes' || how === 'twice') {
    if (dk.one) return placed(c, v);
    const isos = [to], other = how === 'twice' ? days(dk.s).filter(iso => iso !== to && open(iso, slot)) : [], second = other.find(iso => Math.abs(dateOf(iso) - dateOf(to)) > 1.6 * 864e5) || other[0]; if (second) isos.push(second);
    send(c, isos); dk.day = '';
    /* With the first meal someone chooses for this week, the ones the app had put there go. */
    const week = days(dk.s).filter(iso => iso >= NOW());
    step.back = change(week, () => { if (!planning(dk.s)) week.forEach(iso => MEMBERS.forEach(m => { const l = dayRec(iso).e[m]; for (let i = l.length; i--;) if (auto(l[i])) l.splice(i, 1); })); isos.forEach(iso => put(iso, slot, o, team(), dk.size[o.id])); });
    leave(c, how === 'yes' ? fast(v.x) : 0, how === 'yes' ? (v.y || 0) * .6 : 0);
    dk.past.push(step); head(); if (!reduce) isos.forEach(iso => { const b = $('[data-bead="' + iso + '"] .bd', box); if (b) b.classList.add('wait'); });
    soon(); if (!days(dk.s).some(iso => open(iso, slot))) { say(''); clearTimeout(dk.auto); dk.auto = setTimeout(filled, reduce ? 0 : 560); dk.cards.forEach(x => { x.el.style.transition = 'opacity .3s'; x.el.style.opacity = 0; }); return; }
    deal(); if (how === 'twice') say(second ? 'On ' + whichDay(to) + ' and ' + whichDay(second) : cap(whichDay(to)) + ' was the last free day, so it is in once'); return;
  }
  if (how === 'no') { S().swipes.seen[o.id] = 1; leave(c, -fast(v.x), (v.y || 0) * .6); } else { setNever(o.id, true); leave(c, (v.x || 0) * .3, fast(v.y)); }
  dk.past.push(step); soon(); head(); deal(); if (how === 'never') say('You won’t see ' + o.n + ' again');
}
/* The last step back, whatever it was. The card returns the way it left. */
function undo() {
  const h = dk.past.pop(); if (!h) return; clearTimeout(dk.auto); const was = dk.slot; dk.slot = h.slot; dk.day = h.day || '';
  if (h.back) h.back(); if (h.how === 'no') delete S().swipes.seen[h.o.id]; if (h.how === 'never') setNever(h.o.id, false);
  soon(); $('.dk-none', box) && $('.dk-none', box).remove(); if (h.how === 'next' || was !== h.slot || !dk.cards.length) { clear(); if (h.o) dk.line = [h.o]; head(); deal(); return; }
  const last = dk.cards.length > 3 ? dk.cards.pop() : null; if (last) { clearTimeout(last.draw); [last.X, last.Y, last.P].forEach(s => moving.delete(s)); last.el.remove(); }
  const c = addCard(h.o, 0, true), W = window.innerWidth; dk.line.unshift(h.o); dk.cards.unshift(c); $('#dkStage', box).append(c.el);
  if (!reduce) { c.X.x = h.how === 'no' ? -W * 1.1 : h.how === 'yes' ? W * 1.1 : 0; c.Y.x = h.how === 'never' ? window.innerHeight * .8 : 0; } place(c); drawBall($('canvas', c.el)); go(c.X, 0); go(c.Y, 0); if (h.how === 'twice' && !reduce) c.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 }); head(); deal();
}
function next() {
  clearTimeout(dk.auto); if (dk.one) return closeDeck(); const i = ORDER.indexOf(dk.slot); if (i > 2) { week.s = dk.s; week.day = NOW(); if (S().tab !== 'plan') app.setTab('plan'); return closeDeck(); }
  dk.past.push({ how: 'next', slot: dk.slot, day: dk.day }); dk.slot = ORDER[i + 1]; dk.day = ''; $('.dk-none', box) && $('.dk-none', box).remove(); clear(); head(); if (days(dk.s).some(iso => open(iso, dk.slot))) deal(); else filled();
}
/* A meal for one place of the week, instead of the one there, for everyone who was going to have that. */
function placed(c, v) {
  const { iso, slot, who, n, via } = dk.one, back = change([iso], () => put(iso, slot, c.o, who, dk.size[c.o.id], !!n, via));
  leave(c, Math.max(1700, v.x || 0), (v.y || 0) * .6); soon(); setTimeout(() => { closeDeck(); toast(n ? c.o.n + ' instead of ' + n : c.o.n + ' is planned for ' + whichDay(iso), () => { back(); save(); app.render({ animate: true }); }); }, reduce ? 0 : 200);
}

/* ── The finger ── */
let drag = null, tapT = 0, tapAt = 0, tapX = 0;
box.addEventListener('pointerdown', e => {
  const c = dk.cards[0]; if (drag || !c || e.button || !c.el.contains(e.target)) return;
  [c.X, c.Y].forEach(s => { moving.delete(s); s.v = 0; });
  drag = { c, on: !!e.target.closest('button'), id: e.pointerId, x: e.clientX - c.X.x, y: e.clientY - c.Y.x, sx: e.clientX, sy: e.clientY, t0: e.timeStamp, lx: e.clientX, ly: e.clientY, t: e.timeStamp, vx: 0, vy: 0, far: 0 };
});
box.addEventListener('pointermove', e => {
  const d = drag; if (!d || e.pointerId !== d.id) return; const dt = Math.max(e.timeStamp - d.t, 8), c = d.c;
  d.vx = (e.clientX - d.lx) / dt; d.vy = (e.clientY - d.ly) / dt; d.lx = e.clientX; d.ly = e.clientY; d.t = e.timeStamp; d.far = Math.max(d.far, Math.hypot(e.clientX - d.sx, e.clientY - d.sy));
  if (d.far < 7) return; if (!d.held) { d.held = 1; try { c.el.setPointerCapture(e.pointerId); } catch (x) {} } c.X.x = e.clientX - d.x; c.Y.x = e.clientY - d.y; place(c); lean(c);
});
/* While a card is pulled it says what letting go would do, and the next one comes closer. */
const wayOf = (x, y) => (Math.abs(x) > Math.abs(y) ? (x > 0 ? 'yes' : 'no') : y < 0 ? 'recipe' : 'never');
const REACH = { yes: 110, no: 110, recipe: 80, never: 150 };
function lean(c) {
  const x = c.X.x, y = c.Y.x, way = wayOf(x, y), far = Math.max(Math.abs(x), Math.abs(y)), p = Math.min(1, Math.max(0, far - 16) / (REACH[way] - 16));
  if (c.way !== way) { c.way = way; const to = target(); c.tag.className = 'dk-tag ' + way; c.tag.textContent = { yes: dk.one ? 'This one' : to ? cap(whichDay(to)) : '', no: 'No', recipe: 'Recipe', never: 'Never again' }[way]; }
  c.tag.style.opacity = p; c.tag.style.transform = 'translate(-50%,0) scale(' + (.9 + .1 * p) + ')';
  if (way !== 'recipe') { const q = Math.min(1, far / 230); dk.cards.forEach((k, i) => { if (i) { moving.delete(k.P); k.P.x = i - q; place(k); } }); }
}
function letGo(e) {
  const d = drag; if (!d || e.pointerId !== d.id) return; drag = null; const c = d.c, x = c.X.x, y = c.Y.x, off = e.type === 'pointercancel', still = e.timeStamp - d.t > 50, vx = off || still ? 0 : d.vx, vy = off || still ? 0 : d.vy, way = wayOf(x, y), W = c.el.offsetWidth;
  if (!off && d.far < 9) {
    /* Two taps are "twice". One tap opens the recipe, once it is clear that no second one follows. */
    clearTimeout(tapT); go(c.X, 0); go(c.Y, 0); if (d.on || e.timeStamp - d.t0 > 400) return;
    if (e.timeStamp - tapAt < 330 && Math.abs(e.clientX - tapX) < 40) { tapAt = 0; decide(dk.one ? 'yes' : 'twice'); } else { tapAt = e.timeStamp; tapX = e.clientX; tapT = setTimeout(() => { if (dk.on && dk.cards[0] === c && !drag) openCard(c); }, 270); }
    return;
  }
  const there = (v, at, need) => !off && Math.sign(v || at) === Math.sign(at) && (Math.abs(at) > need || (Math.abs(v) > .35 && Math.abs(at) > 20)), fwd = v => v * 1000;
  if (way === 'yes' || way === 'no') { if (there(Math.abs(vx) > .11 ? vx : 0, x, W * .35)) return decide(way, { x: fwd(vx), y: fwd(vy) }); }
  else if (way === 'recipe') { if (there(Math.abs(vy) > .11 ? vy : 0, y, 70)) { back(c, vx, 0); return openCard(c); } }
  else if (!off && y > 140 && vy > -.11) return decide('never', { x: fwd(vx), y: fwd(vy) });
  back(c, vx, vy);
}
function back(c, vx, vy) { go(c.X, 0, vx * 1000); go(c.Y, 0, vy * 1000); dk.cards.forEach((k, i) => { if (i) go(k.P, i); }); c.way = ''; c.tag.style.opacity = 0; }
box.addEventListener('pointerup', letGo); box.addEventListener('pointercancel', letGo);
box.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || !dk.on) return; const d = t.dataset;
  if (d.bead) return bead(d.bead); const a = d.dk;
  if (a === 'close') closeDeck(); else if (a === 'filter') openFilters(); else if (a === 'undo') undo(); else if (a === 'next') next(); else if (a === 'recipe') openCard(dk.cards[0]); else if (/^(yes|no|twice|never)$/.test(a)) decide(a);
});
document.addEventListener('keydown', e => {
  if (!dk.on || sheet.classList.contains('on') || e.metaKey || e.ctrlKey || e.altKey) return; const k = { ArrowRight: 'yes', ArrowLeft: 'no' }[e.key];
  if (k) { e.preventDefault(); decide(k); } else if (e.key === 'ArrowUp' && dk.cards[0]) { e.preventDefault(); openCard(dk.cards[0]); }
});
/* A free day is where the next yes goes. A day that has a meal shows it. */
function bead(iso) {
  const e = chosen(iso, viewer()); if (e) return openMeal({ e, iso, slot: dk.slot, from: 'deck' }); if (over(iso, dk.slot)) return; dk.day = iso; head();
}
const openCard = c => { if (c) openMeal({ id: c.o.id, slot: dk.slot, from: 'card' }); };

/* ───────── The filter sheet ───────── */
function openFilters() {
  const slot = dk.slot; let who = viewer(), out = false, touched = false;
  const f = () => { const F = edit(); touched = true; return F[slot] = F[slot] || {}; };
  /* Every meal of this kind, by the calories or the protein it has as it is written. */
  const pool = all.filter(o => o.slots.includes(slot) && !never(o.id)), BARS = 24;
  const scale = q => { const step = q === 'k' ? 10 : 1, v = pool.map(o => o[q]), lo = Math.floor(Math.min(...v) / step) * step, hi = Math.ceil(Math.max(...v) / step) * step, bars = Array(BARS).fill(0); v.forEach(n => { bars[Math.min(BARS - 1, Math.floor((n - lo) / (hi - lo) * BARS))]++; }); return { lo, hi, step, bars, top: Math.max(...bars) }; };
  const range = q => {
    const s = scale(q), r = (cfg()[slot] || {})[q] || [], a = Math.max(s.lo, r[0] == null ? s.lo : r[0]), z = Math.min(s.hi, r[1] == null ? s.hi : r[1]), n = q === 'k' ? 'calories' : 'protein';
    return '<div class="rng" data-rng="' + q + '" data-lo="' + s.lo + '" data-hi="' + s.hi + '"><p><span>' + cap(n) + '</span><output class="tnum"></output></p><div class="bars" aria-hidden="true">' + s.bars.map(b => '<i style="height:' + (b ? Math.max(6, b / s.top * 100) : 0) + '%"></i>').join('') + '</div><div class="two"><span></span>' +
      [['Lowest', a], ['Highest', z]].map(([w, v]) => '<input type="range" min="' + s.lo + '" max="' + s.hi + '" step="' + s.step + '" value="' + v + '" aria-label="' + w + ' ' + n + '">').join('') + '</div></div>';
  };
  const chip = (on, attrs, n, cls) => '<button class="chip' + (cls || '') + '" type="button" aria-pressed="' + !!on + '" ' + attrs + '>' + esc(n) + '</button>';
  const foods = () => { const F = cfg(), inn = (F[slot] || {}).in || [], no = F.out || [], own = [...new Set(inn.concat(no))].filter(w => !KNOWN.includes(w));
    return FOODS.concat(own.length ? [['Your own', 0, own]] : []).map(([n, , list]) => '<p class="f-kind">' + n + '</p><div class="chips">' + list.map(w => '<button class="chip' + (no.includes(w) ? ' no' : '') + '" type="button" data-food-w="' + esc(w) + '" aria-pressed="' + inn.includes(w) + '" aria-label="' + esc(w) + (no.includes(w) ? ', left out' : inn.includes(w) ? ', included' : '') + '">' + esc(w) + '</button>').join('') + '</div>').join(''); };
  const F0 = cfg()[slot] || {}, one = SLOT[slot].toLowerCase();
  openSheet('<p class="eyebrow">Filters</p><h2>' + cap(LOTS[slot]) + '</h2>' + (dk.one ? '' : '<h3>Planning for</h3><div class="chips" id="fWho">' + MEMBERS.map(m => chip(team().includes(m), 'data-for="' + m + '"', prof(m).name)).join('') + '</div>') +
    '<div id="fGoal"></div><h3>The recipe as it is written</h3><div id="fRange">' + range('k') + range('p') + '</div>' +
    '<h3>Ingredients</h3><div class="seg" role="group" aria-label="Tapping an ingredient will"><button type="button" data-f="in" aria-pressed="true">Include</button><button type="button" data-f="out" aria-pressed="false">Leave out</button></div><div id="fFoods"></div><form class="addpref" id="fOwn"><input name="t" maxlength="30" placeholder="Something else, like coriander" aria-label="Another ingredient" enterkeyhint="done" autocomplete="off"><button class="btn ghost" type="submit" style="min-height:44px">Add</button></form>' +
    '<h3>Only show</h3><div class="chips">' + Object.keys(QUICK).filter(k => k !== 'near' || (slot !== 's' && diners().length)).map(k => chip((F0.quick || []).includes(k), 'data-quick="' + k + '"', quickName(k))).join('') + '</div>' +
    '<h3>Kitchen</h3><div class="chips">' + window.MEALS.cuisines.map(c => chip((F0.from || []).includes(c), 'data-from="' + esc(c) + '"', c)).join('') + '</div>' +
    '<div class="sheet-actions"><button class="btn ghost" type="button" data-f="clear">Clear</button><button class="btn lime tnum" type="button" data-f="show"></button></div>', 'Filters for ' + LOTS[slot], () => { if (touched) { refit(); soon(); redeal(); } });
  const $s = q => $(q, sheet), n = () => { const c = choice(slot).length; $s('[data-f=show]').textContent = c ? 'Show ' + nf(c) + ' ' + (c === 1 ? one : LOTS[slot]) : 'Nothing matches'; };
  /* What each of them has for this meal. It is the same number as in Settings, and every recipe is adjusted to it. */
  const aims = () => { const l = diners(); if (l.length && !l.includes(who)) who = l[0]; $s('#fGoal').innerHTML = !l.length || slot === 's' ? '' : '<h3>On the plate</h3>' + (l.length > 1 ? '<div class="seg" role="group" aria-label="Whose plate">' + l.map(m => '<button type="button" data-whose="' + m + '" aria-pressed="' + (m === who) + '">' + esc(prof(m).name) + '</button>').join('') + '</div>' : '') + app.goalSteps(who, slot) + '<p class="note">Every ' + one + ' is adjusted to this, in all weeks.</p>'; };
  /* The bars between the two handles light up, and the text says the range. */
  function marks(el) {
    const [a, z] = $$('input', el), lo = Number(el.dataset.lo), hi = Number(el.dataset.hi), u = el.dataset.rng === 'k' ? ' kcal' : ' g', x = (a.value - lo) / (hi - lo || 1), y = (z.value - lo) / (hi - lo || 1), all = Number(a.value) <= lo && Number(z.value) >= hi;
    $('.two', el).style.cssText = '--x:' + x + ';--y:' + (1 - y); $$('.bars i', el).forEach((b, i) => b.classList.toggle('in', (i + 1) / BARS > x + .001 && i / BARS < y - .001)); a.style.zIndex = x > .5 ? 3 : 2;
    $('output', el).textContent = all ? 'Any' : Number(a.value) <= lo ? 'up to ' + nf(z.value) + u : Number(z.value) >= hi ? 'from ' + nf(a.value) + u : nf(a.value) + ' – ' + nf(z.value) + u;
  }
  aims(); $$('.rng', sheet).forEach(marks); $s('#fFoods').innerHTML = foods(); n();
  const toggle = (list, x) => { const l = (list || []).slice(), i = l.indexOf(x); if (i >= 0) l.splice(i, 1); else l.push(x); return l.length ? l : undefined; };
  const food = w => { const g = f(), F = cfg(); if (out) { F.out = toggle(F.out, w); g.in = (g.in || []).filter(x => x !== w); } else { g.in = toggle(g.in, w); F.out = (F.out || []).filter(x => x !== w); } $s('#fFoods').innerHTML = foods(); n(); };
  $s('#fRange').addEventListener('input', e => {
    const el = e.target.closest('.rng'), [a, z] = $$('input', el), step = Number(a.step); if (Number(a.value) > Number(z.value) - step) { if (e.target === a) a.value = Number(z.value) - step; else z.value = Number(a.value) + step; }
    const lo = Number(a.value) <= Number(el.dataset.lo) ? null : Number(a.value), hi = Number(z.value) >= Number(el.dataset.hi) ? null : Number(z.value), g = f(); if (lo == null && hi == null) delete g[el.dataset.rng]; else g[el.dataset.rng] = [lo, hi]; marks(el); n();
  });
  $s('#fOwn').addEventListener('submit', e => { e.preventDefault(); const w = cap(e.target.t.value.trim()); if (!w) return; e.target.t.value = ''; const known = KNOWN.find(x => root(x) === root(w)), F = cfg(), list = out ? F.out : (F[slot] || {}).in; if (!(list || []).includes(known || w)) food(known || w); });
  sheet.onclick = e => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.for) { const on = team().filter(m => m !== d.for), F = f() && cfg(); if (team().includes(d.for)) { if (!on.some(m => !prof(m).baby)) return toast('Plan for at least one of you'); F.without = (F.without || []).concat(d.for); } else F.without = (F.without || []).filter(m => m !== d.for); $$('[data-for]', sheet).forEach(b => b.setAttribute('aria-pressed', String(team().includes(b.dataset.for)))); aims(); n(); }
    else if (d.whose) { who = d.whose; aims(); }
    else if (d.aim) { touched = true; app.setGoal(d.aim); aims(); n(); const b = $s('[data-aim="' + d.aim + '"]'); if (b) b.focus({ preventScroll: true }); }
    else if (d.f === 'in' || d.f === 'out') { out = d.f === 'out'; $$('[data-f=in],[data-f=out]', sheet).forEach(b => b.setAttribute('aria-pressed', String((b.dataset.f === 'out') === out))); }
    else if (d.foodW) food(d.foodW);
    else if (d.quick || d.from) { const g = f(), k = d.quick ? 'quick' : 'from'; g[k] = toggle(g[k], d[k]); t.setAttribute('aria-pressed', String((g[k] || []).includes(d[k]))); n(); }
    else if (d.f === 'clear') { f(); const F = cfg(); delete F[slot]; delete F.out; $s('#fRange').innerHTML = range('k') + range('p'); $$('.rng', sheet).forEach(marks); $s('#fFoods').innerHTML = foods(); $$('[data-quick],[data-from]', sheet).forEach(b => b.setAttribute('aria-pressed', 'false')); n(); }
    else if (d.f === 'show') closeSheet();
  };
}

/* ───────── A meal's page ─────────
   Whose plate it is, what is on it, how it is made. From the week it can be moved, swapped or taken out, from a card it can be
   said yes to. o: { id or e (its entry), iso, slot, m whose plate first, from: 'card', 'week', 'deck' or 'book' } */
const sharing = (iso, slot, r) => MEMBERS.filter(m => ents(iso, m).some(x => x.slot === slot && x.r === r && x.st === 'planned'));
const marinadeOf = t => (/taouk|tawook/.test(t) ? 'Taouk' : /beef shawarma|shawarma[^|]*beef|beef[^|]*shawarma/.test(t) ? 'Beef shawarma' : /shawarma/.test(t) ? 'Chicken shawarma' : /fajita/.test(t) ? 'Fajita' : 'Chicken breast');
/* What the ingredients refer to elsewhere: a marinade, or the lists of breads, fruits and sauces to choose from. */
function extras(M) {
  const X = window.MEALS, text = (M.n + ' | ' + M.ing.flatMap(g => g[1]).concat(M.steps).join(' | ')).toLowerCase(), list = (n, sub, rows) => '<details class="more"><summary>' + n + ' <small>' + sub + '</small></summary><ul class="ing">' + rows.map(r => '<li><span>' + esc(cap(r[1])) + '</span><b>' + esc(r[0]) + '</b></li>').join('') + '</ul></details>';
  const q = text.includes('see marinades') && X.marinades.find(x => x.name === marinadeOf(text));
  return (q ? '<details class="more"><summary>' + esc(q.name) + ' marinade</summary><p class="body">' + esc(q.text) + '</p></details>' : '') + (/bread list|bread of choice/.test(text) ? list('Which bread', 'about 100 to 120 kcal each', X.breads) : '') +
    (text.includes('fruit list') ? list('Which fruit', 'about 100 kcal each', X.fruits) : '') + (text.includes('sauce list') ? list('Which sauce', 'per portion', all.filter(s => s.slots === 'x').map(s => [nf(s.k) + ' kcal', s.n])) : '');
}
const estimates = M => { const l = [[1, 'calories'], [2, 'protein'], [4, 'carbs'], [8, 'fat']].filter(x => M.est & x[0]).map(x => x[1]).concat(M.est & 16 ? [] : 'fiber'); return l.length ? cap(l.join(', ').replace(/, ([^,]*)$/, ' and $1')) + (l.length > 1 ? ' are' : ' is') + ' worked out from the ingredients. ' : ''; };
function openMeal(o) {
  const id = o.id || o.e.r, M = recipe(id) || (o.e ? loose(o.e) : null); if (!M || (!M.src && !ready())) return toast('The recipes are still loading. Try again in a moment.');
  const slot = o.slot || (M.slots === 'x' ? 's' : M.slots[0]), sauce = M.slots === 'x', own = !!recipe(id), ours = !!M.src, card = o.from === 'card', big = document.createElement('canvas'); big.dataset.ball = fileOf(look(o.e || M), true); let iso = o.iso || '', plan = false;
  const mine = m => (iso ? ents(iso, m).find(x => x.slot === slot && x.r === id && (id || x.n === M.n)) : null), size = Object.assign({}, card ? dk.size[id] : o.size), hers = own ? forBaby(M) : null;
  /* Somebody's plate and what is on it. Numbers that were logged stay as they are until an amount changes. */
  const onPlate = m => (sauce ? {} : mine(m) ? Fit.kept(src(M), mine(m)) : size[m] || plate(M, m, slot)), numbers = m => (own && !mine(m) ? (prof(m).baby ? times(M, .25) : Fit.sum(src(M), onPlate(m))) : mine(m) || M);
  /* What was changed by hand while the page is open, for each of them: the rest can be adjusted around it. */
  const mem = {}, hand = {}; MEMBERS.forEach(m => { mem[m] = memory(); hand[m] = new Set(); });
  let aiming = false, who = card ? viewer() : o.m || (S().scope === 'family' ? 'all' : S().scope);
  const people = () => { const l = iso ? MEMBERS.filter(mine) : team(); return l.length ? l : MEMBERS; }, eaten = m => !!mine(m) && mine(m).st === 'eaten';
  const fig = (v, u, t) => '<span><b data-k="=' + t + '">' + v + (u ? '<small>' + u + '</small>' : '') + '</b>' + t + '</span>', figs = z => '<div class="dk-mac tnum">' + fig(nf(z.k), '', 'kcal') + fig(z.p, 'g', 'protein') + fig(z.f, 'g', 'fat') + fig(z.c, 'g', 'carbs') + fig(z.b, 'g', 'fiber') + '</div>';
  /* Whether it fits, in a line, and the ways to get there. */
  function aim(m) {
    const g = goalOf(m, slot), z = onPlate(m), n = numbers(m), best = slot === 's' ? Fit.best(src(M), g, unwanted(M, m)) : plate(M, m, slot), fitted = Fit.same(src(M), z, best), asis = Fit.same(src(M), z, {}), c = Fit.check(n, g), whose = m === S().me ? 'your' : esc(prof(m).name) + '’s', one = SLOT[slot].toLowerCase();
    const off = [c.k ? nf(Math.abs(c.k)) + ' kcal ' + (c.k > 0 ? 'more' : 'less') : '', c.short ? c.short + ' g protein less' : ''].filter(Boolean).join(' and '), line = slot === 's' ? cap(whose) + ' snacks for a day' : c.ok ? ICON.check + '<span>Fits ' + whose + ' ' + one + ' goal</span>' : cap(off) + ' than ' + whose + ' ' + one + ' goal';
    const chip = (on, key, text) => '<button class="chip" type="button" aria-pressed="' + on + '" data-to-goal="' + key + '">' + text + '</button>', rest = !fitted && hand[m].size && !c.ok && g.k >= 100;
    return '<p class="p-aim tnum' + (c.ok && slot !== 's' ? ' ok' : '') + '">' + line + '<small>' + nf(g.k) + ' kcal and ' + g.p + ' g protein · <button type="button" data-p="goal" aria-expanded="' + aiming + '">' + (aiming ? 'Done' : 'Change the goal') + '</button></small></p>' + (aiming ? app.goalSteps(m, slot) + '<p class="note p-goal">For every ' + one + ' from now on, and the other meals share the rest of the day.</p>' : '') + (g.k < 100 || (Fit.same(src(M), best, {}) && asis) ? '' : '<div class="chips p-fit">' + chip(fitted, 'fit', m === S().me ? 'Fits my goal' : 'Fits the goal') + chip(asis && !fitted, 'plain', 'As in the recipe') + (rest ? '<button class="chip" type="button" data-to-goal="rest">Adjust the rest</button>' : '') + '</div>');
  }
  /* Everyone's plate in a line, then what to cook for all of them and who gets how much. */
  function all(P) {
    const eat = P.filter(m => !prof(m).baby), kid = P.find(m => prof(m).baby), T = Fit.together(src(M), P.map(m => [prof(m).name, prof(m).baby ? {} : onPlate(m), prof(m).baby]), hers && hers.ok ? babyPart(M) : () => 0), need = eat.reduce((a, m) => a + (onPlate(m).n || 1), 0), groups = [];
    T.forEach(r => { const g = groups[groups.length - 1]; if (g && g.t === r.title) g.l.push(r); else groups.push({ t: r.title, l: [r] }); });
    return '<ul class="p-who">' + P.map(m => { const baby = prof(m).baby, n = numbers(m); return '<li><button type="button" data-plate-of="' + m + '"><i style="background:' + app.inkOf(m)[1] + '"></i><span><b>' + esc(prof(m).name) + '</b><small class="tnum">' + esc(baby ? (hers && hers.ok ? hers.n : 'Something else') : Fit.brief(src(M), onPlate(m)) || 'As in the recipe') + '</small></span>' + (hush(m) || baby ? '' : '<span class="tnum num"><b>' + nf(n.k) + ' kcal</b><small>' + n.p + ' g protein</small></span>') + '</button></li>'; }).join('') + '</ul>' +
      (T.length ? '<h3>' + (M.serves ? 'The pot' : 'To cook') + '</h3>' + (M.serves ? '<p class="note">It makes about ' + portions(M.serves) + '. You need ' + few(need) + '.</p>' : '') + groups.map(g => (g.t ? '<p class="f-kind">' + esc(g.t) + '</p>' : '') + '<ul class="ing sum">' + g.l.map(r => (r.other ? '<li class="or"><span>' + esc(r.n) + '</span></li>' : '<li><span>' + esc(r.n) + (r.who.length > 1 || (r.who.length && P.length > 1) ? '<small class="tnum">' + r.who.map(([n, t]) => esc(n) + ' ' + esc(t)).join(' · ') + '</small>' : '') + '</span>' + (r.t ? '<b class="tnum">' + esc(r.t) + '</b>' : '') + '</li>')).join('') + '</ul>').join('') : '');
  }
  const steps = () => {
    const l = M.steps.filter(s => s !== '@rhea' || (who === 'all' && hers.ok && people().some(m => prof(m).baby))); if (!l.length) return '';
    return '<h3>Steps</h3>' + (!M.serves && !ours && counted(M.steps) ? '<p class="note">Amounts in the steps are the recipe’s own. Yours are in the list above.</p>' : '') + '<ol class="steps">' + l.map(s => { if (s === '@rhea') return '<li class="rhea"><span><b>Take ' + esc(prof('rhea').name) + '’s portion out now.</b> ' + esc(hers.text) + '</span></li>'; const [t, min] = ours ? s.split('|') : [s]; return '<li><span>' + esc(t) + (min ? '<span class="pill">' + min + ' min</span>' : '') + '</span></li>'; }).join('') + '</ol>';
  };
  function draw() {
    const P = people(), seg = sauce ? [] : P.concat(own && P.filter(m => !prof(m).baby).length > 1 ? ['all'] : []); if (!sauce && !seg.includes(who)) who = seg.includes(S().me) ? S().me : seg[0];
    const kid = !sauce && who !== 'all' && prof(who).baby, quiet = !sauce && who !== 'all' && hush(who), person = !sauce && who !== 'all' && !kid;
    const done = iso && P.some(m => mine(m) && mine(m).st !== 'planned'), today = iso === NOW(), fixed = !iso || done || iso < NOW();
    const act = card ? '<button class="btn lime" type="button" data-p="yes">' + ICON.check + (dk.one ? 'Take this one' : target() ? cap(whichDay(target())) : 'Yes') + '</button>' + (dk.one ? '' : '<button class="btn ghost" type="button" data-p="twice" aria-label="Yes, on two days">×2</button>') + '<button class="btn round" type="button" data-p="never" aria-label="Never show this again">' + I.never + '</button>'
      : iso ? (fixed ? '' : (today ? '<button class="btn lime" type="button" data-p="log">' + ICON.check + 'Add to log</button>' : '') + (o.from === 'deck' ? '' : '<button class="btn ' + (today ? 'ghost' : 'dark') + '" type="button" data-p="swap">' + ICON.swap + 'Swap</button>') + '<button class="btn ghost" type="button" data-p="drop"' + (o.from === 'deck' ? ' style="flex:1"' : '') + '>' + (o.from === 'deck' ? 'Take it out' : 'Remove') + '</button>')
      : sauce ? '' : !ours && never(id) ? '<button class="btn dark" type="button" data-p="again">Show it again</button>' : '<button class="btn dark" type="button" data-p="plan">Plan it</button><button class="btn ghost" type="button" data-p="log">Add to log</button>' + (ours ? '' : '<button class="btn round" type="button" data-p="never" aria-label="Never show this again">' + I.never + '</button>');
    const dates = (list, key) => '<div class="p-days">' + list.map(d => '<button type="button" data-' + key + '="' + d + '"' + (key === 'move' ? ' aria-pressed="' + (d === iso) + '"' : '') + (d < NOW() ? ' disabled' : '') + ' aria-label="' + dayWord(d) + '"><small>' + dayWord(d, 'short') + '</small>' + dateOf(d).getDate() + '</button>').join('') + '</div>';
    const where = fixed ? '' : '<h3>Day</h3>' + dates(days(weekStart(iso)), 'move') + (own ? '<h3>Who has it</h3><div class="chips">' + MEMBERS.map(m => '<button class="chip" type="button" data-has="' + m + '" aria-pressed="' + !!mine(m) + '"' + (prof(m).baby && !hers.ok ? ' disabled' : '') + '>' + esc(prof(m).name) + '</button>').join('') + '</div>' : '');
    $('#mealBody').innerHTML = '<div class="p-top"><span class="ball big"></span></div><h2 class="p-name">' + title(M.n, M.ti) + '</h2>' + (M.sub ? '<p class="p-sub">' + esc(M.sub) + '</p>' : '') + '<p class="p-sub">' + [iso ? cap(whichDay(iso)) : '', sauce ? 'Sauce' : SLOT[slot], M.t ? M.t + ' min' : '', M.from === 'Other' ? '' : esc(M.from)].filter(Boolean).join(' · ') + '</p>' + (plan ? '<h3>Which day</h3>' + dates([0, 1, 2, 3, 4, 5, 6].map(i => addDays(NOW(), i)), 'plan') : '') +
      (seg.length > 1 ? '<div class="seg" role="group" aria-label="Whose plate">' + seg.map(m => '<button type="button" data-plate-of="' + m + '" aria-pressed="' + (m === who) + '">' + (m === 'all' ? 'Together' : esc(prof(m).name)) + '</button>').join('') + '</div>' : '') +
      (who === 'all' && !sauce ? all(P) : quiet ? '' : figs(sauce ? M : numbers(who))) + (kid ? '<p class="p-kid">' + esc(hers ? hers.text : 'Planned for ' + prof(who).name + '.') + '</p><p class="note">Your paediatrician has the last word on new foods and amounts.</p>' : '') +
      (person && own && !eaten(who) && !(iso && iso < NOW()) ? aim(who) : '') +
      (kid || !own ? '' : (who === 'all' && !sauce ? '' : '<h3>' + (person && eaten(who) ? 'What ' + (who === S().me ? 'you' : esc(prof(who).name)) + ' had' : 'Ingredients') + '</h3>' + plateHTML(M, sauce ? {} : onPlate(who), sauce ? memory() : mem[who], person, person ? who : '')) + (ours ? '' : extras(M)) + steps() + (M.tips.length ? '<h3>Good to know</h3>' + M.tips.map(t => '<p class="body">' + esc(t) + '</p>').join('') : '') + (ours ? '' : '<p class="note">' + estimates(M) + 'Meat is weighed after cooking.</p>') + app.manage(id)) + where +
      (act ? '<div class="sheet-actions">' + act + '</div>' : '');
    $('.p-top .ball', sheet).append(big);
  }
  const T = inkOf(M.ti); openSheet('<div id="mealBody" class="p-meal" style="--g:' + T[0] + ';--i:' + T[1] + '"></div>', M.n); draw(); balls(sheet);
  /* After a change: everything behind the page shows it, and a notice can take it back. */
  const edited = (text, back) => { save(); app.render({ animate: true }); if (dk.on) { dk.past = []; redeal(); } if (text) toast(text, () => { back(); save(); app.render({ animate: true }); if (dk.on) redeal(); }); };
  /* Another plate for someone, or with no plate the one that fits their goal. In a plan or the log it is changed there, on a card it waits for the yes. */
  function give(m, z) {
    const en = mine(m); if (en) { serve(en, M, m, z); save(); app.render(); } else if (z) size[m] = z; else delete size[m]; if (!card) return;
    dk.size[id] = Object.assign({}, size); const c = dk.cards[0]; if (c && c.o.id === id) fresh(c);
  }
  sheet.onclick = e => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.plateOf) { who = d.plateOf; return redraw(draw); }
    if (d.amt || d.plus) { const m = who, key = d.plus || d.amt.split('|')[0]; if (key !== 'all') hand[m].add(key); give(m, tapped(M, onPlate(m), d, mem[m])); return redraw(draw, true); }
    if (d.toGoal) {
      const m = who, z = onPlate(m), g = goalOf(m, slot), by = [...hand[m]], parts = Fit.partsOf(src(M)); if (d.toGoal !== 'rest') { hand[m].clear(); mem[m] = memory(); give(m, d.toGoal === 'plain' ? {} : slot === 's' ? Fit.best(src(M), g, unwanted(M, m)) : null); return redraw(draw, true); }
      give(m, Fit.best(src(M), g, unwanted(M, m), { x: Object.fromEntries(parts.filter(p => by.includes(String(p.i)) || by.includes(p.link)).map(p => [p.i, Fit.share(z, p.i)])), add: Object.fromEntries(by.filter(k => Fit.ADD[k]).map(k => [k, (z.add || {})[k] || 0])) })); mem[m] = Object.assign(memory(), { more: mem[m].more }); return redraw(draw, true);
    }
    if (d.p === 'goal') { aiming = !aiming; return redraw(draw); }
    if (d.aim) { app.setGoal(d.aim); app.render(); dk.cards.forEach(fresh); return redraw(draw, true); }
    if (card && /^(yes|twice|never)$/.test(d.p)) { closeSheet(); return setTimeout(() => decide(d.p), reduce ? 0 : 240); }
    if (d.p === 'never' || d.p === 'again') { const on = d.p === 'never', turn = x => { setNever(id, x); save(); app.render(); }; closeSheet(); turn(on); return toast(on ? 'You won’t see ' + M.n + ' again' : M.n + ' is back', () => turn(!on)); }
    if (d.p === 'swap') { closeSheet(true); return swap(iso, slot, id, M.n, people()); }
    if (d.p === 'plan') { plan = !plan; draw(); sheet.scrollTop = 0; return; }
    if (d.plan) { const back = change([d.plan], () => put(d.plan, slot, M, team(), size, true, planning(d.plan) ? 'week' : 'swap')); closeSheet(); return edited(M.n + ' is planned for ' + whichDay(d.plan), back); }
    if (d.p === 'drop') { const back = change([iso], () => people().forEach(m => { const l = dayRec(iso).e[m], en = mine(m); if (en) l.splice(l.indexOf(en), 1); })); if (dk.on) dk.day = iso; closeSheet(); return edited('Took out ' + M.n, back); }
    if (d.p === 'log') {
      const P = who === 'all' ? people() : [who]; if (iso) { closeSheet(); return logPlanned(iso, P.filter(mine).map(m => [m, mine(m).id])); }
      /* From the recipe book: what is planned today is the one that is meant, otherwise it is a new one. */
      const there = m => ents(NOW(), m).find(x => x.r === id && x.st === 'planned'), made = P.filter(m => !there(m)).map(m => [m, make(m, M, slot, size[m], 'planned', 'book')]).filter(x => x[1]), old = P.filter(there).map(m => { if (size[m]) serve(there(m), M, m, size[m]); return [m, there(m)]; }); if (!made.length && !old.length) return toast(hers.text);
      made.forEach(([m, en]) => dayRec(NOW()).e[m].push(en)); closeSheet(); app.setTab('home'); return logPlanned(NOW(), old.concat(made).map(([m, en]) => [m, en.id]), made.map(x => x[1].id));
    }
    if (d.move && d.move !== iso) { const to = d.move, back = change([iso, to], () => trade([iso, slot], [to, slot], id)); iso = to; edited(M.n + ' is on ' + dayWord(to) + ' now', back); return redraw(draw); }
    if (d.has) { const m = d.has, l = dayRec(iso).e[m], en = mine(m); if (en) { if (people().length < 2) return toast('Someone has to eat it. Take it out with Remove.'); l.splice(l.indexOf(en), 1); } else put(iso, slot, M, [m], size, true, people().map(mine).find(Boolean).via || 'swap'); edited(); return redraw(draw); }
  };
}
/* Draws a page again after a tap: it stays where it was, the finger keeps its button, and with tick the numbers that changed say so. */
function redraw(draw, tick) {
  const f = document.activeElement, key = f && sheet.contains(f) && Object.keys(f.dataset)[0], val = key && f.dataset[key], y = sheet.scrollTop, was = tick && new Map($$('[data-k]', sheet).map(x => [x.dataset.k, x.textContent])); draw(); sheet.scrollTop = y;
  if (key) { const b = $$('button', sheet).find(x => x.dataset[key] === val); if (b) b.focus({ preventScroll: true }); }
  if (tick && !reduce) $$('[data-k]', sheet).forEach(x => { if (was.has(x.dataset.k) && was.get(x.dataset.k) !== x.textContent) x.animate([{ opacity: .25, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' }); });
}
/* Two places of the week change what is in them, for everyone who shares the meals there. */
function trade(a, z, r) {
  const who = new Set(sharing(a[0], a[1], r)); MEMBERS.forEach(m => { const x = ents(z[0], m).find(e => e.slot === z[1] && e.st === 'planned' && !auto(e)); if (x && (who.has(m) || sharing(z[0], z[1], x.r).some(y => who.has(y)))) who.add(m); });
  const take = (m, [iso, slot]) => { const l = dayRec(iso).e[m], x = l.filter(e => e.slot === slot && e.st === 'planned'); x.forEach(e => l.splice(l.indexOf(e), 1)); return x; };
  who.forEach(m => { const A = take(m, a), Z = take(m, z).filter(e => !auto(e)); A.forEach(e => { if (auto(e)) e.via = 'swap'; e.slot = z[1]; dayRec(z[0]).e[m].push(e); }); Z.forEach(e => { e.slot = a[1]; dayRec(a[0]).e[m].push(e); }); });
}
/* One meal for another. In a week nobody has planned that doesn't count as planning it. */
function swap(iso, slot, r, n, who) { const w = who || sharing(iso, slot, r); openDeck({ one: { iso, slot, r, n, who: w.length ? w : team(), via: planning(iso) ? 'week' : 'swap' } }); }

/* ───────── The week on its own page ───────── */
/* What someone has in one place: the main thing there, how many more, and the calories of all of it. */
function cell(iso, m, slot) {
  const l = ents(iso, m).filter(x => x.slot === slot && !x.way), e = l.find(x => x.st !== 'skipped' && /^(week|swap)$/.test(x.via)) || l.find(x => x.st === 'eaten') || l.find(x => x.st === 'planned') || l[0];
  const rest = l.filter(x => x !== e && x.st === 'eaten'); return e ? { e, more: rest.length, k: rest.reduce((a, x) => a + x.k, e.k) } : null;
}
const TASTE = [{ n: 'Fried eggs' }, { id: 'l-salmon-quinoa', n: 'Salmon' }, { id: 'b-pancakes', n: 'Pancakes' }];
function renderWeek(view, opt) {
  const s = shown(), fam = S().scope === 'family', me = fam ? S().me : S().scope, past = addDays(s, 6) < NOW(), n = ORDER.map(x => count(s, x)), any = days(s).some(iso => MEMBERS.some(m => ents(iso, m).length)), chosen = n.some(Boolean), free = x => days(s).some(iso => open(iso, x)), nextUp = ORDER.find(free);
  let h = '<section class="week"><div class="pagehead"><div><h2>' + weekName(s) + '</h2><p class="eyebrow tnum">' + span(s) + '</p></div><div class="cal-nav"><button class="ib" type="button" data-week="-7" aria-label="Week before">' + ICON.back + '</button><button class="ib" type="button" data-week="7" aria-label="Week after">' + ICON.next + '</button></div></div>';
  if (!chosen && nextUp) h += '<div class="w-empty"><div class="w-trio">' + TASTE.map(e => ball(e)).join('') + '</div><h3>Plan your week, one swipe at a time</h3><p>Right for yes, left for no. Breakfast first, then lunch, dinner and snacks.</p><button class="btn lime" type="button" data-deck="' + nextUp + '">Start with ' + KINDS[nextUp].toLowerCase() + '</button></div>';
  else if (!past) h += '<div class="w-prog tnum">' + ORDER.map((x, i) => '<button type="button" data-deck="' + x + '"' + (free(x) ? '' : ' disabled') + ' aria-label="' + KINDS[x] + ', ' + n[i] + ' of 7 planned"><span>' + KINDS[x] + '</span><b>' + n[i] + '<small> of 7</small></b><i style="--w:' + n[i] / 7 * 100 + '%"></i></button>').join('') + '</div>' + (nextUp ? '<button class="btn lime w-go" type="button" data-deck="' + nextUp + '">' + (n[ORDER.indexOf(nextUp)] ? 'Go on with ' : 'Plan ') + KINDS[nextUp].toLowerCase() + '</button>' : '');
  if (any) h += days(s).map((iso, i) => {
    const g = goals(me), sum = ents(iso, me).filter(x => x.st !== 'skipped' && !x.way).reduce((a, x) => a + x.k, 0);
    return '<article class="w-day' + (iso === NOW() ? ' today' : '') + (iso < NOW() ? ' past' : '') + (opt.enter ? ' fade-in" style="animation-delay:' + i * 35 + 'ms' : '') + '"><h3><span>' + (iso === NOW() ? 'Today' : dayWord(iso)) + ' <small>' + dateOf(iso).getDate() + '</small></span>' + (!fam && g && sum ? '<small class="tnum">' + nf(sum) + ' of ' + nf(g.k) + ' kcal</small>' : '') + '</h3><div class="w-row">' + ORDER.map(x => cellHTML(iso, x, fam, me)).join('') + '</div></article>';
  }).join('') + (days(s).some(iso => iso >= NOW() && MEMBERS.some(m => ents(iso, m).some(x => x.via && x.st === 'planned'))) ? '<button class="w-clear" type="button" data-week-clear="' + s + '">Clear this week</button>' : '');
  else if (past) h += '<p class="note w-none">Nothing was planned or logged that week.</p>';
  view.innerHTML = h + '</section>'; balls(view);
}
function cellHTML(iso, slot, fam, me) {
  const got = (fam ? MEMBERS.filter(m => !prof(m).baby) : [me]).map(m => cell(iso, m, slot)).filter(Boolean), c = got[0], late = over(iso, slot), key = iso + '|' + slot;
  if (!c) return late ? '<span class="w-cell none"><span class="gap"></span></span>' : '<button class="w-cell none" type="button" data-gap="' + key + '" aria-label="Plan ' + SLOT[slot].toLowerCase() + ' for ' + dayWord(iso) + '"><span class="gap">' + I.plus + '</span></button>';
  const e = c.e, two = got[1] && (got[1].e.r || got[1].e.n) !== (e.r || e.n) ? got[1].e : null, under = [fam || hush(me) ? '' : nf(c.k), c.more ? '+' + c.more : ''].filter(Boolean).join(' · ');
  return '<button class="w-cell ' + e.st + (two ? ' pair' : '') + '" type="button" data-cell="' + key + '"' + (e.st === 'planned' && !late && !two ? ' data-hold' : '') + ' aria-label="' + esc(SLOT[slot] + ', ' + e.n + (two ? ' and ' + two.n : '') + (c.more ? ' and ' + c.more + ' more' : '')) + '"><span class="w-ball">' + ball(e) + (two ? ball(two) : '') + (e.st === 'eaten' ? '<i class="ok">' + I.check + '</i>' : '') + '</span><b>' + esc(e.n) + (two ? ' / ' + esc(two.n) : '') + '</b>' + (under ? '<small class="tnum">' + under + '</small>' : '') + '</button>';
}
/* A tap on something of the planner's. Says whether it was one. */
function click(t) {
  const d = t.dataset;
  if (d.week) { week.s = addDays(shown(), Number(d.week)); week.day = NOW(); app.render({ enter: true }); }
  else if (d.deck) openDeck({ slot: d.deck, s: shown() });
  else if (d.gap) { const [iso, slot] = d.gap.split('|'), free = team().filter(m => !taken(iso, m, slot)); openDeck({ one: { iso, slot, r: '', n: '', who: free.length ? free : team() } }); }
  else if (d.cell) {
    const [iso, slot] = d.cell.split('|'), fam = S().scope === 'family', m = fam ? MEMBERS.find(x => !prof(x).baby && cell(iso, x, slot)) : S().scope, e = cell(iso, m, slot).e;
    if (e.st === 'planned' || recipe(e.r)) openMeal({ e, iso, slot, m: fam ? 'all' : m, from: 'week' }); else app.openDay(iso);
  }
  else if (d.weekClear) {
    const isos = days(d.weekClear).filter(iso => iso >= NOW()), back = change(isos, () => isos.forEach(iso => MEMBERS.forEach(m => { const l = dayRec(iso).e[m]; for (let i = l.length; i--;) if (l[i].via && l[i].st === 'planned') l.splice(i, 1); })));
    save(); app.render(); toast('The week is empty again', () => { back(); save(); app.render(); });
  }
  else return false;
  return true;
}
/* Hold a meal and drag it to another place: the two change places. */
let hold = null, skip = 0;
function drop() { const h = hold; if (!h) return null; hold = null; clearTimeout(h.t); cancelAnimationFrame(h.raf); if (h.over) h.over.classList.remove('over'); h.c.classList.remove('from'); if (h.g) h.g.remove(); return h; }
function lift() {
  const h = hold, cv = $('canvas', h.c), r = cv.getBoundingClientRect(), k = document.createElement('canvas'); h.on = true; h.g = document.createElement('div'); h.g.className = 'w-ghost'; k.width = cv.width; k.height = cv.height; k.getContext('2d').drawImage(cv, 0, 0); h.g.append(k);
  h.g.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px'; document.body.append(h.g); h.c.classList.add('from'); try { navigator.vibrate(8); } catch (e) {}
  if (!reduce) k.animate([{ transform: 'none' }, { transform: 'scale(1.18)' }], { duration: 180, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'forwards' });
  /* Near the top or the bottom the page moves along. */
  const edge = () => { if (hold !== h) return; const by = h.y1 < 110 ? -8 : h.y1 > window.innerHeight - 130 ? 8 : 0; if (by) { window.scrollBy(0, by); aim(); } h.raf = requestAnimationFrame(edge); }; edge();
}
function aim() { const el = document.elementFromPoint(hold.x1, hold.y1), c = el && el.closest('[data-hold],[data-gap]'), ok = c && c !== hold.c ? c : null; if (hold.over === ok) return; if (hold.over) hold.over.classList.remove('over'); if (ok) ok.classList.add('over'); hold.over = ok; }
document.addEventListener('pointerdown', e => { const c = e.target.closest('.w-cell[data-hold]'); if (!c || hold || e.button) return; hold = { c, id: e.pointerId, x: e.clientX, y: e.clientY, x1: e.clientX, y1: e.clientY, t: setTimeout(lift, 280) }; });
document.addEventListener('pointermove', e => {
  if (!hold || e.pointerId !== hold.id) return; hold.x1 = e.clientX; hold.y1 = e.clientY; if (!hold.on) { if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 9) drop(); return; }
  hold.g.style.transform = 'translate3d(' + (e.clientX - hold.x) + 'px,' + (e.clientY - hold.y) + 'px,0)'; aim();
});
document.addEventListener('touchmove', e => { if (hold && hold.on) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', e => { if (hold) e.preventDefault(); });
document.addEventListener('pointercancel', drop);
document.addEventListener('pointerup', e => {
  if (!hold || e.pointerId !== hold.id) return; const h = drop(); if (!h.on) return; skip = Date.now(); if (!h.over) return;
  const a = h.c.dataset.cell.split('|'), z = (h.over.dataset.gap || h.over.dataset.cell).split('|'), m = S().scope === 'family' ? MEMBERS.find(x => !prof(x).baby && cell(a[0], x, a[1])) : S().scope, en = cell(a[0], m, a[1]).e;
  const back = change([...new Set([a[0], z[0]])], () => trade(a, z, en.r)); save(); app.render(); toast(en.n + ' is on ' + dayWord(z[0]) + ' now', () => { back(); save(); app.render(); });
});
/* The click that follows a drag isn't one. */
document.addEventListener('click', e => { if (Date.now() - skip < 350) { skip = 0; e.preventDefault(); e.stopPropagation(); } }, true);

/* The way from the home screen to the week. */
function homeCard() {
  const s = shown(), n = ORDER.slice(0, 3).reduce((a, x) => a + count(s, x), 0); if (!ORDER.slice(0, 3).some(x => days(s).some(iso => open(iso, x)))) return '';
  const got = days(s).flatMap(iso => MEMBERS.filter(m => !prof(m).baby).flatMap(m => ents(iso, m).filter(x => x.via === 'week' && x.st === 'planned'))).filter((x, i, l) => l.findIndex(y => y.r === x.r) === i).slice(0, 3);
  return '<button class="card w-card" type="button" data-tab="plan"><span class="trail">' + (got.length ? got : TASTE).map(e => ball(e)).join('') + '</span><span><b>' + (n ? weekName(s) : 'Plan ' + weekName(s).toLowerCase()) + '</b><small class="tnum">' + (n ? n + ' of 21 meals planned' : 'Swipe through meals') + '</small></span>' + I.go + '</button>';
}

return { ready, anew, meal, recipe, all: () => (ready() ? all : []), make, serve, plate, plateFor, unwanted, refit, written, memory, plateHTML, tapped, redraw, look, ball, balls, title, forBaby, has, form, never, nevers, openMeal, swap, change, whichDay, renderWeek, click, homeCard, planning, closeDeck, deckOn: () => dk.on };
};
