/* Peckish, first draft of the new interface.
   Home shows one person's day as a dish (or the family side by side), the next meal and the tab bar.
   Tapping a dish opens that day's conversation, where the assistant can log food and change the plan. */
{
const B = window.Book, D = window.Dish;
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = n => Math.round(n).toLocaleString('en-US');
const pad = n => String(n).padStart(2, '0');
const isoOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const dateOf = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (iso, n) => { const d = dateOf(iso); d.setDate(d.getDate() + n); return isoOf(d); };
let TODAY = isoOf(new Date());   /* moves on while the app stays open, see wake() */
const dayName = iso => dateOf(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.32,.72,0,1)';
const uid = () => Math.random().toString(36).slice(2, 9);
const MEMBERS = ['omar', 'ruba', 'rhea'];
const SLOT_ORDER = ['b', 'l', 's', 'd'];
const SLOT = B.MEAL;
const ICON = {
  check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  back: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
  next: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  swap: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h11l-3-3M20 17H9l3 3"/></svg>',
  sel: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
};

/* ───────── State, saved on this device ───────── */
const KEY = 'peckish.draft.v1';
const EXTRAS = [['Flat white', 120, 7, 6, 9, 0], ['Croissant', 270, 5, 14, 30, 1], ['Three dates', 200, 2, 0, 48, 5], ["Za'atar manakish", 420, 10, 18, 52, 4], ['Shawarma sandwich', 520, 30, 22, 48, 3], ['Scoop of ice cream', 210, 4, 11, 24, 1]];
const byslot = m => Object.values(B.RECIPES).filter(r => r.m === m);
const R = id => B.RECIPES[id] || null;

function mkEntry(prof, slot, rid, st, fac) {
  const r = R(rid), pt = B.portion(r, prof, fac);
  if (prof.baby) return { id: uid(), slot, r: rid, n: r.rhea ? cap(r.rhea[1].split(/,? before|\. | until/)[0]) : r.s, k: pt.k, p: pt.p, f: pt.f, c: pt.c, b: pt.b, st, baby: 1 };
  return { id: uid(), slot, r: rid, n: r.n, k: pt.k, p: pt.p, f: pt.f, c: pt.c, b: pt.b, st, fac: fac || undefined };
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
function freeEntry(slot, n, k, p, f, c, b, st, via) { return { id: uid(), slot, n, k: Math.round(k), p: Math.round(p || 0), f: Math.round(f || 0), c: Math.round(c || 0), b: Math.round(b || 0), st, via }; }
function babyEntry(slot, recipe, r, st) {
  if (recipe && recipe.rhea) return mkEntry({ baby: true }, slot, recipe.id, st);
  const x = B.BABY[Math.floor(r() * B.BABY.length)];
  return freeEntry(slot, x.n, x.k, x.p, x.f, x.c, x.b, st);
}

/* A day's meals picked from the recipe book. The same date always gives the same meals. */
const pk = (a, r) => a[Math.floor(r() * a.length)];
const dayRng = iso => D.rng(D.hashS('seed' + iso));
function planFor(members, st, r) {
  const [rb, rl, rd, rs] = ['b', 'l', 'd', 's'].map(byslot), O = members.omar, U = members.ruba;
  const bo = pk(rb, r), br = r() < 0.5 ? bo : pk(rb, r), l = pk(rl, r), d = pk(rd, r), so = pk(rs, r), sr = pk(rs, r);
  return {
    omar: [mkEntry(O, 'b', bo.id, st), mkEntry(O, 'l', l.id, st)].concat(r() < 0.7 ? [mkEntry(O, 's', so.id, st)] : [], [mkEntry(O, 'd', d.id, st)]),
    ruba: [mkEntry(U, 'b', br.id, st), mkEntry(U, 'l', l.id, st)].concat(r() < 0.55 ? [mkEntry(U, 's', sr.id, st)] : [], [mkEntry(U, 'd', d.id, st)]),
    rhea: [babyEntry('b', null, r, st), babyEntry('l', l, r, st), babyEntry('s', null, r, st), babyEntry('d', d, r, st)],
  };
}
function seedDays(members) {
  const days = {};
  for (let i = -46; i <= 1; i++) {
    const iso = addDays(TODAY, i), r = dayRng(iso), past = i < 0;
    const e = planFor(members, past ? 'eaten' : 'planned', r);
    if (past) {
      if (r() < 0.08) { const who = r() < 0.5 ? 'omar' : 'ruba'; e[who][Math.floor(r() * 2)].st = 'skipped'; }
      if (r() < 0.22) { const x = pk(EXTRAS, r), who = r() < 0.6 ? 'omar' : 'ruba'; e[who].push(freeEntry('s', x[0], x[1], x[2], x[3], x[4], x[5], 'eaten', 'chat')); }
    }
    if (i === 0) {
      ['omar', 'ruba', 'rhea'].forEach(m => e[m].forEach(x => { if (x.slot === 'b' || x.slot === 'l') x.st = 'eaten'; }));
      e.omar.forEach(x => { if (x.slot === 's') x.st = 'eaten'; });
      e.rhea.forEach(x => { if (x.slot === 's') x.st = 'eaten'; });
    }
    days[iso] = past ? { e, chat: [] } : { e, chat: [], pl: 1 };
  }
  /* Three earlier conversations, so the history has something in it. */
  const at = (iso, h, m) => dateOf(iso).getTime() + (h * 60 + m) * 60000;
  const y1 = addDays(TODAY, -1), y2 = addDays(TODAY, -2), y3 = addDays(TODAY, -3);
  const d1 = days[y1].e.omar;
  d1.push(freeEntry('s', 'Flat white', 120, 7, 6, 9, 0, 'eaten', 'chat'), freeEntry('s', 'Croissant', 270, 5, 14, 30, 1, 'eaten', 'chat'));
  days[y1].chat = [
    { role: 'user', text: 'Had a flat white and a croissant at 4', at: at(y1, 16, 12) },
    { role: 'assistant', text: 'Logged both, about 390 kcal together. Dinner still fits as planned, with roughly 200 kcal to spare.', acts: ['Logged flat white for Omar · 120 kcal', 'Logged croissant for Omar · 270 kcal'], at: at(y1, 16, 12) },
  ];
  const d2 = days[y2].e.ruba, b2 = d2.find(x => x.slot === 'b'), l2 = d2.find(x => x.slot === 'l');
  b2.st = 'skipped';
  Object.assign(l2, mkEntry(members.ruba, 'l', l2.r, 'eaten', 1.7), { id: l2.id });
  days[y2].chat = [
    { role: 'user', text: 'Ruba is skipping breakfast today, make her lunch bigger', at: at(y2, 8, 40) },
    { role: 'assistant', text: "Done. Ruba's breakfast is off and her lunch is sized up to " + nf(l2.k) + ' kcal, so her day stays close to 1,650.', acts: ["Skipped Ruba's breakfast", "Ruba's lunch is now " + nf(l2.k) + ' kcal'], at: at(y2, 8, 41) },
  ];
  days[y3].e.omar = days[y3].e.omar.filter(x => x.slot !== 's');
  days[y3].e.omar.push(freeEntry('s', 'Tuna on rice cakes with cucumber', 230, 28, 3, 22, 2, 'eaten', 'chat'));
  days[y3].chat = [
    { role: 'user', text: "I have tuna. What snack can I have with what's left?", at: at(y3, 17, 5) },
    { role: 'assistant', text: 'You have about 320 kcal left before dinner. Tuna on two rice cakes with cucumber and lemon is about 230 kcal and 28 g protein. Want me to log it?', at: at(y3, 17, 5) },
    { role: 'user', text: 'Yes, log it', at: at(y3, 17, 40) },
    { role: 'assistant', text: 'Logged. About 90 kcal of room left before dinner.', acts: ['Logged tuna on rice cakes for Omar · 230 kcal'], at: at(y3, 17, 40) },
  ];
  return days;
}
function freshState() {
  const members = {
    omar: { name: 'Omar', pal: 'Petri blue', target: 2100, protein: 150, fiber: 30, split: 'balanced', prefs: [{ t: 'Likes it spicy' }, { t: 'Chicken and fish over red meat' }] },
    ruba: { name: 'Ruba', pal: 'Violet ink', target: 1650, protein: 110, fiber: 25, split: 'balanced', prefs: [{ t: 'No raw tomato' }, { t: 'Small breakfasts' }] },
    rhea: { name: 'Rhea', pal: 'Lagoon', baby: true, prefs: [{ t: 'Her portion comes out before salt and spices' }] },
  };
  return { v: 1, me: 'omar', scope: 'omar', tab: 'home', members, days: seedDays(members) };
}
/* What was logged is never thrown away. Only a saved state that can't be read is replaced, and it is set aside first. */
const readState = raw => { try { const s = JSON.parse(raw); return s && s.v === 1 && s.days && s.members ? s : null; } catch (e) { return null; } };
let seen = null;   /* the saved text as this window last knew it */
try { seen = localStorage.getItem(KEY); } catch (e) {}
let ST = readState(seen);
if (!ST) { if (seen) { try { localStorage.setItem(KEY + '.unread', seen); } catch (e) {} } ST = freshState(); }
function save() {
  const put = () => { const raw = JSON.stringify(ST); localStorage.setItem(KEY, raw); seen = raw; };
  try { put(); return; } catch (e) { if (!/quota/i.test(e.name)) return; }
  /* The space this phone gives the app is full. The oldest photos in the conversations go first, the log stays. */
  const shots = Object.keys(ST.days).sort().flatMap(iso => ST.days[iso].chat.filter(x => x.img));
  while (shots.length) { shots.splice(0, 10).forEach(x => { delete x.img; }); try { put(); return; } catch (e) {} }
  toast("This phone has no space left, so that wasn't saved");
}

/* ───────── Selectors ───────── */
const prof = m => ST.members[m];
const dayRec = iso => (ST.days[iso] = ST.days[iso] || { e: { omar: [], ruba: [], rhea: [] }, chat: [] });
/* Today and tomorrow always have a plan. Each day is filled once, empty slots only, so nothing already there changes. */
function fillPlan() {
  let added = false;
  [TODAY, addDays(TODAY, 1)].forEach(iso => {
    const day = dayRec(iso); if (day.pl) return;
    const plan = planFor(ST.members, 'planned', dayRng(iso));
    MEMBERS.forEach(m => plan[m].forEach(x => { if (!day.e[m].some(y => y.slot === x.slot)) day.e[m].push(x); }));
    day.pl = 1; added = true;
  });
  return added;
}
const ents = (iso, m) => (ST.days[iso] ? ST.days[iso].e[m] || [] : []);
const eaten = (iso, m) => ents(iso, m).filter(x => x.st === 'eaten');
function totals(iso, m) { const t = { k: 0, p: 0, f: 0, c: 0, b: 0, n: 0 }; eaten(iso, m).forEach(x => { t.k += x.k; t.p += x.p; t.f += x.f; t.c += x.c; t.b += x.b; t.n++; }); return t; }
function goals(m) {
  const p = prof(m); if (p.baby) return null;
  const fat = Math.round(p.target * 0.3 / 9), carbs = Math.max(0, Math.round((p.target - p.protein * 4 - fat * 9 - p.fiber * 2) / 4));
  return { k: p.target, p: p.protein, f: fat, c: carbs, b: p.fiber };
}
const palOf = m => D.palette(prof(m).pal);
const dishDay = (iso, m) => ({ seed: D.hashS(m + iso), fill: 'squeezed', jit: 0, ref: prof(m).baby ? 650 : prof(m).target, meals: eaten(iso, m).map(x => ({ id: x.id, p: x.p, f: x.f, c: x.c, b: x.b })) });
const paint = (cv, iso, m, animate) => D.show(cv, dishDay(iso, m), prof(m).pal, { animate });
/* A recipe's photo when the cookbook has one, otherwise its dish. */
function pic(r, attrs) {
  if (!r.img) return '<canvas ' + attrs + '></canvas>';
  const cls = (attrs.match(/class="([^"]*)"/) || [])[1] || '';
  return '<img class="photo ' + cls + '" alt="" src="images/' + r.img + '" ' + attrs.replace(/class="[^"]*"|data-\w+="[^"]*"/g, '') + '>';
}
function paintRecipe(cv, rid, m) {
  if (!cv || cv.tagName !== 'CANVAS') return;
  const r = R(rid), pt = B.portion(r, prof(m).baby ? prof('omar') : prof(m));
  D.show(cv, { seed: D.hashS(rid), fill: 'fills', jit: 0, meals: [{ id: rid, p: pt.p, f: pt.f, c: pt.c, b: pt.b }] }, prof(m).pal);
}
/* Many small dishes: draw a few per frame so scrolling stays smooth. */
let queue = [], qRaf = 0;
function later(fn) { queue.push(fn); if (!qRaf) qRaf = requestAnimationFrame(drain); }
function drain() { const t = performance.now(); while (queue.length && performance.now() - t < 12) queue.shift()(); qRaf = queue.length ? requestAnimationFrame(drain) : 0; }
const flush = () => { queue = []; cancelAnimationFrame(qRaf); qRaf = 0; };

function nextMeal(m) {
  for (const iso of [TODAY, addDays(TODAY, 1)]) {
    const list = ents(iso, m).filter(x => x.st === 'planned').sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
    if (list.length) return { iso, e: list[0] };
  }
  return null;
}
/* The family's next shared meal: the first slot where the grown-ups have the same recipe planned. */
function nextFamily() {
  for (const iso of [TODAY, addDays(TODAY, 1)]) for (const s of SLOT_ORDER) {
    const per = {}; MEMBERS.forEach(m => { const x = ents(iso, m).find(e => e.slot === s && e.st === 'planned'); if (x) per[m] = x; });
    if (per.omar && per.ruba && per.omar.r && per.omar.r === per.ruba.r) return { iso, slot: s, rid: per.omar.r, per };
  }
  return null;
}
const whenLabel = (iso, slot) => (iso === TODAY ? '' : 'Tomorrow · ') + SLOT[slot];

/* ───────── Shell: tabs, top bar, toast ───────── */
const view = $('#view');
const homeCv = {}, famCv = {};
const cvFor = (map, m) => (map[m] = map[m] || document.createElement('canvas'));

function render(opt) {
  flush();
  $$('.tab').forEach(t => t.setAttribute('aria-current', t.dataset.tab === ST.tab ? 'page' : 'false'));
  $('#whoName').textContent = ST.scope === 'family' ? 'Family' : prof(ST.scope).name;
  if (ST.tab === 'home') renderHome(opt || {}); else if (ST.tab === 'cal') renderCal(); else renderBook();
}
let toastT = 0, toastAct = null;
function toast(text, act, label) {
  $('#toastText').textContent = text; toastAct = act || null; $('#toastBtn').hidden = !act; $('#toastBtn').textContent = label || 'Undo';
  $('#toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('#toast').classList.remove('on'), label ? 12000 : act ? 5000 : 3200);
}
$('#toastBtn').onclick = () => { $('#toast').classList.remove('on'); if (toastAct) toastAct(); };

/* ───────── Back ─────────
   Every open layer (another tab, a sheet, settings, the conversation, its history) is one step in the browser's
   history, so the phone's back button or swipe closes the top one instead of leaving the app. */
const alone = window.self === window.top, layers = [];
let stepping = 0, stepT = 0;
function layer(close) { layers.push(close); step(); }
function unlayer(close) { const i = layers.lastIndexOf(close); if (i >= 0) { layers.splice(i, 1); step(); } }
function step() {
  if (!alone) return;
  clearTimeout(stepT);
  stepT = setTimeout(() => {
    if (stepping) return;
    const at = (history.state && history.state.depth) || 0;
    for (let i = at + 1; i <= layers.length; i++) history.pushState({ depth: i }, '');
    if (layers.length < at) { stepping = setTimeout(() => { stepping = 0; }, 600); history.go(layers.length - at); }
  });
}
if (alone) {
  history.scrollRestoration = 'manual';
  window.addEventListener('popstate', e => {
    if (stepping) { clearTimeout(stepping); stepping = 0; step(); return; }
    const to = (e.state && e.state.depth) || 0;
    /* When the phone has already animated the swipe, the layer goes away at once. */
    while (layers.length > to) layers.pop()(e.hasUAVisualTransition === true);
    step();
  });
}
const toHome = () => { setTab('home'); window.scrollTo(0, 0); render(); };
function setTab(t) {
  const was = layers.includes(toHome);
  ST.tab = t; save();
  if (t === 'home') unlayer(toHome); else if (!was) { layers.unshift(toHome); step(); }
}

/* ───────── Home ───────── */
function statsHTML(m) {
  const t = totals(TODAY, m), g = goals(m);
  if (!g) return '<div class="stats"><p class="big tnum">' + t.n + '<small>' + (t.n === 1 ? 'meal' : 'meals') + '</small></p><p class="left">' + nf(t.k) + ' kcal so far · portions come from the family meals</p></div>';
  const left = g.k - t.k;
  return '<div class="stats"><p class="big tnum">' + nf(t.k) + '<small>kcal</small></p>' +
    '<p class="left tnum">' + (left >= 0 ? nf(left) + ' left of ' + nf(g.k) : nf(-left) + ' over ' + nf(g.k)) + '</p>' +
    '<p class="macros tnum"><span>Protein <b>' + t.p + ' g</b></span><span>Fat <b>' + t.f + ' g</b></span><span>Carbs <b>' + t.c + ' g</b></span><span>Fiber <b>' + t.b + ' g</b></span></p></div>';
}
function nextCardHTML(m) {
  const nx = nextMeal(m);
  if (!nx) return '<article class="card"><p class="done-note">' + ICON.check + 'Nothing else planned. Tap the dish to log ' + (helper() ? 'or plan ' : '') + 'something.</p></article>';
  const e = nx.e, r = e.r ? R(e.r) : null;
  const who = m === ST.me ? 'Your next meal' : prof(m).name + "'s next meal";
  return '<article class="card fade-in">' +
    '<button class="next-main" type="button" data-meal="' + nx.iso + '|' + m + '|' + e.id + '"><div><p class="eyebrow">' + who + ' · ' + whenLabel(nx.iso, e.slot) + '</p><h3>' + esc(e.n) + '</h3>' +
    '<p class="meta tnum">' + (r ? '<span>' + r.t + ' min</span>' : '') + '<span>' + nf(e.k) + ' kcal</span>' + (e.baby ? '' : '<span>' + e.p + ' g protein</span>') + '</p></div>' +
    (r ? pic(r, 'class="thumb" data-thumb="' + e.r + '"') : '') + '</button>' +
    '<div class="row">' + (nx.iso === TODAY ? '<button class="btn lime" type="button" data-log="' + nx.iso + '|' + m + '|' + e.id + '">' + ICON.check + 'Add to log</button>' : '<button class="btn dark" type="button" data-meal="' + nx.iso + '|' + m + '|' + e.id + '">See the recipe</button>') +
    '<button class="btn round" type="button" data-swap="' + e.slot + '" aria-label="Swap this meal">' + ICON.swap + '</button></div></article>';
}
function renderHome(opt) {
  const m = ST.scope;
  if (m === 'family') return renderFamily(opt);
  view.innerHTML = '<section class="home"><button class="dish-btn" type="button" id="bigDish" aria-label="' + esc(prof(m).name) + "'s dish today. Open the conversation" + '"></button>' +
    statsHTML(m) + '<p class="hint">Tap the dish to log something' + (helper() ? ' or ask' : '') + '</p>' + nextCardHTML(m) + '</section>';
  const cv = cvFor(homeCv, m); $('#bigDish').appendChild(cv);
  paint(cv, TODAY, m, opt.animate);
  $$('[data-thumb]').forEach(c => paintRecipe(c, c.dataset.thumb, m));
}
function renderFamily(opt) {
  const nf2 = nextFamily(), sizes = { omar: 39, ruba: 34, rhea: 25 };
  let html = '<section class="home fam"><div class="fam-dishes">' + MEMBERS.map(m => {
    const t = totals(TODAY, m), g = goals(m);
    return '<button class="fam-d" type="button" data-fam="' + m + '" style="width:' + sizes[m] + '%" aria-label="' + esc(prof(m).name) + "'s dish. Open the conversation" + '"><span class="cv" data-cv="' + m + '"></span><b>' + esc(prof(m).name) + '</b><small class="tnum">' + (g ? nf(t.k) + ' of ' + nf(g.k) : t.n + ' meals') + '</small></button>';
  }).join('') + '</div>';
  const all = MEMBERS.reduce((a, m) => a + totals(TODAY, m).k, 0), meals = MEMBERS.reduce((a, m) => a + totals(TODAY, m).n, 0);
  html += '<div class="fam-sum"><p class="big tnum">' + nf(all) + '<small>kcal</small></p><p class="left">Eaten by the family today, across ' + meals + ' meals</p></div>';
  if (nf2) {
    const r = R(nf2.rid);
    html += '<article class="card fade-in"><button class="next-main" type="button" data-fmeal="' + nf2.iso + '|' + nf2.slot + '"><div><p class="eyebrow">Next family meal · ' + whenLabel(nf2.iso, nf2.slot) + '</p><h3>' + esc(r.n) + '</h3><p class="meta"><span>' + r.t + ' min</span><span>One cook, three portions</span></p></div>' + pic(r, 'class="thumb" data-thumb="' + r.id + '"') + '</button>' +
      '<div class="portions tnum">' + MEMBERS.filter(m => nf2.per[m]).map(m => '<div><i style="background:' + palOf(m).r[1] + '"></i><span>' + esc(prof(m).name) + (nf2.per[m].baby ? ' · ' + esc(nf2.per[m].n) : '') + '</span><b>' + nf(nf2.per[m].k) + ' kcal</b></div>').join('') + '</div>' +
      '<div class="row">' + (nf2.iso === TODAY ? '<button class="btn lime" type="button" data-flog="' + nf2.iso + '|' + nf2.slot + '">' + ICON.check + 'Log for everyone</button>' : '<button class="btn dark" type="button" data-fmeal="' + nf2.iso + '|' + nf2.slot + '">See the recipe</button>') +
      '<button class="btn round" type="button" data-swap="' + nf2.slot + '" data-swapfam="1" aria-label="Swap this meal">' + ICON.swap + '</button></div></article>';
  }
  view.innerHTML = html + '</section>';
  MEMBERS.forEach(m => { const cv = cvFor(famCv, m); $('[data-cv="' + m + '"]').appendChild(cv); paint(cv, TODAY, m, opt.animate); });
  $$('[data-thumb]').forEach(c => paintRecipe(c, c.dataset.thumb, 'omar'));
}

/* Logging from the plan. extra: ids of entries that were only added to be logged, so undo takes them out again. */
function logPlanned(iso, list, extra) {
  const done = [];
  list.forEach(([m, id]) => { const e = ents(iso, m).find(x => x.id === id); if (e && e.st !== 'eaten') { done.push({ m, id, was: e.st, n: e.n, k: e.k }); e.st = 'eaten'; } });
  if (!done.length) return;
  save();
  toast('Logged ' + (done.length > 1 ? 'for everyone' : done[0].n) + ' · ' + nf(done.reduce((a, d) => a + d.k, 0)) + ' kcal', () => {
    done.forEach(d => { const l = ents(iso, d.m), e = l.find(x => x.id === d.id); if (!e) return; if (extra && extra.includes(d.id)) l.splice(l.indexOf(e), 1); else e.st = d.was; });
    save(); render({ animate: true });
  });
  render({ animate: true });
}
/* The swap button without the assistant: the next meal in the recipe book for that slot. */
function swapNow(slot, fam) {
  const nx = fam ? nextFamily() : nextMeal(ST.scope); if (!nx) return;
  const per = fam ? nx.per : { [ST.scope]: nx.e }, baby = !fam && prof(ST.scope).baby;
  const list = byslot(slot).filter(r => !baby || r.rhea), to = list[(list.findIndex(r => r.id === (fam ? nx.rid : nx.e.r)) + 1) % list.length];
  if (!to) return;
  const put = (m, id, e) => { const l = ents(nx.iso, m), i = l.findIndex(x => x.id === id); if (i >= 0) l[i] = e; };
  const was = Object.keys(per).filter(m => !prof(m).baby || to.rhea).map(m => [m, per[m]]);
  was.forEach(([m, e]) => put(m, e.id, Object.assign(mkEntry(prof(m), slot, to.id, 'planned'), { id: e.id })));
  save(); render();
  toast('Swapped for ' + to.n, () => { was.forEach(([m, e]) => put(m, e.id, e)); save(); render(); });
}

/* ───────── Sheets ───────── */
const sheet = $('#sheet'), scrim = $('#scrim');
let sheetBack = null, sheetOn = false, sheetT = 0;
function openSheet(html, label) {
  clearTimeout(sheetT);
  if (!sheetOn) { sheetOn = true; sheetBack = document.activeElement; layer(closeSheet); }
  sheet.innerHTML = '<div class="grab"></div>' + html; sheet.setAttribute('aria-label', label || 'Details');
  sheet.hidden = false; scrim.hidden = false; sheet.scrollTop = 0;
  requestAnimationFrame(() => { if (sheetOn) { sheet.classList.add('on'); scrim.classList.add('on'); } });
  setTimeout(() => { const f = sheet.querySelector('button'); if (f) f.focus({ preventScroll: true }); }, 60);
}
function closeSheet(now) {
  if (!sheetOn) return;
  sheetOn = false; unlayer(closeSheet); clearTimeout(sheetT);
  sheet.classList.remove('on'); scrim.classList.remove('on');
  sheetT = setTimeout(() => { sheet.hidden = true; scrim.hidden = true; sheet.innerHTML = ''; }, reduce || now === true ? 0 : 380);
  if (sheetBack && sheetBack.focus) sheetBack.focus({ preventScroll: true });
}
scrim.onclick = () => closeSheet();

function openWho() {
  const row = m => { const t = totals(TODAY, m), g = goals(m); return '<button class="opt" type="button" data-pick="' + m + '"><canvas data-whocv="' + m + '"></canvas><span><b>' + esc(prof(m).name) + (m === ST.me ? ' (you)' : '') + '</b><small class="tnum">' + (g ? nf(t.k) + ' of ' + nf(g.k) + ' kcal today' : t.n + ' meals today') + '</small></span>' + (ST.scope === m ? ICON.sel : '<span></span>') + '</button>'; };
  openSheet('<h2>Whose day?</h2><div style="margin-top:10px">' + MEMBERS.map(row).join('') +
    '<button class="opt" type="button" data-pick="family"><span class="trio-ic">' + MEMBERS.map((m, i) => '<i style="left:' + [0, 22, 11][i] + 'px;top:' + [4, 4, 24][i] + 'px;background:radial-gradient(circle,' + palOf(m).r[0] + ' 0 30%,' + palOf(m).r[2] + ' 31% 60%,' + palOf(m).bg + ' 61%)"></i>').join('') + '</span><span><b>Family</b><small>Everyone side by side</small></span>' + (ST.scope === 'family' ? ICON.sel : '<span></span>') + '</button></div>', 'Whose day');
  MEMBERS.forEach(m => paint($('[data-whocv="' + m + '"]'), TODAY, m));
}

/* Meal detail: ingredients and steps, sized for one person or the whole family. */
function openMeal(o) {
  const r = R(o.rid); if (!r) return;
  let mode = o.mode || (ST.scope === 'family' ? 'family' : 'me');
  const me = ST.scope === 'family' ? ST.me : ST.scope;
  const draw = () => {
    const fam = mode === 'family';
    const who = fam ? MEMBERS : [me];
    const ports = {}; who.forEach(m => { const e = o.iso ? ents(o.iso, m).find(x => x.slot === r.m && x.r === r.id) : null; ports[m] = B.portion(r, prof(m), e && e.fac); });
    const pm = ports[me] || ports.omar;
    const nw = x => '<span style="white-space:nowrap">' + x + '</span>';
    let mac = fam ? who.map(m => nw(esc(prof(m).name) + ' <b>' + nf(ports[m].k) + ' kcal</b>')).join(' · ')
      : [nw('<b>' + nf(pm.k) + ' kcal</b>'), nw('Protein <b>' + pm.p + ' g</b>'), nw('Fat <b>' + pm.f + ' g</b>'), nw('Carbs <b>' + pm.c + ' g</b>'), nw('Fiber <b>' + pm.b + ' g</b>')].join(' · ');
    if (!fam && prof(me).baby) mac = '<b>' + nf(pm.k) + ' kcal</b> · ' + esc(r.rhea ? r.rhea[2] : 'Plain portion');
    const base = ports[who[0]].items;
    const allIds = []; who.forEach(m => ports[m].items.forEach(i => { if (!allIds.includes(i.id)) allIds.push(i.id); }));
    const ing = allIds.map(id => {
      const per = who.map(m => [m, ports[m].items.find(i => i.id === id)]).filter(x => x[1]);
      const it = per[0][1], tot = per.reduce((a, x) => a + x[1].amt, 0);
      const brk = fam && per.length > 1 && (it.u === 'g' || it.u === 'ml' || it.u === 'pc') && it.amt ? '<small class="tnum">' + per.map(([m, i]) => esc(prof(m).name) + ' ' + B.fmtAmt(i.amt, i.u)).join(' · ') + '</small>' : '';
      return '<li><span>' + esc(it.n) + '</span><b class="tnum">' + esc(B.fmtAmt(tot, it.u)) + '</b>' + brk + '</li>';
    }).join('');
    void base;
    const steps = r.steps.map(s => {
      if (s === '@rhea') return fam && r.rhea ? '<li class="rhea"><span><b>Take Rhea\'s portion out now.</b> ' + esc(r.rhea[1]) + '. ' + esc(r.rhea[2]) + '.</span></li>' : '';
      const [t, min] = s.split('|');
      return '<li><span>' + esc(t) + (min ? '<span class="pill">' + min + ' min</span>' : '') + '</span></li>';
    }).join('');
    const canLog = o.iso === TODAY || !o.iso;
    sheet.querySelector('.md').innerHTML =
      '<div class="md-head"><div><p class="eyebrow">' + SLOT[r.m] + ' · ' + r.t + ' min</p><h2>' + esc(r.n) + '</h2></div>' + pic(r, 'id="mdcv"') + '</div>' +
      '<div class="seg" role="group" aria-label="Portions for"><button type="button" data-mode="me" aria-pressed="' + !fam + '">For ' + (me === ST.me ? 'me' : esc(prof(me).name)) + '</button><button type="button" data-mode="family" aria-pressed="' + fam + '">Family</button></div>' +
      '<p class="md-mac tnum">' + mac + '</p>' +
      '<h3>Ingredients</h3><ul class="ing">' + ing + '</ul><h3>Steps</h3><ol class="steps">' + steps + '</ol>' +
      (canLog ? '<div class="sheet-actions"><button class="btn lime" type="button" id="mdLog">' + ICON.check + (fam ? 'Log for everyone' : 'Add to log') + '</button></div>' : '');
    paintRecipe($('#mdcv'), r.id, me);
    $$('[data-mode]', sheet).forEach(b => { b.onclick = () => { mode = b.dataset.mode; draw(); }; });
    const lb = $('#mdLog'); if (lb) lb.onclick = () => { closeSheet(); logRecipe(r, fam ? MEMBERS : [me]); };
  };
  openSheet('<div class="md"></div>', r.n);
  draw();
}
/* Log a recipe for people today: their planned entry for it if there is one, otherwise a new entry. */
function logRecipe(r, who) {
  const list = [], added = [];
  who.forEach(m => {
    let e = ents(TODAY, m).find(x => x.r === r.id && x.st === 'planned');
    if (!e) { e = prof(m).baby ? (r.rhea ? mkEntry({ baby: true }, r.m, r.id, 'planned') : null) : mkEntry(prof(m), r.m, r.id, 'planned'); if (e) { dayRec(TODAY).e[m].push(e); added.push(e.id); } }
    if (e) list.push([m, e.id]);
  });
  setTab('home');
  logPlanned(TODAY, list, added);
}

/* ───────── Calendar ───────── */
const cal = { mode: 'month', month: TODAY.slice(0, 7), week: weekStart(TODAY) };
function weekStart(iso) { const d = dateOf(iso), k = (d.getDay() + 6) % 7; return addDays(iso, -k); }
function dishCells(iso, fam) {
  const any = MEMBERS.some(m => eaten(iso, m).length);
  if (!any) return '<span class="empty"></span>';
  return fam ? '<span class="trio">' + MEMBERS.map(m => '<canvas data-c="' + iso + '|' + m + '"></canvas>').join('') + '</span>' : '<canvas data-c="' + iso + '|' + ST.scope + '"></canvas>';
}
function renderCal() {
  const fam = ST.scope === 'family';
  let html = '<section>';
  if (cal.mode === 'month') {
    const [y, mo] = cal.month.split('-').map(Number), first = new Date(y, mo - 1, 1), n = new Date(y, mo, 0).getDate(), lead = (first.getDay() + 6) % 7;
    html += '<div class="pagehead"><h2>' + first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) + '</h2><div class="cal-nav"><button class="ib" type="button" data-mon="-1" aria-label="Previous month">' + ICON.back + '</button><button class="ib" type="button" data-mon="1" aria-label="Next month">' + ICON.next + '</button></div></div>';
    html += segHTML();
    html += '<div class="grid7">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => '<span class="dow">' + d + '</span>').join('') + '<span></span>'.repeat(lead);
    for (let d = 1; d <= n; d++) {
      const iso = cal.month + '-' + pad(d);
      html += '<button class="cday' + (iso === TODAY ? ' today' : '') + '" type="button" data-day="' + iso + '" aria-label="' + dayName(iso) + '"><span class="cv">' + dishCells(iso, fam) + '</span><span class="n">' + d + '</span></button>';
    }
    html += '</div>' + avgHTML(cal.month + '-01', cal.month + '-31', first.toLocaleDateString('en-GB', { month: 'long' }));
  } else {
    const end = addDays(cal.week, 6);
    html += '<div class="pagehead"><h2>' + dateOf(cal.week).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' – ' + dateOf(end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + '</h2><div class="cal-nav"><button class="ib" type="button" data-wk="-7" aria-label="Previous week">' + ICON.back + '</button><button class="ib" type="button" data-wk="7" aria-label="Next week">' + ICON.next + '</button></div></div>';
    html += segHTML() + '<ul class="wk' + (fam ? ' fam' : '') + '">';
    for (let i = 0; i < 7; i++) {
      const iso = addDays(cal.week, i);
      const line = fam ? MEMBERS.map(m => { const t = totals(iso, m); return esc(prof(m).name) + ' ' + (prof(m).baby ? t.n + ' meals' : nf(t.k)); }).join(' · ') : dayLine(iso, ST.scope);
      html += '<li><button type="button" data-day="' + iso + '"><span class="cv' + (fam ? ' trio' : '') + '">' + (fam ? MEMBERS.map(m => eaten(iso, m).length ? '<canvas data-c="' + iso + '|' + m + '"></canvas>' : '').join('') : (eaten(iso, ST.scope).length ? '<canvas data-c="' + iso + '|' + ST.scope + '"></canvas>' : '')) + '</span><span><b>' + dayName(iso) + (iso === TODAY ? ' · today' : '') + '</b><small class="tnum">' + line + '</small></span></button></li>';
    }
    html += '</ul>' + avgHTML(cal.week, end, 'This week');
  }
  view.innerHTML = html + '</section>';
  $$('canvas[data-c]').forEach(c => later(() => { const [iso, m] = c.dataset.c.split('|'); paint(c, iso, m); }));
}
function dayLine(iso, m) {
  const t = totals(iso, m), g = goals(m);
  if (!t.n) return iso > TODAY ? (ents(iso, m).length ? 'Planned' : 'Nothing yet') : 'Nothing logged';
  return g ? nf(t.k) + ' of ' + nf(g.k) + ' kcal · ' + t.p + ' g protein' : t.n + ' meals · ' + nf(t.k) + ' kcal';
}
const segHTML = () => '<div class="seg" role="group" aria-label="Calendar view"><button type="button" data-cmode="week" aria-pressed="' + (cal.mode === 'week') + '">Week</button><button type="button" data-cmode="month" aria-pressed="' + (cal.mode === 'month') + '">Month</button></div>';
const sampleNote = () => (ST.sample === false ? '' : ' Earlier days are sample data.');
function avgHTML(from, to, label) {
  const days = Object.keys(ST.days).filter(iso => iso >= from && iso <= to && iso < TODAY && MEMBERS.some(m => eaten(iso, m).length)).sort();
  if (!days.length) return '<div class="avg"><h3>' + label + '</h3><p class="note">No finished days logged yet in this ' + (cal.mode === 'week' ? 'week' : 'month') + '.</p></div>';
  const span = dayName(days[0]).split(' ').slice(1).join(' ') + ' – ' + dayName(days[days.length - 1]).split(' ').slice(1).join(' ');
  const avg = (m, f) => days.reduce((a, iso) => a + f(totals(iso, m)), 0) / days.length;
  if (ST.scope === 'family') {
    return '<div class="avg"><h3>Average day, ' + span + '</h3><ul class="fam-avg tnum">' + MEMBERS.map(m => { const g = goals(m); return '<li><i style="background:' + palOf(m).r[1] + '"></i><span><b>' + esc(prof(m).name) + '</b> · ' + (g ? nf(avg(m, t => t.k)) + ' kcal of ' + nf(g.k) + ' · ' + Math.round(avg(m, t => t.p)) + ' g protein' : avg(m, t => t.n).toFixed(1) + ' meals a day') + '</span></li>'; }).join('') + '</ul><p class="note">From ' + days.length + ' finished days.' + sampleNote() + '</p></div>';
  }
  const m = ST.scope, g = goals(m);
  if (!g) return '<div class="avg"><h3>Average day, ' + span + '</h3><div class="figs"><div class="fig"><p>Meals a day</p><b class="tnum">' + avg(m, t => t.n).toFixed(1) + '</b></div><div class="fig"><p>Calories</p><b class="tnum">' + nf(avg(m, t => t.k)) + '</b><small>kcal, estimated</small></div></div><p class="note">' + sampleNote() + '</p></div>';
  const within = days.filter(iso => Math.abs(totals(iso, m).k - g.k) <= g.k * 0.1).length;
  const fig = (l, v, u, gv) => '<div class="fig"><p>' + l + '</p><b class="tnum">' + nf(v) + '</b><small class="tnum">' + u + (gv ? ' · goal ' + nf(gv) : '') + '</small></div>';
  return '<div class="avg"><h3>Average day, ' + span + '</h3><div class="figs">' + fig('Calories', avg(m, t => t.k), 'kcal', g.k) + fig('Protein', avg(m, t => t.p), 'g', g.p) + fig('Carbs', avg(m, t => t.c), 'g', g.c) + fig('Fat', avg(m, t => t.f), 'g', g.f) + fig('Fiber', avg(m, t => t.b), 'g', g.b) +
    '<div class="fig"><p>On target</p><b class="tnum">' + within + ' of ' + days.length + '</b><small>days within 10%</small></div></div><p class="note">' + sampleNote() + '</p></div>';
}
function openDay(iso) {
  const fam = ST.scope === 'family', who = fam ? MEMBERS : [ST.scope];
  const list = m => '<ul class="meals-list">' + (ents(iso, m).slice().sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot)).map(e => '<li><span class="sl">' + SLOT[e.slot] + '</span><span class="' + (e.st === 'skipped' ? 'skip' : '') + '">' + esc(e.n) + '</span><span class="st tnum">' + (e.st === 'eaten' ? nf(e.k) + ' kcal' : e.st === 'skipped' ? 'Skipped' : iso > TODAY ? 'Planned' : '<button class="mini" type="button" data-log="' + iso + '|' + m + '|' + e.id + '" aria-label="Log ' + esc(e.n) + '">Log</button>') + '</span></li>').join('') || '<li><span></span><span class="soft">Nothing here</span><span></span></li>') + '</ul>';
  const chat = (ST.days[iso] && ST.days[iso].chat.length) ? '<div class="sheet-actions"><button class="btn dark" type="button" data-openchat="' + iso + '">Open that day\'s conversation</button></div>' : '';
  openSheet('<h2>' + dayName(iso) + '</h2>' +
    '<div class="fam-dishes" style="margin:10px 0 0">' + who.map(m => '<span style="width:' + (fam ? 31 : 60) + '%;display:grid;justify-items:center;gap:4px"><canvas data-dc="' + m + '" style="width:100%;aspect-ratio:1"></canvas>' + (fam ? '<small class="soft">' + esc(prof(m).name) + '</small>' : '') + '</span>').join('') + '</div>' +
    who.map(m => '<h3>' + (fam ? esc(prof(m).name) + ' · ' : '') + '<span class="soft tnum" style="font-weight:400">' + dayLine(iso, m) + '</span></h3>' + list(m)).join('') + chat, dayName(iso));
  who.forEach(m => paint($('[data-dc="' + m + '"]'), iso, m));
}

/* ───────── Recipe book ───────── */
const book = { q: '', slot: '' };
function renderBook() {
  view.innerHTML = '<section><div class="pagehead"><h2>Recipe book</h2></div><input class="search" id="rq" type="search" placeholder="Search recipes or ingredients" aria-label="Search recipes" value="' + esc(book.q) + '">' +
    '<div class="chips" role="group" aria-label="Meal">' + [['', 'All'], ['b', 'Breakfast'], ['l', 'Lunch'], ['d', 'Dinner'], ['s', 'Snacks']].map(([k, n]) => '<button class="chip" type="button" data-slot="' + k + '" aria-pressed="' + (book.slot === k) + '">' + n + '</button>').join('') + '</div><ul class="rlist" id="rlist"></ul></section>';
  $('#rq').oninput = e => { book.q = e.target.value; listBook(); };
  listBook();
}
function listBook() {
  flush();
  const q = book.q.trim().toLowerCase(), m = ST.scope === 'family' ? 'family' : ST.scope;
  const rs = Object.values(B.RECIPES).filter(r => (!book.slot || r.m === book.slot) && (!q || r.n.toLowerCase().includes(q) || B.portion(r, prof('omar')).items.some(i => i.n.toLowerCase().includes(q))));
  $('#rlist').innerHTML = rs.map(r => {
    const sub = m === 'family' ? 'One cook for ' + (r.rhea ? 'three' : 'two') : prof(m).baby ? (r.rhea ? 'Rhea can share this' : 'Not for Rhea') : nf(B.portion(r, prof(m)).k) + ' kcal for ' + (m === ST.me ? 'you' : esc(prof(m).name));
    return '<li><button type="button" data-recipe="' + r.id + '">' + pic(r, 'data-rc="' + r.id + '"') + '<span><b>' + esc(r.n) + '</b><small class="tnum">' + SLOT[r.m] + ' · ' + r.t + ' min · ' + sub + '</small></span></button></li>';
  }).join('') || '<li class="note" style="padding:12px 0">Nothing matches' + (helper() ? '. Ask in the chat and Peckish can come up with something.' : ' that search.') + '</li>';
  $$('canvas[data-rc]').forEach(c => later(() => paintRecipe(c, c.dataset.rc, m === 'family' ? 'omar' : m)));
}

/* ───────── Settings ───────── */
const page = $('#settings');
function openSettings() { renderSettings(); page.hidden = false; document.body.classList.add('page-open'); layer(closeSettings); if (!reduce) page.animate([{ transform: 'translateX(-50%) translateX(40px)', opacity: 0 }, { transform: 'translateX(-50%)', opacity: 1 }], { duration: 320, easing: EASE }); $('#setBack').focus(); }
function closeSettings() { if (page.hidden) return; page.hidden = true; document.body.classList.remove('page-open'); unlayer(closeSettings); render(); $('#openSettings').focus(); }
function renderSettings() {
  const memberHTML = m => {
    const p = prof(m), g = goals(m);
    const step = (k, v, u, s) => '<div class="field"><span>' + ({ target: 'Calories', protein: 'Protein', fiber: 'Fiber' })[k] + '</span><div class="step"><button type="button" data-st="' + m + '|' + k + '|-' + s + '" aria-label="Less ' + k + '">−</button><output class="tnum">' + nf(v) + ' ' + u + '</output><button type="button" data-st="' + m + '|' + k + '|' + s + '" aria-label="More ' + k + '">+</button></div></div>';
    return '<section class="set"><div class="set-head"><canvas data-sc="' + m + '"></canvas><div><h3>' + esc(p.name) + '</h3><p class="soft" style="font-size:14px">' + (m === ST.me ? 'You' : p.baby ? 'Baby' : 'Family') + '</p></div></div>' +
      (p.baby ? '<p class="soft" style="font-size:15px">No calorie targets for Rhea. Her portion comes out of the family meal before salt, spices or sauce, and her paediatrician decides what and how much.</p>'
        : step('target', p.target, 'kcal', 50) + step('protein', p.protein, 'g', 5) + step('fiber', p.fiber, 'g', 1) +
          '<div class="field col"><span>How the day splits</span><div class="chips" style="margin:0">' + B.SPLITS.map(s => '<button class="chip" type="button" data-split="' + m + '|' + s.id + '" aria-pressed="' + (p.split === s.id) + '">' + s.n + '</button>').join('') + '</div></div>' +
          '<p class="note">Fat about ' + g.f + ' g and carbs about ' + g.c + ' g follow from these.</p>') +
      '<div class="field col"><span>Palette</span><div class="pals">' + D.PALS.map(q => '<button class="pal" type="button" data-pal="' + m + '|' + esc(q.n) + '" title="' + esc(q.n) + '" aria-label="' + esc(q.n) + '" aria-pressed="' + (p.pal === q.n) + '" style="background:radial-gradient(circle closest-side,' + q.r[0] + ' 0 30%,' + q.r[1] + ' 30% 47%,' + q.r[2] + ' 47% 64%,' + q.r[3] + ' 64% 76%,' + q.bg + ' 76%)"></button>').join('') + '</div></div>' +
      '<div class="field col"><span>Preferences</span><div class="prefs">' + p.prefs.map((x, i) => '<span class="pref">' + esc(x.t) + (x.ai ? ' <em>from chat</em>' : '') + '<button type="button" data-rmpref="' + m + '|' + i + '" aria-label="Remove ' + esc(x.t) + '">×</button></span>').join('') + '</div>' +
      '<form class="addpref" data-addpref="' + m + '"><input name="t" maxlength="80" placeholder="Add a preference" aria-label="Add a preference for ' + esc(p.name) + '"><button class="btn ghost" type="submit" style="min-height:44px">Add</button></form></div></section>';
  };
  page.innerHTML = '<header class="top" style="padding-left:0;padding-right:0"><button class="ib" id="setBack" type="button" aria-label="Back">' + ICON.back + '</button><h2 style="justify-self:center;font-size:17px;font-weight:500">Settings</h2><span></span></header>' +
    MEMBERS.map(memberHTML).join('') +
    '<section class="set"><h3 style="font-size:17px;font-weight:500">This phone belongs to</h3><div class="chips" style="margin:0">' + ['omar', 'ruba'].map(m => '<button class="chip" type="button" data-me="' + m + '" aria-pressed="' + (ST.me === m) + '">' + prof(m).name + '</button>').join('') + '</div></section>' +
    (canInstall() ? '<section class="set"><h3 style="font-size:17px;font-weight:500">Install Peckish</h3><p class="soft" style="font-size:15px">It opens like any other app and works without internet.</p><button class="btn ghost" type="button" id="setInstall">' + (offer ? 'Install' : 'Show me how') + '</button></section>' : '') +
    '<section class="set" style="border:0"><h3 style="font-size:17px;font-weight:500">Your log</h3><button class="btn ghost" type="button" id="startEmpty">Start with an empty log</button><button class="btn ghost" type="button" id="resetAll">Go back to the sample days</button><p class="note">Everything is saved on this device only. Removing the app removes it too.</p></section>';
  $$('canvas[data-sc]', page).forEach(c => paint(c, TODAY, c.dataset.sc));
}
page.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'setBack') return closeSettings();
  if (t.id === 'setInstall') return install();
  if (t.id === 'startEmpty') return sure('Start with an empty log?', 'This removes every meal and conversation on this phone, the sample ones included. Names, goals, palettes and preferences stay.', 'Start empty', () => { ST.days = {}; ST.sample = false; fillPlan(); save(); renderSettings(); toast('Your log is empty'); });
  if (t.id === 'resetAll') return sure('Go back to the sample days?', 'This replaces everything on this phone with the sample family, meals and conversations.', 'Replace everything', () => { ST = Object.assign(freshState(), { me: ST.me, scope: ST.me }); save(); renderSettings(); toast('The sample days are back'); });
  const d = t.dataset;
  if (d.st) { const [m, k, s] = d.st.split('|'); const p = prof(m), lim = { target: [1200, 4000], protein: [40, 260], fiber: [10, 60] }[k]; p[k] = Math.max(lim[0], Math.min(lim[1], p[k] + Number(s))); }
  else if (d.split) { const [m, s] = d.split.split('|'); prof(m).split = s; }
  else if (d.pal) { const [m, n] = d.pal.split('|'); prof(m).pal = n; }
  else if (d.rmpref) { const [m, i] = d.rmpref.split('|'); prof(m).prefs.splice(Number(i), 1); }
  else if (d.me) { if (ST.scope === ST.me) ST.scope = d.me; ST.me = d.me; }
  else return;
  save(); const y = page.scrollTop; renderSettings(); page.scrollTop = y;
});
function sure(title, text, label, go) {
  openSheet('<h2>' + title + '</h2><p class="soft" style="margin:10px 0 20px">' + text + '</p><div class="row"><button class="btn dark" type="button" id="sureYes">' + label + '</button><button class="btn ghost" type="button" id="sureNo">Cancel</button></div>', title);
  $('#sureYes').onclick = () => { closeSheet(); go(); }; $('#sureNo').onclick = () => closeSheet();
}
page.addEventListener('submit', e => {
  const f = e.target.closest('[data-addpref]'); if (!f) return; e.preventDefault();
  const v = f.t.value.trim(); if (!v) return;
  prof(f.dataset.addpref).prefs.push({ t: v }); save(); const y = page.scrollTop; renderSettings(); page.scrollTop = y;
});

