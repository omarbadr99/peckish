/* The page to manage meals: every meal in one list, and an editor for its words, numbers and photo. Changes are kept on this device
   first and then sent to the small server beside the app, for every phone (edits.js). Numbers are worked out by the same code that
   builds the collection (meal.mjs, larder.js). New photos come from the free photo maker (api/photo.mjs) or from a picture somebody
   takes, and are cut to the rim of the plate here (photo.mjs). */
import { FILL, ON, SHOT, doubt, flags, foodsIn, fromRow, perLine, readMeal, tidy, toRow } from './meal.mjs';
import * as Photo from './photo.mjs';

const E = window.Edits, G = window.Globe, X = window.MEALS, B = window.Book, ING = B.ING, CB = window.COOKBOOK;
const $ = (s, o = document) => o.querySelector(s), $$ = (s, o = document) => [...o.querySelectorAll(s)], wait = ms => new Promise(r => setTimeout(r, ms));
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), cap = t => t.charAt(0).toUpperCase() + t.slice(1), nf = v => Math.round(v).toLocaleString('en'), clone = x => JSON.parse(JSON.stringify(x));
const few = (n, one, many) => nf(n) + ' ' + (n === 1 ? one : many || one + 's'), touch = matchMedia('(hover: none)').matches;
const local = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} } };
/* The baby's name, as the app has it on this device. */
const KID = (() => { try { return Object.values(JSON.parse(local.get('peckish.draft.v1')).members).find(m => m.baby).name || 'Rhea'; } catch (e) { return 'Rhea'; } })();
const TIMES = [['b', 'Breakfast'], ['l', 'Lunch'], ['d', 'Dinner'], ['s', 'Snack'], ['x', 'Sauce']], TIME = Object.fromEntries(TIMES);
const svg = d => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>', ICON = { x: svg('M6 6l12 12M18 6 6 18'), up: svg('m6 14.5 6-6 6 6'), down: svg('m6 9.5 6 6 6-6') };

/* Glass balls are drawn when they come near the screen, a few at a time, so that scrolling stays smooth. */
const due = new Map(), line = []; let turn = 0;
const near = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; near.unobserve(e.target); line.push(due.get(e.target)); due.delete(e.target); if (!turn) turn = requestAnimationFrame(work); }), { rootMargin: '300px' });
function work() { const t = performance.now(); while (line.length && performance.now() - t < 7) line.shift()(); turn = line.length ? requestAnimationFrame(work) : 0; }
const S = window.Shots({ esc, later: (fn, el) => { due.set(el, fn); near.observe(el); } });

/* ───────── What there is ───────── */
const first = new Map(X.list.map(r => [r[0], r])), old = new Map(CB.recipes.map(r => [r.id, r])), items = new Map();
const isOld = id => old.has(id), isMine = id => !old.has(id) && !first.has(id), all = () => [...new Set([...old.keys(), ...first.keys(), ...E.ids()])];
/* A meal as it is now. The first recipes of the family (old) have foods with amounts that the app sizes for each person, all others
   have written lines and numbers for one portion. */
function meal(id) { const e = E.of(id) || {}; if (isOld(id)) return clone(e.own || old.get(id)); const r = e.row || first.get(id); return r ? fromRow(r, X) : null; }
const total = r => r.ingredients.reduce((a, l) => { const g = ING[l.ing === 'ALT' ? r.alts[0] : l.ing]; if (g) for (const n of 'kpfcb') a[n] += g[n] * l.qty; return a; }, { k: 0, p: 0, f: 0, c: 0, b: 0 });
function item(id) {
  const e = E.of(id) || {}, mine = E.mine(id), m = meal(id); if (!m) return null;
  const o = { id, off: !!e.off, shot: !!S.of(id), changed: !!(e.row || e.own || e.shot), mine: isMine(id), wait: !!mine, clash: !!(mine && mine.their), at: mine ? 9e15 : e.at || 0 };
  if (isOld(id)) { const z = total(m); Object.assign(o, z, { n: m.name, slots: m.slot, t: m.minutes, kind: m.dish || '', check: false, hay: [m.name, m.dish, ...m.ingredients.map(l => (ING[l.ing] || {}).n)].join(' ').toLowerCase() }); return o; }
  const t = m.name.match(/^(.+?)(?:\s*\(([^()]+)\))?$/);
  return Object.assign(o, { n: t[1], sub: t[2] || '', slots: m.slots, k: m.k, p: m.p, f: m.f, c: m.c, b: m.b, t: m.t, kind: m.dish + (m.from === 'Other' ? '' : ' · ' + m.from), check: false, hay: [m.name, m.dish, m.from, ...m.ing.flatMap(g => [g[0], ...g[1]])].join(' ').toLowerCase() });
}
/* Only what changed is worked out again. Whether the numbers of a meal go together takes longest, so for many meals that follows a
   little later, when the list is already there. */
const stamps = new Map(), check = new Set(); let checking = 0;
function look(ids) {
  for (const id of ids) { const e = E.mine(id), s = JSON.stringify([E.of(id), !!e, !!(e && e.their)]); if (items.has(id) && stamps.get(id) === s) continue; stamps.set(id, s); const o = item(id); if (!o) { items.delete(id); continue; } const was = items.get(id); if (was) o.check = was.check; items.set(id, o); if (!isOld(id)) check.add(id); }
  if (check.size && check.size < 20) numbers(1e9); else if (check.size && !checking) checking = setTimeout(numbers, 60, 9);
}
function numbers(ms) {
  const t = performance.now(), hit = []; checking = 0;
  for (const id of check) { check.delete(id); const o = items.get(id), e = E.of(id) || {}; if (!o) continue; const d = e.ok ? {} : doubt(meal(id)), on = !!(d.far || d.made); if (on !== o.check) { o.check = on; hit.push(o); } if (performance.now() - t > ms) break; }
  for (const o of hit) { const r = $('tr[data-id="' + o.id + '"]'); if (r) r.lastElementChild.innerHTML = tags(o); }
  if (check.size) checking = setTimeout(numbers, 0, ms); else if (hit.length || ms < 1e9) { if (view.what === 'check') draw(true); else if (foot) chips(); }
}

