// Checks the installed app from the outside, in Chromium at phone size. Every group has its own server and its own browser
// profile, and they run side by side. Usage: node pwa/test.mjs [group …]   (needs Playwright with Chromium)
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
const { chromium } = createRequire(import.meta.url)('playwright');

const here = path.dirname(fileURLToPath(import.meta.url)), app = path.join(here, '..', 'draft'), KEY = 'peckish.draft.v1';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const results = [];
const wait = ms => new Promise(r => setTimeout(r, ms));

/* A plain web host for a folder, under any path, that can be switched off or made to fail. */
async function host(root, at = '/') {
  const h = { log: [], fail: new Set(), port: 0 };
  const answer = (q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]); h.log.push(q.url);
    if (!u.startsWith(at)) { r.writeHead(404); return r.end(); }
    let f = u.slice(at.length) || 'index.html';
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
    const outside = ['index.html', 'app.js', 'keep.js', 'dish.js', 'data.js', 'cookbook.js', 'sw.js'].flatMap(f => (fs.readFileSync(path.join(app, f), 'utf8').match(/https?:\/\/[^\s"'`)]+/g) || []).map(u => f + ' ' + u));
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
    await p.tap('[data-tab=book]'); await p.waitForTimeout(400);
    ok('with every recipe photo', await p.evaluate(async () => { const im = [...document.querySelectorAll('.rlist img')]; await Promise.all(im.map(i => i.decode())); return im.length > 0 && im.every(i => i.naturalWidth > 0); }));
    const was = (await kept(p)).days; await p.tap('[data-tab=home]'); await p.tap('[data-log]'); await p.waitForTimeout(200);
    ok('and still logs', JSON.stringify((await kept(p)).days) !== JSON.stringify(was));
    const q = await c.newPage(); await q.goto(h.url + '?go=calendar'); ok('a shortcut works offline, and cleans its address', (await text(q, '.pagehead h2')).length > 4 && q.url() === h.url);
    const r = await c.newPage(); await r.goto(h.url + 'index.html'); ok('so does index.html', (await text(r, '#whoName')) === 'Omar');
    await b.close();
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
    ok('old files are cleared', await p.evaluate(async () => { const k = await caches.keys(), c = await caches.open(k[0]), u = (await c.keys()).map(r => r.url); return k.length === 1 && u.filter(x => x.includes('/data.js')).length === 1; }));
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
    ok('so does an open conversation', (await text(p, '#chatSub')).startsWith('Sat 2 Jan') && await shown(p, '#composer')); await p.tap('#chatClose'); await p.waitForTimeout(600);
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
    ok('undo takes the last one back', (await p.locator('.msg.ai').last().innerText()) === 'Taken back.'); await say(p, 'something with chicken?'); const n = await p.locator('.act.open').count(); await p.locator('.act.open').first().tap(); await p.waitForTimeout(900);
    ok('a dish it knows opens the recipe', n > 0 && await shown(p, '#sheet .ing') && !(await shown(p, '#chat'))); await p.keyboard.press('Escape'); await p.waitForTimeout(500); ok('food with calories and a usual snack are logged', (await kcal()) === was + 480 + 120, was + ' then ' + (await kcal()));
    const meal = () => text(p, '.next-main h3'), m1 = await meal(); await p.tap('[data-swap]'); await p.waitForTimeout(200); const m2 = await meal(); await p.tap('#toastBtn'); await p.waitForTimeout(200); ok('the swap button swaps, and undo brings the meal back', m1 !== m2 && (await meal()) === m1, m1 + ' / ' + m2);
    await p.evaluate(() => scrollTo(0, 0)); await p.tap('#who'); await p.waitForTimeout(400); await p.tap('[data-pick=family]'); await p.waitForTimeout(500); const f1 = await meal(); await p.tap('[data-swap]'); await p.waitForTimeout(200); const f2 = await meal(), l = (await kept(p)).days; ok('for the whole family too', f1 !== f2 && Object.values(l).some(d => d.e.omar.some(e => e.n === f2) && d.e.ruba.some(e => e.n === f2)), f1 + ' / ' + f2);
    const k = await b.newContext(phone()); listen(k, g); await k.addInitScript(claude, {}); await k.addInitScript(() => { window.play = t => { t.log_food({ member: 'omar', slot: 's', foods: [{ name: 'Kiwi', amount: '1', kcal: 45, protein: 1, fat: 0, carbs: 9, fiber: 2 }] }); return { text: 'Logged your kiwi.' }; }; });
    const q = await k.newPage(); await q.goto(h.url); ok('inside Claude: the old hint and the camera are there', (await text(q, '.hint')) === 'Tap the dish to log something or ask'); await q.tap('[data-swap]'); await q.waitForTimeout(900);
    ok('inside Claude: swap still asks the assistant', (await q.inputValue('#say')).startsWith('Swap my ') && await shown(q, 'label:has(#photo)')); await say(q, 'I had a kiwi'); ok('inside Claude: the assistant answers and logs', (await q.locator('.msg.ai').last().innerText()) === 'Logged your kiwi.' && await q.evaluate(() => window.got.tools.length <= 16 && ['log_food', 'change_food', 'remove_food', 'suggest_meal', 'show_dashboard'].every(t => window.got.tools.includes(t)) && window.got.input.length > 0));
    await q.waitForTimeout(900); ok('inside Claude: no install card and no worker', !(await shown(q, '#inst')) && await q.evaluate(async () => !(await navigator.serviceWorker.getRegistration()))); await b.close(); await h.stop();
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
    const A = await open(true); await food(A, 'Apple', 80); await wait(900); ok('sample days are never written to it', !writes.length); await A.tap('#ownLog'); await wait(1100); ok('an own log is, one document a day and one for the settings', there() === 'Apple' && Object.keys(docs).length === 2 && Object.keys(docs).every(k => k.startsWith('data/users/u_test/')), Object.keys(docs).join(' '));
    const B = await open(true); ok('a second phone opens with the same log', (await names(B)) === 'Apple' && (await text(B, '.stats .big')).startsWith('80')); const n = writes.length; await wait(900); ok('and writes nothing when nothing changed', writes.length === n);
    B.away = true; await food(B, 'Plum', 40); await say(B, "t.remove_food({ ids: [day.people.omar.foods.find(f => f.name === 'Apple').id] }); t.update_profile({ member: 'ruba', kcal_target: 1700 })", 'no apple'); await food(A, 'Fig', 50); await wait(900); B.away = false; tell(); await wait(1800);
    const s = [await kept(A), await kept(B)]; ok('what both changed while one was offline comes together', (await names(A)) === 'Fig Plum' && (await names(B)) === 'Fig Plum' && there() === 'Fig Plum' && s.every(x => x.members.ruba.target === 1700), [await names(A), await names(B), there()].join(' / '));
    const m = writes.length; await wait(900); ok('and then it is quiet', writes.length === m);
    await A.setInputFiles('#photo', path.join(app, 'images', 's-hummus.jpg')); await A.waitForTimeout(400); await food(A, 'Hummus', 150); await wait(1000); ok('photos stay on the phone that took them', !JSON.stringify(docs).includes('data:image') && JSON.stringify((await kept(A)).days).includes('data:image') && (await names(B)) === 'Fig Hummus Plum');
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
await Promise.all(names.map(async name => {
  const g = { noise: [], lines: [] }; results.push([name, g]);
  try { await groups[name]((what, good, more) => g.lines.push([!!good, what, good ? '' : more]), g); } catch (e) { g.lines.push([false, 'stopped: ' + e.message.split('\n')[0], (e.stack.match(/test\.mjs:\d+/) || [''])[0]]); }
  if (name !== 'files') g.lines.push([!g.noise.length, 'no errors, no requests to other addresses', [...new Set(g.noise)].join(' | ')]);
}));
wipe.forEach(d => fs.rmSync(d, { recursive: true, force: true }));
let bad = 0, all = 0;
for (const [name, g] of results) { console.log('\n' + name); for (const [good, what, more] of g.lines) { all++; if (!good) bad++; console.log((good ? '  ✓ ' : '  ✗ ') + what + (more ? '  (' + more + ')' : '')); } }
console.log('\n' + (bad ? bad + ' of ' + all + ' checks failed' : 'All ' + all + ' checks passed') + ', ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
process.exit(bad ? 1 : 0);
