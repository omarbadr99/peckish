/* What the family changed in the collection of meals: other numbers, words or photos, meals of their own, and meals taken out. The
   page to manage meals (manage/) makes these changes and the app shows them. The small server beside the app (api/meals.mjs) keeps
   them for every phone. Each device has a copy, so the app opens with them at once and without internet, and what couldn't be sent
   yet waits here. What one change looks like is written down in manage/meal.mjs. */
window.Edits = (() => {
  'use strict';
  const KEY = 'peckish.meals', HOME = new URL('.', document.baseURI).href, OWN = 'peckish own photos ' + HOME;   /* the same name as in sw.js */
  /* meals: what the server has, as of v. mine: changed on this device and not sent yet, { was: the time stamp it is based on, change,
     pic: its photo has to go too, their: the newer version somebody else saved in the meantime }. A change that is null undoes
     everything. */
  let had = { v: 0, meals: {}, mine: {} }; const read = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && x.meals && x.mine) had = x; } catch (e) {} }; read();
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(had)); return true; } catch (e) { return false; } }, has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const hear = new Set(), tell = () => hear.forEach(f => f()), pack = code => ({ 'x-peckish-code': encodeURIComponent(code) });
  window.addEventListener('storage', e => { if (e.key === KEY) { read(); tell(); } });

  /* As things stand on this device. */
  const of = id => (has(had.mine, id) ? had.mine[id].change : has(had.meals, id) ? had.meals[id] : null) || null, ids = () => [...new Set(Object.keys(had.meals).concat(Object.keys(had.mine)))];
  const sound = (r, id) => Array.isArray(r) && r.length === 20 && r[0] === id && Array.isArray(r[15]) && Array.isArray(r[16]);
  function merge(list, idOf, mine) { const there = new Set(list.map(idOf)), l = list.map(x => mine(idOf(x)) || x); for (const id of ids()) { const x = !there.has(id) && mine(id); if (x) l.push(x); } return l; }
  const rows = list => merge(list, r => r[0], id => { const e = of(id); return e && sound(e.row, id) ? e.row : null; }), recipes = list => merge(list, r => r.id, id => { const e = of(id); return e && e.own && e.own.id === id ? e.own : null; });

  /* A question to the server. With the family code it also says what is set up. */
  async function ask(where, o) {
    let r; try { r = await fetch(HOME + 'api/' + where, o); } catch (e) { return { error: 'offline' }; }
    const type = r.headers.get('content-type') || ''; if (r.ok && /^image\//.test(type)) return { pic: await r.blob() };
    let x = null; if (/json/.test(type)) { try { x = await r.json(); } catch (e) {} } return x && typeof x === 'object' ? Object.assign(x, r.ok || x.error ? {} : { error: 'down' }) : { error: r.status === 404 || r.status === 405 || r.ok ? 'no_server' : r.status === 413 ? 'too_big' : 'down' };
  }
  async function load(code) {
    const x = await (code == null ? ask('meals', { cache: 'no-cache' }) : ask('meals?door', { cache: 'no-store', headers: pack(code) }));
    /* Without the code the answer may be a minute old. It must not undo what this device has just saved. */
    if (!x.error && x.store && x.meals && (code != null || x.v >= (had.v || 0))) { const was = JSON.stringify(had.meals); had.v = x.v || 0; had.meals = x.meals; if (JSON.stringify(x.meals) !== was) { keep(); tell(); } } return x;
  }

  /* Changes made here. */
  function set(id, change, pic) { const m = has(had.mine, id) ? had.mine[id] : { was: has(had.meals, id) ? had.meals[id].at : 0 }; had.mine[id] = Object.assign(m, { change, no: (m.no || 0) + 1 }, pic ? { pic: 1 } : {}); const ok = keep(); tell(); return ok; }
  /* Two people changed the same meal. Either theirs stays, or this one is based on theirs and goes over it. */
  function settle(id, mine) { const m = had.mine[id]; if (!m || !m.their) return; if (mine) { m.was = m.their.at || 0; delete m.their; } else { if (m.their.at) had.meals[id] = m.their; else delete had.meals[id]; delete had.mine[id]; } keep(); tell(); }
  const shotUrl = (id, shot, small) => HOME + 'api/photo?id=' + id + '&v=' + shot.slice(0, -1) + (small ? '&s=1' : '');
  /* The photo of a change, kept on this device in both sizes, where sw.js finds it. */
  async function photo(id, shot, big, small) { const c = await caches.open(OWN); for (const [b, s] of [[big, 0], [small, 1]]) await c.put(shotUrl(id, shot, s), new Response(b, { headers: { 'content-type': b.type } })); }
  const text64 = b => new Promise((done, no) => { const f = new FileReader(); f.onload = () => done(String(f.result).split(',')[1]); f.onerror = no; f.readAsDataURL(b); });
  let busy = null;
  const send = code => busy || (busy = (async () => {
    const what = {}, no = {}; let lost = 0;
    for (const id of Object.keys(had.mine)) {
      const m = had.mine[id]; if (m.their) continue;
      if (m.pic && m.change && m.change.shot) {
        const c = await caches.open(OWN).catch(() => null), l = c ? await Promise.all([0, 1].map(s => c.match(shotUrl(id, m.change.shot, s)))) : [];
        if (l[0] && l[1]) { const [big, small] = await Promise.all(l.map(async r => text64(await r.blob()))), x = await ask('photo', { method: 'PUT', headers: Object.assign({ 'content-type': 'application/json' }, pack(code)), body: JSON.stringify({ id, v: m.change.shot.slice(0, -1), big, small }) }); if (x.error) return x; } else lost++;
        if (had.mine[id] && m.no === had.mine[id].no) delete had.mine[id].pic;
      }
      what[id] = { was: m.was, change: m.change }; no[id] = m.no;
    }
    if (!Object.keys(what).length) return { saved: {}, clash: {} };
    const x = await ask('meals', { method: 'PUT', headers: Object.assign({ 'content-type': 'application/json' }, pack(code)), body: JSON.stringify({ changes: what }) }); if (x.error) return x;
    had.v = Math.max(had.v || 0, x.v || 0);
    for (const id in x.saved) {
      if (what[id].change) had.meals[id] = Object.assign({}, what[id].change, { at: x.saved[id] }); else delete had.meals[id];
      /* Changed again while it was on its way: then that still has to go. */
      if (had.mine[id]) { if (had.mine[id].no === no[id]) delete had.mine[id]; else had.mine[id].was = x.saved[id]; }
    }
    for (const id in x.clash) if (had.mine[id]) had.mine[id].their = x.clash[id] || {};
    keep(); tell(); return Object.assign(x, { lost });
  })().finally(() => { busy = null; }));

  return { of, ids, rows, recipes, off: id => { const e = of(id); return !!(e && e.off); }, shot: id => { const e = of(id); return (e && e.shot) || ''; }, shotUrl, load, ask, pack, set, settle, photo, send, waiting: () => Object.keys(had.mine), mine: id => (has(had.mine, id) ? had.mine[id] : null), theirs: id => (has(had.meals, id) ? had.meals[id] : null), hear: f => hear.add(f), HOME };
})();