/* ───────── The list ───────── */
const view = { q: '', when: '', what: '', by: 'n', down: false }, WHAT = [['shot', 'No photo', o => !o.off && !o.shot], ['check', 'Numbers to check', o => !o.off && o.check], ['new', 'Changed', o => o.changed || o.mine], ['off', 'Taken out', o => o.off]];
const COLS = [['n', 'Meal', 'nm'], ['slots', 'For', 'c-for'], ['k', 'Calories', 'c-k'], ['p', 'Protein', 'c-p'], ['f', 'Fat', 'c-f'], ['c', 'Carbs', 'c-c'], ['b', 'Fiber', 'c-b'], ['t', 'Minutes', 'c-t'], ['at', 'State', 'c-at']], order = new Intl.Collator('en');
let shown = [], drawn = 0, foot = null;
const sized = (k, v) => (k === 'k' ? nf(v) : k === 't' ? v || '' : nf(v) + ' g'), times = o => cap(o.slots.split('').map(s => TIME[s].toLowerCase()).join(', '));
function pick() {
  const words = view.q.toLowerCase().split(/\s+/).filter(Boolean), what = WHAT.find(w => w[0] === view.what), dir = view.down ? -1 : 1, k = view.by;
  return [...items.values()].filter(o => (what ? what[2](o) : words.length || !o.off) && (!view.when || o.slots.includes(view.when)) && words.every(w => o.hay.includes(w)))
    .sort((a, b) => (k === 'n' ? dir * order.compare(a.n, b.n) : k === 'slots' ? dir * ('bldsx'.indexOf(a.slots[0]) - 'bldsx'.indexOf(b.slots[0])) : dir * (a[k] - b[k])) || order.compare(a.n, b.n));
}
const tags = o => [o.clash ? ['Two versions', 1] : 0, o.off ? ['Taken out'] : 0, o.mine ? ['New'] : o.changed ? ['Changed'] : 0, o.wait && !o.clash && info && info.door === 'open' ? ['Not sent yet'] : 0, !o.shot ? ['No photo', 1] : 0, o.check ? ['Check numbers', 1] : 0].filter(Boolean).slice(0, 2).map(t => '<span class="tag' + (t[1] ? ' look' : '') + '">' + t[0] + '</span>').join('');
/* A meal without a photo of its own is plain glass here, also where the app shows one of a food with the same name. */
function rowOf(o) {
  return '<tr data-id="' + esc(o.id) + '"' + (o.off ? ' class="off"' : '') + (D && D.id === o.id ? ' aria-current="true"' : '') + '><td>' + S.ball({ id: o.id, n: '', ing: 1 }, '', 'aria-hidden="true"') + '</td><td class="nm"><button type="button">' + esc(o.n) + (o.sub ? ' <em class="soft">' + esc(o.sub) + '</em>' : '') + '</button><small><span class="few">' + nf(o.k) + ' kcal · ' + nf(o.p) + ' g protein</span><span class="c-for">' + esc(o.kind) + '</span></small></td>' +
    COLS.slice(1, 8).map(([k, , c]) => '<td class="' + c + '">' + (k === 'slots' ? esc(times(o)) : sized(k, o[k])) + '</td>').join('') + '<td>' + tags(o) + '</td></tr>';
}
const more = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) add(60); }, { rootMargin: '900px' });
function add(n) { const l = shown.slice(drawn, drawn + n); if (!l.length) return; $('tbody').insertAdjacentHTML('beforeend', l.map(rowOf).join('')); drawn += l.length; S.balls($('tbody')); if (foot) { more.unobserve(foot); if (drawn < shown.length) more.observe(foot); } }
function draw(keep) {
  const n = keep ? Math.max(60, drawn) : 60; shown = pick(); drawn = 0; const what = WHAT.find(w => w[0] === view.what);
  $('#n').textContent = few(shown.length, 'meal') + (shown.length < items.size && (view.q || view.when || view.what) ? ' of ' + nf(items.size) : '');
  $('#list').innerHTML = (shown.length ? '<table><thead><tr><th><span class="sr">Photo</span></th>' + COLS.map(([k, t, c]) => '<th class="' + c + '"' + (view.by === k ? ' aria-sort="' + (view.down ? 'descending' : 'ascending') + '"' : '') + '><button type="button" data-by="' + k + '">' + t + '</button></th>').join('') + '</tr></thead><tbody></tbody></table>' : '<p class="none">' + (view.q ? 'No meal has “' + esc(view.q) + '” in it.' : view.what === 'shot' ? 'Every meal has a photo.' : view.what === 'check' ? 'All numbers go together.' : view.what === 'new' ? 'Nothing was changed yet.' : view.what === 'off' ? 'No meal is taken out.' : 'Nothing here.') + '</p>') + '<div id="foot"></div>';
  foot = $('#foot'); if (shown.length) add(n); chips(); run(what); $('#by').value = view.by;
}
function chips() {
  const l = [...items.values()], count = w => l.filter(w[2]).length;
  const html = [['', 'All']].concat(TIMES).map(([k, t]) => '<button class="chip" type="button" data-when="' + k + '" aria-pressed="' + (view.when === k) + '">' + (k && k !== 'b' && k !== 'l' && k !== 'd' ? t + 's' : t) + '</button>').join('') + '<span class="gap"></span>' + WHAT.map(w => { const n = count(w); return !n && view.what !== w[0] ? '' : '<button class="chip" type="button" data-what="' + w[0] + '" aria-pressed="' + (view.what === w[0]) + '">' + w[1] + '<b class="tnum">' + nf(n) + '</b></button>'; }).join('');
  if ($('#chips').innerHTML !== html) { const x = $('#chips').scrollLeft; $('#chips').innerHTML = html; $('#chips').scrollLeft = x; }
}
let typing = 0; $('#q').oninput = e => { clearTimeout(typing); typing = setTimeout(() => { view.q = e.target.value.trim(); draw(); }, 90); };
$('#chips').onclick = e => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.when != null) view.when = t.dataset.when; else { view.what = view.what === t.dataset.what ? '' : t.dataset.what; if (view.what === 'new') Object.assign(view, { by: 'at', down: true }); else if (view.by === 'at') Object.assign(view, { by: 'n', down: false }); } scrollTo(0, 0); draw(); };
const by = k => { if (view.by === k) view.down = !view.down; else Object.assign(view, { by: k, down: /^(?:k|p|b|at)$/.test(k) }); draw(); };
$('#by').innerHTML = [['n', 'By name'], ['k', 'By calories'], ['p', 'By protein'], ['b', 'By fiber'], ['t', 'By minutes'], ['at', 'Last changed']].map(([k, t]) => '<option value="' + k + '">' + t + '</option>').join(''); $('#by').onchange = e => { view.by = ''; by(e.target.value); };
$('#list').onclick = e => { const b = e.target.closest('[data-by]'), r = e.target.closest('tr[data-id]'); if (b) by(b.dataset.by); else if (r) go(r.dataset.id); };

/* ───────── Saving ───────── */
/* info is what the server said last: is there a storage, a photo maker, and is the family code right. */
let info = null, code = local.get('peckish.code') || local.get('peckish.ai'), sending = false, sick = null;
const open = () => !!(info && info.door === 'open' && info.store);
function status() {
  const n = E.waiting().length, el = $('#state'), [cls, text] = !info ? ['go', 'Connecting…'] : info.error === 'offline' ? ['', 'No internet. Changes wait on this device' + (n ? ' (' + n + ')' : '')] : info.error === 'store' || (sick && sick.error !== 'offline') ? ['look', 'Could not save for everyone'] : !info.door || info.door === 'setup' || !info.store ? ['', 'Only on this device']
    : info.door === 'code' ? ['look', 'Enter the family code'] : sending ? ['all go', 'Saving…'] : items.size && [...items.values()].some(o => o.clash) ? ['look', 'Two versions of a meal'] : n ? ['look', few(n, 'change') + ' to send'] : ['all', 'Saved for everyone'];
  el.hidden = false; el.className = 'state ' + cls; if ($('span', el).textContent !== text) $('span', el).textContent = text;
}
async function meet() { info = null; status(); info = await E.load(code); if (info.error && !info.door && info.error !== 'offline' && info.error !== 'store') info = { door: 'setup', none: info.error }; status(); if (open()) send(); return info; }
async function send() {
  if (!open() || sending) return; if (!E.waiting().some(id => !E.mine(id).their)) return status();
  sending = true; status(); const x = await E.send(code); sending = false; sick = x.error ? x : null;
  if (x.error === 'code') info.door = 'code'; if (x.error === 'offline') info = { error: 'offline' };
  const l = Object.keys(x.clash || {}); if (l.length && D && l.includes(D.id) && !dirty()) show(D.id); else if (l.length) toast('Somebody else changed ' + (items.get(l[0]) || { n: 'this meal' }).n + ' too', 'Look', () => go(l[0]));
  if (x.lost) toast(few(x.lost, 'photo') + ' could not be sent. Make ' + (x.lost === 1 ? 'it' : 'them') + ' again.'); status();
  if (!x.error && E.waiting().some(id => !E.mine(id).their)) send();
}
/* A change of one meal, with a way back. */
async function change(id, x, say, pic) {
  const was = clone(E.of(id)), t = x ? tidy(id, x) : { change: null }; if (t.wrong) { toast('This could not be saved: ' + t.wrong); return false; }
  if (pic) { try { await E.photo(id, pic.shot, pic.big, pic.small); } catch (e) { toast('This device has no room for the photo.'); return false; } }
  if (!E.set(id, t.change, pic)) toast('This device has no room left. Send the changes first.'); send();
  if (say) toast(say, 'Undo', () => { E.set(id, was); send(); look([id]); if (D && D.id === id) items.has(id) ? show(id, true) : shut(); }); return true;
}
let later = 0; E.hear(() => { clearTimeout(later); later = setTimeout(() => { look(all()); draw(true); status(); }, 30); });
window.addEventListener('online', meet); document.addEventListener('visibilitychange', () => { if (!document.hidden && info && (!open() || Date.now() - met > 3e5)) { met = Date.now(); meet(); } }); let met = Date.now();

