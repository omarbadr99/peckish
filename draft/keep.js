/* Peckish, where the log is kept inside Claude.
   There, what a page saves on the device can be cleared at any time, and it stays on that one device. So once someone has started
   their own log, it is also kept in the page's database, in the part that only that person can read: one document per day and one
   for the settings. The sample days are never written there.

   Every device works on its own copy. When two copies meet they are put together piece by piece (a food, a message, a person's
   settings): the newest version of each wins, and what was removed stays removed. So the order in which devices come online
   doesn't matter, and neither does how long one was away.
   u on a piece is when it last changed. rm on a day remembers what was removed, and when. cut on the whole log is when it was last
   emptied. Without the database everything goes on as before, saved on the device alone. */
window.Keep = app => {
  const LIVE = 70;                       /* days that are followed live; older ones are fetched once per device */
  const from = app.addDays(app.today(), -LIVE), M = app.members, SLOTS = app.slots;
  const clone = x => JSON.parse(JSON.stringify(x));
  /* The same content always gives the same text, whatever order it was put together in. */
  const canon = x => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((o, y) => { o[y] = v[y]; return o; }, {}) : v));

  /* ── The pieces of a day ── */
  /* Photos stay on the device they were taken with. Elsewhere the message says that there was one. */
  const lean = x => { if (!x.img && !x.imgs) return x; const o = Object.assign({}, x, { pic: x.imgs ? x.imgs.length : 1 }); delete o.img; delete o.imgs; return o; };
  const text = x => canon(Object.assign({}, lean(x), { u: undefined }));
  const age = x => x.u || 0;
  /* A meal nobody has touched yet comes from the plan, which every device works out in the same way. */
  const fromPlan = x => x.st === 'planned' && !x.via && !x.u;
  const keyOf = x => (x.role ? x.role[0] + ':' + (x.at || x.text) : null);
  function pieces(day) {
    const o = new Map(); M.forEach(m => ((day.e && day.e[m]) || []).forEach(x => o.set(m + ':' + x.id, x)));
    (day.chat || []).forEach(x => o.set(keyOf(x), x)); return o;
  }
  const newer = (a, b) => (age(b) > age(a) || (age(b) === age(a) && text(b) > text(a)) ? b : a);
  const byTime = (a, b) => (a.at || 0) - (b.at || 0) || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || (a.id < b.id ? -1 : 1);
  const byTalk = (a, b) => (a.at || 0) - (b.at || 0) || (a.role === b.role ? 0 : a.role === 'user' ? -1 : 1);

  /* ── Noticing changes ──
     raw is every day as it was last saved. Whatever differs from that has changed since, and gets the time. */
  let raw = {}, rawM = {};
  function learn() {
    const S = app.state(); raw = {}; rawM = {};
    Object.keys(S.days).forEach(iso => { raw[iso] = JSON.stringify(S.days[iso]); }); M.forEach(m => { rawM[m] = JSON.stringify(S.members[m]); });
  }
  function stamp() {
    const S = app.state(), now = Date.now(), after = (...t) => Math.max(now, ...t.map(x => (x || 0) + 1));
    Object.keys(S.days).forEach(iso => {
      const day = S.days[iso]; if (JSON.stringify(day) === raw[iso]) return;
      const was = pieces(raw[iso] ? JSON.parse(raw[iso]) : {}), is = pieces(day), rm = day.rm || {};
      is.forEach((x, k) => {
        const old = was.get(k); if (old ? text(old) === text(x) : fromPlan(x) && !rm[k]) { if (old && age(old) > age(x)) x.u = old.u; return; }
        x.u = after(old && old.u, x.u, rm[k]); delete rm[k];
      });
      was.forEach((x, k) => { if (!is.has(k)) rm[k] = after(x.u); });
      if (Object.keys(rm).length) day.rm = rm; else delete day.rm;
      raw[iso] = JSON.stringify(day); dirty.add(iso); if (iso < from) delete S.old;   /* compared again at the next start, in case it isn't written before */
    });
    M.forEach(m => {
      const x = S.members[m]; if (JSON.stringify(x) === rawM[m]) return; const old = JSON.parse(rawM[m] || '{}');
      if (text(old) !== text(x)) { x.u = after(old.u, x.u); dirty.add('profile'); } rawM[m] = JSON.stringify(x);
    });
  }

  /* ── Documents ── */
  const own = () => app.state().sample === false;
  function docFrom(iso, day) {
    if (!day) return null;
    const o = { d: iso, e: {}, chat: (day.chat || []).map(lean).sort(byTalk) }; let real = o.chat.length > 0;
    M.forEach(m => { o.e[m] = (day.e[m] || []).slice().sort(byTime); if (o.e[m].some(x => !fromPlan(x))) real = true; });
    if (day.rm && Object.keys(day.rm).length) { o.rm = day.rm; real = true; } if (day.pl) o.pl = 1;
    if (!real) return null;
    const c = clone(o); while (c.chat.length > 2 && JSON.stringify(c).length > 2e5) c.chat.splice(0, 2);   /* a document holds 256 KiB */
    return c;
  }
  const docOf = iso => docFrom(iso, app.state().days[iso]);
  const profileFrom = S => clone({ v: 1, me: S.me, cut: S.cut || 0, members: S.members });
  const docFor = name => (name === 'profile' ? profileFrom(app.state()) : docOf(name));
  /* What a document says, as a text to compare. Which phone belongs to whom is each device's own business. */
  const mark = (name, doc) => (doc ? canon(name === 'profile' ? Object.assign({}, doc, { me: undefined }) : doc) : null);
  const markOf = name => mark(name, docFor(name));
  /* What comes from the database is checked like anything from outside. */
  const fine = v => (Number.isFinite(v) ? v : 0), list = v => (Array.isArray(v) ? v : []);
  function readDay(d) {
    const o = { e: {}, chat: list(d.chat).filter(x => x && /^(user|assistant)$/.test(x.role) && typeof x.text === 'string').map(clone), rm: {} };
    M.forEach(m => {
      o.e[m] = list(d.e && d.e[m]).filter(x => x && typeof x.id === 'string' && typeof x.n === 'string' && SLOTS.includes(x.slot) && /^(eaten|planned|skipped)$/.test(x.st)).map(clone);
      o.e[m].forEach(x => app.sums.forEach(s => { x[s] = fine(x[s]); }));
    });
    Object.keys(d.rm || {}).forEach(k => { if (Number.isFinite(d.rm[k])) o.rm[k] = d.rm[k]; }); if (d.pl) o.pl = 1;
    return o;
  }
  const readProfile = d => (d && d.v === 1 && d.members && M.every(m => d.members[m] && typeof d.members[m].name === 'string' && Array.isArray(d.members[m].prefs)) ? clone(d) : null);

  /* ── Putting two copies together ── */
  const alive = (x, k, rm, cut) => !(rm[k] >= age(x)) && !(cut && age(x) <= cut && !fromPlan(x));
  function joinDay(iso, d) {
    const S = app.state(), cut = S.cut || 0, day = S.days[iso] = S.days[iso] || { e: {}, chat: [] }, before = markOf(iso), theirs = mark(iso, docFrom(iso, d));
    const rm = Object.assign({}, day.rm); Object.keys(d.rm).forEach(k => { rm[k] = Math.max(rm[k] || 0, d.rm[k]); });
    const both = (a, b, key) => {
      const o = new Map(a.map(x => [key(x), x]));
      b.forEach(x => {
        const k = key(x), l = o.get(k), w = l ? newer(l, x) : x; if (w !== l && l) { if (l.img) w.img = l.img; if (l.imgs) w.imgs = l.imgs; } o.set(k, w);
      });
      return [...o].filter(([k, x]) => { const ok = alive(x, k, rm, cut); if (ok) delete rm[k]; return ok; }).map(x => x[1]);
    };
    M.forEach(m => { day.e[m] = both(day.e[m] || [], d.e[m], x => m + ':' + x.id).sort(byTime); });
    day.chat = both(day.chat || [], d.chat, keyOf).sort(byTalk);
    if (Object.keys(rm).length) day.rm = rm; else delete day.rm; if (d.pl) day.pl = 1;
    raw[iso] = JSON.stringify(day);
    const after = markOf(iso); if (after !== theirs) dirty.add(iso);   /* something here that they don't have yet */
    return after !== before;
  }
  function joinProfile(d, whole) {
    const S = app.state(), before = markOf('profile');
    M.forEach(m => { const a = S.members[m], b = d.members[m]; S.members[m] = whole ? b : newer(a, b); rawM[m] = JSON.stringify(S.members[m]); });
    if (whole && S.members[d.me] && !S.members[d.me].baby) { S.me = d.me; S.scope = d.me; }
    if ((d.cut || 0) > (S.cut || 0)) { S.cut = d.cut; Object.keys(S.days).forEach(iso => joinDay(iso, readDay({}))); }
    const after = markOf('profile'); if (after !== mark('profile', profileFrom(d))) dirty.add('profile');
    return after !== before;
  }

  /* ── The database ── */
  let state = 'asking', profRef = null, days = null, profThere = null, profKnown = false, daysKnown = false, begun = false;
  const there = {}, dirty = new Set(), inbox = new Map(), stops = [];   /* there: what every document in the database says */
  let told, firstDone; const first = new Promise(r => { firstDone = r; });
  const known = () => { if (state === 'off' || (profKnown && (!profThere || daysKnown))) firstDone(); };
  const off = () => { state = 'off'; clearTimeout(timer); stops.splice(0).forEach(x => { try { x(); } catch (e) {} }); known(); app.changed(false); };

  function meet() {
    if (state === 'off' || app.busy()) return;
    const S = app.state(); let news = false;
    if (S.sample !== false) {
      /* Only the sample is on this device. If the person has a log, it takes the sample's place, with whatever was logged here since. */
      if (!profThere || !daysKnown) return known();
      app.adopt(); learn(); dirty.clear(); joinProfile(profThere, true); news = true;
    } else if (profThere) news = joinProfile(profThere, !S.kept);   /* a log begun here before the kept one was found takes over its settings */
    inbox.forEach((d, iso) => { if (joinDay(iso, d)) news = true; }); inbox.clear();
    if (news) app.changed(true);
    begin(); known();
  }
  /* Both answers are in, and there is a log of their own: from here on, what is different here is written there. */
  function begin() {
    if (state === 'off' || !own() || !profKnown || !daysKnown) return;
    const S = app.state();
    if (!begun) {
      begun = true; state = 'on';
      if (!profThere) { delete S.old; M.forEach(m => { S.members[m].u = S.members[m].u || Date.now(); rawM[m] = JSON.stringify(S.members[m]); }); }
      S.kept = 1; dirty.add('profile'); Object.keys(S.days).forEach(iso => { if (iso >= from) dirty.add(iso); });
      /* old: the last day this device was in step. After a long time away, or the first time, the older days are fetched as well. */
      if (!S.old || S.old < app.addDays(app.today(), 14 - LIVE)) fetchOld(); else S.old = app.today();
      app.keep(); app.changed(false);
    }
    soon();
  }
  async function fetchOld() {
    try {
      const got = await days.where('d', '<', from).orderBy('d', 'desc').limit(1000).get();
      if (got.metadata.fromCache) return;
      got.docs.forEach(x => { if (app.isDay(x.id)) take(x.id, x.data()); });
      const S = app.state(); Object.keys(S.days).forEach(iso => { if (iso < from) { if (!(iso in there)) there[iso] = null; dirty.add(iso); } });
      S.old = app.today(); app.keep(); meet(); soon();
    } catch (e) { /* next time */ }
  }
  function take(iso, d) { const day = readDay(d); there[iso] = mark(iso, docFrom(iso, day)); inbox.set(iso, day); }
  let timer = 0, writing = false, wait = 700;
  function soon(ms) { if (state !== 'on' || writing || !dirty.size) return; clearTimeout(timer); timer = setTimeout(flush, ms || wait); }
  async function flush() {
    if (writing || state !== 'on' || !own()) return; writing = true; let again = 0;
    try {
      while (dirty.size && state === 'on') {
        const name = dirty.has('profile') ? 'profile' : dirty.values().next().value, ref = name === 'profile' ? profRef : days.doc(name); dirty.delete(name);
        try {
          /* An old day that changed: first see what is there. */
          if (name !== 'profile' && name < from && !(name in there)) {
            const s = await ref.get(); if (app.busy()) { dirty.add(name); again = 1500; break; }
            there[name] = null; if (s.exists) { take(name, s.data()); meet(); }
          }
          const doc = docFor(name), t = mark(name, doc); if (t === (there[name] || null)) continue;
          if (doc) await ref.set(doc); else await ref.delete(); there[name] = t; wait = 700; told = false;
        } catch (e) {
          dirty.add(name); if (name in there) there[name] = '?'; const code = e && e.code;
          if (/^(revoked|not_granted|capability_disabled|capability_removed|invalid_argument)$/.test(code)) { off(); break; }
          if (code === 'quota_exceeded' && !told) { told = true; app.say("Your log is full, so the newest changes are on this device only"); }
          again = wait = Math.min(60000, Math.max(2000, wait * 2) * (0.8 + Math.random() * 0.4)); break;
        }
      }
    } finally { writing = false; if (dirty.size && state === 'on') soon(again); }
  }
  async function listen() {
    let db = null, user = null, id = null;
    try { [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); id = db && user ? await user.id() : null; } catch (e) {}
    if (!id) return off();
    try { profRef = db.doc('data/users/' + id + '/profile'); days = db.doc('data/users/' + id + '/log').collection('days'); } catch (e) { return off(); }
    let tries = 0;
    const follow = (what, next) => stops.push(what.onSnapshot(s => { tries = 0; next(s); }, e => { if (e && e.code === 'unavailable' && tries++ < 5) setTimeout(() => { if (state !== 'off') follow(what, next); }, 4000 * tries); else off(); }));
    follow(profRef, s => {
      const d = s.exists ? readProfile(s.data()) : null; if (s.exists && !d) return off();   /* written by a version this one doesn't know: leave it alone */
      if (s.metadata.hasPendingWrites) return;   /* our own, on its way */
      there.profile = d ? mark('profile', profileFrom(d)) : null; profThere = d; if (!s.metadata.fromCache) profKnown = true;
      meet();
    });
    follow(days.where('d', '>=', from), s => {
      s.docChanges().forEach(c => { if (!app.isDay(c.doc.id) || c.doc.metadata.hasPendingWrites) return; if (c.type === 'removed') there[c.doc.id] = null; else take(c.doc.id, c.doc.data()); });
      if (!s.metadata.fromCache) daysKnown = true; meet();
    });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  learn(); listen();
  return {
    learn, stamp, first,
    /* After every save: write what changed, and take in what arrived while the assistant was answering. */
    saved: () => { if (begun) soon(); else begin(); },
    idle: () => meet(),
    /* The log was emptied. On every device, when this one has seen the kept log; otherwise only what is here. */
    emptied: () => { const S = app.state(); if (S.kept) { S.cut = Date.now(); dirty.add('profile'); Object.keys(raw).forEach(iso => dirty.add(iso)); } learn(); },
    on: () => state === 'on' && begun,
  };
};