/* ───────── Chat ───────── */
const chat = $('#chat'), msgs = $('#msgs'), say = $('#say');
/* An iPhone lays its keyboard over the page instead of making room for it. While it is open, the conversation and the notice
   keep to the part of the screen that can still be seen. Android makes room by itself, see the viewport tag in index.html. */
const vv = window.visualViewport;
function fit() {
  const css = document.documentElement.style, full = document.documentElement.clientHeight, keys = vv.scale < 1.02 && full - vv.height > 120;
  css.setProperty('--top', (keys ? vv.offsetTop : 0) + 'px');
  css.setProperty('--keys', (keys ? Math.max(0, full - vv.height - vv.offsetTop) : 0) + 'px');
  document.body.classList.toggle('keys', keys);
}
if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
/* When the keyboard makes the list of messages shorter, the last one stays in sight. */
let tall = 0;
new ResizeObserver(() => { const h = msgs.clientHeight; if (h < tall) msgs.scrollTop += tall - h; tall = h; }).observe(msgs);
let chatIso = TODAY, chatFrom = null, chatMember = 'omar', chatOn = false, busy = false, photo = null;
/* True where the assistant can answer. Elsewhere the conversation manages on its own, see answerAlone(). */
function helper() { return !!(window.claude && window.claude.use); }
const lum = h => { const [r, g, b] = D.rgbOf(h).map(v => v / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
function chatLook(m, src) {
  const P = palOf(m), bg = $('#chatBg'), x = bg.getContext('2d', { willReadFrequently: true });
  x.fillStyle = P.bg; x.fillRect(0, 0, 256, 256);
  if (src) x.drawImage(src, 0, 0, 256, 256);
  else { [[0.3, 0.3, P.r[1]], [0.7, 0.45, P.r[2]], [0.45, 0.75, P.r[0]], [0.6, 0.2, P.r[3]]].forEach(([u, v, c]) => { const g = x.createRadialGradient(u * 256, v * 256, 0, u * 256, v * 256, 120); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }); }
  const mid = D.mix(P.bg, P.r[1], 0.55), dark = lum(mid) < 0.42;
  chat.classList.toggle('dark', dark);
  chat.style.setProperty('--chatBase', P.bg);
  chat.style.setProperty('--veil', dark ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.14)');
  /* The phone's status bar takes the colour behind the title while the conversation is open. */
  const px = x.getImageData(84, 44, 88, 24).data, n = px.length / 4, c = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) c[k] += px[i + k] / n;
  const grey = 0.213 * c[0] + 0.715 * c[1] + 0.072 * c[2];   /* the same boost and veil as the blurred picture gets */
  tint('rgb(' + c.map(v => { v = grey + (v - grey) * 1.35; return Math.round(Math.max(0, Math.min(255, dark ? v * 0.88 : v * 0.86 + 35.7))); }).join(',') + ')');
}
const bars = $$('meta[name="theme-color"]'), barWas = bars.map(b => b.content);
function tint(c) { bars.forEach((b, i) => { b.content = c || barWas[i]; }); }
function openChat(iso, m, src) {
  chatIso = iso; chatMember = m; chatFrom = src || null;
  chatLook(m, src);
  renderChat();
  if (!chatOn) { chatOn = true; layer(closeChat); }
  chat.hidden = false; document.body.classList.add('chat-open');
  const ui = $('.chat-ui', chat);
  if (reduce || !src) { chat.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }); }
  else {
    const r = src.getBoundingClientRect(), C = chat.getBoundingClientRect(), cx = r.left - C.left + r.width / 2, cy = r.top - C.top + r.height / 2;
    const rad = r.width * 0.455, far = Math.hypot(Math.max(cx, C.width - cx), Math.max(cy, C.height - cy));
    chat.animate([{ clipPath: 'circle(' + rad + 'px at ' + cx + 'px ' + cy + 'px)' }, { clipPath: 'circle(' + far + 'px at ' + cx + 'px ' + cy + 'px)' }], { duration: 620, easing: EASE });
    const cv = $('#chatBg'), b = cv.getBoundingClientRect(), s = r.width / b.width;
    cv.animate([{ transform: 'translate(' + (r.left - b.left) + 'px,' + (r.top - b.top) + 'px) scale(' + s + ')', filter: 'blur(0px) saturate(1)' }, { transform: 'none', filter: 'blur(46px) saturate(1.35)' }], { duration: 620, easing: EASE });
    ui.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 240, easing: EASE, fill: 'backwards' });
  }
  if (iso === TODAY) setTimeout(() => say.focus({ preventScroll: true }), reduce ? 0 : 640);
}
function closeChat(now) {
  if (!chatOn) return;
  closeHist(); chatOn = false; unlayer(closeChat); tint(); say.blur();
  const finish = () => { if (chatOn) return; chat.hidden = true; document.body.classList.remove('chat-open'); render({ animate: true }); };
  const src = chatFrom && document.body.contains(chatFrom) ? chatFrom : null;
  if (reduce || !src || now === true) { finish(); return; }
  const r = src.getBoundingClientRect(), C = chat.getBoundingClientRect(), cx = r.left - C.left + r.width / 2, cy = r.top - C.top + r.height / 2;
  const far = Math.hypot(Math.max(cx, C.width - cx), Math.max(cy, C.height - cy));
  const a = chat.animate([{ clipPath: 'circle(' + far + 'px at ' + cx + 'px ' + cy + 'px)' }, { clipPath: 'circle(' + (r.width * 0.455) + 'px at ' + cx + 'px ' + cy + 'px)' }], { duration: 420, easing: 'cubic-bezier(.4,0,.6,1)' });
  $('.chat-ui', chat).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).onfinish = function () { this.cancel(); };
  a.onfinish = finish;
}
function renderChat() {
  const past = chatIso !== TODAY, day = dayRec(chatIso);
  $('#chatTitle').textContent = past ? dayName(chatIso) : 'Today';
  $('#chatSub').textContent = past ? 'Past conversation' : dayName(TODAY) + ' · ' + (chatMember === 'family' ? 'Family' : prof(chatMember).name);
  $('#composer').hidden = past; $('#pastBar').hidden = !past;
  $('#photo').closest('label').hidden = !helper(); $('#composer').classList.toggle('solo', !helper());
  say.placeholder = helper() ? 'Log food or ask anything' : 'Food and calories';
  let html = '';
  if (!day.chat.length) {
    const t = totals(TODAY, ST.me), g = goals(ST.me);
    html = '<div class="hello"><h2>Hi ' + esc(prof(ST.me).name) + '.</h2><p>' + (g ? nf(Math.max(0, g.k - t.k)) + ' kcal left today. ' : '') + (helper() ? 'Tell me what you ate, send a photo, or ask me to change the plan for anyone.' : 'Type what you had with its calories, like “croissant 270”, or tap one below.') + '</p></div>';
  }
  day.chat.forEach(msg => { html += msgHTML(msg); });
  msgs.innerHTML = html;
  $('#suggest').innerHTML = !helper() ? (past ? '' : EXTRAS.map(x => '<button type="button" data-say="' + esc(x[0]) + '">' + esc(x[0]) + ' <span class="soft tnum">' + x[1] + '</span></button>').join('')) : past || day.chat.length > 2 ? '' : ['I just had a snack', "I have tuna. What snack fits what's left?", "I'm skipping breakfast tomorrow, make my lunch bigger", 'Ruba is skipping dinner tonight', 'How did I do this week?'].map(s => '<button type="button" data-say="' + esc(s) + '">' + esc(s) + '</button>').join('');
  msgs.scrollTop = msgs.scrollHeight;
}
function msgHTML(msg) {
  let h = '';
  if (msg.acts && msg.acts.length) h += '<div class="acts">' + msg.acts.map(a => '<span class="act">' + ICON.check + esc(a) + '</span>').join('') + '</div>';
  if (msg.role === 'user') return '<div class="msg me">' + (msg.img ? '<img alt="Photo you sent" src="' + esc(msg.img) + '">' : '') + esc(msg.text) + '</div>';
  return h + '<div class="msg ai">' + esc(msg.text) + '</div>' +
    (msg.open ? '<div class="acts">' + msg.open.filter(R).map(id => '<button class="act open" type="button" data-open="' + id + '">' + esc(R(id).n) + ICON.next + '</button>').join('') + '</div>' : '');
}
function openHist() {
  const days = Object.keys(ST.days).filter(iso => ST.days[iso].chat.length).sort().reverse();
  const h = $('#hist');
  h.innerHTML = '<header class="chat-top"><button class="ib" type="button" id="histClose" aria-label="Close past conversations">' + ICON.back + '</button><div class="chat-title"><b>Conversations</b><small>One for every day</small></div><span></span></header><ul>' +
    (days.length ? days.map(iso => { const first = ST.days[iso].chat.find(x => x.role === 'user'); return '<li><button type="button" data-hday="' + iso + '"><canvas data-hc="' + iso + '"></canvas><span><b>' + (iso === TODAY ? 'Today' : dayName(iso)) + '</b><small>' + esc(first ? first.text : '') + '</small></span></button></li>'; }).join('') : '<li class="note" style="padding:16px 0">No conversations yet.</li>') + '</ul>';
  if (h.hidden) { h.hidden = false; layer(closeHist); }
  $$('canvas[data-hc]', h).forEach(c => paint(c, c.dataset.hc, ST.me));
  $('#histClose').focus();
}
function closeHist() { if ($('#hist').hidden) return; $('#hist').hidden = true; unlayer(closeHist); }
$('#hist').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'histClose') return closeHist();
  if (t.dataset.hday) { chatIso = t.dataset.hday; closeHist(); renderChat(); }
});
$('#chatHist').onclick = openHist;
$('#chatClose').onclick = () => closeChat();
$('#backToday').onclick = () => { chatIso = TODAY; renderChat(); };
$('#suggest').addEventListener('click', e => { const t = e.target.closest('[data-say]'); if (t) { say.value = t.dataset.say; send(); } });
const grow = () => { say.style.height = 'auto'; say.style.height = Math.min(140, say.scrollHeight) + 'px'; $('#send').disabled = busy || (!say.value.trim() && !photo); };
say.addEventListener('input', grow);
say.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
$('#composer').addEventListener('submit', e => { e.preventDefault(); send(); });
$('#photo').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const bmp = await createImageBitmap(f), sc = (max, q) => new Promise(res => { const s = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); c.toBlob(b => res({ b, url: c.toDataURL('image/jpeg', q) }), 'image/jpeg', q); });
    const big = await sc(1024, 0.85), small = await sc(320, 0.7);
    photo = { blob: big.b, thumb: small.url };
    $('#photoPrev').innerHTML = '<img alt="Photo to send" src="' + small.url + '"><button type="button" id="dropPhoto">Remove</button>'; $('#photoPrev').hidden = false;
    $('#dropPhoto').onclick = () => { photo = null; $('#photoPrev').hidden = true; grow(); };
    grow(); say.focus();
  } catch (err) { toast("That photo couldn't be read"); }
});