const toastEl = $('#toast'); let toastT = 0;
function toast(text, label, act) { const [s, b] = toastEl.children; s.textContent = text; b.hidden = !act; b.textContent = label || ''; b.onclick = () => { toastEl.classList.remove('on'); act(); }; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), act ? 6000 : 3600); }
const dlg = $('#dlg'); function dialog(html, on) { dlg.innerHTML = '<div class="dl">' + html + '</div>'; dlg.onclick = e => { if (e.target === dlg) return dlg.close(); const b = e.target.closest('[data-d]'); if (b && on(b.dataset.d) !== false) dlg.close(); }; if (!dlg.open) dlg.showModal(); }

/* ───────── The open meal ───────── */
/* D is what is in the editor: the meal m, whether it is out of the app, its photo, what the photo shows, and how all of it was. */
let D = null; const ed = $('#ed'), print = d => JSON.stringify([d.m, d.shot, d.look, d.on, d.ok]), dirty = () => !!D && (print(D) !== D.was || !!(D.mk && D.mk.box));
const at = id => location.pathname + location.search + (id ? '#' + encodeURIComponent(id) : '');
function start(id, m, fresh) { const e = E.of(id) || {}; D = { id, m, old: isOld(id), fresh, off: !!e.off, shot: e.shot || '', look: e.look || '', on: e.on || '', ok: !!e.ok, auto: !!fresh, pic: null, mk: null }; D.was = fresh ? '' : print(D); }
function go(id) { if (D && D.id === id) return dirty() ? 0 : show(id); leave(() => { history[location.hash ? 'replaceState' : 'pushState'](null, '', at(id)); show(id); }); }
/* Before the editor shows something else: what isn't saved may be worth keeping. */
function leave(then) {
  if (!dirty() || (D.fresh && !D.m.name && !toText(D.m.ing))) return then();
  dialog('<h2>Save your changes?</h2><p class="soft">' + esc(D.m.name || 'The new meal') + ' has changes that aren’t saved yet.</p><div class="acts"><button class="btn dark" type="button" data-d="save">Save</button><button class="btn ghost" type="button" data-d="drop">Don’t save</button></div>', async d => { if (d === 'drop') { D = null; then(); } else if (await save()) then(); });
}
function shut() { D = null; ed.classList.remove('on'); document.body.classList.remove('open'); mark(); }
function route() { let id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) {} if (D && D.id === id) return; if (dirty()) { history.pushState(null, '', at(D.id)); return leave(() => { history.pushState(null, '', at(id)); id ? show(id) : shut(); }); } if (id && items.has(id)) show(id); else shut(); }
window.addEventListener('popstate', route); window.addEventListener('beforeunload', e => { if (dirty()) e.preventDefault(); });
const mark = () => $$('tr[data-id]').forEach(r => { if (D && r.dataset.id === D.id) r.setAttribute('aria-current', 'true'); else r.removeAttribute('aria-current'); });
function show(id, stay) { const m = meal(id), y = stay && $('form', ed) ? $('form', ed).scrollTop : 0; if (!m) return shut(); start(id, m); paint(); $('form', ed).scrollTop = y; }
function fresh(m, look) { const id = 'x-' + Date.now().toString(36); leave(() => { history[location.hash ? 'replaceState' : 'pushState'](null, '', at(id)); start(id, Object.assign(m || { name: '', slots: view.when || 'l', k: 0, p: 0, f: 0, c: 0, b: 0, est: 15, serves: 0, t: 0, dish: 'Plate', from: 'Other', fill: 1, has: 0, ing: [], steps: [], tips: [], baby: [0, '', '', '', '', 0, 0], fl: 0 }, { id }), true); if (look) Object.assign(D, look, { auto: false }); paint(); $('form', ed).scrollTop = 0; $('[name=name]', ed).focus(); }); }
$('#new').onclick = () => fresh();

