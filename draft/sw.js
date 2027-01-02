/* Keeps Peckish on the phone, so it opens at once and works without internet.
   Every file of the app is stored under a short code for its content. When the list below changes, phones fetch only what is
   new, keep using the old version until all of it has arrived, and then offer to switch (see the end of app.js).
   pwa/build.mjs writes the list: run it after any change to the app's files. */
const FILES = {
  'ai.js': '505cae6790',
  'app.js': '3116f6b6dc',
  'cookbook.js': 'e7a55d4d4b',
  'data.js': '5b12b25b90',
  'dish.js': '0ff12adf91',
  'edits.js': '5ae5c67aba',
  'fit.js': 'f680d4b821',
  'fonts/geist-latin-ext.woff2': 'e97e0db858',
  'fonts/geist-latin.woff2': '3e202996e4',
  'foods.js': '5590a177a2',
  'globe.js': '891984763a',
  'icons/icon-192.png': '75222e13e9',
  './': 'ea70bcffcb',
  'keep.js': '21fe338914',
  'larder.js': 'e979bb6d1f',
  'meals.js': 'f7232d6a33',
  'photos.js': '5dc32d58db',
  'plan.js': '90e7035ba1',
  'shots.js': '2317a37758',
};

const HOME = self.registration.scope, CACHE = 'peckish ' + HOME;
/* The photos of the meals are far too many to store in advance. Each is kept once it has been shown, and when there are too many,
   the first ones make room. Photos that a family made on this phone stay (see edits.js). */
const SHOTS = 'peckish photos ' + HOME, OWN = 'peckish own photos ' + HOME, MOST = 900;
const keyOf = path => HOME + (path === './' ? '' : path) + '?v=' + FILES[path];

async function keep(cache, path) {
  const res = await fetch(keyOf(path), { cache: 'reload', credentials: 'same-origin' }), type = res.headers.get('content-type') || '';
  /* Some hosts answer a missing file with a page. That must not be stored in the file's place. */
  if (!res.ok || (path !== './' && type.includes('text/html'))) throw new Error('Could not store ' + path + ' (' + res.status + ')');
  /* A redirected answer can't open a page later, so it is stored as a plain one. */
  await cache.put(keyOf(path), res.redirected ? new Response(await res.blob(), { headers: { 'content-type': type } }) : res);
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE), have = new Set((await cache.keys()).map(r => r.url));
  await Promise.all(Object.keys(FILES).filter(p => !have.has(keyOf(p))).map(p => keep(cache, p)));
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE), now = new Set(Object.keys(FILES).map(keyOf));
  await Promise.all((await cache.keys()).filter(r => !now.has(r.url)).map(r => cache.delete(r)));
  await self.clients.claim();
})()));

self.addEventListener('message', e => { if (e.data === 'switch') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const url = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !url.startsWith(HOME)) return;
  let path = decodeURIComponent(url.slice(HOME.length)) || './';
  if (path === 'index.html') path = './';
  if (path.startsWith('photos/') || path === 'api/photo') return e.respondWith(photo(e));
  if (!Object.hasOwn(FILES, path)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), hit = await cache.match(keyOf(path));
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok && !res.redirected) await cache.put(keyOf(path), res.clone()).catch(() => {});
    return res;
  })());
});

async function photo(e) {
  const own = await (await caches.open(OWN)).match(e.request); if (own) return own;
  const cache = await caches.open(SHOTS), hit = await cache.match(e.request); if (hit) return hit;
  const res = await fetch(e.request), copy = res.ok && !res.redirected && /^image\//.test(res.headers.get('content-type') || '') ? res.clone() : null;
  if (copy) e.waitUntil((async () => {
    /* An older version of the same photo goes. The ones in api/photo differ in what comes after the question mark. */
    if (!e.request.url.includes('api/photo')) await cache.delete(e.request, { ignoreSearch: true });
    await cache.put(e.request, copy); const all = await cache.keys(); await Promise.all(all.slice(0, Math.max(0, all.length - MOST)).map(r => cache.delete(r)));
  })().catch(() => {}));
  return res;
}