/* The assistant: Claude through the page's sample capability, with tools that act on this app's data. */
let sampleP = null;
const getSample = () => (sampleP = sampleP || (async () => { try { return window.claude && window.claude.use ? await window.claude.use('sample') : null; } catch (e) { return null; } })());
const memberEnum = { type: 'string', enum: MEMBERS };
const slotEnum = { type: 'string', enum: ['b', 'l', 's', 'd'], description: 'b breakfast, l lunch, s snack, d dinner' };
function brief(iso, m) {
  const t = totals(iso, m), g = goals(m);
  return Object.assign({ meals: ents(iso, m).map(e => ({ slot: e.slot, name: e.n, kcal: e.k, protein: e.p, status: e.st, recipe_id: e.r || undefined })) },
    g ? { target_kcal: g.k, protein_target: g.p, eaten_kcal: t.k, left_kcal: g.k - t.k, eaten: { protein: t.p, fat: t.f, carbs: t.c, fiber: t.b } } : { baby: true, eaten_kcal: t.k });
}
function context() {
  const now = new Date(), people = {};
  MEMBERS.forEach(m => { people[m] = Object.assign({ name: prof(m).name, preferences: prof(m).prefs.map(x => x.t) }, brief(TODAY, m)); });
  const recent = [1, 2, 3, 4, 5, 6, 7].map(i => addDays(TODAY, -i)).filter(iso => ST.days[iso]).map(iso => ({ date: iso, omar_kcal: totals(iso, 'omar').k, ruba_kcal: totals(iso, 'ruba').k, has_conversation: ST.days[iso].chat.length > 0 }));
  return { today: TODAY, weekday: now.toLocaleDateString('en-GB', { weekday: 'long' }), time: pad(now.getHours()) + ':' + pad(now.getMinutes()), user: ST.me, people, recent_days: recent };
}
function instructions() {
  const me = prof(ST.me).name;
  return 'You are Peckish, the food assistant inside a family meal app. You are talking with ' + me + '. The family: Omar, Ruba and their baby Rhea (member ids omar, ruba, rhea). Use the tools to read and change the app\'s data; never claim a change you did not make with a tool.\n' +
    'How to reply: short and warm, one to three sentences of plain text, no markdown, no lists or headings. Round numbers. After a change, say what changed in a few words.\n' +
    'Logging: when someone says they ate something, call log_food. For recipe-book meals pass recipe_id; otherwise estimate a normal portion (kcal, protein, fat, carbs without fiber, fiber in grams) and say it is an estimate. With a photo, name the food and estimate the portion; log it only if they said they ate it, otherwise ask.\n' +
    'Suggestions: when asked what to eat, call search_recipes first with the calories left, prefer the recipe book, then adapt a recipe or invent a simple one that fits. Respect each person\'s preferences.\n' +
    'Plan edits: "skip breakfast, make lunch bigger" means skip_meal then resize_meal so the day stays near target. Words like I, me, my mean ' + me + '. Dates are YYYY-MM-DD; "tomorrow" is the day after today.\n' +
    'History: use get_day to look at earlier days when asked about the past or a trend.\n' +
    'Rhea is a baby: never give her calorie targets or restrict her food; her portion comes out of family meals before salt and spices, and her paediatrician decides amounts. You are not a doctor; no extreme diets.';
}
function makeTools(acts) {
  const who = m => prof(m).name;
  const findPlan = (iso, m, slot) => ents(iso, m).find(x => x.slot === slot && x.st === 'planned');
  return [
    { name: 'get_day', description: "Read one day for everyone: each person's meals with status (planned, eaten, skipped), calories and targets, plus that day's conversation.", inputSchema: { type: 'object', properties: { date: { type: 'string', description: 'YYYY-MM-DD' } }, required: ['date'] },
      execute: ({ date }) => { if (!ST.days[date]) return { date, note: 'No data for that day' }; const o = { date }; MEMBERS.forEach(m => { o[m] = brief(date, m); }); o.conversation = ST.days[date].chat.slice(-8).map(x => x.role + ': ' + x.text); return o; } },
    { name: 'search_recipes', description: 'Search the family recipe book by name or ingredient, meal slot and maximum calories. Calories and protein are sized for the given person.', inputSchema: { type: 'object', properties: { query: { type: 'string' }, slot: slotEnum, member: memberEnum, max_kcal: { type: 'number' } } },
      execute: ({ query, slot, member, max_kcal }) => {
        const m = member && !prof(member).baby ? member : ST.me, q = (query || '').toLowerCase().split(/\s+/).filter(Boolean);
        return Object.values(B.RECIPES).filter(r => !slot || r.m === slot).map(r => { const pt = B.portion(r, prof(m)); return { r, pt, hay: (r.n + ' ' + pt.items.map(i => i.n).join(' ')).toLowerCase() }; })
          .filter(x => (!q.length || q.some(w => x.hay.includes(w))) && (!max_kcal || x.pt.k <= max_kcal)).slice(0, 8)
          .map(x => ({ recipe_id: x.r.id, name: x.r.n, slot: x.r.m, minutes: x.r.t, kcal: x.pt.k, protein: x.pt.p, ingredients: x.pt.items.map(i => i.n).join(', '), rhea_can_share: !!x.r.rhea }));
      } },
    { name: 'log_food', description: 'Log food a person ate today. For a recipe-book meal give recipe_id and the portion is sized for them. Otherwise give name and estimated kcal, protein, fat, carbs (without fiber) and fiber in grams. Logging a main meal replaces what was planned in that slot.', inputSchema: { type: 'object', properties: { member: memberEnum, slot: slotEnum, recipe_id: { type: 'string' }, name: { type: 'string' }, kcal: { type: 'number' }, protein: { type: 'number' }, fat: { type: 'number' }, carbs: { type: 'number' }, fiber: { type: 'number' } }, required: ['member', 'slot'] },
      execute: i => {
        const m = i.member, list = dayRec(TODAY).e[m]; let e;
        const plan = findPlan(TODAY, m, i.slot);
        if (i.recipe_id && R(i.recipe_id)) {
          if (plan && plan.r === i.recipe_id) { plan.st = 'eaten'; e = plan; }
          else { e = prof(m).baby ? (R(i.recipe_id).rhea ? mkEntry({ baby: true }, i.slot, i.recipe_id, 'eaten') : null) : mkEntry(prof(m), i.slot, i.recipe_id, 'eaten'); if (!e) return { error: 'That recipe has no portion for Rhea' }; e.via = 'chat'; list.push(e); }
        } else {
          if (!i.name || !(i.kcal > 0)) return { error: 'Give a name and kcal, or a recipe_id' };
          e = freeEntry(i.slot, i.name, i.kcal, i.protein, i.fat, i.carbs, i.fiber, 'eaten', photo ? 'photo' : 'chat'); list.push(e);
        }
        if (plan && plan !== e && i.slot !== 's') plan.st = 'skipped';
        save(); acts.push('Logged ' + e.n.charAt(0).toLowerCase() + e.n.slice(1) + ' for ' + who(m) + ' · ' + nf(e.k) + ' kcal');
        const g = goals(m); return { ok: true, logged: { name: e.n, kcal: e.k }, left_kcal: g ? g.k - totals(TODAY, m).k : undefined };
      } },
    { name: 'skip_meal', description: "Skip a planned meal for a person, today or on a date.", inputSchema: { type: 'object', properties: { member: memberEnum, slot: slotEnum, date: { type: 'string' } }, required: ['member', 'slot'] },
      execute: ({ member, slot, date }) => { const iso = date || TODAY, e = findPlan(iso, member, slot); if (!e) return { error: 'Nothing planned in that slot' }; e.st = 'skipped'; save(); acts.push('Skipped ' + who(member) + "'s " + SLOT[slot].toLowerCase() + (iso === TODAY ? '' : ' on ' + dayName(iso))); return { ok: true }; } },
    { name: 'resize_meal', description: 'Make a planned recipe meal bigger or smaller by setting its calories. Protein and carbs scale, the recipe stays the same.', inputSchema: { type: 'object', properties: { member: memberEnum, slot: slotEnum, kcal: { type: 'number' }, date: { type: 'string' } }, required: ['member', 'slot', 'kcal'] },
      execute: ({ member, slot, kcal, date }) => {
        const iso = date || TODAY, e = findPlan(iso, member, slot); if (!e || !e.r || prof(member).baby) return { error: 'No resizable recipe planned there' };
        const fac = Math.max(0.5, Math.min(2.6, kcal / B.mealTarget(prof(member), slot)));
        Object.assign(e, mkEntry(prof(member), slot, e.r, 'planned', fac), { id: e.id }); save();
        acts.push(who(member) + "'s " + SLOT[slot].toLowerCase() + ' is now ' + nf(e.k) + ' kcal'); return { ok: true, kcal: e.k };
      } },
    { name: 'plan_meal', description: 'Put a meal in the plan for a slot, today or on a date, replacing what was there. Use recipe_id for the recipe book or name plus macros for a custom meal. member "family" plans it for everyone, with Rhea\'s plain portion where possible.', inputSchema: { type: 'object', properties: { member: { type: 'string', enum: MEMBERS.concat(['family']) }, slot: slotEnum, date: { type: 'string' }, recipe_id: { type: 'string' }, name: { type: 'string' }, kcal: { type: 'number' }, protein: { type: 'number' }, fat: { type: 'number' }, carbs: { type: 'number' }, fiber: { type: 'number' } }, required: ['member', 'slot'] },
      execute: i => {
        const iso = i.date || TODAY, ms = i.member === 'family' ? MEMBERS : [i.member], r = i.recipe_id ? R(i.recipe_id) : null;
        if (!r && !(i.name && i.kcal > 0)) return { error: 'Give a recipe_id, or a name and kcal' };
        ms.forEach(m => {
          const list = dayRec(iso).e[m], old = findPlan(iso, m, i.slot); if (old) old.st = 'skipped';
          const e = r ? (prof(m).baby ? (r.rhea ? mkEntry({ baby: true }, i.slot, r.id, 'planned') : null) : mkEntry(prof(m), i.slot, r.id, 'planned')) : (prof(m).baby ? null : freeEntry(i.slot, i.name, i.kcal, i.protein, i.fat, i.carbs, i.fiber, 'planned', 'chat'));
          if (old && old.st === 'skipped') list.splice(list.indexOf(old), 1);
          if (e) list.push(e);
        });
        save(); acts.push('Planned ' + (r ? r.n : i.name) + ' for ' + (i.member === 'family' ? 'the family' : who(i.member)) + ' · ' + SLOT[i.slot].toLowerCase() + (iso === TODAY ? '' : ', ' + dayName(iso))); return { ok: true };
      } },
    { name: 'update_profile', description: "Change a person's calorie or protein target, or add or remove a food preference. Rhea has no calorie targets.", inputSchema: { type: 'object', properties: { member: memberEnum, kcal_target: { type: 'number' }, protein_target: { type: 'number' }, add_preference: { type: 'string' }, remove_preference: { type: 'string' } }, required: ['member'] },
      execute: i => {
        const p = prof(i.member), out = [];
        if (!p.baby && i.kcal_target) { p.target = Math.max(1200, Math.min(4000, Math.round(i.kcal_target / 50) * 50)); out.push(who(i.member) + "'s target is now " + nf(p.target) + ' kcal'); }
        if (!p.baby && i.protein_target) { p.protein = Math.max(40, Math.min(260, Math.round(i.protein_target))); out.push(who(i.member) + "'s protein goal is now " + p.protein + ' g'); }
        if (i.add_preference) { p.prefs.push({ t: i.add_preference, ai: 1 }); out.push('Noted for ' + who(i.member) + ': ' + i.add_preference); }
        if (i.remove_preference) { const k = p.prefs.findIndex(x => x.t.toLowerCase() === i.remove_preference.toLowerCase()); if (k >= 0) { p.prefs.splice(k, 1); out.push('Removed preference: ' + i.remove_preference); } }
        save(); acts.push(...out); return { ok: true, changes: out };
      } },
  ];
}
/* Without the assistant (no connection, or outside the Claude app) the conversation still logs what needs no guessing: a
   food with its calories, or one of the usual snacks. For anything else it looks in the recipe book, or says what it can do. */
