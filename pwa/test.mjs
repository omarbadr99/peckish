// Checks the installed app from the outside, in Chromium at phone size. Every group has its own server and its own browser
// profile, and a few run side by side. Usage: node pwa/test.mjs [group …]   (needs Playwright with Chromium)
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { pretend } from './store.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const here = path.dirname(fileURLToPath(import.meta.url)), app = path.join(here, '..', 'draft'), KEY = 'peckish.draft.v1';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const results = [];
const wait = ms => new Promise(r => setTimeout(r, ms));

/* A plain web host for a folder, under any path, that can be switched off or made to fail. */
async function host(root, at = '/') {
  const h = { log: [], fail: new Set(), port: 0 };
  const answer = async (q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]); h.log.push(q.url);
    /* The app's own server, when a group plays it: h.api(question, family code) gives back a status and the lines of the answer. */
    if (q.method === 'POST' && u === at + 'api/chat' && h.api) { let s = ''; for await (const x of q) s += x; const [status, lines, cut] = await h.api(JSON.parse(s), decodeURIComponent(q.headers['x-peckish-code'])); r.writeHead(status, { 'content-type': 'application/x-ndjson' }); for (const l of lines) { r.write(JSON.stringify(l) + '\n'); await wait(30); } return cut ? q.socket.destroy() : r.end(); }
    /* Changed meals and their photos: h.meals(request, body, address) answers when a group plays that server, otherwise nothing is set up. */
    if (u === at + 'api/meals' || u === at + 'api/photo') { let s = ''; for await (const x of q) s += x; const a = h.meals ? await h.meals(q, s && JSON.parse(s), new URL(q.url, h.url)) : [200, { meals: {}, store: 0 }]; r.writeHead(a[0], { 'content-type': a[2] || 'application/json', 'cache-control': 'no-store' }); return r.end(a[2] ? a[1] : JSON.stringify(a[1])); }
    if (!u.startsWith(at)) { r.writeHead(404); return r.end(); }
    let f = u.slice(at.length) || 'index.html'; if (f.endsWith('/')) f += 'index.html';
    if (f === 'index.html' && u.endsWith('index.html')) { r.writeHead(301, { location: at }); return r.end(); }   // what several hosts do
    if (h.fail.has(f)) { r.writeHead(500); return r.end('no'); }
    f = path.join(root, f); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404, { 'content-type': 'text/html' }); return r.end('<h1>Not here</h1>'); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); r.end(fs.readFileSync(f));
  };
  h.start = () => new Promise(res => { h.srv = http.createServer(answer).listen(h.port, () => { h.port = h.srv.address().port; h.url = 'http://localhost:' + h.port + at; res(); }); });
  h.stop = () => new Promise(res => { h.srv.closeAllConnections(); h.srv.close(res); });
  await h.start(); return h;
}
const phone = o => Object.assign({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, o);
/* Anything a page complains about, or asks from another address, is a failure of its group. */
function listen(ctx, g) {
  ctx.setDefaultTimeout(8000);
  ctx.on('page', p => {
    p.on('pageerror', e => g.noise.push('page error: ' + e.message));
    p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GL Driver Message|CONTEXT_LOST/.test(m.text())) g.noise.push('console: ' + m.text()); });
    p.on('request', r => { const u = new URL(r.url()); if (!['localhost', ''].includes(u.hostname)) g.noise.push('outside request: ' + r.url()); });
  });
}
/* A finger on the glass: goes along these points, then lets go, or is interrupted. */
async function finger(p, pts, ms = 160, end = 'touchEnd') {
  const cdp = await p.context().newCDPSession(p), send = (type, a) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: a ? [{ x: a[0], y: a[1], id: 1, radiusX: 8, radiusY: 8, force: 1 }] : [] }), n = Math.max(3, Math.round(ms / 16));
  await send('touchStart', pts[0]); for (let i = 1; i <= n; i++) { const [a, z] = pts, f = i / n; await send('touchMove', [a[0] + (z[0] - a[0]) * f, a[1] + (z[1] - a[1]) * f]); await wait(ms / n); } await send(end); await cdp.detach();
}
const kept = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
const ready = p => p.evaluate(async () => { await navigator.serviceWorker.ready; for (let i = 0; i < 100 && !navigator.serviceWorker.controller; i++) await new Promise(r => setTimeout(r, 30)); return !!navigator.serviceWorker.controller; });
const text = (p, s) => p.locator(s).first().innerText();
const shown = (p, s) => p.locator(s).first().isVisible();
const come = p => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
/* Inside Claude, played by a stand-in. window.play is what the assistant does with a message, and window.asked counts them. With a
   store there is an account too: its documents live in the test, and every page is told when one changes. */
function claude({ store }) {
  window.asked = 0;
  const sample = async (input, o) => { window.asked++; const tools = Object.fromEntries(o.tools.map(t => [t.name, i => t.execute(i)])), day = JSON.parse(input[input.length - 1].content.split('typed by anyone)\n')[1].split('\n\n')[0]); window.got = { input, tools: Object.keys(tools), images: (o.images || []).length }; return window.play ? window.play(tools, day) : { text: 'Hello.' }; };
  sample.limits = async () => ({ images: { maxCount: 4 }, tools: { maxCount: 16 } });
  const on = []; let docs = null; const shot = (path, d) => ({ id: path.split('/').pop(), exists: !!d, data: () => d, metadata: { fromCache: false, hasPendingWrites: false } });
  const tell = l => {
    if (!docs) return; if (l.path) { const t = JSON.stringify(docs[l.path] || null); if (t !== l.was) { l.was = t; l.next(shot(l.path, docs[l.path])); } return; }
    const now = Object.keys(docs).filter(k => k.startsWith(l.col + '/') && docs[k].d >= l.from), ch = []; now.forEach(k => { const t = JSON.stringify(docs[k]); if (l.seen[k] !== t) { l.seen[k] = t; ch.push({ type: 'modified', doc: shot(k, docs[k]) }); } });
    Object.keys(l.seen).forEach(k => { if (!now.includes(k)) { delete l.seen[k]; ch.push({ type: 'removed', doc: shot(k, null) }); } }); if (ch.length || !l.said) { l.said = 1; l.next({ docs: now.map(k => shot(k, docs[k])), docChanges: () => ch, metadata: { fromCache: false } }); }
  };
  window.news = d => { docs = d; on.forEach(tell); }; const listen = l => { on.push(l); if (docs) tell(l); else window.account('read').then(d => { if (d) window.news(d); }); return () => on.splice(on.indexOf(l), 1); };
  const doc = path => ({ path, get: async () => { const d = await window.account('read'); return shot(path, d[path]); }, set: d => window.account('set', path, d), delete: () => window.account('set', path, null), onSnapshot: next => listen({ path, next }), collection: c => col(path + '/' + c) });
  const col = path => ({ doc: id => doc(path + '/' + id), where: (f, op, v) => ({ onSnapshot: next => listen({ col: path, from: v, seen: {}, next }), orderBy() { return this; }, limit() { return this; }, get: async () => { const d = await window.account('read'); return { metadata: { fromCache: false }, docs: Object.keys(d).filter(k => k.startsWith(path + '/') && d[k].d < v).map(k => shot(k, d[k])) }; } }) });
  window.claude = { use: async x => (x === 'sample' ? sample : !store ? null : x === 'db' ? { doc, collection: col } : x === 'user' ? { id: async () => 'u_test' } : null) };
}
const wipe = [];
const copy = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'peckish-')); wipe.push(d); fs.cpSync(app, d, { recursive: true }); return d; };
const build = d => execFileSync(process.execPath, [path.join(here, 'build.mjs'), d]);