const toText = ing => ing.map(([t, l]) => (t ? t + ':\n' : '') + l.join('\n')).join('\n\n');
function fromText(s) { const out = []; let g = null; for (const x of s.split('\n')) { const l = x.trim(); if (!l) continue; if (/:$/.test(l)) out.push(g = [l.slice(0, -1).trim(), []]); else { if (!g) out.push(g = ['', []]); g[1].push(l); } } return out.filter(g => g[1].length); }
const toLines = s => s.split('\n').map(x => x.replace(/^\s*(?:\d+[.)]|[-•])\s+/, '').trim()).filter(Boolean), v = x => esc(x == null ? '' : x);
const f = (label, name, value, more = '') => '<label class="f"><span>' + label + '</span><input class="in" name="' + name + '" value="' + v(value) + '" ' + more + '></label>';
const area = (label, name, value, more = '') => '<label class="f"><span>' + label + '</span><textarea class="in" name="' + name + '" rows="3" ' + more + '>' + v(value) + '</textarea></label>';
const sel = (label, name, list, value) => '<label class="f"><span>' + label + '</span><select class="in" name="' + name + '">' + (list.includes(value) ? list : list.concat(value)).map(x => '<option' + (x === value ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></label>';
const sw = (label, name, on) => '<div class="field"><span id="l-' + name + '">' + label + '</span><button class="switch" type="button" role="switch" data-sw="' + name + '" aria-checked="' + !!on + '" aria-labelledby="l-' + name + '"></button></div>';
const seg = (name, list, on, label) => '<div class="seg" role="group" aria-label="' + label + '">' + list.map((t, i) => '<button type="button" data-seg="' + name + '" data-i="' + i + '" aria-pressed="' + (i === on) + '">' + esc(t) + '</button>').join('') + '</div>';
const NUM = [['k', 'Calories', 1], ['p', 'Protein', 2], ['f', 'Fat', 8], ['c', 'Carbs', 4], ['b', 'Fiber', 16]];

function paint() {
  const m = D.m, i = where(), mine = E.mine(D.id), hasFirst = !isMine(D.id) && E.of(D.id);
  ed.innerHTML = '<div class="ed-top"><button class="ib" type="button" data-e="close" aria-label="Close">' + ICON.x + '</button><span class="tnum">' + (D.fresh ? 'New meal' : i < 0 ? nf(shown.length) + ' left' : i + 1 + ' of ' + nf(shown.length)) + '</span><button class="ib" type="button" data-e="up" aria-label="The meal before"' + (next(-1) ? '' : ' disabled') + '>' + ICON.up + '</button><button class="ib" type="button" data-e="down" aria-label="The next meal"' + (next(1) ? '' : ' disabled') + '>' + ICON.down + '</button></div>' +
    '<form autocomplete="off" novalidate>' + (mine && mine.their ? '<div class="say" id="two"><b style="font-weight:600">Somebody else changed this meal too.</b> ' + esc(differs(D.id, mine.change, mine.their)) + '<div class="two-acts"><button class="link" type="button" data-e="theirs">Take theirs</button><button class="link" type="button" data-e="ours">Keep mine</button></div></div>' : '') +
    '<div class="pic" id="pic"></div><textarea class="in name" name="name" rows="1" placeholder="Name of the meal" aria-label="Name" maxlength="120">' + v(m.name) + '</textarea>' + (D.off ? '<p class="note mid">Taken out of the app</p>' : '') + '<p class="note mid" id="same"></p>' + (D.old ? oldForm(m) : rowForm(m)) +
    '<div class="end">' + (D.fresh ? '' : (D.old ? '' : '<button class="link" type="button" data-e="copy">Make a copy</button>') + '<button class="link" type="button" data-e="off">' + (D.off ? 'Bring it back into the app' : 'Take it out of the app') + '</button>' + (hasFirst && (hasFirst.row || hasFirst.own || hasFirst.shot || hasFirst.ok) ? '<button class="link" type="button" data-e="first">Back to the original</button>' : '') + (isMine(D.id) && D.off ? '<button class="link" type="button" data-e="gone">Delete for good</button>' : '')) + '</div></form><div class="bar" id="bar" hidden></div>';
  ed.classList.add('on'); document.body.classList.add('open'); mark(); photo(); if (!D.old) count(); bar();
}
/* Where the open meal is in the list. Once its photo is made or its numbers are right it may not be in there any more: then the next one
   is where it was. */
let place = 0; function where() { const i = shown.findIndex(o => o.id === D.id); if (i >= 0) place = i; return i; }
const next = n => { const i = where(); return shown[i >= 0 ? i + n : n > 0 ? place : place - 1]; };
/* What is different in the version of somebody else, in words. */
function differs(id, a, b) {
  if (!b || !Object.keys(b).some(k => k !== 'at')) return 'They took all changes back.'; const base = isOld(id) ? old.get(id) : first.has(id) ? fromRow(first.get(id), X) : {}, of = e => (e && e.row ? fromRow(e.row, X) : (e && e.own) || base), x = of(a || {}), y = of(b), not = k => JSON.stringify(x[k] || '') !== JSON.stringify(y[k] || ''), any = (...l) => l.some(not);
  const l = [any('name') && 'name', any('slots', 'slot') && 'time of day', any('k', 'p', 'f', 'c', 'b') && 'numbers', any('ing', 'ingredients', 'serves') && 'ingredients', any('steps', 'tips') && 'steps', any('t', 'minutes', 'dish', 'from', 'fill', 'fl') && 'details', any('baby', 'rhea') && 'part for ' + KID, (a && a.shot || '') !== (b.shot || '') && 'photo'].filter(Boolean);
  return (b.off && !(a && a.off) ? 'They took it out of the app. ' : a && a.off && !b.off ? 'They kept it in the app. ' : '') + (l.length ? 'Theirs has another ' + l.join(', ').replace(/, ([^,]*)$/, ' and $1') + '.' : '');
}
function rowForm(m) {
  const b = m.baby, x = m.slots === 'x';
  return '<h3>For</h3><div class="chips" id="slots">' + TIMES.map(([k, t]) => '<button class="chip" type="button" data-slot="' + k + '" aria-pressed="' + m.slots.includes(k) + '">' + t + '</button>').join('') + '</div>' +
    '<h3>One portion</h3><div class="nums">' + NUM.map(([k, t]) => '<label><span>' + t + '</span><input class="in" name="' + k + '" inputmode="decimal" value="' + m[k] + '"></label>').join('') + '</div><div id="calc"></div>' +
    '<h3>Ingredients</h3><textarea class="in" name="ing" rows="6" aria-label="Ingredients" placeholder="120 g chicken breast&#10;1/2 cup cooked rice&#10;&#10;Sauce:&#10;1 tbsp yoghurt">' + v(toText(m.ing)) + '</textarea><p class="note" style="margin-top:8px">One on each line. A line that ends with a colon starts a group, like “Sauce:”.</p><div id="per"></div>' + f('How many portions these amounts make', 'serves', m.serves || 1, 'inputmode="decimal"') +
    '<h3>Steps</h3><textarea class="in" name="steps" rows="4" aria-label="Steps" placeholder="One step on each line">' + v(m.steps.join('\n')) + '</textarea>' + area('Good to know', 'tips', m.tips.join('\n'), 'style="min-height:46px" rows="1"').replace('rows="3" ', '') +
    '<h3>Details</h3><div class="two">' + f('Minutes', 't', m.t || '', 'inputmode="numeric"') + '<div class="f"><span>Filling</span>' + seg('fill', FILL, m.fill, 'How filling it is') + '</div>' + sel('Kind of dish', 'dish', X.dishes, m.dish) + sel('Cuisine', 'from', X.cuisines, m.from) + '</div><div style="margin-top:12px">' + sw('Low carb', '1', m.fl & 1) + sw('Vegetarian', '2', m.fl & 2) + sw('No cooking', '4', m.fl & 4) + sw('Sweet', '8', m.fl & 8) + '</div>' +
    (x ? '' : '<h3>What ' + esc(KID) + ' gets</h3>' + seg('baby', ['Nothing', 'A part of it', 'Suits well'], b[0], 'What ' + KID + ' gets') + '<div id="baby"' + (b[0] ? '' : ' hidden') + '>' + f('Cooked plain, before salt and spices', 'b1', b[1], 'placeholder="chicken and rice"') + f('Offered as it is', 'b2', b[2], 'placeholder="soft avocado"') + f('Left out', 'b3', b[3], 'placeholder="the soy sauce"') + f('Ask the paediatrician first about', 'b4', b[4]) + '<div style="margin-top:12px">' + sw('Scoop out a portion before salt and spices', 'b5', b[5]) + sw('Cook it until very soft', 'b6', b[6]) + '</div><div id="risk"></div></div>');
}
/* The family's first recipes: foods from the list of ingredients, and what each is for. */
const ROLE = { P: 'Protein', C: 'Carbs', V: 'Vegetables', F: 'Fat', X: 'Extras', S: 'Seasoning' }, CUT = '— ' + KID + '’s portion comes out here —';
function oldForm(m) {
  return '<h3>For</h3><div class="chips" id="slots">' + TIMES.slice(0, 4).map(([k, t]) => '<button class="chip" type="button" data-slot="' + k + '" aria-pressed="' + (m.slot === k) + '">' + t + '</button>').join('') + '</div><h3>Ingredients</h3><p class="note">Protein and carbs are sized for each person’s target. Everything else stays as it is here.</p><div id="lines">' + m.ingredients.map(lineOf).join('') + '</div><button class="link" type="button" data-e="line" style="margin-top:8px">Add an ingredient</button><div id="calc"></div>' +
    '<h3>Steps</h3><textarea class="in" name="ownsteps" rows="5" aria-label="Steps">' + v(m.steps.map(s => (s.rhea ? CUT : s.text + (s.min ? ' (' + s.min + ' min)' : ''))).join('\n')) + '</textarea>' + f('Minutes', 'minutes', m.minutes, 'inputmode="numeric"') + '<h3>What ' + esc(KID) + ' gets</h3>' + f('The part that comes out', 'rtext', m.rhea ? m.rhea.text : '') + f('How it is served', 'rtexture', m.rhea ? m.rhea.texture : '');
}
const FOODS = Object.values(ING).sort((a, b) => order.compare(a.n, b.n));
function lineOf(l, i) { const g = ING[l.ing], alt = l.ing === 'ALT'; return '<div class="ln" data-i="' + i + '"><select class="in" data-ing aria-label="Food">' + (alt ? '<option value="ALT" selected>The fish or seafood you choose</option>' : '') + FOODS.map(x => '<option value="' + x.id + '"' + (x.id === l.ing ? ' selected' : '') + '>' + esc(x.n) + '</option>').join('') + '</select><input class="in" data-qty inputmode="decimal" value="' + l.qty + '" aria-label="Amount of ' + esc(g ? g.n : 'it') + '"><i>' + esc(l.unit || '') + '</i><button class="ib" type="button" data-cut aria-label="Remove ' + esc(g ? g.n : 'it') + '">' + ICON.x + '</button></div>'; }

/* What the ingredients come to, beside what the meal says. */
function count() {
  const m = D.m; if (D.old) { const z = total(m); $('#calc', ed).innerHTML = '<div class="calc"><p>As written: <b>' + nf(z.k) + ' kcal</b> · ' + nf(z.p) + ' g protein · ' + nf(z.f) + ' g fat · ' + nf(z.c) + ' g carbs · ' + nf(z.b) + ' g fiber</p></div>'; return; }
  const { sum, rows } = readMeal({ ingredients: m.ing, serves: m.serves }), got = { k: Math.round(sum.k), p: Math.round(sum.p), f: Math.round(sum.f), c: Math.round(sum.c), b: Math.round(sum.b * 2) / 2 };
  if (D.auto) for (const [k, , bit] of NUM) if (k === 'b' ? !(m.est & 16) : m.est & bit) { if (m[k] !== got[k]) { m[k] = got[k]; const x = $('[name=' + k + ']', ed); if (document.activeElement !== x) x.value = got[k]; } }
  const d = doubt(m), same = NUM.every(([k]) => Math.abs(m[k] - got[k]) <= (k === 'k' ? 2 : 1)), l = perLine(m.ing, m.serves), lost = [...new Set(l.flatMap(x => (x.other ? [] : x.unknown)))];
  $('#calc', ed).innerHTML = (rows.length ? '<div class="calc"><p>From the ingredients: <b class="tnum">' + nf(got.k) + ' kcal</b> · ' + got.p + ' g protein · ' + got.f + ' g fat · ' + got.c + ' g carbs · ' + got.b + ' g fiber</p>' + (same ? '' : '<button class="link" type="button" data-e="use">Use these</button>') + '</div>' : '') +
    (!D.ok && (d.far || d.made) ? '<div class="say">' + (d.far ? 'The ingredients come to about ' + nf(d.far) + ' kcal, not ' + nf(m.k) + '. ' : '') + (d.made ? 'Protein, fat and carbs add up to about ' + nf(d.made) + ' kcal. ' : '') + '<button class="link" type="button" data-e="ok">They are right as they are</button></div>' : '');
  $('#per', ed).innerHTML = (lost.length ? '<div class="say">Not counted, because I don’t know ' + (lost.length > 1 ? 'these foods' : 'this food') + ': ' + esc(lost.join(', ')) + '. Type the numbers yourself, or use a more common word.</div>' : '') + (l.length ? '<details' + (D.per ? ' open' : '') + '><summary>What each line adds</summary><table class="per tnum">' + l.map(x => '<tr><td>' + esc(x.line) + '</td><td>' + (x.other ? 'or' : x.foods.length ? nf(x.foods.reduce((a, y) => a + y.g, 0)) + ' g' : '') + '</td><td>' + (x.other ? '' : x.foods.length ? nf(x.k) + ' kcal' : '–') + '</td></tr>').join('') + '</table></details>' : '');
  const fold = $('#per details', ed); if (fold) fold.ontoggle = () => { D.per = fold.open; };
}
/* Things a baby under one should not get. */
const RISK = [[/\bhoney\b/i, 'honey'], [/\bnuts?\b|almonds|walnuts|cashews|peanuts/i, 'whole nuts'], [/smoked salmon|sushi|\braw (?:fish|salmon|tuna|egg)/i, 'raw fish or egg'], [/soy sauce|stock cube|\bsalt(?:ed)?\b/i, 'salt'], [/stevia|sweetener|sugar/i, 'sugar or sweetener'], [/popcorn|whole grapes/i, 'food to choke on']];
function side() {
  const m = D.m, name = m.name.trim().toLowerCase(), twin = name && [...items.values()].find(o => o.id !== D.id && (o.n + (o.sub ? ' (' + o.sub + ')' : '')).toLowerCase() === name); $('#same', ed).textContent = twin ? 'There already is a meal with this name.' : '';
  const r = $('#risk', ed); if (r) { const l = m.baby[0] ? RISK.filter(x => x[0].test(m.baby[1] + ' ' + m.baby[2])).map(x => x[1]) : []; r.innerHTML = l.length ? '<div class="say">Not for a baby: ' + esc(l.join(', ')) + '.</div>' : ''; }
}
function bar() { const el = $('#bar', ed), on = dirty() || D.fresh; if (on && el.hidden) el.innerHTML = '<p>' + (D.fresh ? 'Not in the app yet' : 'Not saved yet') + '</p>' + (D.fresh ? '' : '<button class="btn ghost" type="button" data-e="undo">Undo</button>') + '<button class="btn dark" type="button" data-e="save">' + (D.fresh ? 'Add to the app' : 'Save') + '</button>'; el.hidden = !on; side(); }

/* What kind of dish a new meal is, by its name. */
const GUESS = [['Smoothie & drink', /smoothie|shake|juice|latte|coffee|tea\b|lemonade/i], ['Soup & stew', /soup|stew|chili\b|curry|daal|dal\b/i], ['Oats & cereal', /\boats?\b|oatmeal|porridge|granola|cereal/i], ['Yoghurt bowl', /yog(?:h)?urt|skyr|parfait/i], ['Eggs', /\beggs?\b|omelet|frittata|shakshuka/i], ['Pancakes & baking', /pancake|waffle|muffin|crepe|bread\b|loaf/i], ['Sweet treat', /cookie|cake|brownie|ice cream|mousse|chocolate|dessert|pudding/i], ['Burger', /burger/i], ['Pizza & flatbread', /pizza|flatbread|manoush|manakish/i], ['Wrap & tacos', /wrap|taco|burrito|quesadilla|shawarma|fajita/i], ['Sandwich & toast', /sandwich|toast|bagel|\bsub\b/i], ['Pasta & noodles', /pasta|noodle|spaghetti|lasagn|penne|gnocchi/i], ['Salad', /salad|tabbouleh|fattoush|slaw/i], ['Rice dish', /\brice\b(?!.*bowl)|risotto|kabsa|biryani|sushi/i], ['Bowl', /bowl|poke/i], ['Sauce', /sauce|dressing|\bdip\b|marinade/i]].filter(x => X.dishes.includes(x[0]));
const amount = s => { const x = parseFloat(String(s).replace(',', '.').replace(/[^\d.]/g, '')); return Number.isFinite(x) ? x : 0; };
ed.addEventListener('input', e => {
  const t = e.target, n = t.name, m = D && D.m; if (!m) return; const s = t.value;
  if (n === 'name') { m.name = s.replace(/\n/g, ' '); if (D.fresh && !D.old && !D.dished) { const g = GUESS.find(x => x[1].test(m.name)); if (g) { m.dish = g[0]; $('[name=dish]', ed).value = g[0]; } } } else if (n === 'look') { D.mk.look = s; return; }
  else if (D.old) {
    if (t.closest('.ln')) { const l = m.ingredients[t.closest('.ln').dataset.i]; if (t.dataset.ing != null) { const g = CB.ingredients.find(x => x.id === s); l.ing = s; if (g) l.unit = g.unit; $('i', t.closest('.ln')).textContent = l.unit; } else l.qty = amount(s); count(); }
    else if (n === 'ownsteps') { m.steps = toLines(s).map(x => { if (/^—.*—$/.test(x)) return { rhea: true }; const k = x.match(/^(.*?)\s*\((\d+) min\)$/); return k ? { text: k[1], min: Number(k[2]) } : { text: x }; }); } else if (n === 'minutes') m.minutes = Math.round(amount(s));
    else if (n === 'rtext' || n === 'rtexture') { const r = m.rhea || { level: 'easy', text: '', texture: '' }; r[n.slice(1)] = s; m.rhea = r.text.trim() ? r : null; }
  }
  else if (n === 'ing') { m.ing = fromText(s); D.ok = false; count(); } else if (n === 'serves') { const x = amount(s); m.serves = x > 1 ? x : 0; count(); }
  else if (n === 'steps' || n === 'tips') m[n] = toLines(s); else if (n === 't') m.t = Math.round(amount(s)); else if (n === 'dish' || n === 'from') { m[n] = s; D.dished = true; } else if (/^b[1-4]$/.test(n)) m.baby[+n[1]] = s;
  else { const x = NUM.find(y => y[0] === n); if (!x) return; m[n] = n === 'b' ? Math.round(amount(s) * 2) / 2 : Math.round(amount(s)); m.est = n === 'b' ? m.est | 16 : m.est & ~x[2]; D.ok = false; count(); }
  bar();
});
ed.addEventListener('submit', e => e.preventDefault());
ed.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t || !D) return; const d = t.dataset, m = D.m, id = D.id;
  if (d.slot) { if (D.old) m.slot = d.slot; else if (d.slot === 'x') m.slots = 'x'; else { const l = m.slots.replace('x', '').split('').filter(Boolean), i = l.indexOf(d.slot); if (i < 0) l.push(d.slot); else if (l.length > 1) l.splice(i, 1); m.slots = l.join(''); } $$('[data-slot]', ed).forEach(b => b.setAttribute('aria-pressed', (D.old ? m.slot : m.slots).includes(b.dataset.slot))); return bar(); }
  if (d.seg) { const i = Number(d.i); if (d.seg === 'fill') m.fill = i; else { m.baby[0] = i; $('#baby', ed).hidden = !i; } $$('[data-seg=' + d.seg + ']', ed).forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.i) === i)); return bar(); }
  if (d.sw) { const on = t.getAttribute('aria-checked') !== 'true'; t.setAttribute('aria-checked', on); if (d.sw[0] === 'b') m.baby[+d.sw[1]] = on ? 1 : 0; else m.fl = on ? m.fl | d.sw : m.fl & ~d.sw; if (d.sw === '2' && on && foodsIn(m.name, m.ing, readMeal({ ingredients: m.ing }).rows).meat) { m.fl &= ~2; t.setAttribute('aria-checked', 'false'); toast('There is meat, fish or gelatine in it.'); } return bar(); }
  if (d.cut != null) { m.ingredients.splice(t.closest('.ln').dataset.i, 1); $('#lines', ed).innerHTML = m.ingredients.map(lineOf).join(''); count(); return bar(); }
  if (d.on) { D.mk.on = d.on; $$('[data-on]', ed).forEach(b => b.setAttribute('aria-pressed', b.dataset.on === d.on)); return; }
  const does = {
    close: () => leave(() => { if (location.hash) history.pushState(null, '', at('')); shut(); }), up: () => step(-1), down: () => step(1), save, undo: () => show(id, true),
    use: () => { m.est = 15; D.auto = true; D.ok = false; count(); D.auto = !!D.fresh; bar(); }, ok: async () => { const only = !dirty() && !D.fresh; D.ok = true; if (only) await save(); else { count(); bar(); } }, line: () => { m.ingredients.push({ ing: 'chicken', qty: 100, unit: 'g', role: 'P' }); $('#lines', ed).innerHTML = m.ingredients.map(lineOf).join(''); count(); bar(); },
    off: async () => { const e = clone(E.of(id)) || {}, on = !e.off; if (on) e.off = 1; else delete e.off; if (await change(id, Object.keys(e).length ? e : null, on ? m.name + ' is out of the app' : m.name + ' is back in the app')) { D.off = on; t.textContent = on ? 'Bring it back into the app' : 'Take it out of the app'; if (!dirty()) show(id, true); } },
    first: async () => { const e = E.of(id) || {}; if (await change(id, e.off ? { off: 1 } : null, m.name + ' is as it was')) show(id, true); }, gone: async () => { if (await change(id, null, m.name + ' is deleted')) { history.pushState(null, '', at('')); shut(); } },
    copy: () => { const l = S.of(id), c = clone(m); c.name += ' copy'; fresh(c, { ok: D.ok, look: D.look, on: D.on }); }, theirs: () => { E.settle(id, false); look([id]); items.has(id) ? show(id, true) : shut(); }, ours: () => { E.settle(id, true); send(); show(id, true); },
    make: openMaker, own: () => $('#file', ed).click(), bare: () => { D.bare = !D.bare; photo(); }, nomake: () => { D.mk = null; photo(); }, go: makeOne, take: async () => { const only = !D.fresh && print(D) === D.was; await takeOne(); if (only) await save(); }, words: copyWords, link: () => setup('maker'), plain: () => { D.shot = ''; D.pic = null; photo(); bar(); },
  }; if (does[d.e]) does[d.e]();
});
function step(n) { const o = next(n); if (o) go(o.id); }
document.addEventListener('keydown', e => { if (e.key === 's' && (e.metaKey || e.ctrlKey) && D) { e.preventDefault(); if (dirty()) save(); } else if (e.key === 'Escape' && D && !dlg.open) { e.preventDefault(); $('[data-e=close]', ed).click(); } else if (e.key === '/' && !/^(?:INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !dlg.open) { e.preventDefault(); $('#q').focus(); } });

/* The change that turns the original into what is in the editor. */
const same = r => JSON.stringify(toRow(fromRow(r, X)));
async function save() {
  if (D.mk && D.mk.box) await takeOne(); const { id, m } = D, x = {}; m.name = m.name.replace(/\s+/g, ' ').trim(); if (!m.name) { $('[name=name]', ed).focus(); toast('Give the meal a name first.'); return false; }
  if (D.old) { if (!m.ingredients.length) { toast('A meal needs an ingredient.'); return false; } if (m.name !== meal(id).name) m.short = m.name; if (JSON.stringify(m) !== JSON.stringify(old.get(id))) x.own = m; }
  else {
    if (!m.ing.length) { $('[name=ing]', ed).focus(); toast('Write down at least one ingredient.'); return false; }
    const fd = foodsIn(m.name, m.ing, readMeal({ ingredients: m.ing, serves: m.serves }).rows); m.has = fd.bits; if (fd.meat) m.fl &= ~2;
    const r = toRow(Object.assign({}, m, { id })); if (!first.has(id) || JSON.stringify(r) !== same(first.get(id))) x.row = r;
  }
  if (D.off) x.off = 1; if (D.ok) x.ok = 1; if (D.shot) { x.shot = D.shot; if (D.look) { x.look = D.look; x.on = D.on || 'p'; } }
  const isNew = D.fresh; if (!(await change(id, Object.keys(x).length ? x : null, isNew ? '' : 'Saved', D.pic))) return false;
  look([id]); draw(true); if (D && D.id === id) { const k = D.mk; start(id, meal(id)); D.mk = k; const y = $('form', ed).scrollTop; paint(); $('form', ed).scrollTop = y; }
  if (isNew) toast(m.name + ' is in the app'); return true;
}

/* ───────── Photos ───────── */
/* What the photo of each meal shows, written when the photos were made, and the words around it. Fetched when somebody needs it. */
let words = null; const WORDS = () => words || (words = (async () => { const [w, t] = await Promise.all([fetch('manage/photo.json').then(r => r.json()), fetch('manage/looks.txt').then(r => r.text())]), l = new Map(); for (const x of t.split('\n')) { const p = x.split('|'); if (p.length > 2 && x[0] !== '#') l.set(p[0], { on: p[1], look: p[2] }); } return { ...w, looks: l }; })().catch(e => { words = null; throw e; }));
const DULL = /oil|water|salt|spice|stock|vinegar|juice|sweetener|vanilla|bakingpowder|garlic$|cornstarch|gelatin/i, PLATE = { Bowl: 'b', 'Soup & stew': 'b', Salad: 'b', 'Yoghurt bowl': 'b', 'Oats & cereal': 'b', 'Rice dish': 'b', 'Pasta & noodles': 'b', 'Smoothie & drink': 'g', Sauce: 's', Snack: 'k', 'Sweet treat': 'k' };
/* A first description for a meal that has none: its name and what one can see of it. */
function drafted(m) {
  const l = m.ing ? perLine(m.ing, m.serves).filter(x => !x.other).flatMap(x => x.foods).filter(x => x.g >= 8 && !DULL.test(x.id)).sort((a, b) => b.g - a.g).map(x => x.words.replace(/\s+/g, ' ').trim()) : m.ingredients.filter(x => ING[x.ing] && !/[XS]/.test(x.role)).map(x => ING[x.ing].n.replace(/,.*/, '').toLowerCase());
  return { on: PLATE[m.dish] || 'p', look: (m.name.replace(/\s*\([^)]*\)/g, '').toLowerCase() + (l.length ? ' with ' + [...new Set(l)].slice(0, 6).join(', ').replace(/, ([^,]*)$/, ' and $1') : '')).slice(0, 500) };
}
const sentence = (W, x) => { const t = x.look.trim().replace(/[.\s]+$/, ''), on = W.on[x.on], part = { look: t.charAt(0).toUpperCase() + t.slice(1), on: on.words, rim: on.rim, feel: W.feel[/[gm]/.test(x.on) ? 'drink' : x.on === 's' && new RegExp(W.poured, 'i').test(t) ? 'sauce' : new RegExp(W.cooked, 'i').test(t) ? 'cooked' : 'fresh'] }; return W.photo.replace(/\{(\w+)\}/g, (m, k) => part[k]); };