const USUAL = [/flat ?white/i, /croissant/i, /\bdates?\b/i, /mana[ei]*[ckq]h?ish|man[ao]+u?sh/i, /shawarma/i, /ice.?cream/i];
const STOP = 'about also breakfast calories could dinner else family fits food from have instead just kcal left less like log lunch make meal mine more much need omar please recipe rhea ruba should skip skipping snack some something suggest swap that this today tomorrow tonight want what whats with would your'.split(' ');
const foodName = s => s.replace(/^[^\p{L}\p{N}]*(?:(?:i|we|she|he|omar|ruba|rhea)(?:'ve)?\s+)?(?:(?:just|also)\s+)*(?:(?:had|have|ate|eaten|drank|log|add)(?:\s+|$))*(?:(?:a|an|some|the|my|her|his)\s+)?/iu, '')
  .replace(/\s+(?:for|at|with|as)\s+(?:my |her |his |a |an )?(?:breakfast|lunch|dinner|snack|omar|ruba|rhea)\b.*$/i, '').replace(/\s+(?:today|tonight|just now|this \w+ing)\b/gi, '').replace(/^[^\p{L}\p{N}]+|[\s,:(–-]+$/gu, '').slice(0, 60);
function answerAlone(said, acts) {
  const text = said.replace(/\bat\s+\d{1,4}(?:[:.]\d\d)?\s*(?:am|pm)?\b/gi, '').trim();
  const member = MEMBERS.find(m => new RegExp('\\b' + prof(m).name + '\\b', 'i').test(text)) || (chatMember === 'family' ? ST.me : chatMember);
  const slot = /breakfast/i.test(text) ? 'b' : /lunch/i.test(text) ? 'l' : /dinner/i.test(text) ? 'd' : 's';
  const log = (name, k, x) => makeTools(acts).find(t => t.name === 'log_food').execute({ member, slot, name, kcal: k, protein: x[2] * k / x[1], fat: x[3] * k / x[1], carbs: x[4] * k / x[1], fiber: x[5] * k / x[1] });
  const usual = EXTRAS.filter((x, i) => USUAL[i].test(text)), told = !/\?|^(?:how|what|when|why|which|who|can|could|should|is|are|do|does|swap|plan|make|skip)\b|\b(?:skipping|not|no|without|instead|tomorrow|yesterday)\b/i.test(text);
  if (told) {
    const m = text.match(/^(.*?\p{L}.*?)[\s,:(–-]+(\d{2,4})\s*(?:k?cal\p{L}*)?[^\p{L}\p{N}]*$/iu), k = m ? Number(m[2]) : 0;
    if (k >= 10 && k <= 3000) {
      log(cap(foodName(m[1])) || SLOT[slot], k, usual.length === 1 ? usual[0] : ['', 100, 4, 4, 12, 1]);
      return { text: usual.length === 1 ? 'Done.' : 'Done. Protein, fat and carbs are a rough guess from the calories.' };
    }
    if (usual.length) { usual.forEach(x => log(x[0], x[1], x)); return { text: 'Done, counted as a usual portion.' }; }
  }
  const words = (text.toLowerCase().match(/[a-z]{4,}/g) || []).filter(w => !STOP.includes(w));
  const open = Object.values(B.RECIPES).map(r => { const n = r.n.toLowerCase(), ing = B.portion(r, prof('omar')).items.map(i => i.n).join(' ').toLowerCase(); return [r.id, words.reduce((a, w) => a + (n.includes(w) ? 3 : ing.includes(w) ? 1 : 0), 0)]; }).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
  if (open.length) return { text: 'From your recipe book:', open };
  if (/\b(?:what|which|ideas?|suggest\w*|recommend\w*)\b/i.test(text) && /breakfast|lunch|dinner|snack/i.test(text)) {
    const p = prof(member), g = goals(member), left = g ? g.k - totals(TODAY, member).k : Infinity, fits = byslot(slot).filter(r => (p.baby ? r.rhea : B.portion(r, p).k <= Math.max(150, left)));
    if (fits.length) { const at = D.hashS(TODAY + slot) % fits.length; return { text: 'These fit what is left today:', open: [0, 1, 2].filter(i => i < fits.length).map(i => fits[(at + i) % fits.length].id) }; }
  }
  return { text: 'On my own I can only do simple things. Type a food with its calories, like “croissant 270”, and I log it.' };
}
async function send() {
  const text = say.value.trim();
  if (busy || (!text && !photo) || chatIso !== TODAY) return;
  const iso = TODAY, day = dayRec(iso), shot = photo;
  day.chat.push({ role: 'user', text: text || 'What is this?', img: shot ? shot.thumb : undefined, at: Date.now() });
  say.value = ''; photo = null; $('#photoPrev').hidden = true; busy = true; grow(); save();
  renderChat();
  msgs.insertAdjacentHTML('beforeend', '<div class="msg ai typing" id="typing">Thinking…</div>'); msgs.scrollTop = msgs.scrollHeight;
  const bubble = $('#typing'), acts = [];
  const finish = (reply, extra) => {
    bubble.remove();
    dayRec(iso).chat.push(Object.assign({ role: 'assistant', text: reply, acts: acts.slice(), at: Date.now() }, extra || {}));
    busy = false; save(); renderChat(); grow();
  };
  const sample = await getSample();
  if (!sample) {
    const was = JSON.stringify(day.e), own = answerAlone(text, acts);
    finish(own.text, own.open ? { open: own.open } : {});
    if (acts.length) toast('Logged ' + acts.map(a => a.split(' · ')[1]).join(' and '), () => {
      const d = dayRec(iso); d.e = JSON.parse(was); Object.assign(d.chat[d.chat.length - 1], { text: 'Taken back.', acts: [] }); save(); renderChat();
    });
    return;
  }
  const hist = day.chat.slice(-14).map(x => ({ role: x.role, content: x.text + (x.img ? ' [photo]' : '') }));
  hist[hist.length - 1].content = instructions() + '\n\nApp data right now (from the app, not typed by the user):\n' + JSON.stringify(context()) + '\n\n' + prof(ST.me).name + ' says: ' + (text || 'What is this?') + (shot ? '\n(A photo is attached.)' : '');
  const input = [];
  hist.forEach(x => { const last = input[input.length - 1]; if (last && last.role === x.role) last.content += '\n\n' + x.content; else input.push(x); });
  while (input.length && input[0].role !== 'user') input.shift();
  const opts = { tools: makeTools(acts), modelTier: 'default', cache: false, onText: ({ text: t }) => { if (t) { bubble.classList.remove('typing'); bubble.textContent = t; msgs.scrollTop = msgs.scrollHeight; } } };
  try {
    if (shot) { const lim = await sample.limits(); if (lim && lim.images) opts.images = [shot.blob]; }
    const res = await sample(input, opts);
    finish((res && res.text ? res.text : '').trim() || 'Done.');
  } catch (err) {
    const code = err && err.code;
    finish(code === 'not_granted' ? "I need permission to answer here. Allow Claude for this page and send it again." : code === 'rate_limited' ? "I'm being asked a lot right now. Try again in a minute." : 'Something went wrong on my side. Try that again.');
  }
}

/* ───────── Events ───────── */
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || t.closest('#settings') || t.closest('#hist')) return;
  const d = t.dataset;
  if (d.tab) { setTab(d.tab); window.scrollTo(0, 0); render(); }
  else if (t.id === 'who') openWho();
  else if (t.id === 'openSettings') openSettings();
  else if (d.pick) { ST.scope = d.pick; save(); closeSheet(); render(); }
  else if (t.id === 'bigDish') openChat(TODAY, ST.scope, homeCv[ST.scope]);
  else if (d.fam) openChat(TODAY, d.fam, famCv[d.fam]);
  else if (d.meal) { const [iso, m, id] = d.meal.split('|'), en = ents(iso, m).find(x => x.id === id); if (en && en.r) openMeal({ rid: en.r, iso, mode: 'me' }); }
  else if (d.fmeal) { const [iso, slot] = d.fmeal.split('|'), en = ents(iso, 'omar').find(x => x.slot === slot && x.st === 'planned'); if (en) openMeal({ rid: en.r, iso, mode: 'family' }); }
  else if (d.log) { const [iso, m, id] = d.log.split('|'); logPlanned(iso, [[m, id]]); if (t.closest('.sheet')) { const y = sheet.scrollTop; openDay(iso); sheet.scrollTop = y; } }
  else if (d.flog) { const [iso, slot] = d.flog.split('|'), list = []; MEMBERS.forEach(m => { const en = ents(iso, m).find(x => x.slot === slot && x.st === 'planned'); if (en) list.push([m, en.id]); }); logPlanned(iso, list); }
  else if (d.swap && !helper()) swapNow(d.swap, !!d.swapfam);
  else if (d.swap) { const src = ST.scope === 'family' ? famCv.omar : homeCv[ST.scope]; openChat(TODAY, ST.scope === 'family' ? 'omar' : ST.scope, src); say.value = d.swapfam ? 'Swap the family ' + SLOT[d.swap].toLowerCase() + ' for something else from the recipe book' : 'Swap my ' + SLOT[d.swap].toLowerCase() + ' for something else from the recipe book'; grow(); }
  else if (d.mon) { const [y, m] = cal.month.split('-').map(Number), x = new Date(y, m - 1 + Number(d.mon), 1); cal.month = x.getFullYear() + '-' + pad(x.getMonth() + 1); renderCal(); }
  else if (d.wk) { cal.week = addDays(cal.week, Number(d.wk)); renderCal(); }
  else if (d.cmode) { cal.mode = d.cmode; renderCal(); }
  else if (d.day && !t.closest('.sheet')) openDay(d.day);
  else if (d.openchat) { closeSheet(); openChat(d.openchat, ST.scope === 'family' ? ST.me : ST.scope, null); }
  else if (d.slot != null && t.classList.contains('chip') && ST.tab === 'book') { book.slot = d.slot; $$('[data-slot]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.slot === book.slot))); listBook(); }
  else if (d.recipe) openMeal({ rid: d.recipe });
  else if (d.open) { closeChat(); openMeal({ rid: d.open }); }
  else if (t.id === 'instGo') install();
  else if (t.id === 'instNo') hideInstall(true);
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (sheetOn) closeSheet(); else if (!$('#hist').hidden) closeHist(); else if (chatOn) closeChat(); else if (!page.hidden) closeSettings();
});
let rsT = 0;
window.addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => { if (ST.tab === 'home') render(); }, 200); });

/* Keep an unsent message through a page update. */
try {
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ say: say.value }));
  if (hot && hot.ready) hot.ready(d => { if (d && d.say) { say.value = d.say; grow(); } });
  const kept = sessionStorage.getItem('peckish.say'); if (kept) { sessionStorage.removeItem('peckish.say'); say.value = kept; grow(); }
} catch (e) {}