const groups = {
  /* The files themselves */
  async files(ok) {
    let current = true; try { execFileSync(process.execPath, [path.join(here, 'build.mjs'), '--check'], { stdio: 'ignore' }); } catch (e) { current = false; }
    ok('the file list in sw.js is up to date', current);
    const m = JSON.parse(fs.readFileSync(path.join(app, 'manifest.webmanifest'), 'utf8'));
    const size = f => { const b = fs.readFileSync(path.join(app, f)); return b.readUInt32BE(16) + 'x' + b.readUInt32BE(20); };
    ok('every icon exists at the size it claims', m.icons.concat(m.shortcuts.flatMap(s => s.icons)).every(i => size(i.src) === i.sizes) && size('icons/apple-touch-icon.png') === '180x180');
    ok('addresses are relative, so the app works in any folder', [m.start_url, m.scope, ...m.shortcuts.map(s => s.url)].every(u => u.startsWith('./')));
    const list = fs.readFileSync(path.join(app, 'sw.js'), 'utf8').match(/const FILES = \{[^}]*\}/)[0], own = [...list.matchAll(/'([^']+)': '/g)].map(x => x[1]);
    ok('what runs on the server is not sent to phones, and holds no key', own.length > 14 && !own.some(f => /^(?:api|manage|photos)\/|package|vercel/.test(f)) && !['api/chat.mjs', 'ai.js', 'app.js', 'vercel.json', 'package.json'].some(f => /sk-ant-/.test(fs.readFileSync(path.join(app, f), 'utf8'))));
    const outside = own.map(f => (f === './' ? 'index.html' : f)).filter(f => /\.(?:js|html)$/.test(f)).concat('sw.js').flatMap(f => (fs.readFileSync(path.join(app, f), 'utf8').match(/https?:\/\/[^\s"'`)]+/g) || []).map(u => f + ' ' + u));
    ok('nothing in the app points to another address', !outside.length, outside.join(', '));
  },

  /* What the browser needs to offer an install, and our own card */
  async install(ok, g) {
    const h = await host(app), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'peckish-')); wipe.push(dir);
    const c = await chromium.launchPersistentContext(dir, phone()); listen(c, g);
    const p = await c.newPage(); await p.goto(h.url); ok('the page is taken over by its worker on the first visit', await ready(p));
    const cdp = await c.newCDPSession(p), man = await cdp.send('Page.getAppManifest'), inst = await cdp.send('Page.getInstallabilityErrors');
    ok('the browser reads the manifest without complaints', man.data && !man.errors.length, JSON.stringify(man.errors));
    ok('the browser calls the app installable', !inst.installabilityErrors.length, JSON.stringify(inst.installabilityErrors));
    ok('no card before the browser can install', !(await shown(p, '#inst')));
    await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.asked = 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); window.stopped = e.defaultPrevented; });
    await p.waitForTimeout(300); ok('the card appears when it can', await shown(p, '#inst') && (await text(p, '#instGo')) === 'Install' && await p.evaluate(() => window.stopped));
    await p.tap('#instGo'); await p.waitForTimeout(500); ok('its button opens the browser\'s own question, then the card goes', await p.evaluate(() => window.asked === 1) && !(await shown(p, '#inst')));
    await c.close();
    const b = await chromium.launch(), i = await b.newContext(phone({ userAgent: IPHONE })); listen(i, g);
    const q = await i.newPage(); await q.goto(h.url); await q.waitForSelector('#inst.on'); await q.tap('#instGo'); await q.waitForTimeout(500);
    ok('an iPhone gets the steps instead', (await text(q, '#sheet')).includes('Add to Home Screen')); await q.keyboard.press('Escape'); await q.waitForTimeout(500);
    await q.tap('#instNo'); await q.waitForTimeout(300); await q.reload(); await q.waitForTimeout(1900); ok('"Not now" is remembered', !(await shown(q, '#inst')));
    const s = await b.newContext(phone({ userAgent: IPHONE })); listen(s, g); await s.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); });
    const r = await s.newPage(); await r.goto(h.url); await r.waitForTimeout(1900); await r.tap('#openSettings'); ok('the installed app never asks to be installed', !(await shown(r, '#inst')) && !(await r.locator('#setInstall').count()));
    await b.close(); await h.stop();
  },

  /* No internet at all: the web host is switched off. In a subfolder, like a project page on a shared address. */
  async offline(ok, g) {
    const h = await host(app, '/some/where/peckish/'), b = await chromium.launch(), c = await b.newContext(phone()); listen(c, g);
    const p = await c.newPage(); await p.goto(h.url); await ready(p); await h.stop();
    await p.reload(); await p.evaluate(() => document.fonts.ready);
    ok('opens again with the web host switched off', (await text(p, '#whoName')) === 'Omar' && await p.evaluate(() => document.querySelector('#bigDish canvas').width > 0));
    ok('with its own font', await p.evaluate(() => [...document.fonts].some(f => f.status === 'loaded') && document.fonts.check('500 16px Geist')));
    await p.tap('[data-tab=book]'); await p.waitForTimeout(400); ok('with every recipe', Number((await text(p, '#rn')).replace(/\D/g, '')) > 1000);
    const seen = await p.evaluate(async () => { const c = await caches.open((await caches.keys()).find(k => k.startsWith('peckish photos '))), l = (await c.keys()).map(r => r.url); return Promise.all(l.map(u => { const i = new Image(); i.src = u; return i.decode().then(() => i.naturalWidth > 0, () => false); })); }); ok('and every photo that was shown before', seen.length > 0 && seen.every(Boolean), String(seen.length));
    const was = (await kept(p)).days; await p.tap('[data-tab=home]'); await p.tap('[data-log]'); await p.waitForTimeout(200);
    ok('and still logs', JSON.stringify((await kept(p)).days) !== JSON.stringify(was));
    const q = await c.newPage(); await q.goto(h.url + '?go=calendar'); ok('a shortcut works offline, and cleans its address', (await text(q, '.pagehead h2')).length > 4 && q.url() === h.url);
    const r = await c.newPage(); await r.goto(h.url + 'index.html'); ok('so does index.html', (await text(r, '#whoName')) === 'Omar'); await wait(1000);
    /* It still asks whether somebody changed a meal. That question gets no answer, and the browser notes it down. */
    ok('and what couldn’t be asked doesn’t trouble anybody', g.noise.every(x => /ERR_(?:CONNECTION_REFUSED|FAILED)/.test(x)), g.noise.join(' | ')); g.noise.length = 0; await b.close();
  },

  /* A newer version arrives */
  async update(ok, g) {
    const dir = copy(), h = await host(dir), b = await chromium.launch(), c = await b.newContext(phone()); listen(c, g);
    const p = await c.newPage(); await p.goto(h.url); await ready(p); await p.tap('[data-log]'); await p.waitForTimeout(100); const was = await kept(p);
    const change = n => { fs.writeFileSync(path.join(dir, 'data.js'), fs.readFileSync(path.join(app, 'data.js'), 'utf8') + '\nwindow.VERSION = ' + n + ';\n'); build(dir); };
    change(2); h.fail.add('data.js'); h.log.length = 0; const n = g.noise.length;
    await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); await new Promise(s => setTimeout(s, 500)); });
    ok('half an update is never used', h.log.some(u => u.startsWith('/data.js')) && await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !r.waiting && !!r.active; }) && (await p.locator('#toastText').textContent()) !== 'A new version is ready'); g.noise.length = n;
    h.fail.clear(); h.log.length = 0; await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
    await p.waitForFunction(() => document.querySelector('#toastText').textContent === 'A new version is ready' && document.querySelector('#toast.on'), null, { timeout: 5000 });
    ok('a new version is announced', true); ok('only the changed file was fetched', h.log.filter(u => !u.startsWith('/sw.js')).every(u => u.startsWith('/data.js')) && h.log.some(u => u.startsWith('/data.js')), h.log.join(' '));
    ok('the open app stays as it was until then', await p.evaluate(() => window.VERSION === undefined));
    await p.evaluate(() => { document.querySelector('#say').value = 'half a sentence'; }); await Promise.all([p.waitForNavigation(), p.tap('#toastBtn')]); await p.waitForTimeout(300);
    ok('"Update" switches to it', await p.evaluate(() => window.VERSION === 2)); ok('the log and an unsent message survive', JSON.stringify((await kept(p)).days) === JSON.stringify(was.days) && await p.evaluate(() => document.querySelector('#say').value === 'half a sentence'));
    ok('old files are cleared', await p.evaluate(async () => { const k = (await caches.keys()).filter(x => /^peckish http/.test(x)), c = await caches.open(k[0]), u = (await c.keys()).map(r => r.url); return k.length === 1 && u.filter(x => x.includes('/data.js')).length === 1; }));
    change(3); await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); await new Promise(s => { const t = setInterval(() => { if (r.waiting) { clearInterval(t); s(); } }, 50); }); });
    await p.close(); await wait(300); const q = await c.newPage(); await q.goto(h.url); ok('without "Update", the next start uses it', await q.evaluate(() => window.VERSION === 3));
    await b.close(); await h.stop();
  },

  /* Days go by */
  async days(ok, g) {
    const h = await host(app), b = await chromium.launch();
    await Promise.all(['Asia/Dubai', 'America/Los_Angeles', 'Europe/London'].map(async timezoneId => {
      const c = await b.newContext(phone({ timezoneId })); listen(c, g); const p = await c.newPage(), day = async d => p.clock.setFixedTime(new Date(d));
      await p.clock.install({ time: new Date('2026-12-28T12:00:00Z') }); await p.goto(h.url); await p.tap('[data-log]'); await p.waitForTimeout(150);
      const first = await kept(p); let fine = true, plan = true;
      for (const d of ['2026-12-29T12:00:00Z', '2026-12-30T12:00:00Z', '2027-01-09T12:00:00Z', '2027-03-14T18:00:00Z', '2027-03-28T12:00:00Z', '2028-02-29T12:00:00Z']) {
        await day(d); await p.reload(); await p.waitForTimeout(150); const s = await kept(p), iso = await p.evaluate(() => { const d = new Date(); return [d, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)].map(x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0')); });
        /* The plan for the day after the first one may be used up, never changed: everything logged before must be the same. */
        fine = fine && Object.keys(first.days).every(k => JSON.stringify(first.days[k].e) === JSON.stringify(s.days[k].e)); plan = plan && iso.every(i => ['omar', 'ruba', 'rhea'].every(m => ['b', 'l', 'd'].every(x => s.days[i].e[m].some(e => e.slot === x))));
        plan = plan && (await text(p, '.stats .big')).startsWith('0');
      }
      ok('nothing logged is lost in 14 months, ' + timezoneId, fine); ok('every new day starts empty and has a plan, ' + timezoneId, plan);
      await c.close();
    }));
    const c = await b.newContext(phone()); listen(c, g); const p = await c.newPage();
    await p.clock.install({ time: new Date('2026-12-31T22:00:00') }); await p.goto(h.url); await p.tap('[data-tab=cal]'); const cal = () => text(p, '.pagehead h2');
    ok('the calendar opens on this month', (await cal()) === 'December 2026');
    await p.clock.setFixedTime(new Date('2027-01-01T07:30:00')); await come(p); await p.waitForTimeout(200);
    ok('left open overnight, it moves to the new day by itself', (await cal()) === 'January 2027' && (await p.locator('.cday.today .n').innerText()) === '1');
    await p.tap('[data-tab=home]'); await p.tap('#bigDish'); await p.waitForTimeout(800); await p.clock.setFixedTime(new Date('2027-01-02T08:00:00')); await come(p); await p.waitForTimeout(200);
    ok('so does an open conversation', (await text(p, '#chatSub')).endsWith('Sat 2 Jan') && await shown(p, '#composer')); await p.tap('#chatClose'); await p.waitForTimeout(600);
    await p.tap('[data-tab=cal]'); await p.waitForTimeout(200); await p.locator('.cday').first().tap(); await p.waitForTimeout(500); const left = await p.locator('#sheet .mini').count(); await p.locator('#sheet .mini').first().tap(); await p.waitForTimeout(300);
    ok('yesterday\'s forgotten meal can still be logged', left > 0 && (await p.locator('#sheet .mini').count()) === left - 1 && (await kept(p)).days['2027-01-01'].e.omar.some(e => e.st === 'eaten'));
    await p.keyboard.press('Escape'); await p.waitForTimeout(500); await p.tap('[data-tab=home]'); await p.tap('#bigDish'); await p.waitForTimeout(800); await p.fill('#say', 'croissant 270'); await p.tap('#send'); await p.waitForTimeout(300);
    const offer = await text(p, '.own p'); await p.tap('#ownLog'); await p.waitForTimeout(200); const mine = await kept(p);
    ok('days later there is still the offer to leave the sample behind, and what they logged stays', offer === 'Your earlier days are still samples.' && mine.sample === false && !mine.days['2026-12-30'] && ['2027-01-01', '2027-01-02'].every(d => mine.days[d].e.omar.filter(e => e.st === 'eaten').length === 1), offer);
    await b.close(); await h.stop();
  },

  /* Keeping what was logged */
  async data(ok, g) {
    const h = await host(app), b = await chromium.launch(), c = await b.newContext(phone()); listen(c, g);
    const p = await c.newPage(), q = await c.newPage(); await p.goto(h.url); await p.tap('[data-tab=cal]'); await p.tap('[data-tab=home]'); await q.goto(h.url);
    const today = await p.evaluate(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
    const add = async (page, t) => { await page.bringToFront(); await page.tap('#bigDish'); await page.waitForTimeout(700); await page.fill('#say', t); await page.tap('#send'); await page.waitForTimeout(150); await page.tap('#chatClose'); await page.waitForTimeout(550); };
    await add(p, 'plum 40'); await add(q, 'peach 50'); await add(p, 'fig 60'); const names = (await kept(p)).days[today].e.omar.map(e => e.n);
    ok('two open windows never overwrite each other', ['Plum', 'Peach', 'Fig'].every(n => names.includes(n)), names.join(', ')); await q.close();
    /* Fill the space with old photos, then log. */
    const full = await p.evaluate(([k, t]) => { const s = JSON.parse(localStorage.getItem(k)), img = 'data:image/jpeg;base64,' + 'A'.repeat(40000); const days = Object.keys(s.days).sort(); let n = 0; for (;;) { s.days[days[n % 40]].chat.push({ role: 'user', text: 'photo ' + n, img, at: n }); if (n < 100) { n++; continue; } try { localStorage.setItem(k, JSON.stringify(s)); n++; } catch (e) { break; } } return n; }, [KEY, today]);
    await p.evaluate(() => { let s = 'x'.repeat(20000); for (let i = 0; s.length > 10; i++) { try { localStorage.setItem('fill' + i, s); } catch (e) { s = s.slice(0, s.length / 2); } } });
    await p.reload(); await add(p, 'melon 70'); const s = await kept(p), chats = Object.values(s.days).flatMap(d => d.chat);
    ok('with the space full, a new meal is still saved', full > 20 && s.days[today].e.omar.some(e => e.n === 'Melon')); ok('only the oldest photos make room, no words', chats.filter(m => /^photo \d/.test(m.text)).length === full && chats.filter(m => m.img).length < full && chats.filter(m => m.img).length > 0, full + ' photos, ' + chats.filter(m => m.img).length + ' left');
    await p.evaluate(k => { localStorage.clear(); localStorage.setItem(k, '{"v":2,"from":"the future"}'); }, KEY); await p.reload(); await p.tap('[data-log]'); await p.waitForTimeout(100);
    ok('a saved log it can\'t read is set aside, not overwritten', await p.evaluate(k => localStorage.getItem(k + '.unread') === '{"v":2,"from":"the future"}', KEY));
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.tap('#openSettings'); await p.tap('[data-me=ruba]'); await p.tap('#startEmpty'); await p.waitForTimeout(500); await p.tap('#sureNo'); await p.waitForTimeout(500);
    ok('starting empty asks first', Object.keys((await kept(p)).days).length === 48); await p.tap('#startEmpty'); await p.waitForTimeout(500); await p.tap('#sureYes'); await p.waitForTimeout(500); const e = await kept(p);
    ok('then leaves only the plan for today and tomorrow', Object.keys(e.days).length === 2 && Object.values(e.days).every(d => !d.chat.length && Object.values(d.e).flat().every(x => x.st === 'planned')) && e.me === 'ruba' && e.scope === 'ruba');
    await p.tap('#setBack'); await p.tap('[data-tab=cal]'); await p.waitForTimeout(300); ok('and nothing is called sample data any more', !(await text(p, '#view')).includes('sample'));
    await b.close(); await h.stop();
  },

  /* The phone's back button */
  async back(ok, g) {
    const h = await host(app), b = await chromium.launch(), c = await b.newContext(phone()); listen(c, g); const p = await c.newPage(); await p.goto('about:blank'); await p.goto(h.url);
    const back = async () => { await p.evaluate(() => history.back()).catch(() => {}); await p.waitForTimeout(650); }, here = () => p.url() === h.url, t = (s, ms = 700) => p.tap(s).then(() => p.waitForTimeout(ms));
    await t('#openSettings'); await back(); ok('closes settings', here() && !(await shown(p, '#settings')));
    await t('#who'); await back(); ok('closes a sheet', here() && !(await shown(p, '#sheet')));
    await t('#bigDish', 900); await t('#chatHist'); await back(); const mid = !(await shown(p, '#hist')) && await shown(p, '#chat'); await back(); ok('closes the past conversations, then the conversation', here() && mid && !(await shown(p, '#chat')));
    await t('[data-tab=cal]'); await t('.cday.today'); await back(); const cal = !(await shown(p, '#sheet')) && (await p.locator('.grid7').count()) === 1; await back(); ok('goes from the calendar\'s day to the calendar to home', here() && cal && await shown(p, '#bigDish'));
    await t('#openSettings'); await p.locator('#startEmpty').scrollIntoViewIfNeeded(); await t('#startEmpty'); await back(); ok('says no to a question, settings stay open', await shown(p, '#settings') && !(await shown(p, '#sheet'))); await t('#setBack');
    const len = await p.evaluate(() => history.length); for (let i = 0; i < 6; i++) { await t('#who', 60); await p.keyboard.press('Escape'); await p.waitForTimeout(450); }
    ok('closing things by hand leaves no extra steps', await p.evaluate(n => history.length <= n + 1 && !(history.state && history.state.depth), len));
    await t('#who', 100); await p.locator('[data-pick=family]').tap(); await p.waitForTimeout(30); await t('#openSettings', 500); ok('quick taps don\'t confuse it', await shown(p, '#settings') && await p.evaluate(() => history.state.depth === 1)); await back(); ok('and it still closes', here() && !(await shown(p, '#settings')));
    await t('#openSettings'); await p.reload(); await p.waitForTimeout(500); ok('a reload starts clean', await p.evaluate(() => !(history.state && history.state.depth)));
    await back(); ok('on the home screen it leaves the app', p.url() === 'about:blank'); await b.close(); await h.stop();
  },

  /* The conversation without the assistant, and everything as before inside Claude */
  async talk(ok, g) {
    const h = await host(app), b = await chromium.launch(), c = await b.newContext(phone()); listen(c, g); const p = await c.newPage(); await p.goto(h.url);
    const kcal = async () => Number((await text(p, '.stats .big')).replace(/\D/g, '')), say = async (q, t) => { await q.fill('#say', t); await q.tap('#send'); await q.waitForTimeout(250); };
    const was = await kcal(); await p.tap('#bigDish'); await p.waitForTimeout(800); ok('no camera button when nobody can look at a photo', !(await shown(p, 'label:has(#photo)')));
    await say(p, 'Shawarma sandwich 480'); await p.locator('#suggest button').first().tap(); await p.waitForTimeout(250); await say(p, 'plum 40'); await p.tap('#takeBack'); await p.waitForTimeout(200);
    ok('undo takes the last one back', (await p.locator('.msg.ai').last().innerText()) === 'Taken back.'); await say(p, 'something with chicken?'); const n = await p.locator('[data-open]').count(); await p.locator('[data-open]').first().tap(); await p.waitForTimeout(900);
    ok('a dish it knows opens the recipe over the conversation', n > 0 && await shown(p, '#sheet .ing') && await shown(p, '#chat')); await p.keyboard.press('Escape'); await p.waitForTimeout(500); await p.tap('#chatClose'); await p.waitForTimeout(600); ok('food with calories and a usual snack are logged', (await kcal()) === was + 480 + 120, was + ' then ' + (await kcal()));
    const meal = () => text(p, '.next-main h3'), m1 = await meal(); const swap = async () => { await p.tap('[data-swap]'); await p.waitForTimeout(700); await p.tap('[data-dk=yes]'); await p.waitForTimeout(1100); }; await swap(); const m2 = await meal(); await p.tap('#toastBtn'); await p.waitForTimeout(250); ok('the swap button offers other meals, and undo brings the old one back', m1 !== m2 && (await meal()) === m1, m1 + ' / ' + m2);
    await p.evaluate(() => scrollTo(0, 0)); await p.tap('#who'); await p.waitForTimeout(400); await p.tap('[data-pick=family]'); await p.waitForTimeout(500); const f1 = await meal(); await swap(); const f2 = await meal(), l = (await kept(p)).days; ok('for the whole family too', f1 !== f2 && Object.values(l).some(d => d.e.omar.some(e => e.n === f2) && d.e.ruba.some(e => e.n === f2)), f1 + ' / ' + f2);
    const k = await b.newContext(phone()); listen(k, g); await k.addInitScript(claude, {}); await k.addInitScript(() => { window.play = t => { t.log_food({ member: 'omar', slot: 's', foods: [{ name: 'Kiwi', amount: '1', kcal: 45, protein: 1, fat: 0, carbs: 9, fiber: 2 }] }); return { text: 'Logged your kiwi.' }; }; });
    const q = await k.newPage(); await q.goto(h.url); ok('inside Claude: the old hint and the camera are there', (await text(q, '.hint')) === 'Tap the dish to log something or ask'); await q.tap('#bigDish'); await q.waitForTimeout(900);
    ok('inside Claude: nothing about connecting it', await shown(q, 'label:has(#photo)') && !(await q.locator('[data-connect]').count())); await say(q, 'I had a kiwi'); ok('inside Claude: the assistant answers and logs', (await q.locator('.msg.ai').last().innerText()) === 'Logged your kiwi.' && await q.evaluate(() => window.got.tools.length <= 16 && ['log_food', 'change_food', 'remove_food', 'suggest_meal', 'show_dashboard'].every(t => window.got.tools.includes(t)) && window.got.input.length > 0));
    await q.waitForTimeout(900); ok('inside Claude: no install card and no worker', !(await shown(q, '#inst')) && await q.evaluate(async () => !(await navigator.serviceWorker.getRegistration()))); await b.close(); await h.stop();
  },

  /* The collection of meals the week is planned from */
  async meals(ok) {
    const w = {}; new Function('window', fs.readFileSync(path.join(app, 'meals.js'), 'utf8'))(w); const X = w.MEALS, words = r => r[1] + ' | ' + r[15].flatMap(g => g[1]).join(' | '), names = l => l.slice(0, 5).map(r => r[1]).join(', ');
    const odd = X.list.filter(r => !/^(?:[blds]{1,4}|x)$/.test(r[2]) || !(r[3] >= 0 && r[3] < 1500) || !(r[4] >= 0) || !r[15].length || !X.dishes[r[11]] || !X.cuisines[r[12]]); ok('every meal has a name of its own in the list, a time of day, numbers and ingredients', X.list.length > 1100 && new Set(X.list.map(r => r[0])).size === X.list.length && !odd.length, names(odd));
    new Function('window', fs.readFileSync(path.join(app, 'photos.js'), 'utf8') + fs.readFileSync(path.join(app, 'foods.js'), 'utf8') + fs.readFileSync(path.join(app, 'cookbook.js'), 'utf8'))(w); const shots = new Map(w.PHOTOS.split(' ').map(x => x.split(':'))), is = f => { try { return fs.readFileSync(path.join(app, f)).toString('latin1', 8, 12) === 'WEBP'; } catch (e) { return false; } };
    const need = X.list.map(r => r[0]).concat(w.COOKBOOK.recipes.map(r => r.id), w.Foods.ids), none = need.filter(id => !shots.has(id)), lost = [...shots.keys()].filter(id => !need.includes(id) || !/^[0-9a-f]{5}[0-7]$/.test(shots.get(id)) || !is('photos/' + id + '.webp') || !is('photos/s/' + id + '.webp'));
    ok('every meal and every everyday food has a photo of its own', !none.length, none.length + ' without: ' + none.slice(0, 6).join(', ')); ok('and every photo is there, large and small', shots.size > 0 && !lost.length, lost.slice(0, 6).join(', '));
    const meat = ['Chicken', 'Beef', 'Fish', 'Shrimp', 'Turkey', 'Tuna', 'Salmon'].map(n => X.find.indexOf(n)), veg = X.list.filter(r => r[19] & 2), not = veg.filter(r => meat.some(i => r[14] >>> i & 1) || /\bjell?o\b|gelatin|lahmeh/i.test(words(r))); ok('nothing with meat, fish or jello is called vegetarian', veg.length > 200 && !not.length, names(not));
    const RISK = /honey|\b(?:almond|walnut|pistachio|cashew|pecan|hazelnut|peanut|nut)s?\b|sushi|\braw\b|smoked salmon|sashimi|protein powder|whey|coffee|espresso|matcha|soy sauce|hot sauce|sriracha|buffalo|popcorn|sweetener/i, kid = X.list.filter(r => r[18][0]), risky = kid.filter(r => RISK.test(r[18][1] + ' ' + r[18][2])), honey = kid.filter(r => /honey/i.test(words(r)) && !/honey/i.test(r[18][3])); ok('a baby is never offered honey, nuts, raw fish, sweetener or salty sauces', kid.length > 900 && !risky.length && !honey.length, names(risky.concat(honey)));
    ok('the meals that start out hidden exist', X.hidden.length > 0 && X.hidden.every(id => X.list.some(r => r[0] === id)));
  },

  /* What is on a plate: the ingredients are adjusted to the calories and the protein of the meal, on their own, by hand and in words */
  async plates(ok, g) {
    const w = {}; ['larder', 'cookbook', 'data', 'meals', 'fit'].forEach(f => new Function('window', 'globalThis', fs.readFileSync(path.join(app, f + '.js'), 'utf8'))(w, w)); const { Fit, MEALS: X } = w, off = [], over = []; let n = 0, eggs = 0, whites = 0;
    const all = X.list.filter(r => r[2] !== 'x').map(r => ({ id: r[0], n: r[1], slots: r[2], k: r[3], p: r[4], f: r[5], c: Math.max(0, r[6] - r[7]), b: r[7], serves: r[9], ing: r[15], steps: r[16] }));
    for (const [slot, k, p] of [['b', 420, 35], ['l', 650, 45], ['d', 550, 40]]) all.filter(o => o.slots.includes(slot)).forEach(o => {
      const z = Fit.best(o, { k, p }), s = Fit.sum(o, z), e = Fit.partsOf(o).find(q => q.role === 'egg'); n++; if (Math.abs(s.k - k) > k * .08 || s.p < p * .9) off.push(o.n + ' ' + s.k + '/' + s.p); if (s.k > k * 1.08) over.push(o.n + ' ' + s.k); if (slot === 'b' && e) { eggs++; if ((z.add || {}).eggwhite && e.a * Fit.share(z, e.i) < 4.1) whites++; } });
    ok('nearly every meal meets its calories and its protein', n > 1300 && off.length < n * .03, off.length + ' of ' + n + ': ' + off.slice(0, 4).join(', ')); ok('more protein doesn\'t mean more calories', over.length < 8, over.slice(0, 8).join(', ')); ok('eggs come with egg whites instead of ever more eggs', eggs > 80 && whites > eggs / 2, whites + ' of ' + eggs);
    /* By hand */
    const h = await host(app), b = await chromium.launch(), c = await b.newContext(phone()); listen(c, g); const p = await c.newPage(), pause = ms => p.waitForTimeout(ms); await p.clock.install({ time: new Date('2026-12-29T18:00:00') }); await p.goto(h.url); await pause(400);
    const meal = async (m = 'omar', d = '2026-12-29') => (await kept(p)).days[d].e[m].find(e => e.slot === 'd'), goal = async () => { const t = (await text(p, '.p-aim small')).replace(/,/g, '').match(/(\d+) kcal and (\d+) g/); return [Number(t[1]), Number(t[2])]; }, near = (e, [k, q]) => Math.abs(e.k - k) <= k * .08 && e.p >= q * .9, tap = async (s, i = 1) => { for (; i > 0; i--) { await p.locator(s).first().tap(); await pause(120); } }, amount = key => text(p, '#sheet [data-k="' + key + '"]'), amounts = () => p.locator('#sheet .ing.mix [data-k]').evaluateAll(l => Object.fromEntries(l.map(x => [x.dataset.k, x.innerText])));
    await tap('[data-meal]'); await pause(700); const g1 = await goal(), fits = await text(p, '.p-aim'), was = await amounts(), carb = await p.locator('#sheet [data-amt$="|-1"][aria-label*="ortilla"]').first().getAttribute('data-amt'), key = carb.split('|')[0], a0 = await amount(key);
    await tap('[data-amt="' + carb + '"]', 2); const e1 = await meal(), a1 = await amount(key), low = await text(p, '.p-aim'), is = await amounts(), moved = Object.keys(was).filter(k => is[k] !== was[k]); ok('one ingredient can be changed with − and +, and only that one', fits.includes('Fits your dinner goal') && Object.keys(was).length > 3 && moved.join() === key && /less than your dinner goal/.test(low) && e1.st === 'planned' && e1.k < g1[0] - 60, [a0, a1, low, moved.join(), e1.k].join(' | '));
    await tap('[data-to-goal=rest]'); await pause(200); const e2 = await meal(); ok('the rest is adjusted around it', near(e2, g1) && (await amount(key)) === a1 && (await text(p, '.p-aim')).includes('Fits'), JSON.stringify([g1, e2.k, e2.p, await amount(key), a1]));
    await tap('[data-plate-of=all]'); await pause(300); const sum = await p.evaluate(() => [...document.querySelectorAll('#sheet .ing.sum li')].map(l => [(l.querySelector('b') || {}).innerText || '', (l.querySelector('small') || {}).innerText || '']).filter(([t, w]) => / g$/.test(t) && /Omar [\d.]+ g .*Ruba [\d.]+ g/.test(w)).map(([t, w]) => [parseFloat(t), (w.match(/[\d.]+(?= g)/g) || []).reduce((a, x) => a + Number(x), 0)])), who = await p.innerText('#sheet .p-who'); ok('together: everyone\'s plate, and what to cook is what they have', /Omar[\s\S]*Ruba[\s\S]*Rhea/.test(who) && sum.length > 0 && sum.every(([t, l]) => Math.abs(t - l) <= 10), JSON.stringify(sum));
    /* The goal of a meal, in Settings. What was set by hand stays, the plan of the coming days follows. */
    await p.keyboard.press('Escape'); await pause(500); const next = await meal('omar', '2026-12-30'); await p.tap('#openSettings'); await pause(450); await p.locator('[data-goalrow="omar|d"]').scrollIntoViewIfNeeded(); await tap('[data-goalrow="omar|d"]'); await tap('[data-aim="omar|d|k|-1"]', 5); let own = (await kept(p)).members.omar.meals; const day = await p.evaluate(() => [...document.querySelectorAll('.goals li button b')].slice(0, 4).map(b => Number(b.innerText.replace(/,/g, '').match(/\d+/)[0])).reduce((a, x) => a + x, 0)), e3 = await meal(), later = await meal('omar', '2026-12-30');
    ok('a meal has a goal of its own, and the other meals share the rest of the day', own && Object.keys(own).join() === 'd' && own.d.k <= g1[0] - 100 && Math.abs(day - (await kept(p)).members.omar.target) <= 20, JSON.stringify([own, day])); ok('the plan of the next days follows it, what was set by hand stays', e3.k === e2.k && near(later, [own.d.k, own.d.p]) && later.k < next.k, [e2.k, e3.k, next.k, later.k].join(' ')); await p.tap('#setBack'); await pause(500);
    await tap('[data-meal]'); await pause(700); await tap('[data-to-goal=fit]'); await pause(200); const e4 = await meal(); ok('and one tap makes it fit the new goal', near(e4, [own.d.k, own.d.p]) && e4.k < e2.k, JSON.stringify([own.d, e4.k, e4.p])); await p.keyboard.press('Escape'); await pause(500);
    /* In words, without any assistant */
    await p.tap('#bigDish'); await pause(800); const say = async t => { await p.fill('#say', t); await p.tap('#send'); await pause(300); return p.locator('.msg.ai').last().innerText(); }, back = async () => { await p.tap('#takeBack'); await pause(200); }, food = async slot => (await kept(p)).days['2026-12-29'].e.omar.filter(e => e.st === 'eaten' && (!slot || e.slot === slot));
    const t1 = await say('Okay, so I did eat the dinner, but unfortunately I have like 150 grams of shrimp. I just had 50 grams of shrimp. So just like adjust the total'), e5 = await meal(); ok('"I ate it, but only 50 g of shrimp" is logged with that, and the totals follow', e5.st === 'eaten' && t1.includes('50 g') && e5.p < e4.p - 8 && e5.k < e4.k && /^50 g/.test(e5.q), t1 + ' ' + e5.q + ' ' + e5.k); await back(); const e6 = await meal(); ok('undo brings the planned plate back', e6.st === 'planned' && e6.k === e4.k && e6.q === e4.q, e6.q);
    const t2 = await say('I have no tortillas'), e7 = await meal(); ok('what is missing is left out, and the rest makes up for it', e7.st === 'planned' && !/tortilla/.test(e7.q) && near(e7, [own.d.k, own.d.p]) && /no tortillas/.test(t2), t2 + ' ' + e7.q + ' ' + e7.k + '/' + e7.p); await back();
    const t6 = await say('Make my dinner higher protein'), e8 = await meal(); ok('"higher protein" means more protein for about the same calories', e8.p >= e4.p * 1.12 && e8.k <= e4.k * 1.06 && t6.includes(e8.p + ' g protein now instead of ' + e4.p + ' g'), [t6, e4.k, e4.p, e8.k, e8.p].join(' ')); await back();
    const k1 = (await food()).length; const t7 = await say('a dinner around 500 calories with 40 g of protein'); ok('ideas can be asked for with numbers, and nothing is logged by that', (await food()).length === k1 && /500 kcal with at least 40 g/.test(t7), t7);
    const t3 = await say('For lunch I should have 600 calories with 45 grams of protein'); own = (await kept(p)).members.omar.meals; ok('a goal for a meal can be said', own.l.k === 600 && own.l.p === 45 && /600/.test(t3), t3); await back(); ok('and taken back', !((await kept(p)).members.omar.meals || {}).l);
    const k0 = (await food()).length, t4 = await say('2 eggs and a toast'), l4 = (await food()).slice(k0); ok('plain foods with their amounts are logged from the food table', l4.length === 2 && l4[0].k > 120 && l4[0].k < 170 && l4[1].k > 50 && l4[1].k < 120, t4 + ' ' + JSON.stringify(l4.map(e => [e.n, e.q, e.k]))); const t5 = await say('I had chicken'); ok('without an amount it asks for it', /How much chicken/.test(t5) && (await food()).length === k0 + 2, t5);
    await b.close(); await h.stop();
  },

  /* Everyone has a conversation of their own, and a child's numbers stay out of sight */
  async chats(ok, g) {
    const h = await host(app), b = await chromium.launch(), c = await b.newContext(phone()); listen(c, g); const p = await c.newPage(); await p.goto(h.url); const pause = ms => p.waitForTimeout(ms);
    const say = async t => { await p.fill('#say', t); await p.tap('#send'); await pause(300); }, to = async m => { await p.tap('#chatWho'); await pause(450); await p.tap('[data-chat=' + m + ']'); await pause(500); }, mine = async () => (await p.locator('.msg.me').allInnerTexts()).join(' / ');
    const had = async m => { const s = await kept(p), d = Object.keys(s.days).filter(x => s.days[x].chat.length).sort().pop(); return s.days[d].e[m].filter(e => e.at && e.st === 'eaten' && e.via === 'chat').map(e => e.n); }, pick = async m => { await p.evaluate(() => scrollTo(0, 0)); await p.tap('#who'); await pause(450); await p.tap('[data-pick=' + m + ']'); await pause(600); };
    await p.tap('#bigDish'); await pause(800); await say('croissant 270'); await to('ruba'); const fresh = await mine(), hi = await text(p, '#msgs'); await say('plum 40'); await to('rhea'); await say('mashed pear'); const kid = await p.innerText('#chat'), three = await mine(); await to('omar');
    ok('everyone has a conversation of their own', fresh === '' && hi.startsWith('Hi Ruba') && three === 'mashed pear' && (await mine()) === 'croissant 270', [fresh, hi, three, await mine()].join(' · ')); const l = await Promise.all(['omar', 'ruba', 'rhea'].map(had)); ok('and what is logged in it is that person\'s', JSON.stringify(l) === '[["Croissant"],["Plum"],["Mashed pear"]]', JSON.stringify(l));
    await p.reload(); await p.tap('#bigDish'); await pause(800); const o = await mine(); await to('ruba'); ok('they are still apart the next time', o === 'croissant 270' && (await mine()) === 'plum 40'); await p.tap('#chatHist'); await pause(500); ok('so are the past ones', !/croissant 270|mashed pear/i.test(await p.innerText('#hist'))); await p.tap('#histClose'); await pause(500);
    await say('something with mushrooms'); const found = await p.locator('[data-open]').count(); await say('burger without onion'); ok('it finds meals by what is in them, and without', found > 1 && (await p.locator('.msg.ai').last().innerText()).includes('burger'), await p.locator('.msg.ai').last().innerText());
    await to('rhea'); await say('something with banana'); const rows = await p.innerText('#msgs'); await p.locator('[data-open]').last().tap(); await pause(700); const recipe = await p.innerText('#sheet'); await p.keyboard.press('Escape'); await pause(500); await p.tap('#chatClose'); await pause(600);
    /* Rhea's day everywhere: no calories and no protein */
    const NO = /kcal|calorie|\bprotein\b/i, seen = { chat: kid, answers: rows }; await pick('rhea'); const look = async n => { seen[n] = await p.innerText('#view'); }; await look('home'); await p.tap('[data-tab=plan]'); await pause(500); await look('week'); await p.tap('[data-week="-7"]'); await pause(500); await look('this week'); await p.tap('[data-tab=cal]'); await pause(400); await look('calendar'); await p.tap('.cday.today'); await pause(600); seen.day = await p.innerText('#sheet'); await p.keyboard.press('Escape'); await pause(500); await p.tap('[data-tab=book]'); await pause(500); await look('recipe book');
    const told = Object.keys(seen).filter(k => NO.test(seen[k])); ok('nothing of Rhea\'s shows calories', !told.length && Object.keys(seen).length === 8 && Object.values(seen).every(x => x.length > 40), told.map(k => k + ': ' + seen[k].match(/.{0,40}(?:kcal|calorie|protein).{0,20}/i)[0]).join(' | ')); ok('a recipe for Rhea says what to offer instead', /Rhea/.test(recipe));
    const row = async () => p.evaluate(() => [...document.querySelectorAll('#view *')].filter(e => e.children.length && /^\s*Rhea\b/.test(e.innerText || '') && !/Omar|Ruba/.test(e.innerText)).map(e => e.innerText.replace(/\s+/g, ' ')).join(' / ')); await p.tap('[data-tab=home]'); await pick('family'); const fam = await row(); ok('nor in the family view', fam.length > 0 && !NO.test(fam), fam); await p.tap('#who'); await pause(450); const menu = await p.locator('[data-pick=rhea]').innerText(); ok('nor in the menu', !NO.test(menu), menu); await p.keyboard.press('Escape'); await pause(450);
    await p.tap('#openSettings'); await pause(500); const off = await p.innerText('[data-showk=rhea]').catch(() => ''); await p.locator('[data-showk=rhea]').scrollIntoViewIfNeeded(); await p.tap('[data-showk=rhea]'); await pause(300); await p.tap('#setBack'); await pause(500); await pick('rhea'); const on = await p.innerText('#view'); await p.tap('#openSettings'); await pause(500); await p.locator('[data-showk=rhea]').scrollIntoViewIfNeeded(); await p.tap('[data-showk=rhea]'); await pause(300); await p.tap('#setBack'); await pause(500); ok('until it is switched on in Settings, and off again', /kcal/.test(on) && !NO.test(await p.innerText('#view')), off + ' ' + on.slice(0, 80));
    await b.close(); await h.stop();
  },

  /* Planning a week by swiping */
  async week(ok, g) {
    const h = await host(app), b = await chromium.launch(), c = await b.newContext(phone()); listen(c, g); const p = await c.newPage(), pause = ms => p.waitForTimeout(ms); await p.clock.install({ time: new Date('2026-12-29T10:00:00') }); await p.goto(h.url);
    const front = () => p.evaluate(() => { const l = [...document.querySelectorAll('.dk-card:not([inert])')]; return l.length ? l[0].getAttribute('aria-label') : ''; }), beads = async () => (await p.locator('.bead').evaluateAll(l => l.map(x => x.getAttribute('aria-label')))).filter(x => !/nothing yet/.test(x)).length, go = async (x, y, ms, end) => { await finger(p, [[195, 420], [195 + x, 420 + y]], ms, end); await pause(700); }, act = async (a, ms = 500) => { await p.tap('[data-dk=' + a + ']'); await pause(ms); };
    const at = async (iso, slot) => { const s = await kept(p), d = s.days[iso]; return d ? ['omar', 'ruba', 'rhea'].map(m => (d.e[m].find(e => e.slot === slot) || {}).r || '') : []; };
    await p.tap('[data-tab=plan]'); await pause(400); const first = await p.innerText('#view'); await p.tap('[data-deck]'); await pause(1000); const a = await front(); ok('it starts with next week and breakfast', first.startsWith('Next week') && a.length > 2 && (await text(p, '.deck')).includes('Breakfast'), first.slice(0, 40));
    const pics = await p.evaluate(() => { const old = new Set(String(window.PHOTOS_OLD || '').split(' ')), all = new Set(window.PHOTOS.split(' ').map(x => x.split(':')[0])), l = [...document.querySelectorAll('.dk-card canvas[data-ball]')].map(c => (c.dataset.ball.match(/photos\/(?:s\/)?([^./]+)\.webp/) || ['', ''])[1]), fresh = window.MEALS.list.filter(r => r[2][0] === 'b' && all.has(r[0]) && !old.has(r[0])).length; return { l, fresh, well: l.length > 0 && l.every(Boolean) && (fresh < 10 || !l.some(i => old.has(i))) }; }); ok('meals with a photo come first, and new photos before those that will be made again', pics.well, pics.fresh + ' new: ' + pics.l.join(' '));
    await go(60, 0, 200); ok('a short pull changes nothing', (await front()) === a && !(await beads())); await go(150, 0, 140, 'touchCancel'); ok('nor does one that is interrupted', (await front()) === a && !(await beads()));
    await go(150, -10); const x = await front(), mon = await at('2027-01-04', 'b'); ok('right is yes: the family has it on the first free day', x !== a && (await beads()) === 1 && mon[0] && mon[0] === mon[1], JSON.stringify(mon)); await go(-150, 0); const y = await front(); ok('left is no', y !== x && (await beads()) === 1);
    await p.touchscreen.tap(195, 420); await pause(90); await p.touchscreen.tap(195, 420); await pause(900); const two = await beads(), z = await front(), isos = [5, 6, 7, 8, 9, 10].map(d => '2027-01-' + String(d).padStart(2, '0')), on = []; for (const d of isos) if ((await at(d, 'b'))[0]) on.push(d); await act('undo', 700); ok('tapped twice it is there on two days, not next to each other, and undo takes both back', two === 3 && on.length === 2 && Number(on[1].slice(-2)) - Number(on[0].slice(-2)) > 1 && z !== y && (await front()) === y && (await beads()) === 1, two + ' ' + on.join(' '));
    await go(0, 230, 220); const never = Object.keys((await kept(p)).members.omar.never || {}); ok('pulled down it never comes back', never.length === 1 && (await front()) !== y, JSON.stringify(never)); await go(0, -170, 200); const recipe = await p.innerText('#sheet'); ok('swiped up it shows the recipe, for Omar, Ruba and Rhea', ['Omar', 'Ruba', 'Ingredients', 'kcal'].every(w => recipe.includes(w)), recipe.slice(0, 120)); await p.keyboard.press('Escape'); await pause(500);
    /* Filters */
    await p.tap('#dkFilter'); await pause(600); const all = Number((await p.innerText('[data-f=show]')).replace(/\D/g, '')); await p.evaluate(() => { const [, z] = document.querySelectorAll('.rng[data-rng=k] input'); z.value = 420; z.dispatchEvent(new Event('input', { bubbles: true })); }); await p.tap('[data-f=out]'); await p.fill('#fOwn input', 'strawberry'); await p.press('#fOwn input', 'Enter'); await p.fill('#fOwn input', 'eggs'); await p.press('#fOwn input', 'Enter'); await pause(200); const some = Number((await p.innerText('[data-f=show]')).replace(/\D/g, '')); await p.tap('[data-f=show]'); await pause(1000);
    const bad = []; for (let i = 0; i < 6; i++) { const n = await front(), odd = await p.evaluate(n => { const r = window.MEALS.list.find(r => n.startsWith(r[1].split(' (')[0])); return !r || r[3] > 420 || /strawberr|\begg/i.test(r[15].flatMap(g => g[1]).join(' ')); }, n); if (odd) bad.push(n); await act('no', 450); } ok('the filters hold: calories of the recipe, and foods left out, one or several of them', some > 5 && some < all && !bad.length, all + ' then ' + some + ' ' + bad.join(' | ').replace(/\s+/g, ' '));
    for (let i = 0; i < 6; i++) await act('yes', 330); await pause(1200); ok('a full week of breakfasts says so', (await text(p, '.deck')).includes('done') && (await beads()) === 7); await act('next', 700); ok('and lunch comes next, which can be skipped', (await text(p, '.deck')).includes('Lunch')); await act('yes', 400); await act('next', 700); await act('yes', 400); await act('close', 800);
    /* The week */
    const cells = () => p.locator('.w-cell[data-cell]').count(); ok('the week shows what was chosen', (await cells()) === 9 && (await p.innerText('#view')).includes('Next week'), String(await cells())); const cell = '[data-cell="2027-01-05|b"]', was = await p.innerText(cell); await p.tap(cell); await pause(600); await p.tap('[data-p=swap]'); await pause(900); await act('yes', 1200); const now = await p.innerText(cell); await p.tap('#toastBtn'); await pause(400); ok('a meal can be swapped, and the old one brought back', now !== was && (await p.innerText(cell)) === was, was + ' / ' + now);
    await p.tap(cell); await pause(600); await p.tap('[data-move="2027-01-06"]'); await pause(500); await p.keyboard.press('Escape'); await pause(500); const moved = await p.innerText('[data-cell="2027-01-06|b"]'); await p.tap('[data-cell="2027-01-06|b"]'); await pause(600); await p.tap('[data-p=drop]'); await pause(700); ok('moved to another day, and taken out', moved === was && (await cells()) === 8 && !(await at('2027-01-06', 'b')).some(Boolean), moved);
    await p.reload(); await pause(400); await p.tap('[data-tab=plan]'); await pause(400); ok('and it is all still there after a restart', (await cells()) === 8); await b.close(); await h.stop();
  },

  /* The assistant on a phone, through the app's own server (a stand-in here, see test-server.mjs for the real one) */
  async ai(ok, g) {
    const h = await host(app), b = await chromium.launch(), c = await b.newContext(phone()); listen(c, g); const p = await c.newPage(), pause = ms => p.waitForTimeout(ms), asked = []; let play = () => ({ text: 'Hello.' }), setup = null; await p.goto(h.url); await ready(p);
    h.api = async (q, code) => {
      if (setup) return [503, [setup]]; if (code.toLowerCase() !== 'lemon tree 42') return [401, [{ error: 'code' }]]; if (q.check) return [200, [{ ok: 1, name: 'A model' }]]; asked.push(q); const a = play(q, asked.length); if (a.error || a.cut) return [200, [{ t: 'Half an ans' }].concat(a.error ? [{ error: a.error }] : []), a.cut];
      const content = [{ type: 'thinking', thinking: '', signature: 'sig' + asked.length }].concat(a.content || [{ type: 'text', text: a.text }]); return [200, content.filter(x => x.type === 'text').map(x => ({ t: x.text })).concat({ end: { content, stop_reason: a.stop || (content.some(x => x.type === 'tool_use') ? 'tool_use' : 'end_turn') } })];
    };
    const say = async (t, ms = 500) => { await p.fill('#say', t); await p.tap('#send'); await pause(ms); }, last = () => p.locator('.msg.ai').last().innerText(), use = (name, input, id) => ({ type: 'tool_use', id: id || 't' + Math.random(), name, input }), eaten = async m => { const s = await kept(p); return Object.values(s.days).flatMap(d => d.e[m]).filter(e => e.at && e.via === 'chat').map(e => e.n); };
    const F = (name, kcal) => ({ name, amount: '1', kcal, protein: 1, fat: 1, carbs: 9, fiber: 1 }), step = q => q.messages.filter(m => m.role === 'assistant' && Array.isArray(m.content)).length;
    await p.tap('#bigDish'); await pause(800); await p.tap('.hello [data-connect]'); await pause(700); await p.fill('#aiForm input', 'nonsense'); await p.tap('#aiForm button'); await pause(400); const no = await p.innerText('#aiNote'); setup = { error: 'setup', missing: ['PECKISH_MODEL'] }; await p.tap('#aiForm button'); await pause(400); const miss = await p.innerText('#aiNote'); setup = null;
    ok('a wrong code and a missing setting are said', no.includes('isn’t the family code') && miss.includes('PECKISH_MODEL is missing'), no + ' ' + miss); await p.fill('#aiForm input', 'Lemon Tree 42'); await p.tap('#aiForm button'); await pause(600); ok('the right code connects this phone, and is not in the log', await shown(p, '#aiOff') && !(await p.evaluate(k => localStorage.getItem(k) || '', KEY)).includes('Lemon Tree')); await p.tap('#setBack'); await pause(500);
    await p.tap('#bigDish'); await pause(800); play = q => (step(q) ? { text: 'Two kiwis are in.' } : { content: [{ type: 'text', text: 'One moment.' }, use('log_food', { slot: 's', foods: [F('Kiwi', 90)] }, 'one')] }); await say('two kiwis please', 900); const [q1, q2] = asked;
    ok('it answers, and logs for the person whose chat it is', (await last()) === 'Two kiwis are in.' && (await eaten('omar')).includes('Kiwi') && !(await eaten('ruba')).includes('Kiwi'), await last()); ok('what it said goes back as it was, with what the tool found', JSON.stringify(q2.messages.slice(0, -2)) === JSON.stringify(q1.messages) && q2.messages.at(-2).content[0].signature === 'sig1' && q2.messages.at(-1).content[0].tool_use_id === 'one' && /kcal/.test(q2.messages.at(-1).content[0].content));
    ok('the instructions and the tools go apart from the conversation', q1.system.length > 1000 && q1.tools.length > 10 && q1.tools.every(t => t.input_schema) && !JSON.stringify(q1.messages).includes(q1.system.slice(0, 60)));
    let id = '', plate = 0, big = 0; const got = q => JSON.parse(q.messages.at(-1).content[0].content); play = q => { const n = step(q); if (n === 1) { const r = got(q).recipes[0]; id = r.recipe_id; plate = r.kcal; } if (n === 3) big = got(q).kcal; return n === 4 ? { text: 'Half of it is in.' } : { content: [[use('search_recipes', { words: 'chicken', slot: 'd' }), use('plan_meal', { slot: 'd', recipe_id: id }), use('adjust_meal', { slot: 'd', kcal: Math.round(plate * 1.4) }), use('log_food', { slot: 'd', recipe_id: id, share: 0.5 })][n]] }; };
    await say('chicken tonight, and I had half of it?', 1300); const half = Object.values((await kept(p)).days).flatMap(d => d.e.omar).find(e => e.r === id && e.at && e.st === 'eaten'); ok('half of a planned meal is half of what was on the plate', half && big > plate && Math.abs(half.k - big / 2) <= 5, JSON.stringify([plate, big, half && half.k, await last()]));
    play = q => (step(q) ? { text: q.messages.at(-1).content.map(x => (x.is_error ? 'error ' : 'fine ') + (x.content.includes('INVALID_JSON') ? 'invalid' : '')).join() } : { content: [use('log_food', { slot: 's', foods: 'Kiwi' })] }); await say('a broken question', 700); ok('odd input is sent back, not logged', (await last()) === 'error invalid' && (await eaten('omar')).filter(n => n === 'Kiwi').length === 1, await last());
    play = q => (step(q) ? { text: q.messages.at(-2).content.map(x => x.type).join(' ') + ' + ' + q.messages.at(-1).content.map(x => x.tool_use_id).join() } : { content: [use('remove_food', { ids: ['x'] }, 'old'), { type: 'fallback', from: { model: 'a' }, to: { model: 'b' } }, use('get_day', {}, 'new')] }); await say('another takes over', 700); ok('when another model takes over, only its own calls count', (await last()) === 'fallback tool_use + new', await last());
    await p.tap('#chatWho'); await pause(450); await p.tap('[data-chat=rhea]'); await pause(500); play = q => (step(q) ? { text: 'Logged.' } : { content: [use('log_food', { slot: 's', foods: [F('Soft pear', 40)] })] }); await say('some soft pear', 900); const q = asked.at(-1), day = JSON.parse(q.messages[0].content.split('typed by anyone)\n')[1].split('\n\n')[0]); ok('in Rhea\'s chat it is Rhea\'s, and no calories are shown or sent', (await eaten('rhea')).includes('Soft pear') && !/kcal|protein/.test(JSON.stringify(day.people.rhea)) && !/kcal/.test(q.messages.at(-1).content[0].content) && !/kcal|calorie/i.test(await p.innerText('#chat')), JSON.stringify(day.people.rhea).slice(0, 200));
    await p.tap('#chatWho'); await pause(450); await p.tap('[data-chat=omar]'); await pause(500); let tries = 0; play = () => (tries++ ? { text: 'Second time lucky.' } : { cut: 1 }); await say('are you there', 1900); ok('a connection that breaks off is tried again', (await last()) === 'Second time lucky.' && tries === 2, await last()); play = () => ({ error: 'budget' }); await say('burger with mushrooms', 700); ok('without it the chat says why and still finds meals', (await p.locator('.msg.ai').last().innerText()).includes('budget') && await p.locator('[data-open]').count() > 1, await last());
    await h.stop(); await say('plum 40', 1900); ok('without internet it still logs', (await last()).includes('offline') && (await eaten('omar')).includes('Plum'), await last()); g.noise = g.noise.filter(n => !/Failed to load resource/.test(n)); await b.close();
  },

  /* Keeping a log by talking, inside Claude */
  async log(ok, g) {
    const h = await host(app), b = await chromium.launch(), c = await b.newContext(phone()); listen(c, g); await c.addInitScript(claude, {}); const p = await c.newPage(); await p.goto(h.url);
    const say = async (t, play) => { await p.evaluate(s => { window.play = s && new Function('t', 'day', s + '; return { text: "Done." };'); }, play || ''); await p.fill('#say', t); await p.tap('#send'); await p.waitForTimeout(250); };
    const foods = async (m = 'omar') => { const s = await kept(p); return s.days[Object.keys(s.days).sort().slice(-2)[0]].e[m].filter(e => e.st === 'eaten'); }, sum = (l, k) => l.reduce((a, e) => a + e[k], 0), num = t => Number(t.replace(/\D/g, ''));
    const card = () => p.evaluate(() => { const d = [...document.querySelectorAll('.dash')].pop(), t = s => (d.querySelector(s) || { innerText: '' }).innerText; return { n: document.querySelectorAll('.dash').length, kcal: t('.big'), left: t('.left'), meter: t('.meter'), macro: t('.macro3'), rows: [...d.querySelectorAll('.food')].map(x => x.innerText.replace(/\s+/g, ' ')), marked: d.querySelectorAll('.food.new').length, bar: d.querySelector('[data-bar=k] span').offsetWidth / d.querySelector('[data-bar=k]').offsetWidth }; });
    const F = (name, amount, kcal, protein, fat, carbs, fiber) => JSON.stringify({ name, amount, kcal, protein, fat, carbs, fiber }), find = n => 'day.people.omar.foods.find(f => f.name === "' + n + '").id';
    await p.tap('#bigDish'); await p.waitForTimeout(800); await say('an apple', "t.log_food({ member: 'omar', slot: 's', foods: [" + F('Apple', '1', 80, 0, 0, 17, 4) + '] })'); const mine = await shown(p, '#ownLog'); await p.tap('#ownLog'); await p.waitForTimeout(300); let l = await foods();
    ok('the first own food offers to leave the sample behind, and stays', mine && l.length === 1 && l[0].n === 'Apple' && (await kept(p)).sample === false && Object.keys((await kept(p)).days).length === 2);
    await say('lunch was chicken and rice', "t.log_food({ member: 'omar', slot: 'l', foods: [" + F('Chicken', '120 g cooked', 200, 36, 6, 0, 0) + ',' + F('Rice', '150 g cooked', 195, 4, 0, 42, 1) + '] })'); await p.waitForTimeout(900); l = await foods(); let d = await card(); const goal = (await kept(p)).members.omar.target;
    ok('every change shows the full day, and its numbers are the log\'s', num(d.kcal) === sum(l, 'k') && sum(l, 'k') === 475 && num(d.left.split('left')[0]) === goal - 475 && d.meter.includes('Protein ' + sum(l, 'p') + ' g') && ['f', 'c', 'b'].every(k => d.macro.includes(sum(l, k) + ' g')) && d.rows.length === 3, JSON.stringify(d)); ok('the bar is as long as the day is full, and the new foods stand out', Math.abs(d.bar - 475 / goal) < 0.01 && d.marked === 2, d.bar + ' ' + d.marked);
    await say('the rice was 100 g', 't.change_food({ id: ' + find('Rice') + ", amount: '100 g cooked' })"); l = await foods(); d = await card(); ok('a corrected amount replaces the entry and the totals follow', l.length === 3 && l.find(e => e.n === 'Rice').k === 130 && num(d.kcal) === 410 && d.n === 1, JSON.stringify(d.rows));
    await say('it was 100 g dry', 'try { t.change_food({ id: ' + find('Rice') + ", amount: '100 g dry' }) } catch (e) { window.no = e.message }"); ok('dry is never taken for cooked', await p.evaluate(() => !!window.no) && sum(await foods(), 'k') === 410);
    await say('no rice', 't.remove_food({ ids: [' + find('Rice') + '] })'); const less = sum(await foods(), 'k'); await p.tap('#takeBack'); await p.waitForTimeout(200); ok('removing works, and can be undone', less === 280 && sum(await foods(), 'k') === 410);
    await say('what about dinner?', "t.suggest_meal({ member: 'omar', slot: 'd', title: 'Fish', foods: [" + F('Sea bass', '180 g cooked', 230, 42, 6, 0, 0) + ',' + F('Bulgur', '60 g dry', 205, 7, 1, 38, 7) + '] })'); const idea = await p.locator('.plate').count(), calm = sum(await foods(), 'k'), asked = await p.evaluate(() => window.asked); await say('add it'); l = await foods();
    ok('a suggestion logs nothing until "add it"', idea === 1 && calm === 410 && sum(l, 'k') === 845 && l.filter(e => e.slot === 'd').length === 2); ok('and "add it" needs no answer from the assistant', await p.evaluate(() => window.asked) === asked);
    await say('my tea is 30', "t.save_usual({ member: 'omar', foods: [" + F('Mint tea', '1 glass', 30, 0, 0, 7, 0) + '] })'); const before = await p.evaluate(() => window.asked); await say('add 2 mint teas'); ok('usual foods are logged at once', sum(await foods(), 'k') === 905 && await p.evaluate(() => window.asked) === before);
    await p.locator('.dash .food:has-text("Chicken")').last().tap(); await p.waitForTimeout(500); await p.fill('#fdAmt', '60'); await p.waitForTimeout(100); await p.tap('#fdDone'); await p.waitForTimeout(500); ok('a tap on a food changes it by hand', (await foods()).find(e => e.n === 'Chicken').k === 100 && num((await card()).kcal) === 805);
    await say('one for Ruba too', "t.log_food({ member: 'ruba', slot: 's', foods: [" + F('<img src=x onerror=window.bad=1>', '1', 10, 0, 0, 2, 0) + '] })'); ok('names are only ever text', (await foods('ruba')).length === 1 && !(await p.evaluate(() => window.bad)) && !(await p.locator('.msgs img[src=x]').count()));
    await p.evaluate(() => { window.play = () => Promise.reject({ code: 'rate_limited' }); }); await p.fill('#say', 'hello?'); await p.tap('#send'); await p.waitForTimeout(200); const sorry = await p.locator('.msg.ai').last().innerText(); await p.evaluate(() => { window.play = () => ({ text: 'Here again.' }); }); await p.tap('#again'); await p.waitForTimeout(200); ok('a refused answer says why, and can be asked for again', sorry.includes('Try again in a minute') && (await p.locator('.msg.ai').last().innerText()) === 'Here again.' && (await p.locator('.msg.me').last().innerText()) === 'hello?');
    await p.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)), d = Object.keys(s.days).sort().slice(-2)[0]; s.days[d].chat.push({ role: 'user', text: 'and now?', at: Date.now() - 12e4 }); localStorage.setItem(k, JSON.stringify(s)); }, KEY); await p.reload(); await p.tap('#bigDish'); await p.waitForTimeout(800); await p.tap('#again'); await p.waitForTimeout(250); const talk = await p.evaluate(() => [...document.querySelectorAll('.msg')].slice(-2).map(m => m.innerText).join(' / '));
    ok('a question cut off by closing the app can be asked again', talk === 'and now? / Hello.' && !(await p.locator('#again').count()), talk);
    await p.fill('#say', 'My plan\n' + 'Oats, then rice with chicken.\n'.repeat(200)); await p.tap('#send'); await p.waitForTimeout(250); await p.reload(); await p.tap('#bigDish'); await p.waitForTimeout(800);
    const at = await p.evaluate(() => ({ answer: [...document.querySelectorAll('.msg.ai')].pop().getBoundingClientRect().bottom, asked: [...document.querySelectorAll('.msg.me')].pop().offsetHeight, list: document.querySelector('#msgs').getBoundingClientRect().bottom }));
    ok('the conversation opens at the newest answer, and a long text shows only its start', at.answer > 60 && at.answer < at.list && at.asked < 240, JSON.stringify(at));
    await b.close(); await h.stop();
  },

  /* The log in the person's account, on two phones */
  async account(ok, g) {
    const h = await host(app), b = await chromium.launch(), docs = {}, writes = [], pages = new Set(); let down = false;
    const tell = () => pages.forEach(p => { if (!p.away) p.evaluate(d => window.news(d), docs).catch(() => {}); });
    const open = async store => { const c = await b.newContext(phone()); listen(c, g); const p = await c.newPage(); await p.exposeFunction('account', async (what, k, d) => { await wait(20); while (p.away) await wait(50); if (what === 'read') return docs; if (down) throw new Error('down'); if (d) docs[k] = d; else delete docs[k]; writes.push(k.split('/').pop()); setTimeout(tell, 10); }); await p.addInitScript(claude, { store }); await p.goto(h.url); pages.add(p); await p.waitForTimeout(500); return p; };
    const say = async (p, src, t = 'log this') => { if (!(await shown(p, '#say'))) { await p.tap('#bigDish'); await p.waitForTimeout(700); } await p.evaluate(s => { window.play = new Function('t', 'day', s + '; return { text: "Done." };'); }, src); await p.fill('#say', t); await p.tap('#send'); await p.waitForTimeout(150); };
    const food = (p, n, k, more = '') => say(p, "t.log_food({ member: 'omar', slot: 's', foods: [{ name: '" + n + "', amount: '1', kcal: " + k + ', protein: 1, fat: 1, carbs: 5, fiber: 1 }]' + more + ' })', 'log ' + n), names = async p => { const s = await kept(p); return Object.values(s.days).flatMap(d => d.e.omar).filter(e => e.st === 'eaten' && e.at).map(e => e.n).sort().join(' '); };
    const there = () => Object.keys(docs).filter(k => /days/.test(k)).flatMap(k => docs[k].e.omar).filter(e => e.st === 'eaten').map(e => e.n).sort().join(' '), empty = async p => { await p.tap('#openSettings'); await p.waitForTimeout(400); await p.locator('#startEmpty').scrollIntoViewIfNeeded(); await p.tap('#startEmpty'); await p.waitForTimeout(500); await p.tap('#sureYes'); await p.waitForTimeout(500); };
    const A = await open(true); await food(A, 'Apple', 80); await wait(900); ok('sample days are never written to it', !writes.length); await A.tap('#ownLog'); for (let i = 0; i < 40 && Object.keys(docs).length < 2; i++) await wait(100); ok('an own log is, one document a day and one for the settings', there() === 'Apple' && Object.keys(docs).length === 2 && Object.keys(docs).every(k => k.startsWith('data/users/u_test/')), Object.keys(docs).join(' '));
    const B = await open(true); ok('a second phone opens with the same log', (await names(B)) === 'Apple' && (await text(B, '.stats .big')).startsWith('80')); const n = writes.length; await wait(900); ok('and writes nothing when nothing changed', writes.length === n);
    B.away = true; await food(B, 'Plum', 40); await say(B, "t.remove_food({ ids: [day.people.omar.foods.find(f => f.name === 'Apple').id] }); t.update_profile({ member: 'ruba', kcal_target: 1700 })", 'no apple'); await food(A, 'Fig', 50); await wait(900); B.away = false; tell(); await wait(1800);
    const s = [await kept(A), await kept(B)]; ok('what both changed while one was offline comes together', (await names(A)) === 'Fig Plum' && (await names(B)) === 'Fig Plum' && there() === 'Fig Plum' && s.every(x => x.members.ruba.target === 1700), [await names(A), await names(B), there()].join(' / '));
    let calm = false; for (let i = 0; i < 4 && !calm; i++) { const m = writes.length; await wait(900); calm = writes.length === m; } ok('and then it is quiet', calm);
    await A.setInputFiles('#photo', path.join(app, 'photos', 'b-oats.webp')); await A.waitForTimeout(400); await food(A, 'Hummus', 150); await wait(1000); ok('photos stay on the phone that took them', !JSON.stringify(docs).includes('data:image') && JSON.stringify((await kept(A)).days).includes('data:image') && (await names(B)) === 'Fig Hummus Plum');
    down = true; await food(A, 'Date', 20); await wait(900); const held = there(); down = false; await wait(3600); ok('a write that fails is made up for', !held.includes('Date') && there().includes('Date'), there());
    await B.tap('#chatClose'); await B.waitForTimeout(500); await empty(B); ok('it says where the log is kept', (await text(B, '#settings')).includes('Kept in your Claude account')); await wait(1500); ok('emptying it empties it on every phone', !(await names(A)) && !(await names(B)) && !there(), [await names(A), there()].join(' / '));
    const C = await open(false); await empty(C); await C.tap('#setBack'); await C.waitForTimeout(500); await food(C, 'Pear', 60); ok('without an account the log is kept on the phone', (await names(C)) === 'Pear');
    await b.close(); await h.stop();
  },

  /* An iPhone's keyboard, which covers the lower part of the page (played by a stand-in, this browser makes room by itself) */
  async keyboard(ok, g) {
    const h = await host(app), b = await chromium.launch(), c = await b.newContext(phone()); listen(c, g);
    await c.addInitScript(() => { const v = Object.assign(new EventTarget(), { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 }); Object.defineProperty(window, 'visualViewport', { value: v }); window.keys = (height, offsetTop, scale) => { Object.assign(v, { height, offsetTop, scale: scale || 1 }); v.dispatchEvent(new Event('resize')); v.dispatchEvent(new Event('scroll')); }; });
    const p = await c.newPage(); await p.goto(h.url); await p.tap('#bigDish'); await p.waitForTimeout(800);
    for (let i = 0; i < 7; i++) { await p.fill('#say', 'plum ' + (40 + i)); await p.tap('#send'); await p.waitForTimeout(60); }
    const where = () => p.evaluate(() => { const r = s => { const e = [...document.querySelectorAll(s)].pop().getBoundingClientRect(); return [Math.round(e.top), Math.round(e.bottom)]; }; return { close: r('#chatClose'), field: r('#composer'), last: r('.msg.ai'), undo: r('#takeBack'), chat: r('#chat') }; });
    const inside = (w, from, to) => Object.values(w).every(([a, z]) => a >= from && z <= to);
    await p.waitForTimeout(400); const before = await where(); ok('everything is in sight without it', inside(before, 0, 844));
    await p.evaluate(() => window.keys(508, 210)); await p.waitForTimeout(150); const during = await where(); ok('the close button, the last message, "Undo" and the text field stay in sight above it', inside(during, 210, 718) && during.field[1] > 690, JSON.stringify(during));
    await p.evaluate(() => window.keys(844, 24)); await p.waitForTimeout(150); const after = await where(); ok('and return to their places when it closes', JSON.stringify(after.field) === JSON.stringify(before.field) && after.chat[0] === 0 && after.chat[1] === 844, JSON.stringify(after));
    await p.evaluate(() => window.keys(422, 100, 2)); await p.waitForTimeout(100); ok('zooming in moves nothing', JSON.stringify((await where()).field) === JSON.stringify(before.field));
    await b.close(); await h.stop();
  },

  /* The page to manage meals, and what the app makes of the changes. The server's own functions answer here, only the storage and the
     photo maker behind them are stand-ins (store.mjs). */
  async manage(ok, g) {
    const S = pretend(); S.connect(); await S.open(app); const h = await host(app), b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1280, height: 800 } }); listen(c, g); h.meals = S.answer; const known = (x, key) => x.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch (e) {} }, [key, S.code]); await known(c, 'peckish.ai');
    const art = await b.newPage({ viewport: { width: 512, height: 512 } }); await art.setContent('<body style="margin:0;height:100vh;display:grid;place-items:center;background:#a7b3bd"><div style="width:430px;height:430px;border-radius:50%;background:#dfe7f7;display:grid;place-items:center"><div style="width:250px;height:250px;border-radius:50%;background:#a33b22">'); const plate = await art.screenshot(); await art.close();
    const p = await c.newPage(), said = async (q, sel, t) => q.waitForFunction(([s, x]) => (document.querySelector(s) || { textContent: '' }).textContent.includes(x), [sel, t], { timeout: 6000 }).then(() => true, () => false), state = t => said(p, '#state', t), count = async () => Number((await text(p, '#n')).replace(/ of .*/, '').replace(/\D/g, '')), saved = id => S.saved().meals[id], until = async f => { for (let i = 0; i < 150; i++) { if (f()) return true; await wait(40); } return false; };
    const find = async (q, what) => { await p.fill('#q', q); await p.waitForTimeout(160); if (what) await p.locator('tbody tr').first().click(); }, press = e => p.click('[data-e=' + e + ']');
    await p.goto(h.url + 'manage/'); await p.waitForSelector('tbody tr'); ok('every meal is in the list, and the code of the chat opens it', (await count()) === await p.evaluate(() => window.MEALS.list.length + window.COOKBOOK.recipes.length) && await state('Saved for everyone'));
    await find('salmon rice'); const n = await count(); ok('the search looks at the ingredients too', n > 4 && n < 120 && await p.evaluate(() => [...document.querySelectorAll('tbody tr')].every(r => /salmon/.test(window.Manage.items.get(r.dataset.id).hay) && /rice/.test(window.Manage.items.get(r.dataset.id).hay))), String(n));
    await p.click('[data-by=k]'); const ks = (await p.locator('tbody .c-k').allInnerTexts()).map(x => Number(x.replace(/\D/g, ''))); await p.click('[data-when=b]'); const nb = await count(); ok('sorts by a number, and shows one time of day', ks.length > 4 && ks.every((k, i) => !i || k <= ks[i - 1]) && nb < n && (await p.locator('tbody td.c-for').allInnerTexts()).every(x => /breakfast/i.test(x))); await p.click('[data-when=""]'); await find('');

    await p.click('[data-what=check]'); const odd = await count(); await p.locator('tbody tr').first().click(); const at = await p.evaluate(() => window.Manage.open.id); ok('numbers that don’t go together are found and explained', odd > 5 && odd < 200 && /come to about|add up to about/.test(await text(p, '#calc .say')), String(odd));
    await press('ok'); await said(p, '#toast', 'Saved'); await state('Saved for everyone'); ok('“They are right” is remembered, and the next one is one press away', (await count()) === odd - 1 && saved(at).ok === 1 && !saved(at).row && !(await p.locator('[data-e=down]').isDisabled())); await press('close'); await p.click('[data-what=check]');

    await find('asian salmon salad', true); const id = await p.evaluate(() => window.Manage.open.id), was = await p.evaluate(i => window.MEALS.list.find(r => r[0] === i), id);
    await p.fill('[name=name]', 'Salmon salad with a kick'); await p.fill('[name=ing]', '150 g cooked salmon\n2 cups shredded cabbage\n1 tbsp frobnicated paste\n\nDressing:\n1 tbsp olive oil'); await p.waitForTimeout(80);
    const from = await text(p, '#calc'); ok('while typing it works out what the ingredients come to, and says what it doesn’t know', /From the ingredients: \d{3} kcal/.test(from) && /frobnicated/.test(await text(p, '#per .say')), from);
    await p.fill('[name=k]', '480'); await p.fill('[name=b]', '4,5'); await p.keyboard.press('Control+s'); await said(p, '#toast', 'Saved'); await state('Saved for everyone'); const r = (saved(id) || {}).row || [];
    ok('a changed meal is saved for everyone', r[1] === 'Salmon salad with a kick' && r[3] === 480 && r[7] === 4.5 && r[15].length === 2 && r[15][1][0] === 'Dressing' && !(r[8] & 1) && !!(r[8] & 16) && r[4] === was[4], JSON.stringify(r.slice(0, 9)));

    const a = await b.newContext(phone()); listen(a, g); const q = await a.newPage(), look = async t => { await q.fill('#rq', t); await q.waitForTimeout(160); return q.locator('#rlist b').allInnerTexts(); }, back = async () => { await q.evaluate(() => window.Edits.load()); await q.waitForTimeout(120); };
    await q.goto(h.url); await q.tap('[data-tab=book]'); await q.waitForFunction(() => window.Edits.ids().length > 1); ok('and the app on another phone shows it', (await look('salmon kick')).join() === 'Salmon salad with a kick'); await q.locator('#rlist button').first().tap(); await q.waitForTimeout(450); ok('with its ingredients, and a way to this page', /frobnicated paste/.test(await text(q, '#sheet')) && (await q.locator('#sheet .p-edit a').getAttribute('href')) === 'manage/#' + id); await q.keyboard.press('Escape'); await q.waitForTimeout(350);

    await p.click('#new'); await p.fill('[name=name]', 'Grandma’s rice pudding'); await p.fill('[name=ing]', '100 g cooked rice\n200 ml milk\n1 tbsp honey'); await p.click('[data-slot=s]'); await p.click('[data-slot=l]'); await p.click('[data-seg=baby][data-i="2"]'); await p.fill('[name=b2]', 'rice with honey'); await p.waitForTimeout(80);
    const k = Number(await p.inputValue('[name=k]')); ok('a new meal gets its numbers from its ingredients', k > 200 && k < 420 && (await p.inputValue('[name=dish]')) === 'Sweet treat', String(k)); ok('and warns about what a baby must not have', /honey/.test(await text(p, '#risk'))); await p.fill('[name=b2]', 'plain rice'); await press('save'); await state('Saved for everyone');
    const own = await p.evaluate(() => window.Manage.open.id); await back(); ok('it is in the app too', /^x-/.test(own) && saved(own).row[2] === 's' && (await look('grandma')).length === 1);
    await press('off'); await said(p, '#toast', 'out of the app'); await state('Saved for everyone'); await back(); const gone = (await look('grandma')).length; await p.click('#toast button'); await state('Saved for everyone'); await p.waitForTimeout(150); await back(); ok('taken out, it is gone from the app, and “Undo” brings it back', gone === 0 && (await look('grandma')).length === 1 && !saved(own).off);

    /* Two phones and one meal */
    const theirs = JSON.parse(JSON.stringify(saved(id))); theirs.row[1] = 'Salmon salad, their way'; const other = (ch, w) => S.meals.PUT(new Request('http://localhost/api/meals', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-peckish-code': encodeURIComponent(S.code) }, body: JSON.stringify({ changes: { [id]: { was: w, change: ch } } }) }));
    await find('salmon salad with a kick', true); await other({ row: theirs.row }, saved(id).at); await p.fill('[name=t]', '7'); await press('save'); await p.waitForSelector('#two'); ok('when somebody else changed the same meal, it says what is different', /another name and details/.test(await text(p, '#two')), await text(p, '#two'));
    await press('theirs'); ok('and their version can be taken', (await p.inputValue('[name=name]')) === 'Salmon salad, their way' && await state('Saved for everyone')); await p.fill('[name=t]', '9'); await other({ row: Object.assign(theirs.row.slice(), { 1: 'Once more' }) }, saved(id).at); await press('save'); await p.waitForSelector('#two'); await press('ours'); await state('Saved for everyone'); ok('or one’s own kept', saved(id).row[1] === 'Salmon salad, their way' && saved(id).row[10] === 9);

    const noise = g.noise.length; await c.setOffline(true); await p.fill('[name=t]', '11'); await press('save'); ok('without internet a change waits', await state('Changes wait on this device (1)') && saved(id).row[10] === 9); await c.setOffline(false); await state('Saved for everyone'); await p.waitForTimeout(100); ok('and is sent when it is back', saved(id).row[10] === 11); g.noise.length = noise;
    await p.fill('[name=t]', '12'); await find('beef bolognese', true); ok('nobody loses a change by opening the next meal', /aren’t saved/.test(await text(p, '#dlg'))); await p.click('[data-d=drop]'); await said(p, '#ed .ed-top', '1 of');

    /* Photos */
    const ask = () => S.calls.filter(x => x.form).pop().form; S.maker = async () => { await wait(120); return new Response(JSON.stringify({ success: true, result: { image: plate.toString('base64') } }), { headers: { 'content-type': 'application/json' } }); };
    await press('make'); await p.waitForSelector('[name=look]'); const words = await p.inputValue('[name=look]'); await press('go'); await p.waitForSelector('[data-e=take]'); const f = ask(); ok('the photo maker gets the description of the meal, with plate, light and table', words.includes('spaghetti') && f.prompt.toLowerCase().includes(words.toLowerCase()) && /round white ceramic bowl/.test(f.prompt) && /straight down/.test(f.prompt) && /daylight/.test(f.prompt) && !/[{}]|undefined/.test(f.prompt) && f.width === '1024', f.prompt.slice(0, 200));
    const box = () => p.evaluate(() => { const x = window.Manage.open.mk; return [x.clear, x.box.x / x.pic.width, x.box.y / x.pic.height, x.box.r / x.pic.width]; }), [clear, x0, y0, r0] = await box(); ok('the plate is found, and all of it lies under the glass', clear && Math.abs(x0 - .5) < .012 && Math.abs(y0 - .5) < .012 && Math.abs(r0 - 215 / 512 / .9) < .014, [clear, x0, y0, r0].join(' '));
    const white = await p.evaluate(() => { const { pic, box } = window.Manage.open.mk, c = document.createElement('canvas').getContext('2d'); c.drawImage(pic, -(box.x + box.r * .71), -box.y); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); }); ok('and a plate that came out blue is white', white[0] >= white[2] && white[0] - white[2] < 16 && Math.min(...white) > 200, white.join(' '));
    await p.focus('.lens'); await p.keyboard.press('+'); await p.keyboard.press('ArrowLeft'); const [, x1, , r1] = await box(), l = await p.locator('.lens').boundingBox(); await p.mouse.move(l.x + 90, l.y + 90); await p.mouse.down(); await p.mouse.move(l.x + 90, l.y + 120, { steps: 3 }); await p.mouse.up(); const [, , y2] = await box(); ok('it can be moved and zoomed under the glass, by hand and with keys', r1 < r0 && x1 > x0 && y2 < y0);
    await press('take'); await until(() => saved('d-bolognese')); await state('Saved for everyone'); const z = saved('d-bolognese') || {}; ok('one press saves it for everyone, in two sizes', /^[0-9a-f]{10}[0-7]$/.test(z.shot) && z.look === words && z.on === 'b' && ['', '-s'].every(e => (S.files.get('peckish/photos/d-bolognese-' + z.shot.slice(0, -1) + e) || { b: '' }).b.length > 300), JSON.stringify(z));
    h.log.length = 0; await back(); await look('bolognese'); await q.waitForTimeout(500); ok('the app shows the new photo', h.log.some(u => u.includes('api/photo?id=d-bolognese&v=' + z.shot.slice(0, -1))));
    await p.setInputFiles('#file', { name: 'mine.png', mimeType: 'image/png', buffer: plate }); await p.waitForSelector('[data-e=take]'); await press('take'); ok('a picture of one’s own works the same way', await until(() => saved('d-bolognese').shot && !saved('d-bolognese').look)); await state('Saved for everyone');
    await press('first'); ok('and the original comes back', await until(() => !saved('d-bolognese')));
    S.maker = () => new Response(JSON.stringify({ errors: [{ code: 4006, message: 'you have used up your daily free allocation' }] }), { status: 429, headers: { 'content-type': 'application/json' } }); const loud = g.noise.length; await press('make'); await p.waitForSelector('[name=look]'); await press('go'); await p.waitForSelector('.mk .say'); ok('when the free photos of the day are used up, it says when there are new ones', /used up.* from \d/.test(await text(p, '.mk .say')), await text(p, '.mk .say')); g.noise.length = loud; await press('nomake');
    S.maker = async () => new Response(JSON.stringify({ success: true, result: { image: plate.toString('base64') } }), { headers: { 'content-type': 'application/json' } }); await press('close'); await find('grandma'); await p.click('[data-what=shot]'); await p.click('.run .btn'); await said(p, '#toast', '1 photo made'); await until(() => saved(own).shot); ok('meals without a photo get one, one after the other', saved(own).shot && /rice pudding with .*rice/.test(saved(own).look) && saved(own).on === 'k', JSON.stringify(saved(own)).slice(0, 200));

    const s = await b.newContext(phone()); listen(s, g); await known(s, 'peckish.code'); const m = await s.newPage(), wide = () => m.evaluate(() => document.documentElement.scrollWidth); await m.goto(h.url + 'manage/'); await m.waitForSelector('tbody tr'); const w0 = await wide(); await m.selectOption('#by', 'p'); await m.locator('tbody tr').first().tap(); await m.waitForTimeout(400); const e = await m.locator('#ed').boundingBox(); ok('on a phone the list fits, and a meal covers it', w0 <= 390 && (await wide()) <= 390 && e.x === 0 && e.width === 390 && await m.evaluate(() => { const i = [...window.Manage.items.values()]; return window.Manage.items.get(window.Manage.open.id).p === Math.max(...i.map(x => x.p)); }));
    await m.goBack(); await m.waitForTimeout(400); ok('the back button closes the meal', !(await m.locator('#ed.on').count()));
    const asked = [true, false].map(w => new Set(S.asked.filter(x => x[0] === 'GET' && x[2] === w).map(x => x[1]))); ok('questions with the family code have an address of their own, so that no kept answer comes back', asked[0].size > 0 && asked[1].size > 0 && [...asked[0]].every(x => !asked[1].has(x)), JSON.stringify(asked.map(x => [...x].slice(0, 4)))); await b.close(); await h.stop();
  },

  /* The same page before anything is set up, and with a wrong code */
  async setup(ok, g) {
    const h = await host(app), b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1280, height: 800 } }); listen(c, g); let ready = 0; const sent = [];
    h.meals = q => { const code = q.headers['x-peckish-code']; if (!ready) return [200, { v: 0, meals: {}, store: 0, ...(code == null ? {} : { door: 'setup' }) }]; return q.method === 'PUT' ? (sent.push(code), [200, { v: 9, saved: { 'd-bolognese': 9 }, clash: {} }]) : [200, { v: 0, meals: {}, store: 1, ...(code == null ? {} : code === 'right%20code' ? { door: 'open', maker: 1 } : { door: 'code' }) }]; };
    const p = await c.newPage(), state = t => p.waitForFunction(x => document.querySelector('#state').textContent.includes(x), t, { timeout: 5000 }).then(() => true, () => false); await p.goto(h.url + 'manage/#d-bolognese'); await p.waitForSelector('.ed.on'); ok('an address with a meal in it opens that meal', (await p.inputValue('[name=name]')) === 'Beef bolognese' && await state('Only on this device'));
    await p.fill('[name=name]', 'Bolognese'); await p.click('[data-e=save]'); await p.waitForTimeout(200); await p.reload(); await p.waitForSelector('.ed.on'); ok('without a server a change is kept on this device', (await p.inputValue('[name=name]')) === 'Bolognese'); await p.click('#state'); ok('and the three steps to share it are explained', (await p.locator('.todo li').count()) === 3 && (await p.locator('.todo li.ok').count()) === 0 && /PECKISH_CODE/.test(await text(p, '#dlg')) && /CLOUDFLARE_API_TOKEN/.test(await text(p, '#dlg')) && /can’t cost anything/.test(await text(p, '#dlg')));
    ready = 1; await p.fill('#ci', 'wrong'); await p.click('#cf button'); await p.waitForFunction(() => /isn’t right/.test(document.querySelector('#cn').textContent)); await p.fill('#ci', 'right code'); await p.click('#cf button'); await p.waitForSelector('.todo li.ok:nth-child(3)'); await state('Saved for everyone'); ok('a wrong code is refused, the right one sends what was waiting', sent.join() === 'right%20code' && (await p.locator('.todo li.ok').count()) === 3 && await p.evaluate(() => localStorage.getItem('peckish.code')) === 'right code');
    await b.close(); await h.stop();
  },

  /* The phone takes the graphics away */
  async graphics(ok, g) {
    const h = await host(app), b = await chromium.launch(), c = await b.newContext(phone()); listen(c, g);
    await c.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; window.gls = []; HTMLCanvasElement.prototype.getContext = function (t, o) { const x = get.call(this, t, o); if (/webgl/.test(t) && x && !window.gls.includes(x)) window.gls.push(x); return x; }; });
    const p = await c.newPage(); await p.goto(h.url); await p.waitForTimeout(300); const look = () => p.evaluate(() => { const v = document.querySelector('#bigDish canvas'), t = document.createElement('canvas'); t.width = t.height = 64; const x = t.getContext('2d'); x.drawImage(v, 0, 0, 64, 64); return Array.from(x.getImageData(0, 0, 64, 64).data); });
    const a = await look(); await p.evaluate(() => { const v = document.querySelector('#bigDish canvas'); v.getContext('2d').clearRect(0, 0, 9999, 9999); window.gls[window.gls.length - 1].getExtension('WEBGL_lose_context').loseContext(); }); await p.waitForTimeout(500); const z = await look();
    const diff = a.reduce((s, v, i) => s + Math.abs(v - z[i]), 0) / a.length; ok('the dish on screen draws itself again', diff < 0.5 && await p.evaluate(() => window.gls.length === 2), 'mean difference ' + diff.toFixed(3)); await p.tap('[data-log]'); await p.waitForTimeout(1500); ok('and keeps working', await p.evaluate(() => window.gls.length === 2 && !window.gls[1].isContextLost()) && (await look()).some((v, i) => Math.abs(v - z[i]) > 40));
    await b.close(); await h.stop();
  },
};