function photo() {
  const p = $('#pic', ed), k = D.mk, l = S.of(D.id), T = G.TONE[k && k.box ? k.tone : D.pic ? D.pic.tone : S.look({ id: D.id, n: '', ing: 1 }).ti] || G.TONE[7], has = D.shot || (l && !l.own), fit = k && k.box, chosen = D.shot && !(E.of(D.id) && E.of(D.id).shot === D.shot);
  p.innerHTML = '<div class="lens' + (fit ? ' fit' : '') + (k && k.busy ? ' wait' : '') + (D.bare && !fit ? ' bare' : '') + '"' + (fit ? ' tabindex="0" role="group" aria-label="Move the photo with the arrow keys, zoom with plus and minus"' : '') + ' style="--g:' + T[0] + ';--i:' + T[1] + '"><span class="ball"><canvas></canvas></span><canvas class="flat" width="432" height="432"></canvas></div>' +
    (k && k.busy ? '<p class="note" role="status">Making the photo. This takes about ten seconds.</p>' : fit ? '<p class="note" style="text-align:center">' + (k.clear === false ? 'I could not find the rim of the plate. ' : '') + 'Drag to move it, ' + (touch ? 'pinch' : 'scroll') + ' to zoom, until the whole plate is under the glass.</p><div class="acts"><button class="btn dark" type="button" data-e="take">Use this photo</button>' + (k.look ? '<button class="btn ghost" type="button" data-e="go">Another one</button>' : '') + '<button class="btn ghost" type="button" data-e="nomake">Cancel</button></div>'
      : '<div class="acts">' + (k ? '' : '<button class="btn ' + (has ? 'ghost' : 'dark') + '" type="button" data-e="make">' + (has ? 'New photo' : 'Make a photo') + '</button><button class="btn ghost" type="button" data-e="own">Use my own</button>') + (has && !k ? '<button class="btn ghost" type="button" data-e="bare">' + (D.bare ? 'Under the glass' : 'Without the glass') + '</button>' : '') + '</div>' + (D.shot && l && !k && S.of(D.id) && first.has(D.id) ? '<button class="link" type="button" data-e="plain">Back to the first photo</button>' : '')) +
    (k && k.look != null && !k.busy ? '<div class="mk"><label><span class="lab">What is on it</span><textarea class="in" name="look" rows="3" maxlength="700">' + v(k.look) + '</textarea></label><div class="chips" role="group" aria-label="Served on">' + ON.map(o => '<button class="chip" type="button" data-on="' + o + '" aria-pressed="' + (k.on === o) + '">' + esc(k.W.on[o].name) + '</button>').join('') + '</div>' + (k.say ? '<div class="say" style="margin:0">' + k.say + '</div>' : '') + (fit ? '' : '<div class="acts"><button class="btn dark" type="button" data-e="go">Make the photo</button><button class="btn ghost" type="button" data-e="nomake">Cancel</button></div>') + (info && info.maker ? '<p class="note">Free. About 95 photos a day.</p>' : '<p class="note">The free photo maker isn’t connected yet. <button class="link" type="button" data-e="link">Connect it</button> or <button class="link" type="button" data-e="words">copy the words</button> for another image maker and bring the picture back with “Use my own”.</p>') + '</div>' : '') + '<input type="file" id="file" accept="image/*" hidden>';
  const lens = $('.lens', p), ball = $('.ball canvas', lens), flat = $('.flat', lens); $('#file', p).onchange = e => { const x = e.target.files[0]; if (x) bring(x, null); };
  if (fit) return fitting(lens, ball, flat);
  if (D.pic) { G.photo(ball, D.pic.room); flat.getContext('2d').drawImage(D.pic.room, 0, 0, 432, 432); }
  else { const o = S.look({ id: D.shot || !E.shot(D.id) ? D.id : '', n: '', ing: 1 }), src = S.file(o, true); G.photo(ball, src); if (src && D.bare) { const i = new Image(); i.onload = () => flat.getContext('2d').drawImage(i, 0, 0, 432, 432); i.src = src; } }
}
const up = () => $('form', ed).scrollTo({ top: 0, behavior: 'smooth' });
async function openMaker() {
  let W; try { W = await WORDS(); } catch (e) { return toast('The photo maker could not be loaded. Check the connection.'); } if (!D) return;
  const x = D.look ? { look: D.look, on: D.on || 'p' } : W.looks.get(D.id) || drafted(D.m); D.mk = { W, look: x.look, on: x.on, seed: 0 }; photo(); const t = $('[name=look]', ed); if (t && !touch) t.focus({ preventScroll: true }); up();
}
/* The whole description, for an image maker somewhere else. */
async function copyWords() { try { await navigator.clipboard.writeText(sentence(D.mk.W, D.mk)); toast('Copied. Paste it into any image maker.'); } catch (e) { toast('This browser does not let me copy.'); } }
/* The sentences for what the photo maker can say. */
const SAYS = { limit: () => 'Today’s free photos are used up. There are new ones from ' + new Date(Math.ceil(Date.now() / 864e5) * 864e5).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' }) + '.', busy: () => 'The photo maker is busy. Try again in a minute.', offline: () => 'No internet. Try again when it is back.', declined: () => 'It would not draw this. Describe it in other words.', key: x => 'Cloudflare does not accept the account ID or the token' + (x.why ? ' (“' + esc(x.why) + '”)' : '') + '. Look at them again in Vercel.', setup: () => 'The photo maker isn’t set up yet.', code: () => 'The family code isn’t right any more.', down: x => 'The photo maker did not answer' + (x.why ? ' (“' + esc(x.why) + '”)' : '') + '. Try again in a moment.' }, saysOf = x => (SAYS[x.error] || SAYS.down)(x);
const ask = async (W, x, seed) => E.ask('photo', { method: 'POST', headers: { 'content-type': 'application/json', ...E.pack(code) }, body: JSON.stringify({ prompt: sentence(W, x), seed }) });
async function makeOne() {
  const k = D.mk, me = D; if (!k || !k.look.trim()) return toast('Say what is on the plate first.'); if (!info || info.door !== 'open' || !info.maker) return setup('maker'); k.seed = Math.floor(Math.random() * 1e9); Object.assign(k, { busy: true, box: null, say: '' }); photo(); up();
  const x = await ask(k.W, k, k.seed); if (D !== me || D.mk !== k) return; k.busy = false; if (!x.pic) { k.say = saysOf(x); return photo(); } bring(x.pic, k);
}
async function bring(blob, k) {
  const me = D; let pic; try { pic = await Photo.open(blob); } catch (e) { return toast('This picture could not be opened.'); } if (D !== me) return;
  const day = Photo.daylight(pic), b = day.box; pic = day.pic; D.mk = Object.assign(k || { look: null }, { pic, box: { x: b.x, y: b.y, r: b.r }, clear: b.clear }); D.mk.tone = Photo.tone(pic, D.mk.box); photo(); up();
}
/* The photo under the glass follows the finger. While it moves one sees it flat, then the glass comes back. */
function fitting(lens, ball, flat) {
  const k = D.mk, { pic, box } = k, on = new Map(), c = flat.getContext('2d'), most = Math.min(pic.width, pic.height) / 2 * 1.01; let t = 0; c.imageSmoothingQuality = 'medium';
  const hold = () => { box.r = Math.max(most * .16, Math.min(most, box.r)); const e = most * .01; box.x = Math.max(box.r - e, Math.min(pic.width - box.r + e, box.x)); box.y = Math.max(box.r - e, Math.min(pic.height - box.r + e, box.y)); };
  const flatly = () => { hold(); const s = 432 / (2 * box.r); c.clearRect(0, 0, 432, 432); c.drawImage(pic, (box.r - box.x) * s, (box.r - box.y) * s, pic.width * s, pic.height * s); }, glass = () => { k.tone = Photo.tone(pic, box); const T = G.TONE[k.tone]; lens.style.setProperty('--g', T[0]); lens.style.setProperty('--i', T[1]); return G.photo(ball, Photo.cut(pic, box, 432)); };
  const soon = ms => { clearTimeout(t); t = setTimeout(async () => { await glass(); lens.classList.remove('hold'); }, ms); }, moved = ms => { lens.classList.add('hold'); flatly(); soon(ms); }; flatly(); glass();
  lens.onpointerdown = e => { lens.setPointerCapture(e.pointerId); on.set(e.pointerId, [e.clientX, e.clientY]); clearTimeout(t); lens.classList.add('hold'); };
  lens.onpointermove = e => {
    const was = on.get(e.pointerId); if (!was) return; const now = [e.clientX, e.clientY], u = 2 * box.r / lens.clientWidth, z = [...on].find(x => x[0] !== e.pointerId); on.set(e.pointerId, now);
    if (z) { const far = p => Math.hypot(p[0] - z[1][0], p[1] - z[1][1]) || 1; box.r *= far(was) / far(now); box.x -= (now[0] - was[0]) * u / 2; box.y -= (now[1] - was[1]) * u / 2; } else { box.x -= (now[0] - was[0]) * u; box.y -= (now[1] - was[1]) * u; } flatly();
  };
  lens.onpointerup = lens.onpointercancel = e => { on.delete(e.pointerId); if (!on.size) soon(60); };
  lens.addEventListener('wheel', e => { e.preventDefault(); box.r *= Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0022); moved(220); }, { passive: false });
  lens.onkeydown = e => { const s = box.r * .04, go = { ArrowLeft: () => { box.x += s; }, ArrowRight: () => { box.x -= s; }, ArrowUp: () => { box.y += s; }, ArrowDown: () => { box.y -= s; }, '+': () => { box.r *= .95; }, '=': () => { box.r *= .95; }, '-': () => { box.r *= 1.05; } }[e.key]; if (go) { e.preventDefault(); go(); moved(260); } };
}
async function takeOne() {
  const k = D.mk, x = await Photo.files(k.pic, k.box); D.pic = Object.assign(x, { room: Photo.cut(k.pic, k.box, 640), tone: Number(x.shot.slice(-1)) }); D.shot = x.shot; if (k.look) { D.look = k.look.trim(); D.on = k.on; } else D.look = D.on = ''; D.mk = null; photo(); bar(); up();
}