/* iPhones show a button's pressed look only when the page listens for touches. */
document.addEventListener('touchstart', () => {}, { passive: true });

/* ───────── Staying open for days ─────────
   An installed app is put away and picked up again rather than opened fresh. Each time it comes back it looks for a new
   date, and for anything another window of the app has saved in the meantime. */
function wake() {
  if (busy) return;
  const was = TODAY, now = isoOf(new Date());
  let raw = null; try { raw = localStorage.getItem(KEY); } catch (e) {}
  const other = raw && raw !== seen ? readState(raw) : null;
  if (other) { seen = raw; ST = Object.assign(other, { tab: ST.tab, scope: ST.scope }); }
  if (now === was && !other) return;
  if (now !== was) {
    TODAY = now;
    if (cal.month === was.slice(0, 7)) cal.month = now.slice(0, 7);
    if (cal.week === weekStart(was)) cal.week = weekStart(now);
    if (chatIso === was) chatIso = now;
    closeSheet();
  }
  if (fillPlan()) save();
  render({ animate: true });
  if (!page.hidden) { const y = page.scrollTop; renderSettings(); page.scrollTop = y; }
  if (chatOn) renderChat();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
window.addEventListener('pageshow', wake);
window.addEventListener('storage', e => { if (e.key === KEY) wake(); });
/* Midnight while someone is using it: wait until they are back on a main screen. */
setInterval(() => { if (!document.hidden && TODAY !== isoOf(new Date()) && !sheetOn && !chatOn && page.hidden) wake(); }, 20000);

/* ───────── Installing ───────── */
const web = alone && !window.claude && /^https?:$/.test(location.protocol);
const installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const inst = $('#inst');
let offer = null;   /* the browser's own install question, where it has one */
function canInstall() { return web && !installed && !!(offer || iPhone || /Android/.test(navigator.userAgent)); }
function hideInstall(forGood) {
  if (forGood) { try { localStorage.setItem('peckish.install', 'no'); } catch (e) {} }
  if (inst.hidden) return;
  inst.classList.remove('on'); document.body.classList.remove('inst-on'); setTimeout(() => { inst.hidden = true; }, reduce ? 0 : 220);
}
function showInstall() {
  let no = null; try { no = localStorage.getItem('peckish.install'); } catch (e) {}
  if (no || !canInstall()) return;
  $('#instGo').textContent = offer ? 'Install' : 'Show how';
  if (!inst.hidden) return;
  inst.hidden = false; document.body.classList.add('inst-on'); void inst.offsetWidth; inst.classList.add('on');
}
async function install() {
  if (offer) { const o = offer; offer = null; o.prompt(); const c = await o.userChoice; hideInstall(c.outcome === 'accepted'); return; }
  const ic = d => '<svg class="inl" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  openSheet('<h2>Put Peckish on your home screen</h2><ol class="steps" style="margin-top:18px">' + (iPhone ?
    '<li><span>Tap <b>Share</b> ' + ic('M12 15V3.5M8 7l4-4 4 4M7 10.5H5.5V20h13v-9.5H17') + ' in the browser. If you don\'t see it, it is behind the <b>•••</b> button.</span></li><li><span>Scroll down and choose <b>Add to Home Screen</b> ' + ic('M7.5 4h9A3.5 3.5 0 0 1 20 7.5v9a3.5 3.5 0 0 1-3.5 3.5h-9A3.5 3.5 0 0 1 4 16.5v-9A3.5 3.5 0 0 1 7.5 4zM12 8.5v7M8.5 12h7') + '.</span></li><li><span>Tap <b>Add</b>, then open Peckish from your home screen.</span></li></ol><p class="note" style="margin-top:18px">Do this before you start logging. The installed app keeps its own log, apart from the browser\'s.</p>' :
    '<li><span>Open the browser\'s menu, the <b>⋮</b> button.</span></li><li><span>Choose <b>Install app</b> or <b>Add to Home screen</b>.</span></li><li><span>Open Peckish from your home screen.</span></li></ol>'), 'Put Peckish on your home screen');
}
if (web) {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; showInstall(); if (!page.hidden) renderSettings(); });
  window.addEventListener('appinstalled', () => { offer = null; hideInstall(true); toast('Peckish is on your home screen'); });
  setTimeout(showInstall, 1500);
  if (installed && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

/* ───────── Working offline and staying up to date ─────────
   sw.js keeps the app on the phone. When it has fetched a newer version it waits, and this offers to switch. */
if (web && 'serviceWorker' in navigator) window.addEventListener('load', async () => {
  const sw = navigator.serviceWorker; let reg, asked = false, looked = Date.now();
  try { reg = await sw.register('sw.js', { updateViaCache: 'none' }); } catch (e) {}
  if (!reg) return;
  const ready = () => { if (reg.waiting && sw.controller) toast('A new version is ready', () => { asked = true; reg.waiting.postMessage('switch'); }, 'Update'); };
  const follow = w => { if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') ready(); }); };
  sw.addEventListener('controllerchange', () => { if (!asked) return; try { sessionStorage.setItem('peckish.say', say.value); } catch (e) {} location.reload(); });
  reg.addEventListener('updatefound', () => follow(reg.installing)); follow(reg.installing); ready();
  document.addEventListener('visibilitychange', () => { if (document.hidden || Date.now() - looked < 36e5) return; looked = Date.now(); reg.update().catch(() => {}); });
});

/* Start, on the screen a home-screen shortcut asked for if there was one. */
if (fillPlan()) save();
const go = alone ? new URLSearchParams(location.search).get('go') : null;
if (go) { history.replaceState(history.state, '', location.pathname); ST.tab = { calendar: 'cal', recipes: 'book' }[go] || 'home'; }
if (ST.tab !== 'home') layers.push(toHome);
step();
render();
if (go === 'log') { const m = ST.scope === 'family' ? ST.me : ST.scope; openChat(TODAY, m, (ST.scope === 'family' ? famCv : homeCv)[m]); }
}