const pick = process.argv.slice(2), t0 = Date.now(), names = Object.keys(groups).filter(n => !pick.length || pick.includes(n));
/* A few groups side by side, the long ones first. All of them at once would keep a small computer so busy that waiting times run out. */
const LONG = ['manage', 'week', 'chats', 'account', 'ai', 'plates', 'talk', 'log', 'days'], rank = n => (LONG.includes(n) ? LONG.indexOf(n) : LONG.length), queue = names.slice().sort((a, b) => rank(a) - rank(b));
const run = async name => {
  const g = { noise: [], lines: [], t: Date.now() }; results[names.indexOf(name)] = [name, g];
  try { await groups[name]((what, good, more) => g.lines.push([!!good, what, good ? '' : more]), g); } catch (e) { g.lines.push([false, 'stopped: ' + e.message.split('\n')[0], (e.stack.match(/test\.mjs:\d+/) || [''])[0]]); }
  if (name !== 'files') g.lines.push([!g.noise.length, 'no errors, no requests to other addresses', [...new Set(g.noise)].join(' | ')]);
  g.t = Math.round((Date.now() - g.t) / 1000);
};
await Promise.all(Array.from({ length: Math.max(3, os.cpus().length + 2) }, async () => { while (queue.length) await run(queue.shift()); }));
wipe.forEach(d => fs.rmSync(d, { recursive: true, force: true }));
let bad = 0, all = 0;
for (const [name, g] of results) { console.log('\n' + name + ', ' + g.t + ' s'); for (const [good, what, more] of g.lines) { all++; if (!good) bad++; console.log((good ? '  ✓ ' : '  ✗ ') + what + (more ? '  (' + more + ')' : '')); } }
console.log('\n' + (bad ? bad + ' of ' + all + ' checks failed' : 'All ' + all + ' checks passed') + ', ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
process.exit(bad ? 1 : 0);