/* Photos for all meals that have none, one after the other, for as long as today's free ones last. */
let job = null;
function run(what) {
  const el = $('.run'); if (el) el.remove(); if (job) return progress(); if (!what || what[0] !== 'shot' || !shown.length) return;
  $('#foot').insertAdjacentHTML('beforebegin', '<div class="run"><span>' + few(shown.length, 'meal') + ' without a photo</span><button class="btn dark" type="button">Make ' + (shown.length === 1 ? 'it' : 'them all') + '</button></div>'); $('.run .btn').onclick = makeAll;
}
function progress() { let el = $('.run'); if (!el) { $('#list').insertAdjacentHTML('beforeend', '<div class="run" role="status"><span></span><button class="btn ghost" type="button">Stop</button></div>'); el = $('.run'); $('.btn', el).onclick = () => { job.stop = true; $('span', el).textContent = 'Stopping…'; }; } if (!job.stop) $('span', el).textContent = 'Photo ' + (job.done + 1) + ' of ' + job.all + ' · ' + job.name; }
async function makeAll() {
  let W; try { W = await WORDS(); } catch (e) { return toast('The photo maker could not be loaded. Check the connection.'); } if (!info || info.door !== 'open' || !info.maker) return setup('maker'); if (job) return;
  const l = shown.filter(o => !o.shot).map(o => o.id), odd = []; job = { all: l.length, done: 0, name: '', stop: false }; let end = '';
  for (const id of l) {
    if (job.stop) break; const m = meal(id); if (!m || S.of(id)) { job.done++; continue; } job.name = m.name; const was = $('.run'); if (was && !$('.btn.ghost', was)) was.remove(); progress();
    const x = W.looks.get(id) || drafted(m); let y = null; for (let n = 0; n < 3; n++) { y = await ask(W, x, 7 + n); if (y.error !== 'busy') break; await wait(4000); } if (!y.pic) { end = saysOf(y); break; }
    try { const { pic, box: b } = Photo.daylight(await Photo.open(y.pic)), fl = await Photo.files(pic, b, id); if (!b.clear) odd.push(m.name); await change(id, Object.assign(clone(E.of(id)) || {}, { shot: fl.shot, look: x.look, on: x.on }), '', fl); } catch (e) { end = 'A photo could not be saved.'; break; } job.done++;
  }
  const n = job.done; job = null; look(all()); draw(true); toast(end || (n ? few(n, 'photo') + ' made' + (odd.length ? '. Look at ' + odd.slice(0, 3).join(', ') : '') : 'Stopped'));
}

/* ───────── Setting it up ───────── */
/* What the three steps are, which are done, and the place for the family code. */
function setup(which) {
  const on = info && info.door === 'open', set = info && info.door && info.door !== 'setup' && !info.none, store = !!(info && info.store), maker = !!(info && info.maker), li = (ok, i, title, text) => '<li class="' + (ok ? 'ok' : '') + '"><i>' + (ok ? '✓' : i) + '</i><div><b>' + title + '</b>' + text + '</div></li>';
  const err = info && info.error === 'store' ? info.why : sick && sick.why;
  dialog('<h2>' + (which === 'maker' && on ? 'The free photo maker' : on && store && maker ? 'Everything is set up' : 'Save for the whole family') + '</h2><p class="soft">' + (info && info.none ? 'This page was opened without its server, so changes stay on this device.' : on && store ? 'Changes made here are on every phone the next time the app opens.' : 'Until this is done, changes stay on this device. Nothing gets lost, they are sent later.') + '</p>' + (err ? '<div class="say">' + esc(err) + '</div>' : '') +
    '<ol class="todo">' + li(on, 1, 'Family code', on ? '<p>This device knows it.</p>' : (set ? '' : '<p>In Vercel, open the project, then Settings, Environment Variables. Add <code>PECKISH_CODE</code> with a code of at least 8 characters, and deploy again. It is the same one the chat uses.</p>') + '<form id="cf"><input class="in" id="ci" placeholder="Family code" aria-label="Family code" autocomplete="off" autocapitalize="none" spellcheck="false" value="' + v(code) + '"><button class="btn dark" type="submit">Connect</button></form><p id="cn">' + (info && info.door === 'code' && code ? 'This code isn’t right.' : '') + '</p>') +
    li(store, 2, 'A place to keep changes', store ? '<p>Connected.</p>' : '<p>In Vercel, open the project, then Storage, Create, Blob. Choose <b style="display:inline">Private</b>, connect it to the project and deploy again. The free plan is far more than this needs.</p>') +
    li(maker, 3, 'Free photo maker', maker ? '<p>Connected. About 95 photos a day.</p>' : '<p>At dash.cloudflare.com, make a free account. Open Workers AI, then Use REST API: copy the account ID and create a token. In Vercel, add them as <code>CLOUDFLARE_ACCOUNT_ID</code> and <code>CLOUDFLARE_API_TOKEN</code> and deploy again. On the free plan it can’t cost anything.</p>') + '</ol><p class="soft">Whoever knows the app’s address can see its meals, your changes and your photos. Only the family code can change them.</p><div class="acts"><button class="btn ghost" type="button" data-d="again">Check again</button><button class="btn ghost" type="button" data-d="close">Close</button></div>',
  d => { if (d !== 'again') return; meet().then(() => setup(which)); return false; });
  const cf = $('#cf', dlg); if (cf) cf.onsubmit = async e => { e.preventDefault(); const was = code; code = $('#ci', dlg).value.trim(); $('#cn', dlg).textContent = 'Checking…'; const x = await meet(); if (x.door === 'open') local.set('peckish.code', code); else if (x.door === 'code') { $('#cn', dlg).textContent = 'This code isn’t right.'; code = was; return; } setup(which); };
}
$('#state').onclick = () => { const o = info && info.door === 'open' && [...items.values()].find(x => x.clash); if (o) go(o.id); else setup(); };

/* ───────── */
look(all()); $('#tools').hidden = $('#new').hidden = $('#by').hidden = false; draw(); route(); meet();
window.Manage = { items, view, get open() { return D; } };
